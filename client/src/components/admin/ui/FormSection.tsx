import type { ReactNode } from "react";
import { Label } from "@/components/ui/label";

/** A titled group of fields: title on the left, fields on the right. Stack several for a long form. */
export function FormSection({ title, description, children }: {
  title: string;
  description?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="grid grid-cols-1 gap-4 border-b py-6 first:pt-0 last:border-b-0 last:pb-0 lg:grid-cols-3 lg:gap-8">
      <div>
        <h2 className="font-semibold">{title}</h2>
        {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:col-span-2">{children}</div>
    </section>
  );
}

/** A label, one input, and a hint or error. Give the input id={id} and, on error, aria-describedby={`${id}-message`}. */
export function FormField({ id, label, required = false, hint, error, wide = false, children }: {
  id: string;
  label: string;
  required?: boolean;
  hint?: ReactNode;
  error?: string;
  /** Take the full row instead of half of it. */
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={wide ? "space-y-2 sm:col-span-2" : "space-y-2"}>
      <Label htmlFor={id}>
        {label}
        {required && <span className="text-destructive dark:text-red-400"> *</span>}
      </Label>
      {children}
      {(error || hint) && (
        <p id={`${id}-message`} className={error ? "text-sm text-destructive dark:text-red-400" : "text-sm text-muted-foreground"} role={error ? "alert" : undefined}>
          {error || hint}
        </p>
      )}
    </div>
  );
}
