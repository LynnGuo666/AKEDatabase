/**
 * IndexedDB 响应缓存。
 *
 * 只缓存 GET 的 table / shared / site-public 响应。缓存键包含命名空间
 * （由数据域 + Hotfix 或 sharedRevision 决定），因此多个游戏版本可以共存，
 * 切换版本不会互相污染。IndexedDB 不可用时全部降级为内存缓存 + 普通请求。
 */

const DB_NAME = 'akedata-data-cache';
const DB_VERSION = 2;
const RESPONSE_STORE = 'responses';
const META_STORE = 'meta';

export interface CachedResponse {
    key: string;
    cacheVersion: string;
    url: string;
    body: Blob;
    status: number;
    statusText: string;
    headers: [string, string][];
    contentType: string;
    storedAt: number;
}

function idbRequest<T>(request: IDBRequest<T>): Promise<T> {
    return new Promise((resolve, reject) => {
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
}

/**
 * 打开数据库。任何失败（不支持、被阻塞、超时）都返回 null 而不抛错 ——
 * 缓存是可选优化，不能阻断应用启动。
 */
export function openDatabase(): Promise<IDBDatabase | null> {
    if (!('indexedDB' in window)) return Promise.resolve(null);

    return new Promise(resolve => {
        const timeout = window.setTimeout(() => resolve(null), 3000);
        let request: IDBOpenDBRequest;
        try {
            request = indexedDB.open(DB_NAME, DB_VERSION);
        } catch {
            window.clearTimeout(timeout);
            resolve(null);
            return;
        }

        request.onupgradeneeded = event => {
            const db = request.result;
            if (!db.objectStoreNames.contains(RESPONSE_STORE)) {
                const store = db.createObjectStore(RESPONSE_STORE, { keyPath: 'key' });
                store.createIndex('cacheVersion', 'cacheVersion', { unique: false });
                store.createIndex('url', 'url', { unique: false });
            }
            if (!db.objectStoreNames.contains(META_STORE)) {
                db.createObjectStore(META_STORE, { keyPath: 'key' });
            }
            // v1 的记录结构与现在不兼容，升级时直接清空
            if (event.oldVersion < 2 && db.objectStoreNames.contains(RESPONSE_STORE)) {
                request.transaction?.objectStore(RESPONSE_STORE).clear();
            }
        };
        const settle = (value: IDBDatabase | null) => {
            window.clearTimeout(timeout);
            resolve(value);
        };
        request.onsuccess = () => settle(request.result);
        request.onerror = () => settle(null);
        request.onblocked = () => settle(null);
    });
}

/** 写入元信息；debug 模式下顺带清空响应缓存，保证每次刷新都读新数据。 */
export async function prepareDatabase(
    db: IDBDatabase | null,
    appVersion: string,
    debugMode: boolean
): Promise<IDBDatabase | null> {
    if (!db) return null;
    try {
        await new Promise<void>((resolve, reject) => {
            const tx = db.transaction([RESPONSE_STORE, META_STORE], 'readwrite');
            if (debugMode) tx.objectStore(RESPONSE_STORE).clear();
            tx.objectStore(META_STORE).put({ key: 'activeAppVersion', value: appVersion });
            tx.objectStore(META_STORE).put({ key: 'lastPreparedAt', value: Date.now() });
            tx.oncomplete = () => resolve();
            tx.onerror = () => reject(tx.error);
            tx.onabort = () => reject(tx.error);
        });
        return db;
    } catch (error) {
        console.warn('IndexedDB 缓存初始化失败，本次访问使用网络缓存。', error);
        return null;
    }
}

export async function readRecord(db: IDBDatabase | null, key: string): Promise<CachedResponse | null> {
    if (!db) return null;
    try {
        const tx = db.transaction(RESPONSE_STORE, 'readonly');
        const record = await idbRequest<CachedResponse | undefined>(tx.objectStore(RESPONSE_STORE).get(key));
        return record ?? null;
    } catch {
        return null;
    }
}

export async function writeRecord(db: IDBDatabase | null, record: CachedResponse): Promise<void> {
    if (!db) return;
    try {
        await new Promise<void>((resolve, reject) => {
            const tx = db.transaction(RESPONSE_STORE, 'readwrite');
            tx.objectStore(RESPONSE_STORE).put(record);
            tx.oncomplete = () => resolve();
            tx.onerror = () => reject(tx.error);
            tx.onabort = () => reject(tx.error);
        });
    } catch (error) {
        // 配额耗尽等情况下放弃缓存即可，不影响本次响应
        console.warn(`无法缓存 ${record.url}`, error);
    }
}

export async function clearResponses(db: IDBDatabase | null): Promise<boolean> {
    if (!db) return false;
    try {
        await new Promise<void>((resolve, reject) => {
            const tx = db.transaction(RESPONSE_STORE, 'readwrite');
            tx.objectStore(RESPONSE_STORE).clear();
            tx.oncomplete = () => resolve();
            tx.onerror = () => reject(tx.error);
            tx.onabort = () => reject(tx.error);
        });
        return true;
    } catch {
        return false;
    }
}

/** 从缓存记录重建 Response，供调用方按普通 fetch 结果使用。 */
export function responseFromRecord(record: CachedResponse): Response {
    return new Response(record.body, {
        status: record.status || 200,
        statusText: record.statusText || '',
        headers: record.headers?.length ? record.headers : { 'Content-Type': record.contentType }
    });
}

/** 只保留可安全复用的响应头，避免把 CORS/时效相关头写进缓存。 */
export function safeResponseHeaders(response: Response): [string, string][] {
    const headers: [string, string][] = [];
    const contentType = response.headers.get('Content-Type');
    const cacheControl = response.headers.get('Cache-Control');
    if (contentType) headers.push(['Content-Type', contentType]);
    if (cacheControl) headers.push(['Cache-Control', cacheControl]);
    return headers;
}
