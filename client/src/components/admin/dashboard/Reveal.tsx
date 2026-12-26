"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { cn } from "@/lib/utils";

const STEP_MS = 35;
/** When the next item may start, so items that come into view together follow one another. */
let nextStart = 0;
const waiting = new Map<Element, (delay: number) => void>();
let observer: IntersectionObserver | undefined;

/** One observer for every item: separate ones report in no fixed order. */
const getObserver = () => (observer ??= new IntersectionObserver((entries) => {
  const now = performance.now();
  entries
    .filter((entry) => entry.isIntersecting)
    .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top || a.boundingClientRect.left - b.boundingClientRect.left)
    .forEach(({ target }) => {
      const start = Math.max(now, nextStart);
      nextStart = start + STEP_MS;
      waiting.get(target)?.(Math.round(start - now));
      waiting.delete(target);
      observer?.unobserve(target);
    });
}));

/**
 * Fades its child in the first time it scrolls into view, one item after the other.
 * Shown at once when the user asked for reduced motion. The chart bars in globals.css
 * wait for data-revealed and --reveal-delay.
 */
export function Reveal({ children, className }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [delay, setDelay] = useState<number | null>(null);

  useEffect(() => {
    const item = ref.current!;
    waiting.set(item, setDelay);
    getObserver().observe(item);
    return () => {
      waiting.delete(item);
      getObserver().unobserve(item);
    };
  }, []);

  return (
    <div
      ref={ref}
      data-revealed={delay !== null}
      style={{ transitionDelay: `${delay ?? 0}ms`, "--reveal-delay": `${delay ?? 0}ms` } as CSSProperties}
      className={cn(
        "grid grid-cols-1 duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:transition-[opacity,transform] print:transform-none print:opacity-100",
        delay === null && "motion-safe:translate-y-3 motion-safe:opacity-0 motion-safe:will-change-[opacity,transform]",
        className
      )}
    >
      {children}
    </div>
  );
}
