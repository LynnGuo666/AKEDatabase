import { progressStore, type ProgressSource } from './progress';
import {
    clearResponses,
    openDatabase,
    prepareDatabase,
    readRecord,
    responseFromRecord,
    safeResponseHeaders,
    writeRecord,
    type CachedResponse
} from './responseCache';
import { DataSource, classify } from './dataSource';
import type { BootstrapVersion } from './types';

/**
 * 带三层缓存的数据请求器。
 *
 * 请求路径：内存 → IndexedDB → 网络。同一个键上的并发请求会合并成一次网络
 * 请求（pendingRequests），避免多个模块同时加载同一张表时重复下载。
 */
export class DataClient {
    readonly dataSource: DataSource;
    readonly ready: Promise<void>;

    private readonly bootstrap: BootstrapVersion;
    private readonly appVersion: string;
    private readonly forceRefreshTimestamp: string;

    private readonly memoryResponses = new Map<string, CachedResponse>();
    private readonly pendingRequests = new Map<string, Promise<{ record: CachedResponse; source: ProgressSource }>>();
    private databasePromise: Promise<IDBDatabase | null>;

    constructor(bootstrap: BootstrapVersion, forceRefreshTimestamp = '') {
        this.bootstrap = bootstrap;
        this.appVersion = String(bootstrap.appversion || '1');
        // debug 模式下每次启动都用新时间戳，等效于强制绕过所有缓存
        this.forceRefreshTimestamp = forceRefreshTimestamp || (bootstrap.debugmode === true ? String(Date.now()) : '');
        this.dataSource = new DataSource(bootstrap);

        this.databasePromise = openDatabase().then(db =>
            // 初始化超时就当作没有缓存，不能让启动卡在 IndexedDB 上
            Promise.race([
                prepareDatabase(db, this.appVersion, bootstrap.debugmode === true),
                new Promise<null>(resolve => window.setTimeout(() => resolve(null), 5000))
            ])
        );

        this.ready = this.dataSource.ready.then(() => undefined);
    }

    private get forceRefresh(): boolean {
        return Boolean(this.forceRefreshTimestamp);
    }

    /** 去掉 `t`/`v` 这类版本参数，得到稳定的缓存键。 */
    private normalizeUrl(resource: string | Request): URL {
        const raw = typeof resource === 'string' ? resource : resource.url;
        const url = new URL(raw, window.location.href);
        url.searchParams.delete('t');
        url.searchParams.delete('v');
        return url;
    }

    /** 只持久化幂等的公共 GET 响应；带 Range/Authorization 的请求不缓存。 */
    private shouldPersist(request: Request): boolean {
        if (request.method !== 'GET') return false;
        if (request.headers.has('Range') || request.headers.has('Authorization')) return false;
        return ['table', 'shared', 'site-public'].includes(classify(request).type);
    }

    /**
     * 读取响应体并上报进度。
     * 没有 Content-Length 时 total 为 0，UI 显示不确定进度。
     */
    private async readWithProgress(response: Response, progressId: number): Promise<Blob> {
        const totalHeader = Number(response.headers.get('Content-Length') || 0);
        const total = Number.isFinite(totalHeader) && totalHeader > 0 ? totalHeader : 0;

        if (!response.body) {
            const blob = await response.blob();
            progressStore.update(progressId, blob.size, blob.size);
            return blob;
        }

        const reader = response.body.getReader();
        const chunks: BlobPart[] = [];
        let loaded = 0;
        for (;;) {
            const { done, value } = await reader.read();
            if (done) break;
            if (value) {
                chunks.push(value as BlobPart);
                loaded += value.byteLength;
                progressStore.update(progressId, loaded, total);
            }
        }
        const type = response.headers.get('Content-Type') || 'application/octet-stream';
        return new Blob(chunks, { type });
    }

    /**
     * 请求数据资源。签名与 fetch 兼容，返回值也是标准 Response，
     * 因此调用方可以直接 `.json()` / `.text()`。
     */
    fetch = async (resource: string | Request, init?: RequestInit): Promise<Response> => {
        await this.dataSource.ready;

        const request = new Request(resource, init);
        const resourceType = classify(request).type;
        const resolvedUrl = this.dataSource.resolveUrl(request.url);

        if (!this.shouldPersist(request)) {
            // 不缓存的公共资源仍要走数据域并带上版本参数
            if (['table', 'shared', 'site-public'].includes(resourceType)) {
                const publicUrl = new URL(resolvedUrl);
                if (resourceType === 'site-public') publicUrl.searchParams.set('v', this.appVersion);
                if (this.forceRefresh) publicUrl.searchParams.set('t', this.forceRefreshTimestamp);
                return fetch(new Request(publicUrl.href, request), this.forceRefresh ? { cache: 'no-store' } : undefined);
            }
            return fetch(request);
        }

        const canonical = this.normalizeUrl(resolvedUrl);
        const canonicalUrl = canonical.origin + canonical.pathname + canonical.search;
        const cacheVersion = this.dataSource.cacheNamespace(request, this.appVersion);
        const key = `${cacheVersion}|${canonicalUrl}`;

        if (!this.forceRefresh) {
            const memory = this.memoryResponses.get(key);
            if (memory) {
                // 命中内存时也走一次进度，便于 UI 显示来源
                const progressId = progressStore.begin(canonicalUrl, 'memory');
                progressStore.update(progressId, memory.body.size, memory.body.size);
                progressStore.finish(progressId, false);
                return responseFromRecord(memory);
            }

            const pending = this.pendingRequests.get(key);
            if (pending) {
                const result = await this.waitForShared(pending, request.signal);
                return responseFromRecord(result.record);
            }
        }

        const progressId = progressStore.begin(canonicalUrl, 'cache');

        if (!this.pendingRequests.has(key)) {
            const loadPromise = this.loadRecord({
                key,
                cacheVersion,
                canonicalUrl,
                resolvedUrl,
                resourceType,
                request,
                progressId
            });
            this.pendingRequests.set(key, loadPromise);
            void loadPromise.finally(() => this.pendingRequests.delete(key)).catch(() => {});
        }

        try {
            const result = await this.waitForShared(this.pendingRequests.get(key)!, request.signal);
            progressStore.setSource(progressId, result.source);
            progressStore.finish(progressId, result.record.status >= 400);
            return responseFromRecord(result.record);
        } catch (error) {
            progressStore.finish(progressId, true);
            throw error;
        }
    };

