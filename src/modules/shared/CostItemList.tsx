import { useDataClient } from '../../data/context';
import { text, type Table, type TableRow } from '../../data/TableStore';

/**
 * 消耗物品列表（图标 + 名称 + 数量）。
 *
 * character / equip / weapon 的天赋、突破、升级消耗都用这个结构，
 * 统一组件避免重复渲染逻辑。
 */

export interface CostItemEntry {
    id: string;
    count: number;
}

interface ItemRow extends TableRow {
    name?: unknown;
    iconId?: string;
}

/**
 * 渲染消耗物品列表。
 *
 * @param items 物品 id + 数量数组
 * @param itemTable ItemTable，用于取名称与图标
 * @param iconPath 把 itemId+iconId 解析为图标 URL 的函数（各模块图标路径不同）
 */
export function CostItemList({
    items,
    itemTable,
    iconPath
}: {
    items: readonly CostItemEntry[];
    itemTable: Table<ItemRow>;
    iconPath: (itemId: string, iconId?: string) => string;
}) {
    const client = useDataClient();

    const visible = items.filter(item => Number(item.count ?? 0) > 0);
    if (visible.length === 0) return null;

    return (
        <div className="space-y-0.5">
            {visible.map((item, index) => {
                const row = itemTable[item.id] ?? {};
                const iconId = row.iconId ?? item.id;
                return (
                    <div key={`${item.id}-${index}`} className="flex items-center gap-2 py-0.5 text-sm">
                        <img
                            alt=""
                            className="size-5 rounded object-contain"
                            decoding="async"
                            loading="lazy"
                            src={client.dataSource.resolveImageUrl(iconPath(item.id, String(iconId)))}
                            onError={event => {
                                event.currentTarget.style.display = 'none';
                            }}
                        />
                        <span className="min-w-0 flex-1 truncate">
                            {text(row.name, item.id)}
                        </span>
                        <span className="shrink-0 tabular-nums">×{item.count}</span>
                    </div>
                );
            })}
        </div>
    );
}
