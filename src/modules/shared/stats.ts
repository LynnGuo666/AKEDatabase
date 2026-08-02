/**
 * 属性计算工具（迁移自旧实现的 plugin/js/ake-stats.js）。
 *
 * 游戏把属性加成按公式类型分档：基础加成、基础乘算、最终加成、最终乘算、
 * 普通加成、普通乘算，计算顺序固定。敌人变种的等级面板值就是基值
 * 套用这些修饰符算出来的。
 */

export interface AttrModifier {
    attrType: number;
    modifierType: number;
    attrValue: number;
}

export const FORMULA_TO_MODTYPE: Record<string, number> = {
    Addition: 0,
    Multiplier: 1,
    FinalAddition: 3,
    FinalMultiplier: 4,
    BaseAddition: 5,
    BaseMultiplier: 6,
    BaseFinalAddition: 7,
    BaseFinalMultiplier: 8
};

const MULTIPLIER_MODIFIER_TYPES = new Set([1, 4, 6, 8]);

export const DEFAULT_ATTR_DISPLAY_ORDER = [0, 1, 2, 3, 20, 21, 27, 12, 8, 9, 10, 11, 15];

export function compactNumber(value: number): string {
    if (!Number.isFinite(value)) return String(value);
    return Number.isInteger(value) ? String(value) : String(Number(value.toFixed(8)));
}

export interface AttrAnalysis {
    rawValue: number;
    value: number;
    changed: boolean;
    formula: string;
    modifiers: AttrModifier[];
}

/** 按公式档位顺序计算修饰符效果，并返回算式文本（用于原始值提示）。 */
export function analyzeAttrWithModifiers(baseValue: number, modifiers: readonly AttrModifier[], attrType: number): AttrAnalysis {
    const relevant = (modifiers ?? []).filter(
        modifier => modifier.attrType === attrType && Number.isFinite(Number(modifier.attrValue))
    );
    let expression = compactNumber(baseValue);
    let value = baseValue;
    const stages: { type: number; operator: '+' | '×'; onePlus?: boolean }[] = [
        { type: 5, operator: '+' },
        { type: 6, operator: '×', onePlus: true },
        { type: 7, operator: '+' },
        { type: 8, operator: '×' },
        { type: 3, operator: '+' },
        { type: 4, operator: '×' },
        { type: 0, operator: '+' },
        { type: 1, operator: '×', onePlus: true }
    ];
    stages.forEach(stage => {
        const entries = relevant.filter(modifier => modifier.modifierType === stage.type);
        entries.forEach(modifier => {
            const operand = Number(modifier.attrValue);
            const term = stage.onePlus ? `(1 + ${compactNumber(operand)})` : compactNumber(operand);
            expression = stage.operator === '+' ? `(${expression} + ${term})` : `${expression} × ${term}`;
            value = stage.operator === '+' ? value + operand : value * (stage.onePlus ? 1 + operand : operand);
        });
    });
    return {
        rawValue: baseValue,
        value,
        changed: relevant.length > 0 && value !== baseValue,
        formula: `${expression} = ${compactNumber(value)}`,
        modifiers: relevant
    };
}

export function computeAttrWithModifiers(baseValue: number, modifiers: readonly AttrModifier[], attrType: number): number {
    return analyzeAttrWithModifiers(baseValue, modifiers, attrType).value;
}

/** 把同一 (attrType, modifierType) 的多个修饰符合并，保留公式语义。 */
export function combineModifiers(modifiers: readonly AttrModifier[]): AttrModifier[] {
    const groups = new Map<string, AttrModifier>();
    (modifiers ?? []).forEach(modifier => {
        const value = Number(modifier.attrValue);
        if (!Number.isFinite(value)) return;
        const key = `${modifier.attrType}:${modifier.modifierType}`;
        const existing = groups.get(key);
        if (!existing) groups.set(key, { ...modifier, attrValue: value });
        else if (modifier.modifierType === 1 || modifier.modifierType === 6) {
            existing.attrValue = (1 + existing.attrValue) * (1 + value) - 1;
        } else if (modifier.modifierType === 4 || modifier.modifierType === 8) {
            existing.attrValue *= value;
        } else {
            existing.attrValue += value;
        }
    });
    return Array.from(groups.values());
}

export interface AttrRow {
    attrType?: number;
    attrValue?: number;
}

/** 取指定等级的属性行；没有精确匹配时回退到最接近的等级。 */
export function pickLevelAttributes(
    levelDependentAttributes: readonly { attrs?: readonly AttrRow[] }[] | undefined,
    enemyLevel: number
): readonly AttrRow[] {
    const levelRows = levelDependentAttributes ?? [];
    for (const row of levelRows) {
        const attrs = row.attrs ?? [];
        const level = attrs.find(attr => attr.attrType === 0)?.attrValue || 0;
        if (level === enemyLevel) return attrs;
    }
    if (!levelRows.length) return [];
    const firstLevel = (levelRows[0]?.attrs ?? []).find(attr => attr.attrType === 0)?.attrValue || 0;
    const closestLevel = levelRows.reduce((best, row) => {
        const level = (row.attrs ?? []).find(attr => attr.attrType === 0)?.attrValue || 0;
        return Math.abs(level - enemyLevel) < Math.abs(best - enemyLevel) ? level : best;
    }, firstLevel);
    return (levelRows.find(row => ((row.attrs ?? []).find(attr => attr.attrType === 0)?.attrValue || 0) === closestLevel)?.attrs) || [];
}

