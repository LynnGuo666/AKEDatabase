/**
 * 界面语言定义。
 *
 * `directory` 对应 `public/<DIR>/i18n.json` 的目录名，`table` 是游戏 TableCfg
 * 内的语言列名（两者并不总是一致，例如 CH → CN），`htmlLang` 写入 <html lang>。
 * 这三组值必须与游戏数据保持一致，不要按 BCP 47 习惯改写。
 */
export const LANGUAGES = {
    CH: { directory: 'CH', table: 'CN', htmlLang: 'zh-CN', label: '简体中文' },
    TC: { directory: 'TC', table: 'TC', htmlLang: 'zh-Hant', label: '繁體中文' },
    EN: { directory: 'EN', table: 'EN', htmlLang: 'en', label: 'English' },
    JP: { directory: 'JP', table: 'JP', htmlLang: 'ja', label: '日本語' },
    KR: { directory: 'KR', table: 'KR', htmlLang: 'ko', label: '한국어' },
    RU: { directory: 'RU', table: 'RU', htmlLang: 'ru', label: 'Русский' },
    MX: { directory: 'MX', table: 'MX', htmlLang: 'es-MX', label: 'Español (Latinoamérica)' },
    BR: { directory: 'BR', table: 'BR', htmlLang: 'pt-BR', label: 'Português (Brasil)' },
    DE: { directory: 'DE', table: 'DE', htmlLang: 'de', label: 'Deutsch' },
    FR: { directory: 'FR', table: 'FR', htmlLang: 'fr', label: 'Français' },
    VN: { directory: 'VN', table: 'VN', htmlLang: 'vi', label: 'Tiếng Việt' },
    TH: { directory: 'TH', table: 'TH', htmlLang: 'th', label: 'ไทย' },
    ID: { directory: 'ID', table: 'ID', htmlLang: 'id', label: 'Bahasa Indonesia' },
    IT: { directory: 'IT', table: 'IT', htmlLang: 'it', label: 'Italiano' }
} as const;

export type LanguageCode = keyof typeof LANGUAGES;
export type LanguageInfo = (typeof LANGUAGES)[LanguageCode];

export const DEFAULT_LANGUAGE: LanguageCode = 'CH';

export const LANGUAGE_CODES = Object.keys(LANGUAGES) as LanguageCode[];

export function isLanguageCode(value: unknown): value is LanguageCode {
    return typeof value === 'string' && value.toUpperCase() in LANGUAGES;
}

export function normalizeLanguage(value: unknown): LanguageCode {
    const upper = String(value ?? '').toUpperCase();
    return isLanguageCode(upper) ? (upper as LanguageCode) : DEFAULT_LANGUAGE;
}

/** 语言包为任意深度的嵌套对象，叶子是字符串。 */
export type MessageTree = { [key: string]: string | MessageTree };

export interface TranslationParams {
    [key: string]: string | number;
}

/** `public/<DIR>/i18n.json` 的文件结构。 */
export interface LanguageBundle {
    language?: string;
    tableLanguage?: string;
    messages?: MessageTree;
}
