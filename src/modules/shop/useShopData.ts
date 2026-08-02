import { useEffect, useState } from 'react';
import { useTables } from '../../data/context';
import { gameIcon } from '../../data/icons';
import { text, type Table, type TableRow } from '../../data/TableStore';

export interface ShopGroupSummary {
    shopGroupId: string;
    name: string;
    /** 组内分商店数量，多于一个时详情用标签页展示。 */
    shopCount: number;
    groupType: number;
}

/** 商品附带的一件奖励物品。 */
export interface GoodsItem {
    itemId: string;
    name: string;
    count: number;
    icon: string;
}

export interface ShopGoods {
    goodsId: string;
    /** 价格单位物品（如信用点、晶石）。 */
    currency: GoodsItem | null;
    /** 实付价格（已应用折扣）。 */
    price: number;
    /** 折前原价，0 表示没有划线价。 */
    originalPrice: number;
    /** 折扣系数，1 表示无折扣。 */
    discount: number;
    /** 限购次数，0 表示不限购。 */
    limitCount: number;
    items: GoodsItem[];
    sortId: number;
}

export interface ShopTab {
    shopId: string;
    name: string;
    goods: ShopGoods[];
}

export interface ShopGroupDetail {
    shopGroupId: string;
    shops: ShopTab[];
}

interface GroupRow extends TableRow {
    shopGroupName?: unknown;
    shopGroupType?: number;
    shopIds?: string[];
    icon?: string;
}

interface ShopRow extends TableRow {
    shopName?: unknown;
    shopGoodsIds?: string[];
    iconId?: string;
}

interface GoodsRow extends TableRow {
    moneyId?: string;
    price?: number;
    cnDiscount?: number;
    randomGoodsStandardPrice?: number;
    limitCount?: number;
    rewardId?: string;
    sortId?: number;
}

/**
 * 计算商品的实付价与划线价。
 *
 * `price` 是折前原价，`cnDiscount` 是折后系数（0.8 即八折），
 * 实付价需要自行相乘并向上取整。随机商品另有 `randomGoodsStandardPrice`
 * 作为标准价，此时 `price` 本身已是实付价。
 */
function resolvePrice(row: GoodsRow): { price: number; originalPrice: number; discount: number } {
    const discount = Number(row.cnDiscount ?? 1);
    const listed = Number(row.price ?? 0);
    const standard = Number(row.randomGoodsStandardPrice ?? 0);

    if (standard > 0) return { price: listed, originalPrice: standard, discount };
    if (discount > 0 && discount < 1) {
        return { price: Math.ceil(listed * discount), originalPrice: listed, discount };
    }
    return { price: listed, originalPrice: 0, discount };
}

interface RewardRow extends TableRow {
    itemBundles?: { id?: string; count?: number }[];
}

interface ItemRow extends TableRow {
    name?: unknown;
    iconId?: string;
}

function toGoodsItem(itemId: string, count: number, items: Table<ItemRow>): GoodsItem {
    const item = items[itemId] ?? {};
    return {
        itemId,
        name: text(item.name, itemId),
        count,
        icon: gameIcon.item(itemId, item.iconId)
    };
}

export function useShopGroupList(): { groups: ShopGroupSummary[] | null; error: Error | null } {
    const tables = useTables();
    const [groups, setGroups] = useState<ShopGroupSummary[] | null>(null);
    const [error, setError] = useState<Error | null>(null);

    useEffect(() => {
        let cancelled = false;

        void (async () => {
            try {
                const table = await tables.table<GroupRow>('ShopGroupTable');
                if (cancelled) return;
                setGroups(
                    Object.entries(table).map(([shopGroupId, row]) => ({
                        shopGroupId,
                        name: text(row.shopGroupName, shopGroupId),
                        shopCount: (row.shopIds ?? []).length,
                        groupType: Number(row.shopGroupType ?? 0)
                    }))
                );
            } catch (reason) {
                if (cancelled) return;
                setError(reason instanceof Error ? reason : new Error(String(reason)));
            }
        })();

        return () => {
            cancelled = true;
        };
    }, [tables]);

    return { groups, error };
}

export function useShopGroupDetail(shopGroupId: string | null) {
    const tables = useTables();
    const [detail, setDetail] = useState<ShopGroupDetail | null>(null);
    const [error, setError] = useState<Error | null>(null);

    useEffect(() => {
        if (!shopGroupId) {
            setDetail(null);
            return;
        }
        let cancelled = false;
        setDetail(null);
        setError(null);

        void (async () => {
            try {
                const [groupTable, shopTable, goodsTable, rewardTable, itemTable] = await Promise.all([
                    tables.table<GroupRow>('ShopGroupTable'),
                    tables.table<ShopRow>('ShopTable'),
                    tables.table<GoodsRow>('ShopGoodsTable'),
                    tables.table<RewardRow>('RewardTable'),
                    tables.table<ItemRow>('ItemTable')
                ]);
                if (cancelled) return;

                const shops: ShopTab[] = (groupTable[shopGroupId]?.shopIds ?? []).map(shopId => {
                    const shop = shopTable[shopId] ?? {};
                    const goods: ShopGoods[] = (shop.shopGoodsIds ?? [])
                        .map(goodsId => {
                            const row = goodsTable[goodsId] ?? {};
                            const bundles = rewardTable[String(row.rewardId ?? '')]?.itemBundles ?? [];
                            const pricing = resolvePrice(row);
                            return {
                                goodsId,
                                currency: row.moneyId
                                    ? toGoodsItem(String(row.moneyId), 0, itemTable)
                                    : null,
                                price: pricing.price,
                                originalPrice: pricing.originalPrice,
                                discount: pricing.discount,
                                limitCount: Number(row.limitCount ?? 0),
                                items: bundles.map(bundle =>
                                    toGoodsItem(String(bundle.id ?? ''), Number(bundle.count ?? 0), itemTable)
                                ),
                                sortId: Number(row.sortId ?? 0)
                            };
                        })
                        .sort((a, b) => a.sortId - b.sortId || a.goodsId.localeCompare(b.goodsId, 'en'));

                    return { shopId, name: text(shop.shopName, shopId), goods };
                });

                setDetail({ shopGroupId, shops });
            } catch (reason) {
                if (cancelled) return;
                setError(reason instanceof Error ? reason : new Error(String(reason)));
            }
        })();

        return () => {
            cancelled = true;
        };
    }, [tables, shopGroupId]);

    return { detail, error };
}