export interface EnemyStatDetail {
    rawValue: number;
    value: number;
    changed: boolean;
    formula: string;
    modifiers: AttrModifier[];
    name: string;
    attrType: number;
    baseSource: 'levelDependent' | 'levelIndependent' | 'modifierOnly';
}

export interface EnemyStatResult {
    values: Record<string, number>;
    details: Record<string, EnemyStatDetail>;
}

export function getEnemyStatDetailsAtLevel(
    attrTemplateData: { levelDependentAttributes?: { attrs?: readonly { attrType?: number; attrValue?: number }[] }[]; levelIndependentAttributes?: { attrs?: readonly { attrType?: number; attrValue?: number }[] } } | null,
    enemyLevel: number,
    modifiers: readonly AttrModifier[],
    options: { displayOrder?: number[]; excludeAttrTypes?: Set<number>; includeModifierOnlyAttrs?: boolean; getAttrName?: (attrType: number) => string }
): EnemyStatResult | null {
    if (!attrTemplateData) return null;
    const opts = options ?? {};
    const displayOrder = opts.displayOrder ?? DEFAULT_ATTR_DISPLAY_ORDER;
    const excludedAttrTypes = opts.excludeAttrTypes ?? new Set<number>();
    const getAttrName = opts.getAttrName ?? (attrType => `attr_${attrType}`);

    const baseAttrs: Record<number, number> = {};
    const baseSources: Record<number, 'levelDependent' | 'levelIndependent' | 'modifierOnly'> = {};

    pickLevelAttributes(attrTemplateData.levelDependentAttributes ?? [], enemyLevel).forEach(attr => {
        baseAttrs[attr.attrType!] = attr.attrValue ?? 0;
        baseSources[attr.attrType!] = 'levelDependent';
    });

    (attrTemplateData.levelIndependentAttributes?.attrs ?? []).forEach(attr => {
        const type = attr.attrType!;
        if (baseAttrs[type] === undefined) {
            baseAttrs[type] = attr.attrValue ?? 0;
            baseSources[type] = 'levelIndependent';
        }
    });

    if (modifiers && modifiers.length > 0) {
        Object.keys(baseAttrs).forEach(key => {
            const attrType = Number(key);
            baseAttrs[attrType] = computeAttrWithModifiers(baseAttrs[attrType]!, modifiers, attrType);
        });
        if (opts.includeModifierOnlyAttrs) {
            new Set(modifiers.map(modifier => modifier.attrType)).forEach(attrType => {
                if (baseAttrs[attrType] !== undefined) return;
                const attrModifiers = modifiers.filter(modifier => modifier.attrType === attrType);
                const baseValue = attrModifiers.every(modifier => MULTIPLIER_MODIFIER_TYPES.has(modifier.modifierType)) ? 1 : 0;
                baseAttrs[attrType] = computeAttrWithModifiers(baseValue, modifiers, attrType);
                baseSources[attrType] = 'modifierOnly';
            });
        }
    }

    const values: Record<string, number> = {};
    const details: Record<string, EnemyStatDetail> = {};
    const addResult = (attrType: number) => {
        const name = getAttrName(attrType);
        const finalValue = baseAttrs[attrType]!;
        const relevant = (modifiers ?? []).filter(modifier => modifier.attrType === attrType);
        let rawValue = finalValue;
        if (relevant.length) {
            if (baseSources[attrType] === 'modifierOnly') {
                rawValue = relevant.every(modifier => MULTIPLIER_MODIFIER_TYPES.has(modifier.modifierType)) ? 1 : 0;
            } else {
                const levelAttrs = pickLevelAttributes(attrTemplateData.levelDependentAttributes ?? [], enemyLevel);
                rawValue =
                    levelAttrs.find(attr => attr.attrType === attrType)?.attrValue ??
                    attrTemplateData.levelIndependentAttributes?.attrs?.find(attr => attr.attrType === attrType)?.attrValue ??
                    finalValue;
            }
        }
        values[name] = finalValue;
        details[name] = {
            ...analyzeAttrWithModifiers(rawValue, modifiers, attrType),
            name,
            attrType,
            baseSource: baseSources[attrType] ?? 'levelIndependent'
        };
    };
    displayOrder.forEach(attrType => {
        if (excludedAttrTypes.has(attrType)) return;
        if (baseAttrs[attrType] !== undefined) addResult(attrType);
    });
    Object.keys(baseAttrs).forEach(key => {
        const attrType = Number(key);
        if (!excludedAttrTypes.has(attrType) && !displayOrder.includes(attrType) && attrType >= 4) addResult(attrType);
    });
    return { values, details };
}
