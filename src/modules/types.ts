import type { ComponentType } from 'react';
import type { IconComponent } from '../ui/icons';

/**
 * 模块定义。
 *
 * 与旧的 `plugin/manifest.json` 相比，去掉了 `contentFile`（不再动态加载 HTML
 * 片段），改为直接关联 React 组件；其余字段语义保持一致，方便对照迁移进度。
 */
export interface ModuleDefinition {
    id: string;
    /** i18n 键，如 `modules.character.title`。 */
    titleKey: string;
    descriptionKey: string;
    /** 侧栏排序，数值小的在前。 */
    priority: number;
    /** 图标组件（来自 @gravity-ui/icons），不再使用 emoji。 */
    icon: IconComponent;
    /** 隐藏模块只在开启“显示隐藏模块”后可见。 */
    hidden?: boolean;
    /** 停用模块一律不可访问，深链接进入时显示 404。 */
    disabled?: boolean;
    /** 需要访问令牌解锁。 */
    token?: string;
    component: ComponentType;
}

export type ModuleRegistry = readonly ModuleDefinition[];

export function sortModules(modules: ModuleRegistry): ModuleDefinition[] {
    return [...modules].sort((a, b) => a.priority - b.priority);
}

/** 按“显示隐藏模块”和令牌过滤出侧栏可见的模块。设置页单独入口，不进列表。 */
export function filterVisibleModules(
    modules: ModuleRegistry,
    options: { showHidden: boolean; unlockedTokens: readonly string[] }
): ModuleDefinition[] {
    return sortModules(modules).filter(module => {
        if (module.disabled) return false;
        if (module.hidden && !options.showHidden) return false;
        if (module.token && !options.unlockedTokens.includes(module.token)) return false;
        return true;
    });
}
