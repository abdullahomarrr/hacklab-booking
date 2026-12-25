import { Theme } from '../api/types';

const STORAGE_KEY = 'hacklab-theme';
const prefersDark = window.matchMedia('(prefers-color-scheme: dark)');
let current: Theme = 'system';

const paint = () => {
    const isDark = current === 'dark' || (current === 'system' && prefersDark.matches);
    document.documentElement.dataset.theme = isDark ? 'dark' : 'light';
};
prefersDark.addEventListener('change', paint);

export const applyTheme = (theme: Theme) => {
    current = theme;
    localStorage.setItem(STORAGE_KEY, theme);
    paint();
};

/** Uses the last known theme right away, so the page does not flash white before the profile loads. */
export const applySavedTheme = () => applyTheme((localStorage.getItem(STORAGE_KEY) as Theme | null) ?? 'system');
