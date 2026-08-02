import { Fragment, createElement, type ReactNode } from 'react';

/**
 * 网站公告用的极简 Markdown 渲染器。
 *
 * 只支持公告实际用到的语法：标题、列表、引用、分割线、围栏代码块，以及行内的
 * 代码、链接、粗体、斜体、删除线。返回 React 元素而不是 HTML 字符串 ——
 * 这样不需要 dangerouslySetInnerHTML，文本内容天然被 React 转义。
 *
 * 链接只放行 http/https/mailto，避免公告里出现 javascript: 之类的协议。
 */

const INLINE_PATTERN =
    /(`[^`\n]+`|\[([^\]]+)\]\(([^)\s]+)\)|\*\*([^*\n]+)\*\*|__([^_\n]+)__|~~([^~\n]+)~~|\*([^*\n]+)\*|_([^_\n]+)_)/g;

const SAFE_PROTOCOLS = new Set(['http:', 'https:', 'mailto:']);

function safeHref(raw: string): string | null {
    try {
        const url = new URL(raw, window.location.href);
        return SAFE_PROTOCOLS.has(url.protocol) ? url.href : null;
    } catch {
        return null;
    }
}

/** 解析行内标记，返回可直接渲染的节点数组。 */
function renderInline(source: string, keyPrefix: string): ReactNode[] {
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
        } else if (match[2] !== undefined) {
            const href = safeHref(match[3]!);
            if (href) {
                nodes.push(
                    <a
                        key={key}
                        className="text-accent underline underline-offset-2"
                        href={href}
                        rel="noopener noreferrer"
                        target="_blank"
                    >
                        {renderInline(match[2], key)}
                    </a>
                );
            } else {
                // 协议不安全时按普通文本原样显示，而不是悄悄丢掉
                nodes.push(match[0]);
            }
        } else {
            const strong = match[4] ?? match[5];
            const strike = match[6];
            const emphasis = match[7] ?? match[8];
            const inner = strong ?? strike ?? emphasis ?? '';
            const tag = strong !== undefined ? 'strong' : strike !== undefined ? 'del' : 'em';
            nodes.push(createElement(tag, { key }, renderInline(inner, key)));
        }
        offset = start + match[0].length;
    }

    if (offset < text.length) nodes.push(text.slice(offset));
    return nodes;
}

export function renderMarkdown(markdown: string): ReactNode {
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
        if (!listType || listItems.length === 0) {
            listType = null;
            listItems = [];
            return;
        }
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
        listType = null;
        listItems = [];
    };

    for (const line of lines) {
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

        const heading = line.match(/^(#{1,6})\s+(.+)$/);
        const item = line.match(/^\s*([-*+] |\d+\. )(.+)$/);
        const quote = line.match(/^>\s?(.*)$/);

        if (heading) {
            flushList();
            const level = heading[1]!.length;
            blocks.push(
                createElement(
                    `h${level}`,
                    { key: `h-${key++}`, className: level <= 2 ? 'text-lg font-semibold' : 'text-base font-semibold' },
                    renderInline(heading[2]!, `h-${key}`)
                )
            );
        } else if (/^\s*(?:---+|___+|\*\*\*+)\s*$/.test(line)) {
            flushList();
            blocks.push(<hr key={`hr-${key++}`} className="border-border" />);
        } else if (item) {
            const type = /\d/.test(item[1]!) ? 'ol' : 'ul';
            // 列表类型切换时先收束上一个列表，避免有序无序混在一起
            if (listType && listType !== type) flushList();
            listType = type;
            listItems.push(<li key={`li-${key++}`}>{renderInline(item[2]!, `li-${key}`)}</li>);
        } else if (quote) {
            flushList();
            blocks.push(
                <blockquote key={`q-${key++}`} className="border-l-2 border-accent pl-3 text-muted">
                    {renderInline(quote[1]!, `q-${key}`)}
                </blockquote>
            );
        } else if (line.trim()) {
            flushList();
            blocks.push(<p key={`p-${key++}`}>{renderInline(line.trim(), `p-${key}`)}</p>);
        } else {
            flushList();
        }
    }

    // 文件结尾未闭合的列表或代码块也要输出
    flushList();
    if (codeLines) {
        blocks.push(
            <pre key={`code-${key++}`} className="overflow-auto rounded-medium border border-border bg-surface-secondary p-3">
                <code>{codeLines.join('\n')}</code>
            </pre>
        );
    }

    return <Fragment>{blocks}</Fragment>;
}
