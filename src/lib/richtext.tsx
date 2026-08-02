import { useEffect, useState, type ReactNode } from 'react';
import { Tooltip } from '@heroui/react';
import { useDataClient, useTables } from '../data/context';
import { text, type Table, type TableRow } from '../data/TableStore';

/**
 * 游戏内富文本解析与渲染。
 *
 * 数据表里的描述文本使用自定义标记语言：
 * - `<image image="路径" scale=1.5>` 行内小图标
 * - `<@样式名>内容</>` 文本样式（RichTextStyleTable 定义的配色/图标）
 * - `<#链接名>内容</>` 词条链接（HyperlinkTextTable 定义的悬停提示）
 * - 换行符渲染为 <br>
 *
 * 迁移自旧实现的 `window.parseText`（plugin/js/index-app.js），
 * 但返回 React 节点而不是 HTML 字符串。
 */

interface RichTextStyleDef {
    color: (string | null)[];
    image: (string | null)[];
    scale: number[];
}

export interface HyperlinkDef {
    name: string;
    desc: string;
    iconPath: string;
    styleid: string;
}

export interface RichTextConfig {
    hyperlinks: Record<string, HyperlinkDef>;
    styles: Record<string, RichTextStyleDef>;
}

interface StyleRow extends TableRow {
    preDef?: string[];
}

interface HyperlinkRow extends TableRow {
    name?: unknown;
    desc?: unknown;
    iconPath?: unknown;
    richTextId?: string;
}

/** 去掉 `/public/images/` 前缀并补 .png，得到表内图标的标准路径。 */
function normalizeTableImagePath(path: string): string {
    if (!path) return '';
    const value = String(path).replace(/^\/?public\/images\//, '');
    return `/public/images/${value}${value.includes('.') ? '' : '.png'}`;
}

function normalizeStyles(table: Table<StyleRow>): Record<string, RichTextStyleDef> {
    const result: Record<string, RichTextStyleDef> = {};
    for (const [id, row] of Object.entries(table)) {
        const style: RichTextStyleDef = { color: [], image: [], scale: [] };
        (row.preDef ?? []).slice(0, 2).forEach((definition, index) => {
            const color = String(definition).match(/<color=([^>]+)>/);
            const image = String(definition).match(/<image="([^"]+)"\s+scale=([0-9.]+)>/);
            if (color) style.color[index] = color[1] ?? null;
            if (image) {
                style.image[index] = normalizeTableImagePath(image[1] ?? '');
                style.scale[index] = Number(image[2] ?? 1);
            }
        });
        if (style.color.length || style.image.length || style.scale.length) result[id] = style;
    }
    return result;
}

function normalizeHyperlinks(table: Table<HyperlinkRow>): Record<string, HyperlinkDef> {
    const result: Record<string, HyperlinkDef> = {};
    for (const [id, row] of Object.entries(table)) {
        result[id] = {
            name: text(row.name),
            desc: text(row.desc),
            iconPath: normalizeTableImagePath(String(row.iconPath ?? '')),
            styleid: String(row.richTextId ?? '')
        };
    }
    return result;
}

export function useRichTextConfig(): RichTextConfig | null {
    const tables = useTables();
    const [config, setConfig] = useState<RichTextConfig | null>(null);

    useEffect(() => {
        let cancelled = false;
        void (async () => {
            try {
                const [links, styles] = await Promise.all([
                    tables.table<HyperlinkRow>('HyperlinkTextTable'),
                    tables.table<StyleRow>('RichTextStyleTable')
                ]);
                if (cancelled) return;
                setConfig({ hyperlinks: normalizeHyperlinks(links), styles: normalizeStyles(styles) });
            } catch {
                if (!cancelled) setConfig({ hyperlinks: {}, styles: {} });
            }
        })();
        return () => {
            cancelled = true;
        };
    }, [tables]);

    return config;
}

