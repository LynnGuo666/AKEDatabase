import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { STORAGE_KEYS, storage } from '../lib/storage';
import { DEFAULT_THEME, ThemeContext, normalizeTheme, type ThemeContextValue, type ThemeName } from './context';

export function ThemeProvider({ children }: { children: ReactNode }) {
    const [theme, setThemeState] = useState<ThemeName>(() =>
        normalizeTheme(storage.get(STORAGE_KEYS.theme, DEFAULT_THEME))
    );

    useEffect(() => {
        const root = document.documentElement;
        // HeroUI 的暗色选择器是 `.dark, [data-theme="dark"]`；同时写 class 是为了
        // 让 Tailwind 的 dark: 变体（默认跟随 .dark）也生效。
        root.dataset.theme = theme;
        root.classList.toggle('dark', theme === 'dark');
    }, [theme]);

    const setTheme = useCallback((next: ThemeName) => {
        const normalized = normalizeTheme(next);
        storage.set(STORAGE_KEYS.theme, normalized);
        setThemeState(normalized);
    }, []);

    const value = useMemo<ThemeContextValue>(() => ({ theme, setTheme }), [theme, setTheme]);

    return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}
