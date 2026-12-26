import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ADMIN_THEMES, parseDarkTheme } from './admin-theme';

const css = readFileSync('src/app/globals.css', 'utf8');

const variables = (selector: string): Record<string, string> => {
    const start = css.indexOf(`${selector} {`);
    if (start < 0) throw new Error(`${selector} is not in globals.css`);
    const block = css.slice(start, css.indexOf('}', start));
    return Object.fromEntries([...block.matchAll(/--([\w-]+):\s*([\d.]+ [\d.]+% [\d.]+%)/g)].map((m) => [m[1], m[2]]));
};

const luminance = (hsl: string) => {
    const [h, s, l] = hsl.split(' ').map(parseFloat);
    const a = (s / 100) * Math.min(l / 100, 1 - l / 100);
    const channel = (n: number) => {
        const k = (n + h / 30) % 12;
        const c = l / 100 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
        return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * channel(0) + 0.7152 * channel(8) + 0.0722 * channel(4);
};

const contrast = (a: string, b: string) => {
    const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y);
    return (high + 0.05) / (low + 0.05);
};

describe('admin themes', () => {
    it('falls back to dark for a missing or unknown choice', () => {
        expect(parseDarkTheme('dimmed')).toBe('dimmed');
        expect(parseDarkTheme('orange')).toBe('orange');
        expect(['light', 'pink', '', null].map(parseDarkTheme)).toEqual(['dark', 'dark', 'dark', 'dark']);
    });

    it.each(ADMIN_THEMES.map((theme) => theme.id).filter((id) => id !== 'light' && id !== 'dark'))('%s text is readable', (id) => {
        const colours = { ...variables('.admin-theme.dark'), ...variables(`.admin-theme.dark[data-dark-theme="${id}"]`) };
        for (const [text, background] of [
            ['foreground', 'background'], ['foreground', 'card'], ['muted-foreground', 'background'], ['muted-foreground', 'card'],
            ['muted-foreground', 'muted'], ['primary', 'card'], ['primary-foreground', 'primary'], ['accent-foreground', 'accent'],
            ['secondary-foreground', 'secondary'], ['sidebar-foreground', 'sidebar-background'], ['sidebar-accent-foreground', 'sidebar-accent'],
        ]) {
            expect(contrast(colours[text], colours[background]), `${text} on ${background}`).toBeGreaterThanOrEqual(4.5);
        }
    });
});
