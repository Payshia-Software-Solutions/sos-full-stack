"use client";

import { useId, useRef, useState, type ReactNode } from "react";
import { Loader2 } from "lucide-react";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

/**
 * Asks before an action that is hard to undo. Stays open while onConfirm runs, closes when it
 * finishes, and shows the message if it throws. With a mutation, pass mutateAsync, not mutate.
 */
export function ConfirmDialog({ open, onOpenChange, title, description, confirmLabel, destructive = false, typeToConfirm, onConfirm }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: ReactNode;
  /** Name the action, such as "Delete order". Not "OK" or "Yes". */
  confirmLabel: string;
  destructive?: boolean;
  /** A word to type first, such as "REMOVE". Only for an action on many records at once. */
  typeToConfirm?: string;
  onConfirm: () => unknown | Promise<unknown>;
}) {
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [typed, setTyped] = useState("");
  const typedId = useId();
  const typedRight = !typeToConfirm || typed.trim().toUpperCase() === typeToConfirm.toUpperCase();

  // The page often clears the record when it closes the popup. Keep its text while the popup fades out.
  const text = useRef({ title, description });
  if (open) text.current = { title, description };

  const changeOpen = (next: boolean) => {
    if (running) return;
    setError(null);
    setTyped("");
    onOpenChange(next);
  };

  const confirm = async () => {
    setRunning(true);
    setError(null);
    try {
      await onConfirm();
      setTyped("");
      onOpenChange(false);
    } catch (e) {
      setError((e instanceof Error && e.message) || "Something went wrong. Try again.");
    } finally {
      setRunning(false);
    }
  };

  return (
    <AlertDialog open={open} onOpenChange={changeOpen}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{text.current.title}</AlertDialogTitle>
          <AlertDialogDescription asChild><div>{text.current.description}</div></AlertDialogDescription>
        </AlertDialogHeader>
        {typeToConfirm && (
          <div className="space-y-1.5">
            <label htmlFor={typedId} className="text-sm font-medium">Type <b>{typeToConfirm}</b> to confirm</label>
            <Input id={typedId} value={typed} onChange={(event) => setTyped(event.target.value)} autoComplete="off" disabled={running} />
          </div>
        )}
        {error && <p className="text-sm text-destructive dark:text-red-400" role="alert">{error}</p>}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={running}>Cancel</AlertDialogCancel>
          <Button variant={destructive ? "destructive" : "default"} disabled={running || !typedRight} onClick={confirm}>
            {running && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {confirmLabel}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

type ConfirmOptions = Omit<Parameters<typeof ConfirmDialog>[0], "open" | "onOpenChange">;

/**
 * ConfirmDialog for a page with several actions to confirm. Put confirmDialog once in the page, then
 * call confirm({ title, description, confirmLabel, onConfirm }) from a click.
 */
export function useConfirm() {
  const [open, setOpen] = useState(false);
  // Kept after closing, so the text does not vanish while the popup fades out
  const [options, setOptions] = useState<ConfirmOptions | null>(null);

  const confirm = (next: ConfirmOptions) => {
    setOptions(next);
    setOpen(true);
  };

  return { confirm, confirmDialog: options && <ConfirmDialog {...options} open={open} onOpenChange={setOpen} /> };
}
