import { ADMIN_TOKEN_KEY } from "@/lib/actions/ai";
import { LMS_API_URL } from "@/lib/config";
import { STAFF_LOGIN_PATH, checkStaffLogin } from "@/lib/staff-lock";

const HEADER = "X-Admin-Token";

/** Adds the staff login to a request that changes something on our own API. Other sites must never get it. */
export const withStaffLogin = (input: RequestInfo | URL, init: RequestInit | undefined, token: string | null): RequestInit | undefined => {
  const isChange = !["GET", "HEAD"].includes((init?.method ?? "GET").toUpperCase());
  if (!token || !isChange || !LMS_API_URL || !String(input).startsWith(`${LMS_API_URL}/`)) return init;
  const headers = new Headers(init?.headers);
  if (!headers.has(HEADER)) headers.set(HEADER, token);
  return { ...init, headers };
};

let installed = false;

/**
 * The API logs who changed a record. The admin pages change records from hundreds of places,
 * so the login is added to fetch itself: a new page cannot forget it.
 */
export const sendStaffLoginWithChanges = () => {
  if (installed || typeof window === "undefined") return;
  installed = true;
  const original = window.fetch;
  window.fetch = async (input, init) => {
    const sent = withStaffLogin(input, init, localStorage.getItem(ADMIN_TOKEN_KEY));
    const response = await original.call(window, input, sent);
    // 401 can also be a wrong password, so ask the API before the pages lock
    const isLogin = [STAFF_LOGIN_PATH, "/users/login"].some((path) => String(input).endsWith(path));
    if (response.status === 401 && !isLogin && new Headers(sent?.headers).has(HEADER)) void checkStaffLogin();
    return response;
  };
};
