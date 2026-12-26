/** Remembers how long a slow request took, so that the next one can show how far it is. */

const running = new Map<string, number>();
const storageKey = (key: string) => `load-time:${key}`;

/** Runs the request and saves its time when it succeeds. */
export const timeLoad = async <T>(key: string, load: () => Promise<T>): Promise<T> => {
  const startedAt = Date.now();
  running.set(key, startedAt);
  try {
    const result = await load();
    try {
      localStorage.setItem(storageKey(key), String((Date.now() - startedAt) / 1000));
    } catch {
      // Storage is full or blocked: the next load uses the default time
    }
    return result;
  } finally {
    if (running.get(key) === startedAt) running.delete(key);
  }
};

/** When the running request started. Now, if none is running. */
export const loadStartedAt = (key: string): number => running.get(key) ?? Date.now();

/** Seconds that the last request took, or the given time before the first one. */
export const expectedSeconds = (key: string, first = 30): number => {
  try {
    return Number(localStorage.getItem(storageKey(key))) || first;
  } catch {
    return first;
  }
};

/**
 * Percent to show. Moves evenly to 90 in the expected time. After that it slows down and never
 * reaches 100, because only the answer itself shows that the work is done.
 */
export const loadPercent = (elapsed: number, expected: number): number => {
  const share = Math.max(0, elapsed) / Math.max(1, expected);
  return share <= 1 ? share * 90 : 99 - 9 * Math.exp(1 - share);
};

export const timeLeftText = (elapsed: number, expected: number): string => {
  const left = Math.ceil(expected - elapsed);
  if (left > 0) return `About ${left} ${left === 1 ? "second" : "seconds"} left`;
  return elapsed < expected * 1.5 ? "Almost done" : "Still working. This takes longer than the last time.";
};
