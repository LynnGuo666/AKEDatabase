import { useSyncExternalStore } from 'react';
import { ProgressBar } from '@heroui/react';
import { progressStore } from '../data/progress';
import { useT } from '../i18n/context';

/**
 * 数据加载进度条。
 *
 * 订阅 progressStore，仅在有进行中的请求或提示文字时显示。总量未知时
 * 用 HeroUI 的 indeterminate 形态，而不是假装一个百分比。
 */
export function DataLoadProgress() {
    const snapshot = useSyncExternalStore(progressStore.subscribe, progressStore.getSnapshot);
    const t = useT();

    if (!snapshot.active && !snapshot.notice) return null;

    const isDeterminate = snapshot.total > 0;
    const percent = isDeterminate ? Math.min(100, Math.round((snapshot.loaded / snapshot.total) * 100)) : 0;
    // 展示最近一个请求的地址，帮助定位卡在哪个资源上
    const currentFile = snapshot.entries.at(-1)?.url ?? '';

    return (
        <div className="pointer-events-none fixed top-2.5 left-1/2 z-50 w-[min(28rem,calc(100vw-2rem))] -translate-x-1/2">
            <div className="rounded-large border border-border bg-overlay/95 px-3 py-2.5 shadow-large backdrop-blur-md">
                <ProgressBar
                    aria-label={t('common.dataLoadProgress', undefined, '数据加载进度')}
                    isIndeterminate={!isDeterminate}
                    value={isDeterminate ? percent : undefined}
                >
                    <ProgressBar.Track>
                        <ProgressBar.Fill />
                    </ProgressBar.Track>
                </ProgressBar>
                <p className="mt-1.5 truncate text-center text-xs text-muted">
                    {snapshot.notice || t('common.loadingData', undefined, '正在加载数据...')}
                </p>
                {currentFile ? (
                    <p className="mt-0.5 truncate text-center font-mono text-[0.6875rem] text-foreground/70">
                        {currentFile}
                    </p>
                ) : null}
            </div>
        </div>
    );
}
