import { useEffect, useState } from 'react';
import { useTables } from '../../data/context';
import { gameIcon } from '../../data/icons';
import { text, type Table, type TableRow } from '../../data/TableStore';
import { diffSignature } from '../shared/versionDiff';
import { useVersionComparison } from '../shared/useVersionComparison';

export interface ShopGroupSummary {
    shopGroupId: string;
    name: string;
    shopCount: number;
    groupType: number;
    isCashShop: boolean;
    isRecommend: boolean;
    changeType?: string;
    changeBaseVersion?: string;
}

export interface GoodsItem {
    itemId: string;
    name: string;
    count: number;
    icon: string;
}

export interface ShopGoods {
    goodsId: string;
    currency: GoodsItem | null;
    price: number;
    originalPrice: number;
    discount: number;
    limitCount: number;
    limitRefreshType: number;
    items: GoodsItem[];
    sortId: number;
    /** 现金价格（人民币）。 */
    priceCNY?: number;
    /** 现金价格（美元）。 */
    priceUSD?: number;
    /** 是否免费。 */
    isFree?: boolean;
    /** 商品标签 id。 */
    goodsTagId?: string;
}

export interface ShopTab {
    shopId: string;
    name: string;
    goods: ShopGoods[];
    isCashShop?: boolean;
}

export interface ShopGroupDetail {
    shopGroupId: string;
    shops: ShopTab[];
    baseline: ShopGroupDetail | null;
    baseVersion: string | null;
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
    limitCountRefreshType?: number;
    rewardId?: string;
    sortId?: number;
    goodsTagId?: string;
}

interface CashShopGroupRow extends TableRow {
    cashShopIds?: string[];
}

interface CashShopRow extends TableRow {
    cashShopId?: string;
    shopName?: unknown;
    cashGoodsIds?: string[];
}

interface CashShopGoodsRow extends TableRow {
    cashGoodsId?: string;
    goodsName?: unknown;
    rewardId?: string;
    priceCNY?: number;
    priceUSD?: number;
}

interface CashShopGoodsMetaRow extends TableRow {
    isFree?: boolean;
    hideInGame?: boolean;
    availCount?: number;
    availRefresh?: number;
}

interface RecommendRow extends TableRow {
    name?: unknown;
    type?: string;
    priority?: number;
    cashGoodsIdList?: string[];
}

interface RewardRow extends TableRow {
    itemBundles?: { id?: string; count?: number }[];
}

interface ItemRow extends TableRow {
    name?: unknown;
    iconId?: string;
}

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

function toGoodsItem(itemId: string, count: number, items: Table<ItemRow>): GoodsItem {
    const item = items[itemId] ?? {};
    return {
        itemId,
        name: text(item.name, itemId),
        count,
        icon: gameIcon.item(itemId, item.iconId)
    };
}

const CASH_SHOP_GROUP_ID = 'shop_cash';
const RECOMMEND_GROUP_ID = 'shop_pay_recommend';

export function useShopGroupList(): { groups: ShopGroupSummary[] | null; error: Error | null } {
    const tables = useTables();
    const baseline = useVersionComparison();
    const [groups, setGroups] = useState<ShopGroupSummary[] | null>(null);
    const [error, setError] = useState<Error | null>(null);

    useEffect(() => {
        let cancelled = false;

        void (async () => {
            try {
                const [groupTable, cashGroups] = await Promise.all([
                    tables.table<GroupRow>('ShopGroupTable'),
                    tables.table<CashShopGroupRow>('CashShopGroupTable').catch(() => ({}))
                ]);
                if (cancelled) return;

                const cashGroupIds = new Set(Object.keys(cashGroups));
                const current = Object.entries(groupTable)
                    .map(([shopGroupId, row]) => {
                        const isCashShop = cashGroupIds.has(shopGroupId);
                        return {
                            shopGroupId,
                            name: text(row.shopGroupName, shopGroupId),
                            shopCount: (row.shopIds ?? []).length,
                            groupType: Number(row.shopGroupType ?? 0),
                            isCashShop,
                            isRecommend: shopGroupId === RECOMMEND_GROUP_ID
                        };
                    })
                    .sort((a, b) => a.groupType - b.groupType || a.shopGroupId.localeCompare(b.shopGroupId, 'en'));

                if (!baseline) {
                    setGroups(current);
                    return;
                }
                const [oldGroups] = await Promise.all([
                    tables.table<GroupRow>('ShopGroupTable', baseline)
                ]);
                if (cancelled) return;
                const oldById = new Map(Object.entries(oldGroups).map(([id, row]) => [id, text(row.shopGroupName, id)]));
                const withDiff = current.map(item => {
                    const prevName = oldById.get(item.shopGroupId);
                    if (!prevName) return { ...item, changeType: 'added', changeBaseVersion: baseline.id };
                    return prevName !== item.name ? { ...item, changeType: 'modified', changeBaseVersion: baseline.id } : item;
                });
                setGroups(withDiff);
            } catch (reason) {
                if (cancelled) return;
                setError(reason instanceof Error ? reason : new Error(String(reason)));
            }
        })();

        return () => {
            cancelled = true;
        };
    }, [tables, baseline]);

    return { groups, error };
}

