import { Progress } from "@/components/ui/progress";
import type { DashboardConvocation } from "@/lib/actions/admin-dashboard";

function Figure({ label, value, note }: { label: string; value: number; note?: string }) {
  return (
    <div>
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="text-2xl font-bold tabular-nums">{value.toLocaleString()}</p>
      {note && <p className="text-xs text-muted-foreground">{note}</p>}
    </div>
  );
}

/** Bookings, unpaid bookings and the seats of each session of one ceremony. */
export function CeremonySummary({ data }: { data: DashboardConvocation }) {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-3 gap-4">
        <Figure label="Students booked" value={data.booked} />
        <Figure label="Guest seats" value={data.guest_seats} />
        <Figure label="Not fully paid" value={data.unpaid + data.part_paid} note={`${data.part_paid.toLocaleString()} paid a part`} />
      </div>
      <div className="space-y-3">
        {data.sessions.map(({ session, booked, limit }) => (
          <div key={session} className="space-y-1.5">
            <div className="flex justify-between text-sm">
              <span>Session {session}</span>
              <span className="tabular-nums text-muted-foreground">
                {limit > 0 ? `${booked.toLocaleString()} of ${limit.toLocaleString()} seats${booked >= limit ? " · full" : ""}` : `${booked.toLocaleString()} booked`}
              </span>
            </div>
            {limit > 0 && <Progress value={Math.min(100, (booked / limit) * 100)} className="h-2" aria-label={`Session ${session} seats booked`} />}
          </div>
        ))}
      </div>
    </div>
  );
}
