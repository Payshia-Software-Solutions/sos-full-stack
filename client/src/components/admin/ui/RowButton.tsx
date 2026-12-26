import Link from "next/link";
import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** An icon button at the end of a table row. Give href to go to a page, or onClick to do something. */
export function RowButton({ label, icon: Icon, href, onClick, disabled, destructive = false }: {
  /** Names the action and the record, such as "Delete Batch 12". Shown as the tooltip. */
  label: string;
  icon: LucideIcon;
  href?: string;
  onClick?: () => void;
  disabled?: boolean;
  destructive?: boolean;
}) {
  const className = cn("h-7 w-7 max-md:h-9 max-md:w-9", destructive && "text-destructive hover:text-destructive dark:text-red-400");
  const icon = <Icon className="h-4 w-4" aria-hidden />;
  return href ? (
    <Button variant="ghost" size="icon" className={className} asChild>
      <Link href={href} aria-label={label} title={label}>{icon}</Link>
    </Button>
  ) : (
    <Button type="button" variant="ghost" size="icon" className={className} onClick={onClick} disabled={disabled} aria-label={label} title={label}>
      {icon}
    </Button>
  );
}

/** Keeps the buttons of one row in a line at the right. */
export function RowButtons({ children }: { children: ReactNode }) {
  return <div className="flex items-center justify-end gap-1">{children}</div>;
}
