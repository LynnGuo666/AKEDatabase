import { ValueTip, displayNumber, displayRawValue, type ValueTipDetails } from './ValueTip';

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

    let formatted: string;
    if (format.includes('%')) formatted = `${(result * 100).toFixed(1)}%`;
    else if (format.includes('.')) {
        const precision = format.split('.')[1]?.length || 1;
        formatted = result.toFixed(precision);
    } else if (format.includes('0')) formatted = Math.round(result).toString();
    else formatted = result.toString();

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

/** 把 blackboard 参数数组转成占位符计算用的数值表。 */
export function blackboardValueMap(blackboard: readonly { key?: string; value?: unknown }[] | undefined): Record<string, number> {
    const map: Record<string, number> = {};
    (blackboard ?? []).forEach(item => {
        const value = item.value;
        const number = typeof value === 'number' ? value : Number(displayRawValue(value));
        if (Number.isFinite(number)) map[String(item.key ?? '')] = number;
    });
    return map;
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
