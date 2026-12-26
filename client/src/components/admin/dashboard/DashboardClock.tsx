"use client";

import { useEffect, useState } from "react";

const ZONE = { timeZone: "Asia/Colombo" } as const;
const TIME = new Intl.DateTimeFormat("en-US", { ...ZONE, hour: "numeric", minute: "2-digit", second: "2-digit" });
const DATE = new Intl.DateTimeFormat("en-GB", { ...ZONE, weekday: "long", day: "numeric", month: "long", year: "numeric" });
const SHORT_DATE = new Intl.DateTimeFormat("en-GB", { ...ZONE, weekday: "short", day: "numeric", month: "short", year: "numeric" });

/** The date and time in Sri Lanka, whatever the clock zone of the computer. With oneLine, the date is short and beside the time. */
export function DashboardClock({ oneLine = false }: { oneLine?: boolean }) {
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    // Waits for the start of the next second, so that no second is skipped
    const tick = () => {
      setNow(new Date());
      timer = setTimeout(tick, 1000 - (Date.now() % 1000));
    };
    tick();
    return () => clearTimeout(timer);
  }, []);

  if (oneLine) {
    return (
      <time dateTime={now?.toISOString()} title="Sri Lanka time" className="flex items-baseline gap-2 whitespace-nowrap text-sm tabular-nums">
        {now && (
          <>
            <span className="text-muted-foreground">{SHORT_DATE.format(now)}</span>
            <span className="font-semibold">{TIME.format(now)}</span>
          </>
        )}
      </time>
    );
  }

  return (
    <time dateTime={now?.toISOString()} title="Sri Lanka time" className="block min-h-11 sm:text-right">
      {now && (
        <>
          <span className="block text-xl font-semibold leading-6 tabular-nums">{TIME.format(now)}</span>
          <span className="block text-sm text-muted-foreground">{DATE.format(now)}</span>
        </>
      )}
    </time>
  );
}
