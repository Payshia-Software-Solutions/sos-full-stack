import type { ReactNode } from "react";
import { Inbox, type LucideIcon } from "lucide-react";

/** Shown in place of a list or section that has nothing in it. Say what is empty and what to do next. */
export function EmptyState({ title, description, icon: Icon = Inbox, action }: {
  title: string;
  description?: ReactNode;
  icon?: LucideIcon;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-2 px-4 py-12 text-center">
      <Icon className="h-8 w-8 text-muted-foreground" strokeWidth={1.5} aria-hidden />
      <p className="font-medium">{title}</p>
      {description && <p className="max-w-md text-sm text-muted-foreground">{description}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}
