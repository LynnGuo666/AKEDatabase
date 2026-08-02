import { Fragment, createElement, type ReactNode } from 'react';

/**
 * 站内 Markdown 渲染器。
 *
 * 支持公告与研究文档实际用到的语法：标题、列表、引用、分割线、围栏代码块、
 * GFM 表格，以及行内的代码、链接、图片、粗体、斜体、删除线。
 * 返回 React 元素而不是 HTML 字符串 —— 不需要 dangerouslySetInnerHTML，
 * 文本内容天然被 React 转义。
 *
 * 链接只放行 http/https/mailto，避免文档里出现 javascript: 之类的协议。
 */

const INLINE_PATTERN =
    /(`[^`\n]+`|!\[([^\]]*)\]\(([^)\s]+)\)|\[([^\]]+)\]\(([^)\s]+)\)|\*\*([^*\n]+)\*\*|__([^_\n]+)__|~~([^~\n]+)~~|\*([^*\n]+)\*|_([^_\n]+)_)/g;

const SAFE_PROTOCOLS = new Set(['http:', 'https:', 'mailto:']);

/** 表格分隔行，如 `| :--- | ---: |`。 */
const TABLE_DIVIDER = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/;

export interface MarkdownOptions {
    /** 解析文档内的相对图片路径，通常传数据源的 resolveImageUrl。 */
    resolveImage?: (src: string) => string;
}

function safeHref(raw: string): string | null {
    try {
        const url = new URL(raw, window.location.href);
        return SAFE_PROTOCOLS.has(url.protocol) ? url.href : null;
    } catch {
        return null;
    }
}

/** 拆分表格行的单元格，忽略首尾的竖线。 */
function splitRow(line: string): string[] {
    return line
        .trim()
        .replace(/^\|/, '')
        .replace(/\|$/, '')
        .split('|')
        .map(cell => cell.trim());
}

/** 从分隔行读出各列对齐方式。 */
function readAlignments(divider: string): ('left' | 'center' | 'right')[] {
    return splitRow(divider).map(cell => {
        const startsWith = cell.startsWith(':');
        const endsWith = cell.endsWith(':');
        if (startsWith && endsWith) return 'center';
        if (endsWith) return 'right';
        return 'left';
    });
}

/** 解析行内标记，返回可直接渲染的节点数组。 */
function renderInline(source: string, keyPrefix: string, options: MarkdownOptions): ReactNode[] {
    const text = String(source ?? '');
    const nodes: ReactNode[] = [];
    let offset = 0;
    let index = 0;

    for (const match of text.matchAll(INLINE_PATTERN)) {
        const start = match.index ?? 0;
        if (start > offset) nodes.push(text.slice(offset, start));
        const key = `${keyPrefix}-${index++}`;

        if (match[0].startsWith('`')) {
            nodes.push(
                <code key={key} className="rounded bg-surface-secondary px-1 py-0.5 font-mono text-[0.9em]">
                    {match[0].slice(1, -1)}
                </code>
            );
        } else if (match[3] !== undefined) {
            // 图片：alt 可以为空，src 走 resolveImage 以指向数据域
            const src = options.resolveImage?.(match[3]) ?? match[3];
            nodes.push(
                <img
                    key={key}
                    alt={match[2] ?? ''}
                    className="my-2 max-w-full rounded-medium"
                    decoding="async"
                    loading="lazy"
                    src={src}
                />
            );
        } else if (match[4] !== undefined) {
            const href = safeHref(match[5]!);
            if (href) {
                nodes.push(
                    <a
                        key={key}
                        className="text-accent underline underline-offset-2"
                        href={href}
                        rel="noopener noreferrer"
                        target="_blank"
                    >
                        {renderInline(match[4], key, options)}
                    </a>
                );
            } else {
                // 协议不安全时按普通文本原样显示，而不是悄悄丢掉
                nodes.push(match[0]);
            }
        } else {
            const strong = match[6] ?? match[7];
            const strike = match[8];
            const emphasis = match[9] ?? match[10];
            const inner = strong ?? strike ?? emphasis ?? '';
            const tag = strong !== undefined ? 'strong' : strike !== undefined ? 'del' : 'em';
            nodes.push(createElement(tag, { key }, renderInline(inner, key, options)));
        }
        offset = start + match[0].length;
    }

    if (offset < text.length) nodes.push(text.slice(offset));
    return nodes;
}

