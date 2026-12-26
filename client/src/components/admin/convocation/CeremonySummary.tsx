import type { ReactNode } from "react";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import type { DashboardConvocation } from "@/lib/actions/admin-dashboard";

const lkr = (amount: number) => `LKR ${Math.round(amount).toLocaleString("en-US")}`;

function Figure({ label, value, note }: { label: string; value?: string; note?: string }) {
  return (
    <div>
      <p className="text-sm text-muted-foreground">{label}</p>
      {value === undefined ? (
        <>
          <div className="flex h-8 items-center"><Skeleton className="h-6 w-24 max-w-full" /></div>
          <div className="flex h-4 items-center"><Skeleton className="h-3 w-32 max-w-full" /></div>
        </>
      ) : (
        <>
          <p className="text-2xl font-bold tabular-nums">{value}</p>
          <p className="min-h-4 text-xs text-muted-foreground">{note}</p>
        </>
      )}
    </div>
  );
}

/** How much of something is used or done. limit 0: no limit is set. */
function Meter({ label, count, limit, full = "full" }: { label: string; count: number; limit: number; full?: string }) {
  const over = limit > 0 ? count - limit : 0;
  return (
    <div className="space-y-1.5">
      <div className="flex justify-between gap-4 text-sm">
        <span>{label}</span>
        <span className="text-right tabular-nums text-muted-foreground">
          {count.toLocaleString()}
          {limit > 0 && ` of ${limit.toLocaleString()}`}
          {over === 0 && limit > 0 && ` · ${full}`}
          {over > 0 && <span className="font-medium text-destructive dark:text-red-400"> · {over.toLocaleString()} over</span>}
        </span>
      </div>
      {limit > 0 && <Progress value={Math.min(100, (count / limit) * 100)} className="h-2" aria-label={label} />}
    </div>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <h3 className="text-sm font-semibold">{title}</h3>
      {children}
    </section>
  );
}

/** Bookings, money, seats, packages and preparation of one ceremony. Without data it shows a placeholder of the same shape. */
export function CeremonySummary({ data }: { data?: DashboardConvocation }) {
  const unpaid = data ? data.unpaid + data.part_paid : 0;
  const seats = data?.sessions.reduce((sum, { limit }) => sum + limit, 0) ?? 0;
  const loadingRows = (rows: number) => Array.from({ length: rows }, (_, i) => (
    <div key={i} className="space-y-1.5">
      <div className="flex h-5 items-center justify-between"><Skeleton className="h-3 w-24" /><Skeleton className="h-3 w-20" /></div>
      <Skeleton className="h-2 w-full" />
    </div>
  ));

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Figure label="Students booked" value={data?.booked.toLocaleString()} note={data && `${data.new_this_week.toLocaleString()} new in 7 days`} />
        <Figure label="Seats left" value={data && (seats > 0 ? Math.max(0, seats - data.booked).toLocaleString() : "No limit")} note={seats > 0 ? `of ${seats.toLocaleString()} student seats` : ""} />
        <Figure label="Received" value={data && lkr(data.received)} note="For all bookings" />
        <Figure label="Still to collect" value={data && lkr(data.due)}
          note={unpaid > 0 ? `${unpaid.toLocaleString()} not fully paid, ${data!.part_paid.toLocaleString()} paid a part` : "Everyone has paid"} />
      </div>
      <div className="grid grid-cols-1 gap-x-8 gap-y-6 md:grid-cols-3">
        <Group title="Seats">
          {data ? (
            <>
              {data.sessions.map(({ session, booked, limit }) => <Meter key={session} label={`Session ${session}`} count={booked} limit={limit} />)}
              {data.sessions.map(({ session, guest_seats }) => (
                <Meter key={session} label={`Extra guest seats, session ${session}`} count={guest_seats} limit={data.guest_seat_limit} />
              ))}
              <Meter label="Refreshments" count={data.refreshments} limit={data.refreshment_limit} />
            </>
          ) : loadingRows(5)}
        </Group>
        <Group title="Preparation">
          {data ? (
            <>
              <Meter label="Ceremony numbers given" count={data.numbered} limit={data.booked} full="done" />
              <Meter label="Certificates issued" count={data.issued} limit={data.booked} full="done" />
              <Meter label="Certificates printed" count={data.printed} limit={data.booked} full="done" />
            </>
          ) : loadingRows(3)}
        </Group>
        <Group title="Packages">
          {data ? (
            data.packages.length > 0 ? (
              <ul className="space-y-1.5 text-sm">
                {data.packages.map(({ name, booked }) => (
                  <li key={name} className="flex justify-between gap-4">
                    <span className="min-w-0">{name}</span>
                    <span className="tabular-nums text-muted-foreground">{booked.toLocaleString()}</span>
                  </li>
                ))}
              </ul>
            ) : <p className="text-sm text-muted-foreground">No bookings yet.</p>
          ) : (
            <div className="space-y-1.5">
              {Array.from({ length: 8 }, (_, i) => (
                <div key={i} className="flex h-5 items-center justify-between"><Skeleton className="h-3 w-44" /><Skeleton className="h-3 w-8" /></div>
              ))}
            </div>
          )}
        </Group>
      </div>
    </div>
  );
}
