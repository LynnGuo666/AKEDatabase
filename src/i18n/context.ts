import { createContext, useContext } from 'react';
import type { LanguageCode, LanguageInfo, TranslationParams } from './languages';

export interface I18nContextValue {
    language: LanguageCode;
    info: LanguageInfo;
    /** 语言包是否已加载完成；加载中时 t() 会退回 fallback 或键名。 */
    isLoaded: boolean;
    /**
     * 取翻译文本。`key` 是点分路径（如 `settings.themes.dark`）；`params` 用于
     * 填充 `{name}` 占位符；缺失时依次退回 `fallback`、键名本身。
     */
    t: (key: string, params?: TranslationParams, fallback?: string) => string;
    /** 返回一个绑定了前缀的 t()，供模块局部使用。 */
    scope: (prefix: string) => (key: string, params?: TranslationParams, fallback?: string) => string;
    setLanguage: (next: LanguageCode) => void;
}

export const I18nContext = createContext<I18nContextValue | null>(null);

export function useI18n(): I18nContextValue {
    const context = useContext(I18nContext);
    if (!context) throw new Error('useI18n 必须在 <I18nProvider> 内使用');
    return context;
}

/** 只需要翻译函数时的便捷 hook。 */
export function useT() {
    return useI18n().t;
}

/** 绑定前缀的翻译函数，等价于旧代码里的 `akeI18n.scope('modules.character')`。 */
export function useScopedT(prefix: string) {
    const { scope } = useI18n();
    return scope(prefix);
}
