const STORAGE_KEY = "admin_dashboard_queues";

/** The queues that had work the last time the dashboard loaded in this browser, or null on the first visit. */
export const readLastQueues = (): string[] | null => {
  try {
    const keys = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null");
    return Array.isArray(keys) ? keys : null;
  } catch {
    return null;
  }
};

export const saveLastQueues = (keys: string[]) => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(keys));
  } catch {
    // Storage is full or blocked: the page then shows a placeholder for every queue
  }
};
