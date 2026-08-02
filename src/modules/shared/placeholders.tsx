import { ValueTip, displayNumber, displayRawValue, type ValueTipDetails } from './ValueTip';
import type { GameMaps } from '../../data/useGameMaps';

/**
 * 描述文本占位符计算。
 *
 * 游戏描述形如 `造成 {attack*1.2+def*0.5:%.1} 点伤害`，花括号里是表达式，
 * 冒号后是显示格式（`%` 百分比、`.` 小数位、`0` 取整）。
 * 迁移自旧实现的 `replacePlaceholders`（plugin/js/v2-weapon.js 等）。
 */

export interface PlaceholderSegment {
    kind: 'text' | 'value';
    text: string;
    details?: ValueTipDetails;
    display?: string;
}

function escapeRegex(source: string): string {
    return source.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** 移除描述中含 `{floor:...}` 的括号段落（动态楼层描述）。 */
export function removeDynamicFloorSegments(desc: string): string {
    return String(desc ?? '').replace(/[（(][^（）()]*\{floor:[^{}]+\}[^（）()]*[）)]/gi, '');
}

/**
 * 把任意结构的"类 blackboard"对象递归遍历，收集所有可用键值对。
 *
 * 旧实现的 `replaceV2Placeholders`（plugin/js/v2-character.js）用 traverse
 * 递归收集 5 种来源。这里统一为函数，供 character/equip 等模块使用：
 *
 * 1. `{ key, value }` / `{ key, valueStr }` —— 标准 blackboard
 * 2. `{ bbKey, floatValue }` / `{ bbKey, stringValue }` —— 技能 BbModifier
 * 3. `{ paramType, paramValue }` —— 用 paramTypeMap 翻译为变量名
 * 4. `{ attrType, attrValue }` —— 用 ATTR_MAP_EN 翻译为变量名
 * 5. `{ modifyAttributeType, attrValue }` —— 同上
 */
export function buildValueMap(
    source: unknown,
    maps?: GameMaps | null
): Record<string, number> {
    const lookup: Record<string, number> = {};
    const paramTypeMap = maps?.param_type_map ?? {};
    const attrEnMap = (maps?.ATTR_MAP_EN ?? {}) as Record<string, string>;

    const normalize = (value: unknown): number => {
        if (typeof value === 'number') return value;
        if (typeof value === 'string' && value !== '') {
            const parsed = Number(value);
            if (Number.isFinite(parsed)) return parsed;
        }
        if (value && typeof value === 'object') {
            return Number(displayRawValue(value));
        }
        return Number.NaN;
    };

    const set = (key: string, value: unknown) => {
        const number = normalize(value);
        if (Number.isFinite(number)) lookup[key.toLowerCase()] = number;
    };

    const traverse = (o: unknown) => {
        if (!o || typeof o !== 'object') return;
        if (Array.isArray(o)) {
            o.forEach(traverse);
            return;
        }
        const node = o as Record<string, unknown>;
        // 来源 1: { key, value / valueStr }
        if (node.key !== undefined && (node.value !== undefined || node.valueStr !== undefined)) {
            set(String(node.key), node.valueStr !== undefined && node.valueStr !== '' ? node.valueStr : node.value);
        }
        // 来源 2: { bbKey, floatValue / stringValue }
        if (node.bbKey !== undefined && (node.floatValue !== undefined || node.stringValue !== undefined)) {
            set(String(node.bbKey), node.stringValue !== undefined && node.stringValue !== '' ? node.stringValue : node.floatValue);
        }
        // 来源 3: { paramType, paramValue }
        if (node.paramType !== undefined && node.paramValue !== undefined) {
            const ptName = paramTypeMap[String(node.paramType)];
            if (ptName) set(ptName, node.paramValue);
        }
        // 来源 4: { attrType, attrValue }
        if (node.attrType !== undefined && node.attrValue !== undefined) {
            const atName = attrEnMap[String(node.attrType)];
            if (atName) set(atName, node.attrValue);
        }
        // 来源 5: { modifyAttributeType, attrValue }
        if (node.modifyAttributeType !== undefined && node.attrValue !== undefined) {
            const atModName = attrEnMap[String(node.modifyAttributeType)];
            if (atModName) set(atModName, node.attrValue);
        }
        Object.values(node).forEach(traverse);
    };

    traverse(source);
    return lookup;
}

/** 计算表达式并返回显示值与悬停信息；无法计算时返回 null。 */
export function evaluatePlaceholder(expression: string, format: string, valueMap: Record<string, number>): PlaceholderSegment | null {
    const lowerValueMap: Record<string, number> = {};
    for (const [key, val] of Object.entries(valueMap)) {
        lowerValueMap[key.toLowerCase()] = val;
    }
    const expr = expression.replace(/\s+/g, '');
    const varNames = expr.match(/[a-zA-Z_][a-zA-Z0-9_]*/g) ?? [];
    const missingVar = varNames.find(name => !(name.toLowerCase() in lowerValueMap));
    if (missingVar) return null;

    let evalExpr = expr;
    for (const name of varNames) {
        const value = lowerValueMap[name.toLowerCase()] ?? 0;
        evalExpr = evalExpr.replace(new RegExp(`\\b${escapeRegex(name)}\\b`, 'g'), `(${value})`);
    }

    let result: number;
    try {
        // eslint-disable-next-line @typescript-eslint/no-implied-eval
        result = Number(new Function(`return (${evalExpr})`)());
    } catch {
        return null;
    }
    if (!Number.isFinite(result)) return null;

    const formatted = formatPlaceholderValue(result, format);

    const bindings = Object.fromEntries(varNames.map(name => [name, lowerValueMap[name.toLowerCase()] ?? 0]));
    const changed = !(varNames.length === 1 && expr.toLowerCase() === varNames[0]!.toLowerCase());
    const rawValue = varNames.length === 1 ? bindings[varNames[0]!] : Object.entries(bindings).map(([key, value]) => `${key}=${value}`).join(', ');

    return {
        kind: 'value',
        text: '',
        display: formatted,
        details: {
            rawValue,
            value: result,
            changed,
            expression: expr,
            formula: changed ? `${evalExpr} = ${displayNumber(result)}` : undefined,
            bindings
        }
    };
}

/** 旧版格式串 `0` / `0.0...` / `0%` / `0.0...%`，与 gameData 一致。 */
export function formatPlaceholderValue(value: number, format: string): string {
    if (typeof value !== 'number' || !Number.isFinite(value)) return String(value);
    // 旧版严格格式：^0(?:\.(0+))?(%)?$
    const strictMatch = String(format ?? '').match(/^0(?:\.(0+))?(%)?$/);
    if (strictMatch) {
        const precision = strictMatch[1]?.length ?? 0;
        const scaled = strictMatch[2] ? value * 100 : value;
        return scaled.toFixed(precision) + (strictMatch[2] ?? '');
    }
    // 宽松回退（原 evaluatePlaceholder 逻辑）
    if (format.includes('%')) return `${(value * 100).toFixed(1)}%`;
    if (format.includes('.')) {
        const precision = format.split('.')[1]?.length || 1;
        return value.toFixed(precision);
    }
    if (format.includes('0')) return Math.round(value).toString();
    return value.toString();
}

/** 把描述文本切成纯文本段与占位符段。 */
export function splitPlaceholders(desc: string, valueMap: Record<string, number>): PlaceholderSegment[] {
    const segments: PlaceholderSegment[] = [];
    let offset = 0;
    const pattern = /\{([^}]+)\}/g;
    for (const match of desc.matchAll(pattern)) {
        const start = match.index ?? 0;
        if (start > offset) segments.push({ kind: 'text', text: desc.slice(offset, start) });
        const parts = match[1]!.split(':');
        const evaluated = evaluatePlaceholder(parts[0] ?? '', parts[1] ? parts[1].trim() : '', valueMap);
        if (evaluated) segments.push(evaluated);
        else segments.push({ kind: 'text', text: match[0] });
        offset = start + match[0].length;
    }
    if (offset < desc.length) segments.push({ kind: 'text', text: desc.slice(offset) });
    return segments;
}

