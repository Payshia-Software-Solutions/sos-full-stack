import { cn } from "@/lib/utils";
import { statusTone, type StatusTone } from "./status";

const TONES: Record<StatusTone, string> = {
  success: "border-green-600/25 bg-green-50 text-green-800 dark:border-green-400/25 dark:bg-green-400/10 dark:text-green-300",
  warning: "border-amber-600/25 bg-amber-50 text-amber-800 dark:border-amber-400/25 dark:bg-amber-400/10 dark:text-amber-300",
  danger: "border-red-600/25 bg-red-50 text-red-800 dark:border-red-400/25 dark:bg-red-400/10 dark:text-red-300",
  info: "border-blue-600/25 bg-blue-50 text-blue-800 dark:border-blue-400/25 dark:bg-blue-400/10 dark:text-blue-300",
  neutral: "border-border bg-muted text-muted-foreground",
};

/** Shows a record's status. The colour comes from the status text; pass tone only for text that is not in status.ts. */
export function StatusBadge({ status, tone }: { status: string | null | undefined; tone?: StatusTone }) {
  if (!status) return <span className="text-muted-foreground">-</span>;
  return (
    <span className={cn("inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-medium", TONES[tone ?? statusTone(status)])}>
      <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden />
      {status}
    </span>
  );
}
