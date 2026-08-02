/**
 * 数据加载进度。
 *
 * 旧实现直接改写 `#dataLoadProgress` 的 DOM；这里改成可订阅的小型 store，
 * 由 React 组件订阅渲染，逻辑与视图解耦。
 */

export type ProgressSource = 'memory' | 'indexeddb' | 'network' | 'cache';

export interface ProgressEntry {
    id: number;
    url: string;
    source: ProgressSource;
    loaded: number;
    /** 响应没有 Content-Length 时为 0，表示总量未知（不确定进度）。 */
    total: number;
    failed: boolean;
}

export interface ProgressSnapshot {
    entries: readonly ProgressEntry[];
    /** 附加提示文字，例如“正在加载文本映射表”。 */
    notice: string;
    /** 已完成字节数与总字节数；total 为 0 时应显示不确定进度。 */
    loaded: number;
    total: number;
    /** 是否有请求正在进行。 */
    active: boolean;
}

const EMPTY_SNAPSHOT: ProgressSnapshot = Object.freeze({
    entries: Object.freeze([]),
    notice: '',
    loaded: 0,
    total: 0,
    active: false
});

class ProgressStore {
    private entries = new Map<number, ProgressEntry>();
    private notice = '';
    private nextId = 1;
    private listeners = new Set<() => void>();
    private snapshot: ProgressSnapshot = EMPTY_SNAPSHOT;

    subscribe = (listener: () => void): (() => void) => {
        this.listeners.add(listener);
        return () => this.listeners.delete(listener);
    };

    /** useSyncExternalStore 要求同一状态返回同一引用，因此快照要缓存。 */
    getSnapshot = (): ProgressSnapshot => this.snapshot;

    begin(url: string, source: ProgressSource): number {
        const id = this.nextId++;
        this.entries.set(id, { id, url, source, loaded: 0, total: 0, failed: false });
        this.publish();
        return id;
    }

    update(id: number, loaded: number, total: number): void {
        const entry = this.entries.get(id);
        if (!entry) return;
        this.entries.set(id, { ...entry, loaded, total });
        this.publish();
    }

    setSource(id: number, source: ProgressSource): void {
        const entry = this.entries.get(id);
        if (!entry || entry.source === source) return;
        this.entries.set(id, { ...entry, source });
        this.publish();
    }

    finish(id: number, failed: boolean): void {
        const entry = this.entries.get(id);
        if (!entry) return;
        if (failed) {
            // 失败的条目短暂保留，让用户看到失败提示后再移除
            this.entries.set(id, { ...entry, failed: true });
            this.publish();
            window.setTimeout(() => {
                this.entries.delete(id);
                this.publish();
            }, 1200);
            return;
        }
        this.entries.delete(id);
        this.publish();
    }

    setNotice(message: string): void {
        const next = String(message || '');
        if (next === this.notice) return;
        this.notice = next;
        this.publish();
    }

    private publish(): void {
        const entries = Array.from(this.entries.values());
        if (entries.length === 0) {
            this.snapshot = this.notice ? { ...EMPTY_SNAPSHOT, notice: this.notice } : EMPTY_SNAPSHOT;
        } else {
            let loaded = 0;
            let total = 0;
            let knownTotals = true;
            for (const entry of entries) {
                loaded += entry.loaded;
                if (entry.total > 0) total += entry.total;
                else knownTotals = false;
            }
            this.snapshot = Object.freeze({
                entries: Object.freeze(entries),
                notice: this.notice,
                loaded,
                // 只要有一个请求总量未知，整体就按不确定进度显示
                total: knownTotals ? total : 0,
                active: true
            });
        }
        this.listeners.forEach(listener => listener());
    }
}

export const progressStore = new ProgressStore();
