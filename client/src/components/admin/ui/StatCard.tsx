import type { ReactNode } from "react";
import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

/** One number with a label. Give it an href, or an onClick on a page that has the list, to show what the number counts. */
export function StatCard({ label, value, note, icon: Icon, href, onClick, loading = false }: {
  label: string;
  value: ReactNode;
  note?: ReactNode;
  icon?: LucideIcon;
  href?: string;
  onClick?: () => void;
  loading?: boolean;
}) {
  const card = (
    <Card className={cn("h-full p-4", (href || onClick) && "transition-colors group-hover:border-primary")}>
      <div className="flex items-start justify-between gap-2">
        <p className="text-sm font-medium">{label}</p>
        {Icon && <Icon className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden />}
      </div>
      {loading ? <Skeleton className="mt-2 h-9 w-20" /> : <p className="mt-1 text-3xl font-bold tabular-nums">{value}</p>}
      {note && !loading && <p className="text-xs text-muted-foreground">{note}</p>}
    </Card>
  );

  const focus = "group block rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
  if (onClick) return <button type="button" onClick={onClick} className={`${focus} w-full text-left`}>{card}</button>;
  if (!href) return card;
  return (
    <Link href={href} className={focus}>
      {card}
    </Link>
  );
}
