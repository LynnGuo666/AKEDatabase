import type { GameMaps } from '../../data/useGameMaps';

/**
 * 属性值格式化。
 *
 * 游戏数据不用 modifierType 区分百分比 —— 同一个 BaseAddition 里既有
 * 「力量 +32」也有「战技伤害加成 +0.414」。判定依据是属性语义：
 * 名称含比率类关键词，或数值绝对值小于 1（只能是比率）。
 * 这套规则沿用旧站点，保证与既有页面显示一致。
 */
const PERCENT_KEYWORDS = ['暴击', '伤害加成', '充能', '抗性', '承伤', '减免', '吸血', '增幅', '脆弱', '强度'];

/** 承伤系数是「乘以后剩余的比例」，展示为减免率需取 1 - val。 */
const INVERTED_COMPOSITE = 'AllDamageTakenScalar';

export interface AttrModifierLike {
    attrType: number;
    attrValue: number;
    compositeAttr?: string;
}

export function resolveAttrName(
    modifier: AttrModifierLike,
    maps: GameMaps | null,
    fallback: (type: number) => string
): string {
    if (modifier.compositeAttr) {
        return maps?.COMPOSITE_NAME_MAP?.[modifier.compositeAttr] ?? modifier.compositeAttr;
    }
    return maps?.ATTR_MAP?.[String(modifier.attrType)] ?? fallback(modifier.attrType);
}

/**
 * 格式化单个属性值。
 * `name` 需要先解析出来 —— 百分比判定依赖属性名。
 */
export function formatAttrValue(value: number, name: string, compositeAttr?: string): string {
    if (typeof value !== 'number' || !Number.isFinite(value)) return String(value);

    const looksLikeRatio = PERCENT_KEYWORDS.some(keyword => name.includes(keyword)) || Math.abs(value) < 1;
    // 绝对值 >= 10 的一律按数值展示：那种量级不可能是比率
    if (looksLikeRatio && Math.abs(value) < 10) {
        const ratio = compositeAttr === INVERTED_COMPOSITE ? 1 - value : value;
        return `${(ratio * 100).toFixed(2)}%`;
    }

    return Number.isInteger(value) ? String(value) : value.toFixed(2);
}

/** 「属性名 +值」的完整展示文本。 */
export function formatModifier(
    modifier: AttrModifierLike,
    maps: GameMaps | null,
    fallback: (type: number) => string
): string {
    const name = resolveAttrName(modifier, maps, fallback);
    const value = formatAttrValue(modifier.attrValue, name, modifier.compositeAttr);
    // 负值自带减号，不要再加 +
    const sign = modifier.attrValue < 0 || value.startsWith('-') ? '' : '+';
    return `${name} ${sign}${value}`;
}
