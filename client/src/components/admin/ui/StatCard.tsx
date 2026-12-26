import type { ReactNode } from "react";
import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

/** One number with a label. Give it an href when a page shows what the number counts. */
export function StatCard({ label, value, note, icon: Icon, href, loading = false }: {
  label: string;
  value: ReactNode;
  note?: ReactNode;
  icon?: LucideIcon;
  href?: string;
  loading?: boolean;
}) {
  const card = (
    <Card className={cn("h-full p-4", href && "transition-colors group-hover:border-primary")}>
      <div className="flex items-start justify-between gap-2">
        <p className="text-sm font-medium">{label}</p>
        {Icon && <Icon className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden />}
      </div>
      {loading ? <Skeleton className="mt-2 h-9 w-20" /> : <p className="mt-1 text-3xl font-bold tabular-nums">{value}</p>}
      {note && !loading && <p className="text-xs text-muted-foreground">{note}</p>}
    </Card>
  );

  if (!href) return card;
  return (
    <Link href={href} className="group block rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
      {card}
    </Link>
  );
}