    private async loadRecord(options: {
        key: string;
        cacheVersion: string;
        canonicalUrl: string;
        resolvedUrl: string;
        resourceType: string;
        request: Request;
        progressId: number;
    }): Promise<{ record: CachedResponse; source: ProgressSource }> {
        const { key, cacheVersion, canonicalUrl, resolvedUrl, resourceType, request, progressId } = options;
        const db = await this.databasePromise;

        const cached = this.forceRefresh ? null : await readRecord(db, key);
        if (cached) {
            this.memoryResponses.set(key, cached);
            progressStore.update(progressId, cached.body.size, cached.body.size);
            progressStore.setSource(progressId, 'indexeddb');
            return { record: cached, source: 'indexeddb' };
        }

        progressStore.setSource(progressId, 'network');
        const requestUrl = new URL(resolvedUrl);
        if (resourceType === 'site-public') requestUrl.searchParams.set('v', this.appVersion);
        if (this.forceRefresh) requestUrl.searchParams.set('t', this.forceRefreshTimestamp);

        const response = await fetch(requestUrl.href, {
            method: request.method,
            headers: new Headers(request.headers),
            credentials: request.credentials,
            mode: request.mode,
            redirect: request.redirect,
            referrerPolicy: request.referrerPolicy,
            integrity: request.integrity,
            cache: this.forceRefresh ? 'no-store' : request.cache === 'default' ? 'no-cache' : request.cache
        });

        // 错误响应照常返回给调用方，但不写入缓存（避免把 404 固化下来）
        if (!response.ok || response.status !== 200) {
            const body = await response.blob();
            return {
                record: {
                    key,
                    cacheVersion,
                    url: canonicalUrl,
                    body,
                    status: response.status,
                    statusText: response.statusText,
                    headers: safeResponseHeaders(response),
                    contentType: response.headers.get('Content-Type') || body.type || 'application/octet-stream',
                    storedAt: Date.now()
                },
                source: 'network'
            };
        }

        const body = await this.readWithProgress(response, progressId);
        const record: CachedResponse = {
            key,
            cacheVersion,
            url: canonicalUrl,
            body,
            status: response.status,
            statusText: response.statusText,
            headers: safeResponseHeaders(response),
            contentType: response.headers.get('Content-Type') || body.type || 'application/octet-stream',
            storedAt: Date.now()
        };
        this.memoryResponses.set(key, record);
        void writeRecord(db, record);
        return { record, source: 'network' };
    }

    /**
     * 等待共享的进行中请求，同时尊重调用方自己的 AbortSignal。
     * 注意：取消只影响当前调用方，共享请求本身继续完成，因为其他调用方还在等。
     */
    private waitForShared<T>(promise: Promise<T>, signal: AbortSignal | null): Promise<T> {
        if (!signal) return promise;
        if (signal.aborted) return Promise.reject(new DOMException('The operation was aborted.', 'AbortError'));
        return new Promise<T>((resolve, reject) => {
            const abort = () => reject(new DOMException('The operation was aborted.', 'AbortError'));
            signal.addEventListener('abort', abort, { once: true });
            promise.then(resolve, reject).finally(() => signal.removeEventListener('abort', abort));
        });
    }

    /** 取 JSON 资源。404 等错误会抛出，调用方决定是否容错。 */
    async json<T>(path: string, init?: RequestInit): Promise<T> {
        const response = await this.fetch(path, init);
        if (!response.ok) throw new Error(`无法加载 ${path} (HTTP ${response.status})`);
        return (await response.json()) as T;
    }

    /** 清空内存与 IndexedDB 响应缓存，用于设置里的“强制刷新网页缓存”。 */
    async clearCache(): Promise<boolean> {
        this.memoryResponses.clear();
        const db = await this.databasePromise;
        return clearResponses(db);
    }

    getBootstrap(): BootstrapVersion {
        return this.bootstrap;
    }
}
