import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { STORAGE_KEYS, storage } from '../lib/storage';
import { stripEmoji } from '../lib/text';
import { I18nContext, type I18nContextValue } from './context';
import {
    DEFAULT_LANGUAGE,
    LANGUAGES,
    normalizeLanguage,
    type LanguageBundle,
    type LanguageCode,
    type MessageTree,
    type TranslationParams
} from './languages';

/** 沿点分路径取值，任一层缺失即返回 undefined。 */
function readPath(source: MessageTree, path: string): string | undefined {
    const value = path.split('.').reduce<string | MessageTree | undefined>((current, key) => {
        if (current === undefined || typeof current === 'string') return undefined;
        return current[key];
    }, source);
    return typeof value === 'string' ? value : undefined;
}

/** 填充 `{name}` 占位符；缺少对应参数时原样保留，便于发现漏传。 */
function format(template: string, params?: TranslationParams): string {
    if (!params) return template;
    return template.replace(/\{(\w+)\}/g, (match, key: string) => {
        const value = params[key];
        return value === undefined ? match : String(value);
    });
}

async function loadBundle(language: LanguageCode): Promise<MessageTree> {
    const { directory } = LANGUAGES[language];
    const response = await fetch(`/public/${directory}/i18n.json`);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const bundle = (await response.json()) as LanguageBundle;
    return bundle.messages ?? {};
}

export function I18nProvider({ children }: { children: ReactNode }) {
    const [language, setLanguageState] = useState<LanguageCode>(() =>
        normalizeLanguage(storage.get(STORAGE_KEYS.language, DEFAULT_LANGUAGE))
    );
    const [messages, setMessages] = useState<MessageTree>({});
    const [isLoaded, setIsLoaded] = useState(false);

    useEffect(() => {
        // 语言切换时旧的请求可能后到，用 cancelled 丢弃过期结果
        let cancelled = false;
        setIsLoaded(false);

        void (async () => {
            try {
                const loaded = await loadBundle(language);
                if (cancelled) return;
                setMessages(loaded);
            } catch (error) {
                if (cancelled) return;
                console.warn(`无法加载 ${language} 界面语言包。`, error);
                // 非默认语言加载失败时退回简体中文，避免整个界面只剩键名
                if (language !== DEFAULT_LANGUAGE) {
                    storage.set(STORAGE_KEYS.language, DEFAULT_LANGUAGE);
                    setLanguageState(DEFAULT_LANGUAGE);
                    return;
                }
                setMessages({});
            } finally {
                if (!cancelled) setIsLoaded(true);
            }
        })();

        return () => {
            cancelled = true;
        };
    }, [language]);

    useEffect(() => {
        document.documentElement.lang = LANGUAGES[language].htmlLang;
    }, [language]);

    const t = useCallback(
        (key: string, params?: TranslationParams, fallback?: string): string => {
            const value = readPath(messages, key);
            // 剥离历史文案里的装饰性 emoji —— 站点视觉统一由矢量图标承担
            if (value === undefined) return stripEmoji(format(fallback ?? key, params));
            return stripEmoji(format(value, params));
        },
        [messages]
    );

    const scope = useCallback(
        (prefix: string) =>
            (key: string, params?: TranslationParams, fallback?: string) =>
                t(`${prefix}.${key}`, params, fallback),
        [t]
    );

    const setLanguage = useCallback((next: LanguageCode) => {
        const normalized = normalizeLanguage(next);
        storage.set(STORAGE_KEYS.language, normalized);
        // 与旧实现不同：不再 location.reload()，React 会随 state 重新渲染
        setLanguageState(normalized);
    }, []);

    const value = useMemo<I18nContextValue>(
        () => ({ language, info: LANGUAGES[language], isLoaded, t, scope, setLanguage }),
        [language, isLoaded, t, scope, setLanguage]
    );

    return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}
