"use client";

import { useEffect, useState } from "react";
import { Progress } from "@/components/ui/progress";
import { expectedSeconds, loadPercent, loadStartedAt, timeLeftText } from "@/lib/load-time";

/**
 * Progress of one slow request, estimated from the time that it took before. The request must run
 * in timeLoad() with the same key. For a request of a second or two, use a skeleton instead.
 */
export function LoadingProgress({ loadKey, title, description, firstSeconds }: {
  loadKey: string;
  title: string;
  description?: string;
  /** Time to expect before the first load. Default 30. */
  firstSeconds?: number;
}) {
  const [times] = useState(() => ({ startedAt: loadStartedAt(loadKey), expected: expectedSeconds(loadKey, firstSeconds) }));
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(timer);
  }, []);

  const elapsed = (now - times.startedAt) / 1000;
  const percent = Math.floor(loadPercent(elapsed, times.expected));

  return (
    <div className="space-y-2">
      <div className="flex justify-between gap-4 text-sm">
        <span className="font-medium" role="status">{title}</span>
        <span className="tabular-nums text-muted-foreground">{percent}%</span>
      </div>
      <Progress value={percent} className="h-2" aria-label={title} />
      <div className="flex flex-wrap justify-between gap-x-4 text-xs text-muted-foreground">
        <span>{description}</span>
        <span className="tabular-nums">{timeLeftText(elapsed, times.expected)}</span>
      </div>
    </div>
  );
}
