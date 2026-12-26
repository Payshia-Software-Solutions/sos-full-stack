/** Items that come in together follow one another by this much. */
const STEP_MS = 35;
/** A long list must not make anyone wait: after this all the others come in together. */
const LONGEST_MS = 500;
let nextStart = 0;

/** How long the next item waits before it comes in. All items on the page share one queue. */
export const nextTurn = (now: number): number => {
  const start = Math.max(now, nextStart);
  const delay = Math.min(LONGEST_MS, start - now);
  nextStart = now + delay + STEP_MS;
  return Math.round(delay);
};

/** For a new page: nothing waits for the items of the page before. */
export const startTurns = () => { nextStart = 0; };