async function loadShopGroupDetail(
    tables: ReturnType<typeof useTables>,
    shopGroupId: string,
    version?: Parameters<ReturnType<typeof useTables>['table']>[1]
): Promise<ShopGroupDetail> {
    const isCashShop = shopGroupId === CASH_SHOP_GROUP_ID || shopGroupId.startsWith('cash_');
    const isRecommend = shopGroupId === RECOMMEND_GROUP_ID;

    const [groupTable, shopTable, goodsTable, rewardTable, itemTable, cashGroups, cashShops, cashGoods, cashGoodsMeta, recommendations] = await Promise.all([
        tables.table<GroupRow>('ShopGroupTable', version),
        tables.table<ShopRow>('ShopTable', version),
        tables.table<GoodsRow>('ShopGoodsTable', version).catch(() => ({} as Table<GoodsRow>)),
        tables.table<RewardRow>('RewardTable', version),
        tables.table<ItemRow>('ItemTable', version),
        tables.table<CashShopGroupRow>('CashShopGroupTable', version).catch(() => ({} as Table<CashShopGroupRow>)),
        tables.table<CashShopRow>('CashShopTable', version).catch(() => ({} as Table<CashShopRow>)),
        tables.table<CashShopGoodsRow>('CashShopGoodsTable', version).catch(() => ({} as Table<CashShopGoodsRow>)),
        tables.table<CashShopGoodsMetaRow>('GiftpackCashShopGoodsDataTable', version).catch(() => ({} as Table<CashShopGoodsMetaRow>)),
        tables.table<RecommendRow>('CashShopRecommendTable', version).catch(() => ({} as Table<RecommendRow>))
    ]);

    const shops: ShopTab[] = [];

    if (isCashShop) {
        // 现金商店
        const cashGroupIds = Object.keys(cashGroups);
        for (const cashGroupId of cashGroupIds) {
            const cashShopIds = cashGroups[cashGroupId]?.cashShopIds ?? [];
            const shopTabs = cashShopIds.map(cashShopId => {
                const cashShop = cashShops[cashShopId] ?? {};
                const goods: ShopGoods[] = (cashShop.cashGoodsIds ?? []).map(cashGoodsId => {
                    const cg = cashGoods[cashGoodsId] ?? {};
                    const meta = cashGoodsMeta[cashGoodsId] ?? {};
                    const bundles = rewardTable[String(cg.rewardId ?? '')]?.itemBundles ?? [];
                    return {
                        goodsId: cashGoodsId,
                        currency: null,
                        price: Number(cg.priceCNY ?? 0),
                        originalPrice: 0,
                        discount: 1,
                        limitCount: Number(meta.availCount ?? 0),
                        limitRefreshType: Number(meta.availRefresh ?? 0),
                        items: bundles.map(b => toGoodsItem(String(b.id ?? ''), Number(b.count ?? 0), itemTable)),
                        sortId: 0,
                        priceCNY: Number(cg.priceCNY ?? 0),
                        priceUSD: Number(cg.priceUSD ?? 0),
                        isFree: Boolean(meta.isFree)
                    };
                }).sort((a, b) => a.sortId - b.sortId);
                return { shopId: cashShopId, name: text(cashShop.shopName, cashShopId), goods, isCashShop: true };
            });
            shops.push(...shopTabs);
        }
    } else if (isRecommend) {
        // 推荐商品
        const recList = Object.values(recommendations).sort((a, b) => Number(a.priority ?? 0) - Number(b.priority ?? 0));
        for (const rec of recList) {
            const goods: ShopGoods[] = (rec.cashGoodsIdList ?? []).map(goodsId => {
                const row = goodsTable[goodsId] ?? {};
                const bundles = rewardTable[String(row.rewardId ?? '')]?.itemBundles ?? [];
                const pricing = resolvePrice(row);
                return {
                    goodsId,
                    currency: row.moneyId ? toGoodsItem(String(row.moneyId), 0, itemTable) : null,
                    price: pricing.price,
                    originalPrice: pricing.originalPrice,
                    discount: pricing.discount,
                    limitCount: Number(row.limitCount ?? 0),
                    limitRefreshType: Number(row.limitCountRefreshType ?? 0),
                    items: bundles.map(b => toGoodsItem(String(b.id ?? ''), Number(b.count ?? 0), itemTable)),
                    sortId: Number(row.sortId ?? 0),
                    goodsTagId: row.goodsTagId ? String(row.goodsTagId) : undefined
                };
            }).sort((a, b) => a.sortId - b.sortId);
            shops.push({ shopId: rec.type ?? 'recommend', name: text(rec.name), goods });
        }
    } else {
        // 普通商店
        const shopIds = groupTable[shopGroupId]?.shopIds ?? [];
        for (const shopId of shopIds) {
            const shop = shopTable[shopId] ?? {};
            const goods: ShopGoods[] = (shop.shopGoodsIds ?? [])
                .map(goodsId => {
                    const row = goodsTable[goodsId] ?? {};
                    const bundles = rewardTable[String(row.rewardId ?? '')]?.itemBundles ?? [];
                    const pricing = resolvePrice(row);
                    return {
                        goodsId,
                        currency: row.moneyId ? toGoodsItem(String(row.moneyId), 0, itemTable) : null,
                        price: pricing.price,
                        originalPrice: pricing.originalPrice,
                        discount: pricing.discount,
                        limitCount: Number(row.limitCount ?? 0),
                        limitRefreshType: Number(row.limitCountRefreshType ?? 0),
                        items: bundles.map(b => toGoodsItem(String(b.id ?? ''), Number(b.count ?? 0), itemTable)),
                        sortId: Number(row.sortId ?? 0),
                        goodsTagId: row.goodsTagId ? String(row.goodsTagId) : undefined
                    };
                })
                .sort((a, b) => a.sortId - b.sortId || a.goodsId.localeCompare(b.goodsId, 'en'));

            shops.push({ shopId, name: text(shop.shopName, shopId), goods });
        }
    }

    return { shopGroupId, shops, baseline: null, baseVersion: null };
}

