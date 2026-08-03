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
    selectionId
}: {
    list: ReactNode;
    detail: ReactNode;
    listTitle: string;
    /**
     * 当前选中条目的标识（通常是 route.id）。
     * 移动端用它决定显示列表还是详情 —— 用标识而不是布尔值，
     * 这样「从 A 返回列表再点 B」也能识别为新的选择并切到详情。
     */
    selectionId?: string | null;
}) {
    const { t } = useI18n();
    // 移动端视图由选中项派生，再叠加用户手动返回列表的意图。
    // 不在渲染期 setState —— 那会多跑一轮渲染，且一旦选中就再也回不到列表
    // （每次返回都被立刻拽回详情）。
    const [browsingList, setBrowsingList] = useState(false);
    const [lastSelection, setLastSelection] = useState(selectionId);

    // 选中项变化说明用户点了新条目，取消「正在浏览列表」
    if (selectionId !== lastSelection) {
        setLastSelection(selectionId);
        if (browsingList) setBrowsingList(false);
    }

    const showDetail = Boolean(selectionId) && !browsingList;

    return (
        <div className="flex h-full min-h-0 flex-col">
            {/*
              * 桌面端：上下分区。
              * 列表区限高并自行滚动；超大列表时 EntityListPanel 内部会启用
              * 虚拟化（ListBox 自己滚动），此处的 overflow 对它是空操作 ——
              * 虚拟化容器高度小于本区上限，不会叠出第二根滚动条。
              */}
            <div className="hidden h-full min-h-0 flex-col lg:flex">
                <section
                    aria-label={listTitle}
                    className="max-h-[55vh] shrink-0 overflow-y-auto border-b border-border"
                >
                    {list}
                </section>
                <section className="min-h-0 flex-1 overflow-y-auto">
                    <div className="p-4 lg:p-6">{detail}</div>
                </section>
            </div>

            {/* 移动端：列表/详情切换 */}
            <div className="flex h-full min-h-0 flex-col lg:hidden">
                {showDetail ? (
                    <section className="flex h-full flex-col">
                        <div className="flex items-center gap-2 border-b border-border p-2">
                            <Button size="sm" variant="ghost" onPress={() => setBrowsingList(true)}>
                                ← {t('common.back', undefined, '返回')}
                            </Button>
                            <span className="truncate text-sm text-muted">{listTitle}</span>
                        </div>
                        <section className="min-h-0 flex-1 overflow-y-auto">
                            <div className="p-4">{detail}</div>
                        </section>
                    </section>
                ) : (
                    <section className="h-full overflow-y-auto">{list}</section>
                )}
            </div>
        </div>
    );
}
