"use client";

import { Moon, Sun } from "lucide-react";
import { useAdminTheme } from "@/lib/admin-theme";
import { cn } from "@/lib/utils";

/** One-click switch between light and the dark theme chosen last. Hidden on phones, where the More page lists the themes. */
export function AdminThemeToggle() {
  const { isDark, toggle } = useAdminTheme();

  return (
    <button
      type="button"
      role="switch"
      aria-checked={isDark}
      aria-label="Dark mode"
      title={isDark ? "Switch to light mode" : "Switch to dark mode"}
      onClick={toggle}
      className="relative hidden h-9 w-[4.25rem] sm:flex shrink-0 items-center justify-between rounded-full border bg-muted px-2.5 text-muted-foreground transition-colors hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <Sun className="h-4 w-4" />
      <Moon className="h-4 w-4" />
      <span
        className={cn(
          "absolute left-1 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-sm transition-transform duration-200 motion-reduce:transition-none",
          isDark && "translate-x-8"
        )}
      >
        {isDark ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
      </span>
    </button>
  );
}
