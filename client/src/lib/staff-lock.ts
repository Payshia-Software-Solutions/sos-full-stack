import { useSyncExternalStore } from "react";
import { ADMIN_TOKEN_KEY } from "@/lib/actions/ai";
import { LMS_API_URL } from "@/lib/config";

/**
 * The token proves to the API which staff user is logged in. When it is missing, old or refused, the admin pages
 * lock: the user types the password and goes on in the same place, without a logout.
 */
const TOKEN = /^(\d+)\.(\d+)\.[a-f0-9]{64}$/;
export const STAFF_LOGIN_PATH = "/staff-login/";

let refused: string | null = null;
let checking: Promise<boolean> | null = null;
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((listener) => listener());

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  // Another tab that was unlocked unlocks this one too
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
};

const savedToken = () => localStorage.getItem(ADMIN_TOKEN_KEY);
const saveToken = (token: string) => {
  localStorage.setItem(ADMIN_TOKEN_KEY, token);
  changed();
};

/** False when the token is missing, has ended, or belongs to another user. */
export const isTokenOf = (token: string | null, userId: unknown, now = Date.now()) => {
  const parts = token?.match(TOKEN);
  return !!parts && Number(parts[2]) * 1000 > now && (userId == null || parts[1] === String(userId));
};

/** The saved token, or null while the API refuses it. */
export const useStaffToken = () =>
  useSyncExternalStore(subscribe, () => { const token = savedToken(); return token === refused ? null : token; }, () => null);

const isAccepted = async (token: string) => {
  try {
    const response = await fetch(`${LMS_API_URL}${STAFF_LOGIN_PATH}`, { cache: "no-store", headers: { "X-Admin-Token": token } });
    if (response.status === 401) return false;
    const body = response.ok ? await response.json() : null;
    // The API sends a new token before the old one ends, so somebody who works every day is never locked out
    if (body?.admin_token && savedToken() === token) saveToken(body.admin_token);
  } catch {
    // No connection says nothing about the token
  }
  return true;
};

/** Asks the API if the token still works, and locks the admin pages when it does not. */
export const checkStaffLogin = () => {
  const token = savedToken();
  if (!token) return Promise.resolve(false);
  checking ??= isAccepted(token).then((accepted) => {
    if (!accepted) {
      refused = token;
      changed();
    }
    return accepted;
  }).finally(() => { checking = null; });
  return checking;
};

export const unlockStaff = async (user: { id?: unknown; username?: string }, password: string) => {
  const response = await fetch(`${LMS_API_URL}/users/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username: user.username, password }),
  });
  const body = await response.json().catch(() => null);
  if (response.status === 401) throw new Error("The password is not correct.");
  if (!response.ok || !body?.admin_token) throw new Error(body?.error || "The server did not answer as expected. Try again.");
  if (!isTokenOf(body.admin_token, user.id)) throw new Error("This login belongs to another user.");
  if (!(await isAccepted(body.admin_token))) throw new Error("This account is not active. Ask an Admin.");
  saveToken(body.admin_token);
};
