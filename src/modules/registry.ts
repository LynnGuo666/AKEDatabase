import type { ModuleRegistry } from './types';
import { CharacterModule } from './character/CharacterModule';
import { EnemyModule } from './enemy/EnemyModule';
import { WeaponModule } from './weapon/WeaponModule';

/**
 * 模块注册表。
 *
 * 对应旧的 `plugin/manifest.json`，但改为直接引用 React 组件。
 * `priority` 沿用原清单的取值，保证侧栏顺序不变。
 * 迁移进行中：这里只列出已经完成 React 化的模块。
 */
export const MODULES: ModuleRegistry = [
    {
        id: 'v3_character',
        titleKey: 'modules.character.title',
        descriptionKey: 'modules.character.description',
        priority: 7,
        icon: '👤',
        component: CharacterModule
    },
    {
        id: 'v3_weapon',
        titleKey: 'modules.weapon.title',
        descriptionKey: 'modules.weapon.description',
        priority: 8,
        icon: '🔫',
        component: WeaponModule
    },
    {
        id: 'v3_enemy',
        titleKey: 'modules.enemy.title',
        descriptionKey: 'modules.enemy.description',
        priority: 9,
        icon: '👾',
        component: EnemyModule
    }
];