export function renderMarkdown(markdown: string, options: MarkdownOptions = {}): ReactNode {
    const lines = String(markdown ?? '')
        .replace(/\r\n?/g, '\n')
        .split('\n');

    const blocks: ReactNode[] = [];
    let listType: 'ul' | 'ol' | null = null;
    let listItems: ReactNode[] = [];
    let codeLines: string[] | null = null;
    let codeLanguage = '';
    let key = 0;

    const flushList = () => {
        if (listType && listItems.length > 0) {
            blocks.push(
                createElement(
                    listType,
                    {
                        key: `list-${key++}`,
                        className: listType === 'ol' ? 'ml-5 list-decimal space-y-1' : 'ml-5 list-disc space-y-1'
                    },
                    listItems
                )
            );
        }
        listType = null;
        listItems = [];
    };

    for (let index = 0; index < lines.length; index += 1) {
        const line = lines[index]!;

        const fence = line.match(/^```\s*([\w-]+)?\s*$/);
        if (fence) {
            flushList();
            if (codeLines) {
                blocks.push(
                    <pre
                        key={`code-${key++}`}
                        className="overflow-auto rounded-medium border border-border bg-surface-secondary p-3"
                    >
                        <code className={codeLanguage ? `language-${codeLanguage}` : undefined}>
                            {codeLines.join('\n')}
                        </code>
                    </pre>
                );
                codeLines = null;
                codeLanguage = '';
            } else {
                codeLines = [];
                codeLanguage = fence[1] ?? '';
            }
            continue;
        }

        if (codeLines) {
            codeLines.push(line);
            continue;
        }

        // 表格：当前行含竖线且下一行是分隔行
        const next = lines[index + 1];
        if (line.includes('|') && next && TABLE_DIVIDER.test(next)) {
            flushList();
            const headers = splitRow(line);
            const alignments = readAlignments(next);
            const bodyRows: string[][] = [];
            let cursor = index + 2;
            while (cursor < lines.length && lines[cursor]!.includes('|') && lines[cursor]!.trim()) {
                bodyRows.push(splitRow(lines[cursor]!));
                cursor += 1;
            }
            index = cursor - 1;

            const alignClass = (column: number) => {
                const align = alignments[column] ?? 'left';
                return align === 'center' ? 'text-center' : align === 'right' ? 'text-right' : 'text-left';
            };

            blocks.push(
                <div key={`table-${key++}`} className="my-3 overflow-x-auto">
                    <table className="w-max min-w-full text-sm">
                        <thead>
                            <tr className="border-b border-border text-muted">
                                {headers.map((header, column) => (
                                    <th
                                        key={column}
                                        className={`px-3 py-2 font-medium ${alignClass(column)}`}
                                    >
                                        {renderInline(header, `th-${key}-${column}`, options)}
                                    </th>
                                ))}
                            </tr>
                        </thead>
                        <tbody>
                            {bodyRows.map((row, rowIndex) => (
                                <tr key={rowIndex} className="border-b border-separator last:border-0">
                                    {row.map((cell, column) => (
                                        <td key={column} className={`px-3 py-2 ${alignClass(column)}`}>
                                            {renderInline(cell, `td-${key}-${rowIndex}-${column}`, options)}
                                        </td>
                                    ))}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            );
            continue;
        }

        const heading = line.match(/^(#{1,6})\s+(.+)$/);
        const item = line.match(/^\s*([-*+] |\d+\. )(.+)$/);
        const quote = line.match(/^>\s?(.*)$/);

        if (heading) {
            flushList();
            const level = heading[1]!.length;
            const size =
                level === 1 ? 'text-xl font-semibold' : level === 2 ? 'text-lg font-semibold' : 'text-base font-semibold';
            blocks.push(
                createElement(
                    `h${level}`,
                    { key: `h-${key++}`, className: `mt-4 ${size}` },
                    renderInline(heading[2]!, `h-${key}`, options)
                )
            );
        } else if (/^\s*(?:---+|___+|\*\*\*+)\s*$/.test(line)) {
            flushList();
            blocks.push(<hr key={`hr-${key++}`} className="my-4 border-border" />);
        } else if (item) {
            const type = /\d/.test(item[1]!) ? 'ol' : 'ul';
            // 列表类型切换时先收束上一个列表，避免有序无序混在一起
            if (listType && listType !== type) flushList();
            listType = type;
            listItems.push(<li key={`li-${key++}`}>{renderInline(item[2]!, `li-${key}`, options)}</li>);
        } else if (quote) {
            flushList();
            blocks.push(
                <blockquote key={`q-${key++}`} className="border-l-2 border-accent pl-3 text-muted">
                    {renderInline(quote[1]!, `q-${key}`, options)}
                </blockquote>
            );
        } else if (line.trim()) {
            flushList();
            blocks.push(<p key={`p-${key++}`}>{renderInline(line.trim(), `p-${key}`, options)}</p>);
        } else {
            flushList();
        }
    }

    // 文件结尾未闭合的列表或代码块也要输出
    flushList();
    if (codeLines) {
        blocks.push(
            <pre
                key={`code-${key++}`}
                className="overflow-auto rounded-medium border border-border bg-surface-secondary p-3"
            >
                <code>{codeLines.join('\n')}</code>
            </pre>
        );
    }

    return <Fragment>{blocks}</Fragment>;
}
