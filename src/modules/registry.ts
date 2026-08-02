import { lazy } from 'react';
import { ModuleIcon } from '../ui/icons';
import type { ModuleRegistry } from './types';

/**
 * 模块注册表。
 *
 * 对应旧的 `plugin/manifest.json`，但改为直接引用 React 组件。
 * `priority` 沿用原清单的取值，保证侧栏顺序不变。
 *
 * 所有模块都用 lazy() 按需加载 —— 用户一次只会打开一个模块，
 * 把全部模块打进首屏会拖慢启动（这也是旧实现动态拉取模块 HTML 的初衷）。
 * 迁移进行中：这里只列出已经完成 React 化的模块。
 */
export const MODULES: ModuleRegistry = [
    {
        id: 'v3_character',
        titleKey: 'modules.character.title',
        descriptionKey: 'modules.character.description',
        priority: 7,
        icon: ModuleIcon.v3_character,
        component: lazy(() =>
            import('./character/CharacterModule').then(m => ({ default: m.CharacterModule }))
        )
    },
    {
        id: 'v3_weapon',
        titleKey: 'modules.weapon.title',
        descriptionKey: 'modules.weapon.description',
        priority: 8,
        icon: ModuleIcon.v3_weapon,
        component: lazy(() => import('./weapon/WeaponModule').then(m => ({ default: m.WeaponModule })))
    },
    {
        id: 'v3_enemy',
        titleKey: 'modules.enemy.title',
        descriptionKey: 'modules.enemy.description',
        priority: 9,
        icon: ModuleIcon.v3_enemy,
        component: lazy(() => import('./enemy/EnemyModule').then(m => ({ default: m.EnemyModule })))
    },
    {
        id: 'v3_equip',
        titleKey: 'modules.equip.title',
        descriptionKey: 'modules.equip.description',
        priority: 10,
        icon: ModuleIcon.v3_equip,
        component: lazy(() => import('./equip/EquipModule').then(m => ({ default: m.EquipModule })))
    },
    {
        id: 'v3_activity',
        titleKey: 'modules.activity.title',
        descriptionKey: 'modules.activity.description',
        priority: 11,
        icon: ModuleIcon.v3_activity,
        component: lazy(() => import('./activity/ActivityModule').then(m => ({ default: m.ActivityModule })))
    },
    {
        id: 'v3_shop',
        titleKey: 'modules.shop.title',
        descriptionKey: 'modules.shop.description',
        priority: 19,
        icon: ModuleIcon.v3_shop,
        component: lazy(() => import('./shop/ShopModule').then(m => ({ default: m.ShopModule })))
    },
    {
        id: 'v3_item',
        titleKey: 'modules.item.title',
        descriptionKey: 'modules.item.description',
        priority: 20,
        icon: ModuleIcon.v3_item,
        component: lazy(() => import('./item/ItemModule').then(m => ({ default: m.ItemModule })))
    },
    {
        id: 'v3_dungeon',
        titleKey: 'modules.dungeon.title',
        descriptionKey: 'modules.dungeon.description',
        priority: 21,
        icon: ModuleIcon.v3_dungeon,
        component: lazy(() => import('./dungeon/DungeonModule').then(m => ({ default: m.DungeonModule })))
    },
    {
        id: 'v3_achievement',
        titleKey: 'modules.achievement.title',
        descriptionKey: 'modules.achievement.description',
        priority: 22,
        icon: ModuleIcon.v3_achievement,
        component: lazy(() =>
            import('./achievement/AchievementModule').then(m => ({ default: m.AchievementModule }))
        )
    },
    {
        id: 'v3_mission',
        titleKey: 'modules.mission.title',
        descriptionKey: 'modules.mission.description',
        priority: 12,
        icon: ModuleIcon.v3_mission,
        hidden: true,
        component: lazy(() => import('./mission/MissionModule').then(m => ({ default: m.MissionModule })))
    },
    {
        id: 'baker',
        titleKey: 'modules.baker.title',
        descriptionKey: 'modules.baker.description',
        priority: 23,
        icon: ModuleIcon.baker,
        component: lazy(() => import('./baker/BakerModule').then(m => ({ default: m.BakerModule })))
    },
    {
        id: 'v3_cc',
        titleKey: 'modules.cc.title',
        descriptionKey: 'modules.cc.description',
        priority: 24,
        icon: ModuleIcon.v3_cc,
        component: lazy(() => import('./cc/CcModule').then(m => ({ default: m.CcModule })))
    },
    {
        id: 'season_tower',
        titleKey: 'modules.season_tower.title',
        descriptionKey: 'modules.season_tower.description',
        priority: 2,
        icon: ModuleIcon.season_tower,
        component: lazy(() => import('./season_tower/SeasonTowerModule').then(m => ({ default: m.SeasonTowerModule })))
    },
    {
        id: 'research',
        titleKey: 'modules.research.title',
        descriptionKey: 'modules.research.description',
        priority: 25,
        icon: ModuleIcon.research,
        component: lazy(() => import('./research/ResearchModule').then(m => ({ default: m.ResearchModule })))
    },
    {
        id: 'about',
        titleKey: 'modules.about.title',
        descriptionKey: 'modules.about.description',
        priority: 100,
        icon: ModuleIcon.about,
        component: lazy(() => import('./about/AboutModule').then(m => ({ default: m.AboutModule })))
    }
];
