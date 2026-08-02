/**
 * localStorage 访问封装。
 *
 * 隐私模式、禁用存储或配额耗尽时 localStorage 的读写都会抛异常，站点必须在
 * 这些环境下继续可用（只是不保留偏好），所以每次访问都要兜住异常。
 */

export const storage = {
    get(key: string, fallback: string | null = null): string | null {
        try {
            return localStorage.getItem(key) ?? fallback;
        } catch {
            return fallback;
        }
    },

    set(key: string, value: string): boolean {
        try {
            localStorage.setItem(key, value);
            return true;
        } catch {
            return false;
        }
    },

    remove(key: string): boolean {
        try {
            localStorage.removeItem(key);
            return true;
        } catch {
            return false;
        }
    },

    getBoolean(key: string, fallback: boolean): boolean {
        const raw = storage.get(key);
        if (raw === null) return fallback;
        return raw === 'true';
    },

    setBoolean(key: string, value: boolean): boolean {
        return storage.set(key, String(value));
    },

    getJson<T>(key: string, fallback: T): T {
        const raw = storage.get(key);
        if (raw === null) return fallback;
        try {
            const parsed = JSON.parse(raw) as unknown;
            return parsed === null || parsed === undefined ? fallback : (parsed as T);
        } catch {
            return fallback;
        }
    },

    setJson(key: string, value: unknown): boolean {
        try {
            return storage.set(key, JSON.stringify(value));
        } catch {
            return false;
        }
    }
};

/** localStorage 键名集中管理，避免各处硬编码字符串写错。 */
export const STORAGE_KEYS = {
    language: 'akedata-language',
    theme: 'akedata-theme',
    showHidden: 'akedata-showHidden',
    showExportButton: 'akedata-showExportButton',
    showVersionChanges: 'akedata-showVersionChanges',
    keepUrlSync: 'akedata-keepUrlSync',
    levelSettings: 'akedata-levelSettings',
    unlockedTokens: 'akedata-unlockedTokens',
    tipVersion: 'akedata-tipversion',
    dataBaseUrl: 'akedata-dataBaseUrl',
    dataVersion: 'akedata-dataVersion'
} as const;
