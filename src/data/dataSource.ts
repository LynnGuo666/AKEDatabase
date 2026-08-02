import { storage } from '../lib/storage';
import type {
    BootstrapVersion,
    ClassifiedResource,
    DataManifest,
    DataSourceState,
    DataVersionEntry,
    ManifestSource,
    VersionComparison
} from './types';

const BASE_URL_KEY = 'akedata-data-base-url';
const VERSION_KEY = 'akedata-data-version';
const MANIFEST_CACHE_PREFIX = 'akedata-data-manifest:';

const PRODUCTION_DATA_BASE_URL = 'https://data.akedata.wiki';

/** 去掉末尾斜杠、query 与 hash，得到可作为缓存键的规范化数据域。 */
export function normalizeBaseUrl(value: string | null | undefined): string {
    const raw = String(value ?? '').trim();
    const url = new URL(raw || window.location.origin, window.location.href);
    if (!/^https?:$/.test(url.protocol)) throw new Error('数据请求域名仅支持 HTTP 或 HTTPS');
    url.pathname = url.pathname.replace(/\/+$/, '') || '/';
    url.search = '';
    url.hash = '';
    return url.href.replace(/\/$/, '');
}

/** 校验对象前缀，拒绝 `..` 以免被清单内容穿越到其他目录。 */
function normalizeObjectPath(value: unknown): string {
    const path = String(value ?? '')
        .replace(/^\/+/, '')
        .replace(/\/+$/, '');
    if (!path || path.split('/').includes('..')) throw new Error(`无效的数据目录：${String(value)}`);
    return path;
}

/**
 * 校验并冻结 manifest。清单来自远端，格式不对时必须明确失败，
 * 否则后面的 URL 拼接会静默指向错误路径。
 */
export function validateManifest(value: unknown): DataManifest {
    const raw = value as Partial<DataManifest> | null;
    if (!raw || raw.schemaVersion !== 1 || !Array.isArray(raw.versions) || raw.versions.length === 0) {
        throw new Error('版本清单格式无效');
    }

    const ids = new Set<string>();
    const versions = raw.versions.map((item): DataVersionEntry => {
        const gameVersion = String(item?.gameVersion ?? '').trim();
        const hotfixVersion = String(item?.hotfixVersion ?? '').trim();
        const id = String(item?.id ?? `${gameVersion}@${hotfixVersion}`).trim();
        if (!gameVersion || !hotfixVersion || !id || ids.has(id)) {
            throw new Error(`版本条目无效或重复：${id}`);
        }
        ids.add(id);
        return Object.freeze({
            id,
            gameVersion,
            hotfixVersion,
            tableCfgPath: normalizeObjectPath(item.tableCfgPath),
            publishedAt: String(item.publishedAt ?? '')
        });
    });

    const latest = String(raw.latest ?? '');
    if (!ids.has(latest)) throw new Error(`latest 指向不存在的版本：${latest}`);

    return Object.freeze({
        schemaVersion: 1 as const,
        latest,
        sharedRevision: String(raw.sharedRevision || raw.updatedAt || '1'),
        updatedAt: String(raw.updatedAt ?? ''),
        versions: Object.freeze(versions)
    });
}

/** 本地开发且没有 manifest.json 时使用的兜底清单，对应未版本化的 public/TableCfg。 */
function fallbackManifest(bootstrap: BootstrapVersion): DataManifest {
    const id = 'local@local';
    return validateManifest({
        schemaVersion: 1,
        latest: id,
        sharedRevision: 'local',
        updatedAt: bootstrap.updatedAt ?? '',
        versions: [
            {
                id,
                gameVersion: 'local',
                hotfixVersion: 'local',
                tableCfgPath: 'public/TableCfg',
                publishedAt: bootstrap.updatedAt ?? ''
            }
        ]
    });
}

function isLocalDataSource(baseUrl: string): boolean {
    const url = new URL(baseUrl);
    return url.origin === window.location.origin || ['localhost', '127.0.0.1', '::1'].includes(url.hostname);
}

/** 按数字段比较游戏版本号（1.4.10 > 1.4.9），无法比较时退回字典序。 */
function compareGameVersions(a: string, b: string): number {
    const aParts = String(a ?? '').split('.').map(Number);
    const bParts = String(b ?? '').split('.').map(Number);
    const length = Math.max(aParts.length, bParts.length);
    for (let index = 0; index < length; index += 1) {
        const difference = (aParts[index] || 0) - (bParts[index] || 0);
        if (difference) return difference;
    }
    return String(a ?? '').localeCompare(String(b ?? ''), 'en');
}

