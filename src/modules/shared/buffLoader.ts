import { useDataClient } from '../../data/context';
import type { GameMaps } from '../../data/useGameMaps';
import { FORMULA_TO_MODTYPE, type AttrModifier } from './stats';

/**
 * Buff 数据加载器（从 enemy 模块提取，dungeon/season_tower/v3_cc 共用）。
 *
 * Buff 数据在 Json 域（`/public/Json/BuffData/${id}.json`），非 TableCfg，
 * 按模块级单例缓存避免重复请求。
 */

export interface BuffData {
    attributeModifier?: {
        attributeModifiers?: {
            attributeType?: string;
            formulaItem?: string;
            param?: Record<string, unknown>;
        }[];
    };
    blackboard?: { key?: string; valueFloat?: number; valueDouble?: number; value?: number }[];
}

/** Buff JSON 进程级缓存，跨组件实例共享。 */
const buffCache = new Map<string, Promise<BuffData | null>>();

/** 加载单个 buff JSON，带单例缓存。失败返回 null。 */
export function loadBuff(client: ReturnType<typeof useDataClient>, id: string): Promise<BuffData | null> {
    if (!buffCache.has(id)) {
        buffCache.set(
            id,
            client
                .json<BuffData>(`/public/Json/BuffData/${id}.json`)
                .then(data => data ?? null)
                .catch(() => null)
        );
    }
    return buffCache.get(id)!;
}

/**
 * 加载一组 buff 并解析出属性修饰符。
 *
 * 逻辑覆盖旧版 `getBuffModifiers()`：
 * 1. 用 `ATTR_MAP_EN` 把 attributeType（英文名）转成 attrType 数字
 * 2. 用 `FORMULA_TO_MODTYPE` 把 formulaItem 转成 modifierType 数字
 * 3. 如果 param.useBlackboardKey，从 buff 的 blackboard 取值
 */
export async function loadBuffModifiers(
    buffIds: string[],
    client: ReturnType<typeof useDataClient>,
    maps: GameMaps
): Promise<AttrModifier[]> {
    const attrEnMap = (maps.ATTR_MAP_EN ?? {}) as Record<string, string>;
    const attrNameToId: Record<string, number> = {};
    for (const [id, name] of Object.entries(attrEnMap)) attrNameToId[name] = Number(id);

    const buffs = await Promise.all(buffIds.map(id => loadBuff(client, id)));
    return buffs.flatMap((buff): AttrModifier[] => {
        const modifiers = buff?.attributeModifier?.attributeModifiers ?? [];
        if (!modifiers.length) return [];
        const blackboard: Record<string, number> = {};
        (buff?.blackboard ?? []).forEach(row => {
            blackboard[String(row.key ?? '')] = Number(row.valueFloat ?? row.valueDouble ?? row.value ?? 0);
        });
        return modifiers.flatMap(modifier => {
            const attrType = attrNameToId[String(modifier.attributeType)];
            const modifierType = FORMULA_TO_MODTYPE[String(modifier.formulaItem)];
            if (attrType === undefined || modifierType === undefined) return [];
            const param = (modifier.param ?? {}) as Record<string, unknown>;
            const value = param.useBlackboardKey && param.blackboardKey
                ? blackboard[String(param.blackboardKey)] ?? Number(param.value ?? 0)
                : Number(param.value ?? 0);
            if (!Number.isFinite(value)) return [];
            return [{ attrType, modifierType, attrValue: value }];
        });
    });
}

/** 旧版元素抗性属性编号（物理/自然/结晶/脉冲/火/以太），格式化时过滤掉。 */
export const LEGACY_ELEMENT_RESISTANCE_ATTR_TYPES = [80, 81, 82, 83, 84, 85];

/**
 * 格式化属性修饰符列表为可读字符串（迁移自旧 formatAttrModifiers）。
 *
 * 乘算类型显示为百分比，modifierType 4/8 做转换（val-1）标记「（转换）」。
 * showHidden 时附加 modifierType 名称。
 */
export function formatAttrModifiers(
    modifiers: readonly AttrModifier[] | undefined,
    maps: GameMaps,
    showHidden: boolean,
    fallbackName: (attrType: number) => string
): string {
    if (!modifiers || modifiers.length === 0) return '';
    const attrMap = maps.ATTR_MAP ?? {};
    const modifierTypeMap = maps.MODIFIER_TYPE_MAP ?? {};
    return modifiers
        .filter(modifier => !LEGACY_ELEMENT_RESISTANCE_ATTR_TYPES.includes(modifier.attrType))
        .map(modifier => {
            const name = attrMap[String(modifier.attrType)] ?? fallbackName(modifier.attrType);
            const val = modifier.attrValue;
            const isMult = [1, 4, 6, 8].includes(modifier.modifierType);
            const converted = modifier.modifierType === 4 || modifier.modifierType === 8;
            const displayVal = converted ? val - 1 : val;
            const displayText = `${displayVal > 0 ? '+' : ''}${(displayVal * 100).toFixed(1)}%`;
            const textPart = isMult
                ? `${name} ${displayText}${converted ? '（转换）' : ''}`
                : `${name} ${val > 0 ? '+' : ''}${val}`;
            if (!showHidden) return textPart;
            const modName = modifierTypeMap[String(modifier.modifierType)] ?? '';
            return modName ? `${textPart} [${modName}]` : textPart;
        })
        .join(', ');
}
