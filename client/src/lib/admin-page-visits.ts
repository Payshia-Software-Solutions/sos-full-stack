const STORAGE_KEY = 'admin_task_clicks';

/** How often each admin page was opened in this browser, by page href. */
export const readPageVisits = (): Record<string, number> => {
    try {
        const visits = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}');
        return visits && typeof visits === 'object' ? visits : {};
    } catch {
        return {};
    }
};

export const recordPageVisit = (href: string) => {
    const visits = readPageVisits();
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...visits, [href]: (visits[href] ?? 0) + 1 }));
    } catch {
        // Storage is full or blocked: "Frequently used" just stays as it is
    }
};

export const clearPageVisits = () => localStorage.removeItem(STORAGE_KEY);
