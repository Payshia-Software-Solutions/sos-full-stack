import { useSyncExternalStore } from 'react';
import { useTheme } from 'next-themes';

/** Colours here only draw the preview in ThemePicker. The real values are in globals.css, under .admin-theme. */
export const ADMIN_THEMES = [
    { id: 'light', name: 'Light', description: 'White cards, deep teal', preview: { background: '#F8FAFC', card: '#FFFFFF', border: '#E2E8F0', text: '#0F172A', primary: '#0F766E' } },
    { id: 'dark', name: 'Dark', description: 'Near black, bright teal', preview: { background: '#0E1316', card: '#171D21', border: '#2C353A', text: '#E7ECEF', primary: '#2DD4BF' } },
    { id: 'dimmed', name: 'Dimmed', description: 'Soft grey, easier on the eyes', preview: { background: '#22272E', card: '#2D333B', border: '#444C56', text: '#CDD5DE', primary: '#57C2B5' } },
    { id: 'orange', name: 'Orange and black', description: 'Black with orange buttons', preview: { background: '#080808', card: '#141414', border: '#303030', text: '#F2F2F2', primary: '#F97316' } },
] as const;

export type AdminThemeId = (typeof ADMIN_THEMES)[number]['id'];
export type AdminDarkTheme = Exclude<AdminThemeId, 'light'>;

const STORAGE_KEY = 'admin_dark_theme';
const listeners = new Set<() => void>();
let current: AdminDarkTheme | undefined;

export const parseDarkTheme = (value: string | null): AdminDarkTheme =>
    ADMIN_THEMES.find((theme) => theme.id === value && theme.id !== 'light')?.id as AdminDarkTheme | undefined ?? 'dark';

const readDarkTheme = (): AdminDarkTheme => {
    if (current) return current;
    try {
        current = parseDarkTheme(localStorage.getItem(STORAGE_KEY));
    } catch {
        current = 'dark';
    }
    return current;
};

const saveDarkTheme = (theme: AdminDarkTheme) => {
    current = theme;
    try {
        localStorage.setItem(STORAGE_KEY, theme);
    } catch {
        // Storage is full or blocked: the choice lasts until the page is reloaded
    }
    listeners.forEach((listener) => listener());
};

const subscribe = (listener: () => void) => {
    const onStorage = (event: StorageEvent) => {
        if (event.key !== STORAGE_KEY) return;
        current = undefined;
        listener();
    };
    listeners.add(listener);
    window.addEventListener('storage', onStorage);
    return () => {
        listeners.delete(listener);
        window.removeEventListener('storage', onStorage);
    };
};

/**
 * The admin theme of this browser. next-themes keeps light or dark for the whole app; which dark theme
 * is kept apart, so the student side only ever sees light or dark.
 */
export function useAdminTheme() {
    const { resolvedTheme, setTheme } = useTheme();
    const darkTheme = useSyncExternalStore(subscribe, readDarkTheme, () => 'dark' as const);
    const isDark = resolvedTheme === 'dark';

    return {
        theme: (isDark ? darkTheme : 'light') as AdminThemeId,
        darkTheme,
        isDark,
        choose: (theme: AdminThemeId) => {
            if (theme !== 'light') saveDarkTheme(theme);
            setTheme(theme === 'light' ? 'light' : 'dark');
        },
        /** Between light and the dark theme chosen last. */
        toggle: () => setTheme(isDark ? 'light' : 'dark'),
    };
}
