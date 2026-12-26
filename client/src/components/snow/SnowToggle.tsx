"use client";

import { Snowflake } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useSnow } from "@/hooks/use-snow";
import { cn } from "@/lib/utils";

/** Turns the snow on and off for this browser. Not there when it does not snow on this side. */
export function SnowToggle({ className }: { className?: string }) {
  const { available, on, toggle } = useSnow();
  if (!available) return null;
  return (
    <Button type="button" variant="ghost" size="icon" onClick={toggle} aria-pressed={on} aria-label="Snow" title={on ? "Turn the snow off" : "Turn the snow on"}
      className={cn("h-9 w-9 shrink-0", on ? "text-primary" : "text-muted-foreground", className)}>
      <Snowflake className="h-4 w-4" />
    </Button>
  );
}
