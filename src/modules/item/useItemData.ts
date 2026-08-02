import { useEffect, useState } from 'react';
import { useTables } from '../../data/context';
import { gameIcon } from '../../data/icons';
import { useGameMaps, type GameMaps } from '../../data/useGameMaps';
import { text, type Table, type TableRow } from '../../data/TableStore';
import { useI18n } from '../../i18n/context';

export interface ItemSummary {
    itemId: string;
    name: string;
    rarity: number;
    /** 物品类型显示名，如「材料」。 */
    typeName: string;
    typeId: string;
    icon: string;
    /** 表内原始顺序，作为同稀有度同类型下的稳定排序依据。 */
    sortId: number;
}

interface ItemRow extends TableRow {
    name?: unknown;
    desc?: unknown;
    decoDesc?: unknown;
    rarity?: number;
    type?: number;
    iconId?: string;
    sortId1?: number;
    sortId2?: number;
}

function buildSummaries(items: Table<ItemRow>, maps: GameMaps, unknownLabel: string): ItemSummary[] {
    return Object.entries(items)
        .map(([itemId, row]) => {
            const typeId = String(row.type ?? '');
            return {
                itemId,
                name: text(row.name, itemId),
                rarity: Number(row.rarity ?? 0),
                // 部分类型在映射表里是空串，回退到「未分类」以免筛选出现空标签
                typeName: maps.item_type_map?.[typeId] || unknownLabel,
                typeId,
                icon: gameIcon.item(itemId, row.iconId),
                sortId: Number(row.sortId1 ?? 0) * 1000 + Number(row.sortId2 ?? 0)
            };
        })
        .sort(
            (a, b) =>
                (b.rarity || 0) - (a.rarity || 0) ||
                a.sortId - b.sortId ||
                a.itemId.localeCompare(b.itemId, 'en')
        );
}

export function useItemList(): { items: ItemSummary[] | null; error: Error | null } {
    const tables = useTables();
    const { t } = useI18n();
    const { maps, error: mapsError } = useGameMaps();
    const [items, setItems] = useState<ItemSummary[] | null>(null);
    const [error, setError] = useState<Error | null>(null);

    useEffect(() => {
        if (!maps) return;
        let cancelled = false;
        const unknownLabel = t('common.unknown', undefined, '未知');

        void (async () => {
            try {
                const table = await tables.table<ItemRow>('ItemTable');
                if (cancelled) return;
                setItems(buildSummaries(table, maps, unknownLabel));
            } catch (reason) {
                if (cancelled) return;
                setError(reason instanceof Error ? reason : new Error(String(reason)));
            }
        })();

        return () => {
            cancelled = true;
        };
    }, [tables, maps, t]);

    return { items, error: error ?? mapsError };
}

export interface ItemDetailData {
    row: ItemRow;
    description: string;
    /** 图鉴描述，与功能描述分开展示。 */
    flavor: string;
}

export function useItemDetail(itemId: string | null) {
    const tables = useTables();
    const [detail, setDetail] = useState<ItemDetailData | null>(null);
    const [error, setError] = useState<Error | null>(null);

    useEffect(() => {
        if (!itemId) {
            setDetail(null);
            return;
        }
        let cancelled = false;
        setDetail(null);
        setError(null);

        void (async () => {
            try {
                const table = await tables.table<ItemRow>('ItemTable');
                if (cancelled) return;
                const row = table[itemId] ?? {};
                setDetail({ row, description: text(row.desc), flavor: text(row.decoDesc) });
            } catch (reason) {
                if (cancelled) return;
                setError(reason instanceof Error ? reason : new Error(String(reason)));
            }
        })();

        return () => {
            cancelled = true;
        };
    }, [tables, itemId]);

    return { detail, error };
}
