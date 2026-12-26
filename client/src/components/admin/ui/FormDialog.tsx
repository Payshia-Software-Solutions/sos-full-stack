"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

const SIZES = {
  sm: "sm:max-w-md",
  md: "sm:max-w-2xl",
  lg: "sm:max-w-5xl",
};

/**
 * A form in a popup: the title and the buttons stay in place, the fields scroll. Full screen on phones.
 * Stays open while onSubmit runs, closes when it finishes, and shows the message if it throws.
 * With a mutation, pass mutateAsync, not mutate. Keep the field values in the parent.
 */
export function FormDialog({ open, onOpenChange, title, description, size = "md", submitLabel, submitDisabled = false, onSubmit, otherAction, children }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: ReactNode;
  /** sm: one or two fields. md: most forms. lg: a form with a table or two columns of sections. */
  size?: keyof typeof SIZES;
  /** Name the action, such as "Save category". Not "OK" or "Submit". */
  submitLabel: string;
  submitDisabled?: boolean;
  onSubmit: () => unknown | Promise<unknown>;
  /** A second action at the left of the buttons, such as "Reject". */
  otherAction?: ReactNode;
  children: ReactNode;
}) {
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const changeOpen = (next: boolean) => {
    if (running) return;
    setError(null);
    onOpenChange(next);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    // React passes the event on to a form around this dialog, even though the dialog renders outside it
    event.stopPropagation();
    if (running) return;
    setRunning(true);
    setError(null);
    try {
      await onSubmit();
      onOpenChange(false);
    } catch (e) {
      setError((e instanceof Error && e.message) || "Something went wrong. Try again.");
    } finally {
      setRunning(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogContent
        className={cn("flex h-dvh max-w-none flex-col gap-0 bg-card p-0 sm:h-auto sm:max-h-[90vh]", SIZES[size])}
        // A click beside the popup must not throw away what was typed
        onInteractOutside={(event) => event.preventDefault()}
        // Escape first closes the suggestions of a SuggestInput
        onEscapeKeyDown={(event) => {
          if ((event.target as HTMLElement).matches("input[aria-expanded=true]")) event.preventDefault();
        }}
        {...(description ? {} : { "aria-describedby": undefined })}
      >
        <DialogHeader className="shrink-0 border-b px-6 py-4 pr-12 text-left">
          <DialogTitle>{title}</DialogTitle>
          {description && <DialogDescription asChild><div>{description}</div></DialogDescription>}
        </DialogHeader>
        <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">{children}</div>
          <div className="shrink-0 space-y-3 border-t px-6 py-4">
            {error && <p className="text-sm text-destructive dark:text-red-400" role="alert">{error}</p>}
            <div className="flex justify-end gap-2">
              {otherAction && <div className="mr-auto">{otherAction}</div>}
              <Button type="button" variant="outline" disabled={running} onClick={() => changeOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={running || submitDisabled}>
                {running && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {submitLabel}
              </Button>
            </div>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
