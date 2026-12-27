"use client";

import { useEffect, useState, type FormEvent } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2, LockKeyhole } from "lucide-react";
import { PasswordInput } from "@/components/auth/PasswordInput";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/contexts/AuthContext";
import { checkStaffLogin, isTokenOf, unlockStaff, useStaffToken } from "@/lib/staff-lock";

const CHECK_AGAIN_AFTER = 10 * 60 * 1000;

/** Covers the admin pages when the login has ended. The page below stays as it is, with what was typed in it. */
export function StaffLock() {
  const { user, staffUser, logout } = useAuth();
  const staff = staffUser ?? user;
  const token = useStaffToken();
  const queryClient = useQueryClient();
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const locked = staff?.role === "staff" && !isTokenOf(token, staff.id);

  useEffect(() => {
    let last = Date.now();
    void checkStaffLogin();
    const onVisible = () => {
      if (document.visibilityState !== "visible" || Date.now() - last < CHECK_AGAIN_AFTER) return;
      last = Date.now();
      void checkStaffLogin();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, []);

  if (!staff) return null;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    // A React event also reaches the form around it, even through a portal
    event.stopPropagation();
    setBusy(true);
    setError("");
    try {
      await unlockStaff(staff, password);
      setPassword("");
      // Only what failed: loading all again could replace what the user typed
      void queryClient.invalidateQueries({ predicate: (query) => query.state.status === "error" });
    } catch (problem) {
      setError(problem instanceof TypeError ? "No connection to the server. Try again." : (problem as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <DialogPrimitive.Root open={locked}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-[100] bg-background/70 backdrop-blur-lg" />
        <DialogPrimitive.Content
          className="fixed left-1/2 top-1/2 z-[100] w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 -translate-y-1/2 rounded-xl border bg-card p-6 text-card-foreground shadow-lg"
          onEscapeKeyDown={(event) => event.preventDefault()}
          onPointerDownOutside={(event) => event.preventDefault()}
          onInteractOutside={(event) => event.preventDefault()}
        >
          <form onSubmit={submit} className="space-y-4">
            <div className="flex flex-col items-center gap-2 text-center">
              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary"><LockKeyhole className="h-6 w-6" /></span>
              <DialogPrimitive.Title className="text-lg font-semibold">{staff.name}</DialogPrimitive.Title>
              <DialogPrimitive.Description className="text-sm text-muted-foreground">
                The screen is locked. Enter your password to go on where you were.
              </DialogPrimitive.Description>
            </div>
            <input type="text" name="username" autoComplete="username" value={staff.username ?? ""} readOnly hidden />
            <div className="space-y-2">
              <Label htmlFor="unlock-password">Password</Label>
              <PasswordInput id="unlock-password" name="password" autoComplete="current-password" autoFocus required
                value={password} onChange={(event) => setPassword(event.target.value)}
                aria-invalid={!!error} aria-describedby={error ? "unlock-error" : undefined} />
              {error && <p id="unlock-error" role="alert" className="text-sm text-destructive">{error}</p>}
            </div>
            <Button type="submit" className="w-full" disabled={busy}>{busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Unlock</Button>
            <Button type="button" variant="link" size="sm" className="w-full text-muted-foreground" onClick={logout}>Not you? Use another account</Button>
          </form>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
