import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { STORAGE_KEYS, storage } from '../lib/storage';
import {
    DEFAULT_SETTINGS,
    SKILL_LEVEL_COUNT,
    SettingsContext,
    type AppSettings,
    type LevelSettings,
    type SettingsContextValue
} from './context';

/** 校验并补全从 localStorage 读到的等级设置，长度不对时回落到默认值。 */
function normalizeLevelSettings(value: unknown): LevelSettings {
    const fallback = DEFAULT_SETTINGS.levelSettings;
    if (!value || typeof value !== 'object') return { ...fallback, skillLevels: [...fallback.skillLevels] };

    const raw = value as Partial<LevelSettings>;
    const skillLevels = Array.isArray(raw.skillLevels) && raw.skillLevels.length === SKILL_LEVEL_COUNT
        ? raw.skillLevels.map(Boolean)
        : [...fallback.skillLevels];

    return {
        enabled: typeof raw.enabled === 'boolean' ? raw.enabled : fallback.enabled,
        characterLevels: typeof raw.characterLevels === 'string' ? raw.characterLevels : fallback.characterLevels,
        weaponLevels: typeof raw.weaponLevels === 'string' ? raw.weaponLevels : fallback.weaponLevels,
        enemyLevels: typeof raw.enemyLevels === 'string' ? raw.enemyLevels : fallback.enemyLevels,
        skillLevels
    };
}

function readSettings(): AppSettings {
    const tokens = storage.getJson<unknown>(STORAGE_KEYS.unlockedTokens, []);
    return {
        showHidden: storage.getBoolean(STORAGE_KEYS.showHidden, DEFAULT_SETTINGS.showHidden),
        showExportButton: storage.getBoolean(STORAGE_KEYS.showExportButton, DEFAULT_SETTINGS.showExportButton),
        showVersionChanges: storage.getBoolean(STORAGE_KEYS.showVersionChanges, DEFAULT_SETTINGS.showVersionChanges),
        keepUrlSync: storage.getBoolean(STORAGE_KEYS.keepUrlSync, DEFAULT_SETTINGS.keepUrlSync),
        levelSettings: normalizeLevelSettings(storage.getJson(STORAGE_KEYS.levelSettings, null)),
        unlockedTokens: Array.isArray(tokens) ? tokens.filter((item): item is string => typeof item === 'string') : []
    };
}

export function SettingsProvider({ children }: { children: ReactNode }) {
    const [settings, setSettings] = useState<AppSettings>(readSettings);

    // 集中持久化：任一设置变化都写回 localStorage，避免每个入口各写一遍
    useEffect(() => {
        storage.setBoolean(STORAGE_KEYS.showHidden, settings.showHidden);
        storage.setBoolean(STORAGE_KEYS.showExportButton, settings.showExportButton);
        storage.setBoolean(STORAGE_KEYS.showVersionChanges, settings.showVersionChanges);
        storage.setBoolean(STORAGE_KEYS.keepUrlSync, settings.keepUrlSync);
        storage.setJson(STORAGE_KEYS.levelSettings, settings.levelSettings);
        storage.setJson(STORAGE_KEYS.unlockedTokens, settings.unlockedTokens);
    }, [settings]);

    const update = useCallback((patch: Partial<AppSettings>) => {
        setSettings(current => ({ ...current, ...patch }));
    }, []);

    const updateLevels = useCallback((patch: Partial<LevelSettings>) => {
        setSettings(current => ({
            ...current,
            levelSettings: { ...current.levelSettings, ...patch }
        }));
    }, []);

    const submitToken = useCallback((token: string): boolean => {
        const normalized = token.trim();
        if (!normalized) return false;
        let added = false;
        setSettings(current => {
            if (current.unlockedTokens.includes(normalized)) return current;
            added = true;
            return { ...current, unlockedTokens: [...current.unlockedTokens, normalized] };
        });
        return added;
    }, []);

    const clearTokens = useCallback(() => {
        setSettings(current => ({ ...current, unlockedTokens: [] }));
    }, []);

    const reset = useCallback(() => {
        // 令牌属于用户已获得的权限，不随“恢复默认”一起清空
        setSettings(current => ({
            ...DEFAULT_SETTINGS,
            levelSettings: {
                ...DEFAULT_SETTINGS.levelSettings,
                skillLevels: [...DEFAULT_SETTINGS.levelSettings.skillLevels]
            },
            unlockedTokens: current.unlockedTokens
        }));
    }, []);

    const value = useMemo<SettingsContextValue>(
        () => ({ settings, update, updateLevels, submitToken, clearTokens, reset }),
        [settings, update, updateLevels, submitToken, clearTokens, reset]
    );

    return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}
