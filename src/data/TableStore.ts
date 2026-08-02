import type { DataClient } from './DataClient';
import type { DataVersionEntry } from './types';

const TABLE_ROOT = '/public/TableCfg/';

/** TableCfg 里的本地化文本引用：`id` 指向 I18nTextTable，`text` 是填充后的译文。 */
export interface TextRef {
    id: string;
    text: string;
}

export type TableRow = Record<string, unknown>;
/** 一张 TableCfg 表：以行 id 为键。 */
export type Table<T = TableRow> = Record<string, T>;

type I18nTextTable = Record<string, string>;

/**
 * 解析 TableCfg JSON，同时保住 Int64 文本 ID 的精度。
 *
 * 文本引用的 `id` 是有符号 Int64，超出 JS Number 的安全整数范围；
 * 直接 JSON.parse 会把 `-8323...123` 变成 `-8323...120` 之类，导致查不到译文。
 * 因此在 parse 前把 16 位以上的 id 数值改写成字符串。
 */
export function losslessParse<T>(text: string): T {
    return JSON.parse(text.replace(/("id"\s*:\s*)(-?\d{16,})(?=\s*[,}])/g, '$1"$2"')) as T;
}

/**
 * 递归填充文本引用。
 *
 * 形如 `{ id, text }` 且 `text` 为空的对象，用 I18nTextTable 里对应的译文补上。
 * 用 WeakSet 防御表内可能出现的循环引用。
 */
function hydrate<T>(value: T, i18n: I18nTextTable, seen = new WeakSet<object>()): T {
    if (!value || typeof value !== 'object') return value;
    const node = value as unknown as Record<string, unknown>;
    if (seen.has(node)) return value;
    seen.add(node);

    if (!Array.isArray(value) && 'id' in node && 'text' in node && !node.text) {
        node.text = i18n[String(node.id)] ?? '';
    }
    Object.values(node).forEach(child => hydrate(child, i18n, seen));
    return value;
}

/** 取文本引用的显示文本；已经是字符串时原样返回。 */
export function text(ref: unknown, fallback = ''): string {
    if (typeof ref === 'string') return ref;
    if (ref && typeof ref === 'object' && 'text' in ref) {
        return String((ref as TextRef).text || fallback || '');
    }
    return fallback;
}

/**
 * TableCfg 数据访问层。
 *
 * 负责按当前语言加载文本映射表、解析表数据并填充译文，结果按
 * `版本 + 语言 + 表名` 缓存在内存里，避免重复解析大表。
 */
export class TableStore {
    private readonly tableCache = new Map<string, Promise<Table>>();
    private readonly i18nCache = new Map<string, Promise<I18nTextTable>>();

    constructor(
        private readonly client: DataClient,
        /** 当前语言对应的 TableCfg 列名，如 CN / EN。 */
        private tableLanguage: string
    ) {}

    /** 语言切换后需要重新加载文本，缓存按语言分键，无需清空。 */
    setLanguage(tableLanguage: string): void {
        this.tableLanguage = tableLanguage;
    }

    private async fetchText(url: string): Promise<string> {
        const response = await this.client.fetch(url);
        if (!response.ok) throw new Error(`无法加载 ${url} (HTTP ${response.status})`);
        return response.text();
    }

    /** 固定版本的表要绕过当前数据源的版本目录，直接拼历史版本路径。 */
    private tableUrl(name: string, version?: DataVersionEntry): string {
        if (!version) return `${TABLE_ROOT}${name}.json`;
        const state = this.client.dataSource.getState();
        const baseUrl = state?.debugLocal ? state.defaultBaseUrl : state?.baseUrl;
        if (!baseUrl) throw new Error('数据源尚未准备完成');
        return new URL(`/${version.tableCfgPath}/${name}.json`, `${baseUrl}/`).href;
    }

    /**
     * 加载 I18nTextTable。
     *
     * 非中文语言会同时加载中文表作为兜底 —— 游戏数据里有大量条目尚未翻译，
     * 用空串覆盖会让界面出现大片空白，因此空值一律回落到中文。
     */
    private loadI18n(): Promise<I18nTextTable> {
        const suffix = this.tableLanguage;
        const cached = this.i18nCache.get(suffix);
        if (cached) return cached;

        const localized = this.fetchText(`${TABLE_ROOT}I18nTextTable_${suffix}.json`).then(
            raw => JSON.parse(raw) as I18nTextTable
        );

        const promise = (
            suffix === 'CN'
                ? localized
                : Promise.all([
                      localized,
                      this.fetchText(`${TABLE_ROOT}I18nTextTable_CN.json`).then(raw => JSON.parse(raw) as I18nTextTable)
                  ]).then(([current, chinese]) => ({
                      ...chinese,
                      ...Object.fromEntries(Object.entries(current).filter(([, value]) => value !== ''))
                  }))
        ).catch((error: unknown) => {
            // 失败时清掉缓存，下次访问可以重试
            this.i18nCache.delete(suffix);
            throw error;
        });

        this.i18nCache.set(suffix, promise);
        return promise;
    }

    /**
     * 读取一张 TableCfg 表。
     *
     * 表不存在时返回空对象而不是抛错 —— 历史版本可能缺少新表，
     * 各模块按空表处理即可正常降级。
     */
    table<T = TableRow>(name: string, version?: DataVersionEntry): Promise<Table<T>> {
        const cacheKey = `${version?.id ?? 'current'}:${this.tableLanguage}:${name}`;
        const cached = this.tableCache.get(cacheKey);
        if (cached) return cached as Promise<Table<T>>;

        const promise = Promise.all([
            this.fetchText(this.tableUrl(name, version))
                .catch((error: unknown) => {
                    console.warn(`表 ${name}${version ? `（版本 ${version.id}）` : ''} 不存在，按空表处理`, error);
                    return '{}';
                })
                .then(raw => losslessParse<Table>(raw)),
            this.loadI18n()
        ]).then(([data, i18n]) => hydrate(data, i18n));

        this.tableCache.set(cacheKey, promise);
        return promise as Promise<Table<T>>;
    }
}
