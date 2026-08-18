import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Disclosure } from '@heroui/react';
import { useI18n } from '../../i18n/context';

/**
 * 版本差异工具。
 *
 * - `diffSignature` / `pick` / `valuesBy`：与旧 `v3-table-data.js` 一致的数据比较辅助。
 * - `VersionDiff` 组件：把当前与基线版本渲染出的可见文本做 token 级 LCS 差异，
 *   列出「新增 / 移除」的文本行（迁移自旧 `AKEModuleOverview.diffVisibleTokens`）。
 */

/** 序列化数据用于比较；忽略已填充的译文文本（id 引用的 text 字段）。 */
export function diffSignature(value: unknown): string {
    return JSON.stringify(value, function (this: unknown, key: string, child: unknown) {
        const container = this as Record<string, unknown> | null;
        if (key === 'text' && container && Object.prototype.hasOwnProperty.call(container, 'id')) return undefined;
        return child;
    });
}

export function pick<T extends Record<string, unknown>>(source: Record<string, T> | undefined, keys: readonly string[] | undefined): Record<string, T> {
    const result: Record<string, T> = {};
    (keys ?? []).forEach(key => {
        if (source && source[key] !== undefined) result[key] = source[key];
    });
    return result;
}

export function valuesBy<T extends Record<string, unknown>>(source: Record<string, T> | undefined, field: string, expected: unknown): Record<string, T> {
    return Object.fromEntries(
        Object.entries(source ?? {}).filter(([, row]) => row && row[field] === expected)
    );
}

export type ChangeType = 'added' | 'modified' | '';

export interface ChangeMeta {
    changeType?: ChangeType;
    changeBaseVersion?: string;
    addedEntityIds?: string[];
}

export interface TokenDiffResult {
    changes: { kind: 'added' | 'removed'; value: string }[];
    truncated: boolean;
}

/** 提取节点树的可见文本 token（跳过隐藏元素与脚本样式标签）。 */
export function collectTextTokens(root: HTMLElement, maxTokens = 1200): { tokens: string[]; truncated: boolean } {
    const tokens: string[] = [];
    let truncated = false;
    const visit = (node: Node) => {
        if (tokens.length >= maxTokens) {
            truncated = true;
            return;
        }
        if (node.nodeType === Node.TEXT_NODE) {
            const value = String(node.textContent ?? '').replace(/\s+/g, ' ').trim();
            if (value) tokens.push(value);
            return;
        }
        if (!(node instanceof Element) || node.matches('.ake-version-diff, script, style, template')) return;
        const element = node as HTMLElement;
        const style = getComputedStyle(element);
        if (element.hidden || style.display === 'none' || style.visibility === 'hidden') return;
        Array.from(node.childNodes).forEach(visit);
    };
    visit(root);
    return { tokens, truncated };
}

/** LCS token 差异（与旧实现算法一致）。 */
export function diffVisibleTokens(current: string[], baseline: string[], limit = 500): TokenDiffResult {
    const columns = current.length + 1;
    const matrix = new Uint32Array((baseline.length + 1) * columns);
    for (let oldIndex = baseline.length - 1; oldIndex >= 0; oldIndex -= 1) {
        for (let newIndex = current.length - 1; newIndex >= 0; newIndex -= 1) {
            const offset = oldIndex * columns + newIndex;
            matrix[offset] =
                baseline[oldIndex] === current[newIndex]
                    ? matrix[(oldIndex + 1) * columns + newIndex + 1] + 1
                    : Math.max(matrix[(oldIndex + 1) * columns + newIndex], matrix[offset + 1]);
        }
    }
    const changes: { kind: 'added' | 'removed'; value: string }[] = [];
    let oldIndex = 0;
    let newIndex = 0;
    while (oldIndex < baseline.length || newIndex < current.length) {
        if (changes.length >= limit) break;
        if (oldIndex < baseline.length && newIndex < current.length && baseline[oldIndex] === current[newIndex]) {
            oldIndex += 1;
            newIndex += 1;
        } else if (
            oldIndex < baseline.length &&
            (newIndex >= current.length || matrix[(oldIndex + 1) * columns + newIndex] >= matrix[oldIndex * columns + newIndex + 1])
        ) {
            changes.push({ kind: 'removed', value: baseline[oldIndex]! });
            oldIndex += 1;
        } else {
            changes.push({ kind: 'added', value: current[newIndex]! });
            newIndex += 1;
        }
    }
    return {
        changes,
        truncated: oldIndex < baseline.length || newIndex < current.length
    };
}

