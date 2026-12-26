const STORAGE_KEY = 'admin_pinned_pages';

/** The pages pinned in the sidebar of this browser, by href, in the order they were pinned. */
export const readPinnedPages = (): string[] => {
    try {
        const pinned = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]');
        return Array.isArray(pinned) ? pinned : [];
    } catch {
        return [];
    }
};

/** Pins a page, or unpins it if it is pinned. Returns the new list. */
export const togglePinnedPage = (href: string): string[] => {
    // Read again, because another tab may have changed the list
    const pinned = readPinnedPages();
    const next = pinned.includes(href) ? pinned.filter((h) => h !== href) : [...pinned, href];
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
        // Storage is full or blocked: the pin lasts until the page is reloaded
    }
    return next;
};