/** 扫描文本，把 `<image>`、`<@tag>`、`<#tag>` 标记解析成渲染节点。 */
function parseRichText(
    source: string,
    config: RichTextConfig,
    depth: number,
    resolveImage: (path: string) => string
): ReactNode[] {
    const nodes: ReactNode[] = [];
    let index = 0;
    const length = source.length;

    const pushText = (value: string) => {
        if (!value) return;
        const parts = value.split('\n');
        parts.forEach((part, partIndex) => {
            if (partIndex > 0) nodes.push(<br key={`br-${nodes.length}-${partIndex}`} />);
            if (part) nodes.push(part);
        });
    };

    while (index < length) {
        const char = source[index]!;
        if (char === '<') {
            if (source.slice(index, index + 6) === '<image') {
                const end = source.indexOf('>', index);
                if (end === -1) {
                    pushText(char);
                    index += 1;
                    continue;
                }
                const tagContent = source.slice(index + 1, end);
                const match = tagContent.match(/image="([^"]+)"\s*scale=([0-9.]+)/);
                if (match) {
                    let path = match[1] ?? '';
                    if (!path.includes('.')) path += '.png';
                    nodes.push(
                        <img
                            key={`img-${nodes.length}`}
                            alt=""
                            className="inline-block h-[1em] w-auto align-middle"
                            decoding="async"
                            loading="lazy"
                            src={resolveImage(`/public/images/${path}`)}
                            style={{ transform: `scale(${match[2] ?? 1})` }}
                            onError={event => {
                                event.currentTarget.style.display = 'none';
                            }}
                        />
                    );
                }
                index = end + 1;
                continue;
            }
            if (source[index + 1] === '@' || source[index + 1] === '#') {
                const prefix = source[index + 1]!;
                const tagNameEnd = source.indexOf('>', index);
                if (tagNameEnd === -1) {
                    pushText(char);
                    index += 1;
                    continue;
                }
                const tagName = source.slice(index + 2, tagNameEnd);
                let depthCounter = 1;
                let pos = tagNameEnd + 1;
                let inner = '';
                let closed = false;
                while (pos < length) {
                    if (source[pos] === '<') {
                        if (source.slice(pos, pos + 3) === '</>') {
                            depthCounter -= 1;
                            if (depthCounter === 0) {
                                inner = source.slice(tagNameEnd + 1, pos);
                                closed = true;
                                pos += 3;
                                break;
                            }
                            pos += 3;
                        } else if (source[pos + 1] === '@' || source[pos + 1] === '#' || source.slice(pos, pos + 6) === '<image') {
                            depthCounter += 1;
                            pos += 1;
                        } else {
                            pos += 1;
                        }
                    } else {
                        pos += 1;
                    }
                }
                if (!closed) {
                    pushText(source.slice(index, tagNameEnd + 1));
                    index = tagNameEnd + 1;
                    continue;
                }
                const innerNodes = parseRichText(inner, config, depth + 1, resolveImage);
                if (prefix === '@') {
                    const styleDef = config.styles[tagName];
                    if (!styleDef) {
                        nodes.push(
                            <span key={`s-${nodes.length}`} className={tagName.includes('info') ? 'text-muted' : undefined}>
                                {innerNodes}
                            </span>
                        );
                    } else {
                        const color = styleDef.color[1] ?? styleDef.color[0] ?? null;
                        const image = styleDef.image[1] ?? styleDef.image[0] ?? null;
                        const scale = styleDef.scale[1] ?? styleDef.scale[0] ?? 1;
                        nodes.push(
                            <span key={`s-${nodes.length}`} className="inline-flex items-center gap-0.5" style={color ? { color } : undefined}>
                                {image ? (
                                    <img
                                        alt=""
                                        className="inline-block"
                                        decoding="async"
                                        loading="lazy"
                                        src={resolveImage(image)}
                                        style={{ transform: `scale(${scale})` }}
                                        onError={event => {
                                            event.currentTarget.style.display = 'none';
                                        }}
                                    />
                                ) : null}
                                {innerNodes}
                            </span>
                        );
                    }
                } else {
                    // 二级以上的嵌套链接不再渲染成链接，避免 tooltip 套 tooltip
                    if (depth >= 2) {
                        nodes.push(<span key={`h-${nodes.length}`}>{innerNodes}</span>);
                    } else {
                        const def = config.hyperlinks[tagName];
                        const styleDef = def?.styleid ? config.styles[def.styleid] : undefined;
                        const color = styleDef?.color[1] ?? styleDef?.color[0] ?? null;
                        const image = styleDef?.image[1] ?? styleDef?.image[0] ?? null;
                        const scale = styleDef?.scale[1] ?? styleDef?.scale[0] ?? 1;
                        const content = (
                            <span
                                className="tag-hyperlink cursor-pointer underline decoration-dotted underline-offset-2"
                                style={color ? { color } : undefined}
                            >
                                {image ? (
                                    <img
                                        alt=""
                                        className="inline-block"
                                        decoding="async"
                                        loading="lazy"
                                        src={resolveImage(image)}
                                        style={{ transform: `scale(${scale})` }}
                                        onError={event => {
                                            event.currentTarget.style.display = 'none';
                                        }}
                                    />
                                ) : null}
                                {innerNodes}
                            </span>
                        );
                        nodes.push(
                            def ? (
                                <Tooltip.Root key={`h-${nodes.length}`} closeDelay={0} delay={0}>
                                    <Tooltip.Trigger>{content}</Tooltip.Trigger>
                                    <Tooltip.Content className="max-w-xs" offset={6}>
                                        <div className="space-y-1">
                                            {def.name ? (
                                                <p className="flex items-center gap-1 text-sm font-semibold">
                                                    {def.iconPath ? (
                                                        <img
                                                            alt=""
                                                            className="h-[1.2em] w-[1.2em]"
                                                            decoding="async"
                                                            loading="lazy"
                                                            src={resolveImage(def.iconPath)}
                                                            onError={event => {
                                                                event.currentTarget.style.display = 'none';
                                                            }}
                                                        />
                                                    ) : null}
                                                    {def.name}
                                                </p>
                                            ) : null}
                                            {def.desc ? (
                                                <p className="text-sm whitespace-pre-wrap text-muted">{def.desc}</p>
                                            ) : null}
                                        </div>
                                    </Tooltip.Content>
                                </Tooltip.Root>
                            ) : (
                                <span key={`h-${nodes.length}`}>{innerNodes}</span>
                            )
                        );
                    }
                }
                index = pos;
                continue;
            }
        }
        pushText(char);
        index += 1;
    }
    return nodes;
}

/** 渲染游戏内富文本。resolveImage 默认指向数据域图片解析。 */
export function RichText({ text: source, className }: { text: string | null | undefined; className?: string }) {
    const client = useDataClient();
    const config = useRichTextConfig();
    if (!source) return null;
    const normalized = String(source).replace(/\\r\\n|\\n|\\r/g, '\n').replace(/\r\n?/g, '\n');
    const nodes = config ? parseRichText(normalized, config, 0, path => client.dataSource.resolveImageUrl(path)) : null;
    return <span className={className}>{nodes ?? normalized}</span>;
}