/** 找出上一个游戏版本中发布时间最新的 Hotfix，作为版本间 diff 的基线。 */
function findLatestComparison(manifest: DataManifest): VersionComparison | null {
    const current = manifest.versions.find(item => item.id === manifest.latest);
    if (!current || current.gameVersion === 'local') return null;

    const previousGameVersion = Array.from(new Set(manifest.versions.map(item => item.gameVersion)))
        .filter(gameVersion => compareGameVersions(gameVersion, current.gameVersion) < 0)
        .sort((a, b) => compareGameVersions(b, a))[0];
    if (!previousGameVersion) return null;

    const baseline = manifest.versions
        .filter(item => item.gameVersion === previousGameVersion)
        .sort((a, b) => String(b.publishedAt).localeCompare(String(a.publishedAt), 'en'))[0];

    return baseline ? Object.freeze({ current, baseline }) : null;
}

async function loadManifest(
    baseUrl: string,
    manifestPath: string,
    localFallbackBaseUrl: string | null,
    bootstrap: BootstrapVersion
): Promise<{ manifest: DataManifest; source: ManifestSource; error?: unknown }> {
    const cacheKey = `${MANIFEST_CACHE_PREFIX}${baseUrl}`;
    const url = new URL(manifestPath, `${baseUrl}/`);
    url.searchParams.set('t', String(Date.now()));

    try {
        const response = await fetch(url.href, { cache: 'no-store' });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const manifest = validateManifest(await response.json());
        storage.set(cacheKey, JSON.stringify(manifest));
        return { manifest, source: 'network' };
    } catch (error) {
        // 网络失败时优先用上次成功的清单，保证离线仍可浏览已缓存数据
        const cached = storage.get(cacheKey);
        if (cached) {
            try {
                return { manifest: validateManifest(JSON.parse(cached)), source: 'cache', error };
            } catch {
                // 缓存本身损坏，继续往下走兜底逻辑
            }
        }
        if (localFallbackBaseUrl && isLocalDataSource(localFallbackBaseUrl)) {
            console.warn(`无法读取 ${url.origin} 的版本清单，使用本地未版本化数据。`, error);
            return { manifest: fallbackManifest(bootstrap), source: 'fallback', error };
        }
        throw new Error(`无法读取 ${url.origin} 的版本清单，且没有可用的缓存清单`);
    }
}

/**
 * 按路径前缀给资源分类，决定它请求哪个域、用哪个缓存命名空间。
 * 分类规则必须与 R2 的对象布局保持一致。
 */
export function classify(resource: string | URL | Request): ClassifiedResource {
    const href = typeof resource === 'string' ? resource : resource instanceof URL ? resource.href : resource.url;
    const url = new URL(href, window.location.href);
    if (url.origin !== window.location.origin) return { type: 'external', url };
    if (url.pathname.startsWith('/public/TableCfg/')) return { type: 'table', url };
    if (url.pathname.startsWith('/public/Json/')) return { type: 'shared', url };
    if (url.pathname.startsWith('/public/images/')) return { type: 'shared', url };
    if (url.pathname.startsWith('/public/')) return { type: 'site-public', url };
    return { type: 'other', url };
}

export class DataSource {
    private state: DataSourceState | null = null;

    readonly ready: Promise<DataSourceState>;

    private readonly bootstrap: BootstrapVersion;
    private readonly debugLocalMode: boolean;
    private readonly defaultBaseUrl: string;
    private readonly localBaseUrl: string;
    private readonly manifestPath: string;

    /**
     * 图片地址解析结果缓存。
     *
     * 列表渲染会对同一批图标反复调用 resolveImageUrl，而每次都要 new URL()
     * 解析两次（classify + resolveUrl）。图标路径是有限集合，缓存后滚动
     * 长列表时省掉大量重复解析。数据源变更会重建整个应用，无需失效逻辑。
     */
    private readonly imageUrlCache = new Map<string, string>();

    constructor(bootstrap: BootstrapVersion) {
        this.bootstrap = bootstrap;
        this.debugLocalMode = bootstrap.debugmode === true;
        this.defaultBaseUrl = normalizeBaseUrl(bootstrap.dataBaseUrl || PRODUCTION_DATA_BASE_URL);
        this.localBaseUrl = normalizeBaseUrl(window.location.origin);
        this.manifestPath = String(bootstrap.dataManifestPath || '/manifest.json');
        this.ready = this.initialize();
    }

    getState(): DataSourceState | null {
        return this.state;
    }

