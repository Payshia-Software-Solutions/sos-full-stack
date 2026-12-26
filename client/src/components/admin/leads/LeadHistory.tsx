import { History } from "lucide-react";
import { EmptyState } from "@/components/admin/ui";
import { Card } from "@/components/ui/card";
import type { LeadLog } from "@/lib/actions/leads";

/** Everything that was done on a lead, newest first. */
export function LeadHistory({ logs = [] }: { logs?: LeadLog[] }) {
  return (
    <Card className="p-4 md:p-6">
      <h2 className="font-semibold">Activity history</h2>
      {logs.length === 0 ? (
        <EmptyState icon={History} title="No activity yet" description="Calls, messages and stage changes show here." />
      ) : (
        <ol className="mt-4 max-h-[32rem] space-y-5 overflow-y-auto pl-1 pr-2">
          {logs.map((log) => (
            <li key={log.id} className="relative border-l pl-5 text-sm">
              <span className="absolute -left-1 top-1.5 h-2 w-2 rounded-full bg-primary" aria-hidden />
              <p className="font-medium">{log.action}</p>
              <p className="text-xs text-muted-foreground">{log.staff_name}, {new Date(log.created_at).toLocaleString()}</p>
              {log.notes && <p className="mt-1.5 whitespace-pre-wrap break-words">{log.notes}</p>}
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}