export interface VersionDiffProps {
    /** 当前版本的渲染内容（可见）。 */
    current: ReactNode;
    /** 基线版本（上一游戏版本）的渲染内容。会渲染在不可见容器里用于提取文本。 */
    baseline: ReactNode;
    /** 基线版本号，展示在标题里。 */
    baseVersion: string;
    open?: boolean;
}

/**
 * 字段差异展示：把当前与基线内容的可见文本做 diff，列出变更行。
 * 用法：模块详情把 `DetailView(current)` 与 `DetailView(baseline)` 都传进来，
 * 组件只渲染当前内容，基线内容放进隐藏容器用于提取文本。
 */
export function VersionDiff({ current, baseline, baseVersion, open = true }: VersionDiffProps) {
    const { t } = useI18n();
    const currentRef = useRef<HTMLDivElement>(null);
    const baselineRef = useRef<HTMLDivElement>(null);
    const [result, setResult] = useState<TokenDiffResult | null>(null);
    const [isDiffOpen, setDiffOpen] = useState(open);

    useEffect(() => {
        if (!currentRef.current || !baselineRef.current) return;
        const currentTokens = collectTextTokens(currentRef.current);
        const baselineTokens = collectTextTokens(baselineRef.current);
        setResult(diffVisibleTokens(currentTokens.tokens, baselineTokens.tokens));
    }, [current, baseline]);

    const shortBase = String(baseVersion || '').split('@')[0];
    if (!result || result.changes.length === 0) {
        // 没有差异时只渲染当前内容
        return <div ref={currentRef}>{current}</div>;
    }

    return (
        <div>
            <Disclosure
                isExpanded={isDiffOpen}
                onExpandedChange={setDiffOpen}
                className="ake-version-diff rounded-medium border border-warning/40 bg-warning/5"
            >
                <Disclosure.Heading>
                    <Disclosure.Trigger className="flex cursor-pointer items-center gap-2 px-3 py-2 text-sm">
                        <Disclosure.Indicator />
                        <strong>{t('versionDiff.detailTitle', { version: shortBase }, `字段差异 · 相比 ${shortBase}`)}</strong>
                        <span className="text-xs text-muted">
                            {t('versionDiff.changeCount', { count: result.changes.length }, `${result.changes.length} 处变更`)}
                        </span>
                    </Disclosure.Trigger>
                </Disclosure.Heading>
                <Disclosure.Content>
                <div className="max-h-72 space-y-0.5 overflow-y-auto px-3 pb-2 text-sm">
                    {result.changes.map((change, index) => (
                        <div key={index} className={change.kind === 'removed' ? 'text-danger' : 'text-success'}>
                            <b className="mr-1.5 font-bold">{change.kind === 'removed' ? '−' : '+'}</b>
                            <span className="break-all whitespace-pre-wrap">{change.value}</span>
                        </div>
                    ))}
                    {result.truncated ? (
                        <p className="pt-1 text-xs text-muted">{t('versionDiff.truncated', undefined, '差异过多，仅显示前 500 项。')}</p>
                    ) : null}
                </div>
                </Disclosure.Content>
            </Disclosure>

            <div ref={currentRef}>{current}</div>

            {/* 基线内容只用于提取文本，不参与布局 */}
            <div aria-hidden className="pointer-events-none fixed top-0 left-[-100000px] w-[1000px]">
                <div ref={baselineRef}>{baseline}</div>
            </div>
        </div>
    );
}

/** 列表项的新增/修改徽标。 */
export function ChangeBadge({ changeType }: { changeType?: ChangeType }) {
    const { t } = useI18n();
    if (!changeType) return null;
    const isAdded = changeType === 'added';
    return (
        <span
            className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                isAdded ? 'bg-success/15 text-success' : 'bg-warning/15 text-warning'
            }`}
        >
            {isAdded ? t('versionDiff.added', undefined, '新增') : t('versionDiff.modified', undefined, '修改')}
        </span>
    );
}