    private async initialize(): Promise<DataSourceState> {
        let selection = storage.get(VERSION_KEY, 'latest') ?? 'latest';

        let baseUrl: string;
        if (this.debugLocalMode) {
            // 调试模式下 latest 读同源本地数据，固定版本仍走生产域取历史数据
            baseUrl = selection === 'latest' ? this.localBaseUrl : this.defaultBaseUrl;
        } else {
            try {
                baseUrl = normalizeBaseUrl(storage.get(BASE_URL_KEY, this.defaultBaseUrl));
            } catch {
                storage.remove(BASE_URL_KEY);
                baseUrl = this.defaultBaseUrl;
            }
        }

        const manifestBaseUrl = this.debugLocalMode ? this.defaultBaseUrl : baseUrl;
        const localFallbackBaseUrl =
            this.debugLocalMode && selection === 'latest'
                ? this.localBaseUrl
                : isLocalDataSource(baseUrl)
                  ? baseUrl
                  : null;

        const loaded = await loadManifest(manifestBaseUrl, this.manifestPath, localFallbackBaseUrl, this.bootstrap);

        const selectedId = selection === 'latest' ? loaded.manifest.latest : selection;
        let selected = loaded.manifest.versions.find(item => item.id === selectedId);
        if (!selected) {
            // 存的版本已从清单中移除，回落到 latest 并纠正本地设置
            selection = 'latest';
            selected = loaded.manifest.versions.find(item => item.id === loaded.manifest.latest)!;
            storage.set(VERSION_KEY, selection);
        }

        const debugLocal = this.debugLocalMode && selection === 'latest';
        if (debugLocal) {
            selected = Object.freeze({ ...selected, tableCfgPath: 'public/TableCfg' });
        }

        this.state = Object.freeze({
            baseUrl,
            defaultBaseUrl: this.defaultBaseUrl,
            localBaseUrl: this.localBaseUrl,
            manifest: loaded.manifest,
            manifestSource: loaded.source,
            selection,
            selected,
            comparison: selection === 'latest' ? findLatestComparison(loaded.manifest) : null,
            debugMode: this.debugLocalMode,
            debugLocal
        });

        return this.state;
    }

    /**
     * 把站点内的 `/public/**` 路径解析为实际请求地址。
     * table/shared 指向数据域，其余保持站点自身域。
     */
    resolveUrl(resource: string | URL | Request): string {
        const result = classify(resource);
        const state = this.state;
        if (!state || (result.type !== 'table' && result.type !== 'shared')) return result.url.href;

        const target = new URL(`${state.baseUrl}/`);
        if (result.type === 'table') {
            const suffix = result.url.pathname.slice('/public/TableCfg/'.length);
            target.pathname = `/${state.selected.tableCfgPath}/${suffix}`.replace(/\/+/g, '/');
        } else {
            target.pathname = result.url.pathname;
            // Json/images 没有版本目录，用 sharedRevision 做缓存失效
            target.searchParams.set('v', state.manifest.sharedRevision);
        }
        result.url.searchParams.forEach((value, key) => target.searchParams.set(key, value));
        return target.href;
    }

    /**
     * 解析图片地址。React 下由组件显式调用（旧实现靠猴补丁改写 DOM 属性）。
     * 非 `/public/images/**` 的地址原样返回，外链不受影响。
     */
    resolveImageUrl(value: string | null | undefined): string {
        const raw = String(value ?? '').trim();
        if (!raw) return raw;

        const cached = this.imageUrlCache.get(raw);
        if (cached !== undefined) return cached;

        const result = classify(raw);
        const resolved =
            result.type === 'shared' && result.url.pathname.startsWith('/public/images/')
                ? this.resolveUrl(raw)
                : raw;

        // 数据源就绪前解析出的地址不带版本参数，不能缓存
        if (this.state) this.imageUrlCache.set(raw, resolved);
        return resolved;
    }

    /** 缓存命名空间：table 跟随 Hotfix，shared 跟随 sharedRevision，站点资源跟随 appversion。 */
    cacheNamespace(resource: string | URL | Request, appVersion?: string): string {
        const result = classify(resource);
        const state = this.state;
        if (!state) return `site|${appVersion || '1'}`;
        if (result.type === 'table') return `table|${state.baseUrl}|${state.selected.hotfixVersion}`;
        if (result.type === 'shared') return `shared|${state.baseUrl}|${state.manifest.sharedRevision}`;
        return `site|${window.location.origin}|${appVersion || '1'}`;
    }

    /** 写入数据源设置。返回是否需要重新加载数据才能生效。 */
    async configure({ baseUrl, selection }: { baseUrl?: string; selection?: string }): Promise<boolean> {
        const normalizedBase = normalizeBaseUrl(baseUrl || this.defaultBaseUrl);
        const nextSelection = String(selection || 'latest');
        if (!this.debugLocalMode) {
            // 与默认值相同就删除键，避免把默认域固化进 localStorage
            if (normalizedBase === this.defaultBaseUrl) storage.remove(BASE_URL_KEY);
            else storage.set(BASE_URL_KEY, normalizedBase);
        }
        storage.set(VERSION_KEY, nextSelection);
        return (
            nextSelection !== this.state?.selection ||
            (!this.debugLocalMode && normalizedBase !== this.state?.baseUrl)
        );
    }

    reset(): void {
        storage.remove(BASE_URL_KEY);
        storage.set(VERSION_KEY, 'latest');
    }
}
