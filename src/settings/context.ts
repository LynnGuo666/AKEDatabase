import { createContext, useContext } from 'react';

/**
 * 等级设置。
 *
 * 各模块用这些等级点渲染属性成长表；`skillLevels` 是 12 个技能等级的开关，
 * 长度固定为 12（对应游戏内技能 1-12 级）。
 */
export interface LevelSettings {
    enabled: boolean;
    /** 逗号分隔的等级列表，如 `1,20,40,60,80,90`。 */
    characterLevels: string;
    weaponLevels: string;
    enemyLevels: string;
    skillLevels: boolean[];
}

export interface AppSettings {
    showHidden: boolean;
    showExportButton: boolean;
    /** 显示版本间“修改”差异（测试功能）。 */
    showVersionChanges: boolean;
    keepUrlSync: boolean;
    levelSettings: LevelSettings;
    unlockedTokens: string[];
}

export const SKILL_LEVEL_COUNT = 12;

export const DEFAULT_SETTINGS: AppSettings = Object.freeze({
    showHidden: false,
    showExportButton: true,
    showVersionChanges: false,
    keepUrlSync: true,
    levelSettings: Object.freeze({
        enabled: true,
        characterLevels: '1,20,40,60,80,90',
        weaponLevels: '1,20,40,60,80,90',
        enemyLevels: '1,20,40,60,80,90',
        skillLevels: Object.freeze([
            true,
            false,
            false,
            false,
            false,
            false,
            false,
            false,
            true,
            true,
            true,
            true
        ]) as unknown as boolean[]
    }) as LevelSettings,
    unlockedTokens: Object.freeze([]) as unknown as string[]
});

export interface SettingsContextValue {
    settings: AppSettings;
    /** 部分更新顶层设置项。 */
    update: (patch: Partial<AppSettings>) => void;
    /** 部分更新等级设置。 */
    updateLevels: (patch: Partial<LevelSettings>) => void;
    /** 提交访问令牌；返回是否为新解锁的令牌。 */
    submitToken: (token: string) => boolean;
    clearTokens: () => void;
    reset: () => void;
}

export const SettingsContext = createContext<SettingsContextValue | null>(null);

export function useSettings(): SettingsContextValue {
    const context = useContext(SettingsContext);
    if (!context) throw new Error('useSettings 必须在 <SettingsProvider> 内使用');
    return context;
}

/** 解析逗号分隔的等级串；过滤非法值并去重排序。 */
export function parseLevelList(input: string, maxLevel = 90): number[] {
    const levels = String(input || '')
        .split(',')
        .map(part => Number(part.trim()))
        .filter(level => Number.isInteger(level) && level >= 1 && level <= maxLevel);
    return Array.from(new Set(levels)).sort((a, b) => a - b);
}