export function useShopGroupDetail(shopGroupId: string | null) {
    const tables = useTables();
    const baseline = useVersionComparison();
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
                const current = await loadShopGroupDetail(tables, shopGroupId);
                if (cancelled) return;
                if (!baseline) {
                    setDetail(current);
                    return;
                }
                const oldDetail = await loadShopGroupDetail(tables, shopGroupId, baseline);
                if (cancelled) return;
                const same = diffSignature(current.shops.map(s => s.goods.map(g => [g.price, g.items.length]))) ===
                    diffSignature(oldDetail.shops.map(s => s.goods.map(g => [g.price, g.items.length])));
                setDetail({
                    ...current,
                    baseline: same ? null : oldDetail,
                    baseVersion: same ? null : baseline.id
                });
            } catch (reason) {
                if (cancelled) return;
                setError(reason instanceof Error ? reason : new Error(String(reason)));
            }
        })();

        return () => {
            cancelled = true;
        };
    }, [tables, shopGroupId, baseline]);

    return { detail, error };
}

/** 限购刷新类型标签。 */
export const REFRESH_TYPE_LABELS: Record<number, string> = {
    0: '永久',
    1: '每日',
    2: '每周',
    3: '每月',
    4: '武器池',
    5: '子版本',
    6: '按时间'
};
