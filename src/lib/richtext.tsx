import { Fragment, useEffect, useState, type ReactNode } from 'react';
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

/**
 * 带配色/图标的行内文本片段。
 *
 * 只有存在图标时才用 `inline-flex` —— flex 容器内的文本不参与外层行盒换行，
 * 无条件套用会让长描述整段溢出不折行。纯配色走普通 `<span>`（可正常换行）。
 * color 施加在文字上而不是外层容器，避免图标（尤其用 currentColor 的）被染色。
 * 与旧实现的 `.textstyle-icon-text` 结构一致。
 */
function StyledSpan({
    children,
    className,
    color,
    image,
    resolveImage,
    scale
}: {
    children: ReactNode;
    className?: string;
    color: string | null;
    image: string | null;
    resolveImage: (path: string) => string;
    scale: number;
}) {
    const textStyle = color ? { color } : undefined;

    if (!image) {
        return (
            <span className={className} style={textStyle}>
                {children}
            </span>
        );
    }

    return (
        <span className="inline-flex items-baseline gap-0.5">
            <img
                alt=""
                className="inline-block self-center"
                decoding="async"
                loading="lazy"
                src={resolveImage(image)}
                style={{ transform: `scale(${scale})` }}
                onError={event => {
                    event.currentTarget.style.display = 'none';
                }}
            />
            <span className={className} style={textStyle}>
                {children}
            </span>
        </span>
    );
}

/**
 * 扫描文本，把 `<image>`、`<@tag>`、`<#tag>` 标记解析成渲染节点。
 *
 * `renderText` 可以接管纯文本段的渲染 —— 占位符计算靠它挂进来。必须由外层
 * 富文本先分词、再处理文本段，不能反过来：描述里存在
 * `<@ba.vup>{atk*0.5:0%}</>` 这种占位符嵌在标签内部的写法，
 * 若先按占位符切分，开合标签会落进不同的片段而无法配对。
 */
function parseRichText(
    source: string,
    config: RichTextConfig,
    depth: number,
    resolveImage: (path: string) => string,
    renderText?: (text: string, key: string) => ReactNode
): ReactNode[] {
    const nodes: ReactNode[] = [];
    let index = 0;
    const length = source.length;

    // 普通字符先攒在缓冲区，遇到标记或结尾再一次性产出。
    // 逐字符 push 会让一段几百字的描述产生同等数量的 React 子节点。
    let buffer = '';
    const flush = () => {
        if (!buffer) return;
        const parts = buffer.split('\n');
        parts.forEach((part, partIndex) => {
            if (partIndex > 0) nodes.push(<br key={`br-${nodes.length}`} />);
            if (part) {
                nodes.push(renderText ? renderText(part, `txt-${nodes.length}`) : part);
            }
        });
        buffer = '';
    };

    while (index < length) {
        const char = source[index]!;
        if (char === '<') {
            if (source.slice(index, index + 6) === '<image') {
                const end = source.indexOf('>', index);
                if (end === -1) {
                    buffer += char;
                    index += 1;
                    continue;
                }
                const tagContent = source.slice(index + 1, end);
                const match = tagContent.match(/image="([^"]+)"\s*scale=([0-9.]+)/);
                if (match) {
                    let path = match[1] ?? '';
                    if (!path.includes('.')) path += '.png';
                    flush();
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
                    buffer += char;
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
                    buffer += source.slice(index, tagNameEnd + 1);
                    index = tagNameEnd + 1;
                    continue;
                }
                flush();
                const innerNodes = parseRichText(inner, config, depth + 1, resolveImage, renderText);
                const key = `t-${nodes.length}`;
                if (prefix === '@') {
                    const styleDef = config.styles[tagName];
                    if (!styleDef) {
                        // 旧版：无样式定义时直接返回内容，只有 info 类标签走灰字
                        nodes.push(
                            tagName.includes('info') ? (
                                <span key={key} className="text-muted">
                                    {innerNodes}
                                </span>
                            ) : (
                                <Fragment key={key}>{innerNodes}</Fragment>
                            )
                        );
                    } else {
                        const color = styleDef.color[1] ?? styleDef.color[0] ?? null;
                        const image = styleDef.image[1] ?? styleDef.image[0] ?? null;
                        const scale = styleDef.scale[1] ?? styleDef.scale[0] ?? 1;
                        nodes.push(
                            <StyledSpan
                                key={key}
                                color={color}
                                image={image}
                                resolveImage={resolveImage}
                                scale={scale}
                            >
                                {innerNodes}
                            </StyledSpan>
                        );
                    }
                } else if (depth >= 2) {
                    // 二级以上的嵌套链接不再渲染成链接，避免 tooltip 套 tooltip
                    nodes.push(<Fragment key={key}>{innerNodes}</Fragment>);
                } else {
                    const def = config.hyperlinks[tagName];
                    if (!def) {
                        nodes.push(<Fragment key={key}>{innerNodes}</Fragment>);
                    } else {
                        const styleDef = def.styleid ? config.styles[def.styleid] : undefined;
                        const color = styleDef?.color[1] ?? styleDef?.color[0] ?? null;
                        const image = styleDef?.image[1] ?? styleDef?.image[0] ?? null;
                        const scale = styleDef?.scale[1] ?? styleDef?.scale[0] ?? 1;
                        const content = (
                            <StyledSpan
                                className="tag-hyperlink cursor-pointer underline decoration-dotted underline-offset-2"
                                color={color}
                                image={image}
                                resolveImage={resolveImage}
                                scale={scale}
                            >
                                {innerNodes}
                            </StyledSpan>
                        );
                        nodes.push(
                            <Tooltip.Root key={key} closeDelay={0} delay={0}>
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
                        );
                    }
                }
                index = pos;
                continue;
            }
        }
        buffer += char;
        index += 1;
    }
    flush();
    return nodes;
}

/** 渲染游戏内富文本。resolveImage 默认指向数据域图片解析。 */
export function RichText({
    text: source,
    className,
    renderText
}: {
    text: string | null | undefined;
    className?: string;
    /**
     * 接管纯文本段的渲染。占位符计算走这里 —— 富文本必须先分词，
     * 否则 `<@tag>{expr}</>` 这类嵌套写法的标签会被切散。
     */
    renderText?: (text: string, key: string) => ReactNode;
}) {
    const client = useDataClient();
    const config = useRichTextConfig();
    if (!source) return null;
    const normalized = String(source).replace(/\\r\\n|\\n|\\r/g, '\n').replace(/\r\n?/g, '\n');
    const nodes = config
        ? parseRichText(normalized, config, 0, path => client.dataSource.resolveImageUrl(path), renderText)
        : null;
    // 配置未就绪时退回纯文本，但仍让 renderText 有机会处理占位符
    const fallback = renderText ? renderText(normalized, 'txt-fallback') : normalized;
    return <span className={className}>{nodes ?? fallback}</span>;
}
