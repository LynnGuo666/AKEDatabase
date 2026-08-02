import { Tooltip } from '@heroui/react';
import type { ReactNode } from 'react';
import { useI18n } from '../../i18n/context';

/**
 * 原始值悬浮提示。
 *
 * 迁移自旧实现的 `window.renderRawValueTip`（plugin/js/index-app.js）：
 * 表格里展示的数值往往经过换算（百分比、缩放、公式代入），
 * 悬浮可以看到数据表里的原始值、公式与代入结果。
 */

export interface ValueTipDetails {
    rawValue?: unknown;
    value?: unknown;
    name?: string;
    changed?: boolean;
    expression?: string;
    formula?: string;
    bindings?: Record<string, unknown>;
}

/** 数字展示：整数原样，浮点去掉多余尾数（与旧实现一致）。 */
export function displayNumber(value: number): string {
    if (!Number.isFinite(value)) return String(value);
    if (Object.is(value, -0)) return '0';
    return Number.isInteger(value) ? String(value) : String(Number(value.toPrecision(15)));
}

/** 递归取底层数值：数值对象可能包了多层 { valueFloat: ... }。 */
export function displayRawValue(value: unknown): string {
    if (value === null || value === undefined) return '';
    if (typeof value === 'number') return displayNumber(value);
    if (typeof value !== 'object') return String(value);
    const record = value as Record<string, unknown>;
    for (const key of ['value', 'valueFloat', 'valueDouble', 'valueInt', 'floatValue', 'paramValue', 'attrValue', 'text']) {
        if (record[key] !== undefined && record[key] !== value) return displayRawValue(record[key]);
    }
    try {
        return JSON.stringify(value);
    } catch {
        return '';
    }
}

/** 把公式里的浮点字面量修整成短形式（与旧实现 displayFormula 一致）。 */
function displayFormula(value: string): string {
    return String(value).replace(
        /(^|[^\w.])(-?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?)(?=$|[^\w.])/gi,
        (_match, prefix: string, number: string) => `${prefix}${displayNumber(Number(number))}`
    );
}

export function ValueTip({ display, details, className }: { display: ReactNode; details: ValueTipDetails; className?: string }) {
    const { t } = useI18n();

    const raw = details.rawValue ?? details.value;
    if (raw === undefined || raw === null || raw === '') return <span className={className}>{display}</span>;

    const rawText = details.changed && details.expression ? details.expression : displayRawValue(details.rawValue);
    const lines: string[] = [];
    if (details.name) lines.push(String(details.name));
    lines.push(t('common.rawValue', { value: rawText }, `原始值：${rawText}`));
    if (details.changed) {
        if (details.formula) {
            const formula = displayFormula(details.formula);
            lines.push(t('common.formula', { value: formula }, `公式：${formula}`));
        } else if (details.expression) {
            lines.push(t('common.expression', { value: details.expression }, `表达式：${details.expression}`));
        }
        if (details.bindings && Object.keys(details.bindings).length > 0) {
            const bindings = Object.entries(details.bindings)
                .map(([key, value]) => `${key}=${displayRawValue(value)}`)
                .join(', ');
            lines.push(t('common.bindings', { value: bindings }, `代入：${bindings}`));
        }
        const resultText = displayRawValue(details.value ?? details.rawValue);
        lines.push(t('common.resultValue', { value: resultText }, `结果：${resultText}`));
    }

    return (
        <Tooltip.Root closeDelay={0} delay={0}>
            <Tooltip.Trigger>
                <span className={`cursor-help underline decoration-dotted underline-offset-2 ${className ?? ''}`}>{display}</span>
            </Tooltip.Trigger>
            <Tooltip.Content className="max-w-xs">
                <pre className="text-xs leading-relaxed whitespace-pre-wrap">{lines.join('\n')}</pre>
            </Tooltip.Content>
        </Tooltip.Root>
    );
}

/** 值为空时直接返回 fallback 文案的便捷封装。 */
export function ValueTipOrText({ display, fallback, details }: { display: ReactNode; fallback: ReactNode; details: ValueTipDetails }) {
    const raw = details.rawValue ?? details.value;
    if (raw === undefined || raw === null || raw === '') return <>{fallback}</>;
    return <ValueTip display={display} details={details} />;
}