/** 把 blackboard 参数数组转成占位符计算用的数值表（简单来源）。 */
export function blackboardValueMap(blackboard: readonly { key?: string; value?: unknown }[] | undefined): Record<string, number> {
    const map: Record<string, number> = {};
    (blackboard ?? []).forEach(item => {
        const value = item.value;
        const number = typeof value === 'number' ? value : Number(displayRawValue(value));
        if (Number.isFinite(number)) map[String(item.key ?? '')] = number;
    });
    return map;
}

/**
 * talent 专用占位符 `{dataIdx,valIdx:format}`。
 *
 * 从 dataList 的 attachBuff/skillBbModifier/skillParamModifier/attrModifier 取值。
 * 取值优先级：attachBuff.blackboard[vi].value → (仅 vi==0) skillBbModifier.floatValue
 * → skillParamModifier.paramValue → attrModifier.attrValue → 0。
 */
export function splitTalentPlaceholders(
    desc: string,
    dataList: readonly {
        attachBuff?: { blackboard?: { value?: unknown }[] };
        skillBbModifier?: { floatValue?: number };
        skillParamModifier?: { paramValue?: unknown };
        attrModifier?: { attrValue?: unknown };
    }[]
): PlaceholderSegment[] {
    const segments: PlaceholderSegment[] = [];
    const pattern = /\{(\d+),(\d+)(?::([^}]+))?\}/g;
    let offset = 0;
    for (const match of desc.matchAll(pattern)) {
        const start = match.index ?? 0;
        if (start > offset) segments.push({ kind: 'text', text: desc.slice(offset, start) });
        const dataIdx = Number(match[1]);
        const valIdx = Number(match[2]);
        const format = match[3] ?? '';
        const item = dataList[dataIdx];
        let finalValue: number | undefined;
        if (item) {
            const bb = item.attachBuff?.blackboard;
            if (bb && bb[valIdx] !== undefined) {
                const v = bb[valIdx]!.value;
                if (typeof v === 'number') finalValue = v;
            }
            if (finalValue === undefined && valIdx === 0) {
                if (item.skillBbModifier?.floatValue) finalValue = item.skillBbModifier.floatValue;
                else if (item.skillParamModifier?.paramValue !== undefined) finalValue = Number(item.skillParamModifier.paramValue);
                else if (item.attrModifier?.attrValue !== undefined) finalValue = Number(item.attrModifier.attrValue);
            }
        }
        const value = finalValue ?? 0;
        segments.push({
            kind: 'value',
            text: '',
            display: formatPlaceholderValue(value, format),
            details: { rawValue: finalValue ?? 0, value }
        });
        offset = start + match[0].length;
    }
    if (offset < desc.length) segments.push({ kind: 'text', text: desc.slice(offset) });
    return segments;
}

/** 渲染 talent 占位符描述。 */
export function TalentPlaceholderText({
    desc,
    dataList
}: {
    desc: string;
    dataList: Parameters<typeof splitTalentPlaceholders>[1];
}) {
    const segments = splitTalentPlaceholders(desc, dataList);
    return (
        <>
            {segments.map((segment, index) =>
                segment.kind === 'text' ? (
                    <span key={index}>{segment.text}</span>
                ) : (
                    <ValueTip key={index} display={segment.display} details={segment.details!} />
                )
            )}
        </>
    );
}

/** 渲染带占位符计算的描述文本。 */
export function PlaceholderText({ desc, valueMap }: { desc: string; valueMap: Record<string, number> }) {
    const segments = splitPlaceholders(desc, valueMap);
    return (
        <>
            {segments.map((segment, index) =>
                segment.kind === 'text' ? (
                    <span key={index}>{segment.text}</span>
                ) : (
                    <ValueTip key={index} display={segment.display} details={segment.details!} />
                )
            )}
        </>
    );
}
