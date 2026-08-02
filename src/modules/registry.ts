import type { ModuleRegistry } from './types';
import { CharacterModule } from './character/CharacterModule';

/**
 * 模块注册表。
 *
 * 对应旧的 `plugin/manifest.json`，但改为直接引用 React 组件。
 * 迁移进行中：这里只列出已经完成 React 化的模块，其余模块随迁移逐个加入。
 */
export const MODULES: ModuleRegistry = [
    {
        id: 'v3_character',
        titleKey: 'modules.character.title',
        descriptionKey: 'modules.character.description',
        priority: 1,
        icon: '👥',
        component: CharacterModule
    }
];
