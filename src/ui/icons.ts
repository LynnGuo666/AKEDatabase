import {
    Bars,
    BookOpen,
    Box,
    Calendar,
    Camera,
    Comment,
    CircleInfo,
    Cube,
    Flask,
    Funnel,
    Gear,
    Ghost,
    House,
    Lock,
    Medal,
    Person,
    Puzzle,
    Shield,
    ShoppingCart,
    Sliders,
    TargetDart,
    TShirt,
    Xmark
} from '@gravity-ui/icons';
import type { ComponentType, SVGProps } from 'react';

/**
 * 全站图标。
 *
 * 统一使用 @gravity-ui/icons（HeroUI 官方文档采用的图标库），不再用 emoji ——
 * emoji 在不同系统上的字形、尺寸和基线都不一致，也无法跟随文字颜色。
 *
 * 所有图标都是 SVG 组件，通过 `className` 控制尺寸与颜色（currentColor）。
 */
export type IconComponent = ComponentType<SVGProps<SVGSVGElement>>;

/** 界面操作图标。 */
export const UiIcon = {
    menu: Bars,
    home: House,
    settings: Gear,
    export: Camera,
    close: Xmark,
    filter: Funnel,
    locked: Lock,
    info: CircleInfo
} satisfies Record<string, IconComponent>;

/**
 * 模块图标。键与模块 id 对应，取代原 manifest 里的 emoji：
 * 👤→Person、🔫→Shield（武器）、👾→Ghost、📦→Box 等。
 */
export const ModuleIcon = {
    v3_character: Person,
    v3_weapon: Shield,
    v3_enemy: Ghost,
    v3_item: Box,
    v3_equip: TShirt,
    v3_shop: ShoppingCart,
    v3_achievement: Medal,
    v3_dungeon: TargetDart,
    v3_activity: Calendar,
    v3_cc: Puzzle,
    season_tower: Cube,
    baker: Comment,
    v3_mission: BookOpen,
    research: Flask,
    about: CircleInfo,
    settings: Sliders
} satisfies Record<string, IconComponent>;
