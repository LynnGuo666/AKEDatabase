import { useState, type ReactNode } from 'react';
import { Button } from '@heroui/react';
import { useI18n } from '../../i18n/context';

/**
 * 「上列表 + 下详情」布局。
 *
 * 左侧侧栏只放模块导航，模块内容区改为单列上下结构：
 * 顶部是搜索+筛选+条目列表，下方是选中条目的详情。
 *
 * 桌面端：上下分区，列表限高 45vh 可独立滚动，详情占剩余空间。
 * 移动端：列表/详情切换模式——选中条目后详情全屏，点返回回到列表。
 */
export function ListDetailLayout({
    list,
    detail,
    listTitle,
    hasSelection
}: {
    list: ReactNode;
    detail: ReactNode;
    listTitle: string;
    /** 是否已选中条目（移动端用于决定显示列表还是详情）。 */
    hasSelection?: boolean;
}) {
    const { t } = useI18n();
    const [mobileView, setMobileView] = useState<'list' | 'detail'>('list');

    // 选中条目时移动端自动切到详情视图
    if (hasSelection && mobileView === 'list') {
        // 用 setTimeout 避免 render 中 setState 警告
        queueMicrotask(() => setMobileView('detail'));
    }

    return (
        <div className="flex h-full min-h-0 flex-col">
            {/* 桌面端：上下分区 */}
            <div className="hidden h-full min-h-0 flex-col lg:flex">
                <section
                    aria-label={listTitle}
                    className="max-h-[45vh] shrink-0 overflow-y-auto border-b border-border"
                >
                    {list}
                </section>
                <section className="min-h-0 flex-1 overflow-y-auto">
                    <div className="p-4 lg:p-6">{detail}</div>
                </section>
            </div>

            {/* 移动端：列表/详情切换 */}
            <div className="flex h-full min-h-0 flex-col lg:hidden">
                {mobileView === 'list' ? (
                    <section className="h-full overflow-y-auto">{list}</section>
                ) : (
                    <section className="flex h-full flex-col">
                        <div className="flex items-center gap-2 border-b border-border p-2">
                            <Button
                                size="sm"
                                variant="ghost"
                                onPress={() => setMobileView('list')}
                            >
                                ← {t('common.back', undefined, '返回')}
                            </Button>
                            <span className="truncate text-sm text-muted">{listTitle}</span>
                        </div>
                        <section className="min-h-0 flex-1 overflow-y-auto">
                            <div className="p-4">{detail}</div>
                        </section>
                    </section>
                )}
            </div>
        </div>
    );
}
