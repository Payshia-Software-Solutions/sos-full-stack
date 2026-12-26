"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, Loader2, Save, Send } from "lucide-react";
import { ConfirmDialog } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/** The longest name that fits on a printed certificate. */
export const CERTIFICATE_NAME_LIMIT = 30;

/** A name that staff edit in a table row. Keeps its own draft, and saves with the button or Enter. */
export function NameInput({ value, label, limit, onSave }: {
  value: string | null | undefined;
  /** Such as "name on certificate for PA20001". */
  label: string;
  /** Warns above this many characters. Does not stop the save. */
  limit?: number;
  onSave: (name: string) => Promise<unknown>;
}) {
  const original = value ?? "";
  const [name, setName] = useState(original);
  const [saving, setSaving] = useState(false);
  useEffect(() => setName(original), [original]);

  const changed = name !== original;
  const tooLong = limit !== undefined && name.length > limit;

  const save = async () => {
    if (!changed || saving) return;
    setSaving(true);
    try {
      await onSave(name);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="md:min-w-56">
      <div className="flex items-center gap-1">
        <Input
          value={name}
          onChange={(event) => setName(event.target.value)}
          onKeyDown={(event) => { if (event.key === "Enter") save(); }}
          disabled={saving}
          aria-label={`Edit ${label}`}
          className={cn("h-8 max-md:h-9", tooLong && "border-amber-500 focus-visible:ring-amber-500")}
        />
        <Button size="icon" variant={changed ? "default" : "ghost"} className="h-8 w-8 shrink-0 max-md:h-9 max-md:w-9" onClick={save} disabled={!changed || saving} aria-label={`Save ${label}`} title="Save">
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
        </Button>
      </div>
      {tooLong && (
        <p className="mt-1 flex items-center gap-1 text-xs text-amber-700 dark:text-amber-300">
          <AlertTriangle className="h-3.5 w-3.5" aria-hidden />Longer than {limit} characters ({name.length})
        </p>
      )}
    </div>
  );
}

/** Sends the student their certificate name by SMS, after a confirmation. */
export function NameSmsButton({ studentNumber, phone, name, onSend }: {
  studentNumber: string;
  phone: string | null | undefined;
  name: string;
  onSend: () => Promise<unknown>;
}) {
  const [open, setOpen] = useState(false);
  const label = phone ? `Send SMS to ${studentNumber}` : `${studentNumber} has no phone number`;
  return (
    <>
      <Button variant="ghost" size="icon" className="h-7 w-7 max-md:h-9 max-md:w-9" disabled={!phone} onClick={() => setOpen(true)} aria-label={label} title={label}>
        <Send className="h-4 w-4" />
      </Button>
      <ConfirmDialog open={open} onOpenChange={setOpen} title="Send this name by SMS?" confirmLabel="Send SMS" onConfirm={onSend}
        description={<>{studentNumber} gets the name <strong className="text-foreground">{name}</strong> on {phone}.</>} />
    </>
  );
}
