"use client";

import { useCallback, useRef, useState, type UIEvent } from "react";

/** Small moves of a finger do not count. */
const MIN_MOVE = 8;
/** Longer than the slide of the bar, which changes the size of the scroll area and so scrolls it a little. */
const SETTLE_MS = 300;

/** Hides a bar of `height` pixels while the user scrolls down, and shows it again on the way up. */
export function useHideOnScroll(height: number) {
  const [hidden, setHidden] = useState(false);
  const last = useRef({ top: 0, hidden: false, changedAt: 0 });

  const change = useCallback((next: boolean) => {
    if (last.current.hidden === next) return;
    last.current.hidden = next;
    last.current.changedAt = performance.now();
    setHidden(next);
  }, []);

  const onScroll = useCallback(({ currentTarget: area }: UIEvent<HTMLElement>) => {
    const room = area.scrollHeight - area.clientHeight;
    // An iPhone scrolls past both ends and springs back
    const top = Math.min(Math.max(area.scrollTop, 0), room);
    const moved = top - last.current.top;

    if (top <= MIN_MOVE) {
      last.current.top = top;
      return change(false);
    }
    if (performance.now() - last.current.changedAt < SETTLE_MS) {
      last.current.top = top;
      return;
    }
    if (Math.abs(moved) < MIN_MOVE) return;
    last.current.top = top;
    if (moved < 0) change(false);
    // On a short page there would be nothing left to scroll without the bar
    else if (top > height && room > height * 2) change(true);
  }, [change, height]);

  const show = useCallback(() => {
    last.current.top = 0;
    change(false);
  }, [change]);

  return { hidden, onScroll, show };
}
