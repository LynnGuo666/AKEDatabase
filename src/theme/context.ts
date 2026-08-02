import { createContext, useContext } from 'react';

/** HeroUI v3 默认提供 light / dark 两套主题，站点不再自定义配色。 */
export const THEMES = ['light', 'dark'] as const;
export type ThemeName = (typeof THEMES)[number];

export const DEFAULT_THEME: ThemeName = 'light';

export function isThemeName(value: unknown): value is ThemeName {
    return typeof value === 'string' && (THEMES as readonly string[]).includes(value);
}

export function normalizeTheme(value: unknown): ThemeName {
    return isThemeName(value) ? value : DEFAULT_THEME;
}

export interface ThemeContextValue {
    theme: ThemeName;
    setTheme: (next: ThemeName) => void;
}

export const ThemeContext = createContext<ThemeContextValue | null>(null);

export function useTheme(): ThemeContextValue {
    const context = useContext(ThemeContext);
    if (!context) throw new Error('useTheme 必须在 <ThemeProvider> 内使用');
    return context;
}
