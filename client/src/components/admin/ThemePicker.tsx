"use client";

import { Check } from "lucide-react";
import { ADMIN_THEMES, useAdminTheme } from "@/lib/admin-theme";
import { cn } from "@/lib/utils";

/** The admin themes as cards. A click applies the theme at once and this browser remembers it. */
export function ThemePicker({ className }: { className?: string }) {
  const { theme: current, choose } = useAdminTheme();

  return (
    <fieldset className={cn("grid grid-cols-2 gap-3 lg:grid-cols-4", className)}>
      <legend className="sr-only">Theme</legend>
      {ADMIN_THEMES.map(({ id, name, description, preview }) => (
        <label
          key={id}
          className="cursor-pointer rounded-lg border p-2 transition-colors hover:border-primary has-[:checked]:border-primary has-[:checked]:ring-1 has-[:checked]:ring-primary has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring"
        >
          <input type="radio" name="admin-theme" value={id} checked={current === id} onChange={() => choose(id)} className="sr-only" />
          <span aria-hidden className="block rounded-md border p-2" style={{ background: preview.background, borderColor: preview.border }}>
            <span className="block space-y-1.5 rounded border p-2" style={{ background: preview.card, borderColor: preview.border }}>
              <span className="block h-1.5 w-3/4 rounded-full" style={{ background: preview.text }} />
              <span className="block h-1.5 w-1/2 rounded-full opacity-50" style={{ background: preview.text }} />
              <span className="block h-3 w-10 rounded" style={{ background: preview.primary }} />
            </span>
          </span>
          <span className="mt-2 flex items-center justify-between gap-2 px-1 text-sm font-medium">
            {name}
            {current === id && <Check className="h-4 w-4 shrink-0 text-primary" aria-hidden />}
          </span>
          <span className="block px-1 pb-1 text-xs text-muted-foreground">{description}</span>
        </label>
      ))}
    </fieldset>
  );
}
