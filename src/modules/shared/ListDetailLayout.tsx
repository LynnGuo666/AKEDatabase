import type { ReactNode } from 'react';
import { Separator } from '@heroui/react';

/**
 * 「上列表 + 下详情」布局。
 *
 * 左侧侧栏只放模块导航，模块内容区改为单列上下结构：
 * 顶部是搜索+筛选+条目列表，下方是选中条目的详情。
 *
 * 这样侧栏永远不被详情区遮挡，解决了旧双栏布局下
 * 「选中条目后点不动侧栏模块菜单」的导航问题。
 * 移动端同样上下结构，无需抽屉。
 */
export function ListDetailLayout({
    list,
    detail,
    listTitle
}: {
    list: ReactNode;
    detail: ReactNode;
    listTitle: string;
}) {
    return (
        <div className="flex h-full min-h-0 flex-col">
            {/* 上：列表区（搜索 + 筛选 + 条目），限高可滚动 */}
            <section
                aria-label={listTitle}
                className="shrink-0 overflow-y-auto border-b border-border"
            >
                <div className="max-h-[45vh] overflow-y-auto">{list}</div>
            </section>

            <Separator />

            {/* 下：详情区，占据剩余空间可滚动 */}
            <section className="min-h-0 flex-1 overflow-y-auto">
                <div className="p-4 lg:p-6">{detail}</div>
            </section>
        </div>
    );
}
