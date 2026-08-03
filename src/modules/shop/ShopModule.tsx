import { useMemo } from 'react';
import { Chip } from '../../ui/Chip';
import { Card, Separator, Skeleton, Spinner, Tabs } from '@heroui/react';
import { useDataClient } from '../../data/context';
import { useI18n } from '../../i18n/context';
import { useRouter } from '../../router/context';
import { EntityListPanel } from '../shared/EntityListPanel';
import { ListDetailLayout } from '../shared/ListDetailLayout';
import { filterItems, useListFilters } from '../shared/useListFilters';
import { ChangeBadge, VersionDiff } from '../shared/versionDiff';
import { useShopGroupDetail, useShopGroupList, REFRESH_TYPE_LABELS, type ShopGoods, type ShopGroupSummary, type ShopTab } from './useShopData';

/** 商店组只有 21 个，不需要额外筛选维度。 */
const FACET_KEYS: readonly string[] = [];

function GoodsCard({ goods }: { goods: ShopGoods }) {
    const { t } = useI18n();
    const client = useDataClient();

    // 商品通常只含一件主要物品，用它做卡片标题
    const primary = goods.items[0];
    const extras = goods.items.slice(1);
    // cnDiscount 是折后比例，展示为「-xx%」的折扣幅度
    const discountPercent = goods.discount < 1 ? Math.round((1 - goods.discount) * 100) : 0;

    return (
        <Card className="min-w-0">
            <Card.Header className="flex-row items-center gap-3">
                {primary ? (
                    <img
                        alt=""
                        className="size-12 shrink-0 rounded-medium bg-surface-secondary object-contain"
                        decoding="async"
                        loading="lazy"
                        src={client.dataSource.resolveImageUrl(primary.icon)}
                    />
                ) : null}
                <div className="min-w-0 flex-1">
                    <Card.Title className="truncate text-base">
                        {primary?.name ?? goods.goodsId}
                        {primary && primary.count > 1 ? (
                            <span className="ml-1 text-muted">×{primary.count}</span>
                        ) : null}
                    </Card.Title>
                    <Card.Description className="flex flex-wrap items-center gap-1.5 pt-1">
                        {goods.isFree ? (
                            <Chip color="success" size="sm">{t('modules.shop.free', undefined, '免费')}</Chip>
                        ) : goods.priceCNY ? (
                            <strong className="tabular-nums">¥{goods.priceCNY}</strong>
                        ) : goods.priceUSD ? (
                            <strong className="tabular-nums">${goods.priceUSD}</strong>
                        ) : (
                            <>
                                {goods.currency ? (
                                    <img
                                        alt={goods.currency.name}
                                        className="size-4 object-contain"
                                        decoding="async"
                                        loading="lazy"
                                        src={client.dataSource.resolveImageUrl(goods.currency.icon)}
                                    />
                                ) : null}
                                {goods.originalPrice > 0 ? (
                                    <del className="text-muted tabular-nums">{goods.originalPrice.toLocaleString()}</del>
                                ) : null}
                                <strong className="tabular-nums">{goods.price.toLocaleString()}</strong>
                            </>
                        )}
                        {discountPercent > 0 ? (
                            <Chip color="danger" size="sm">
                                -{discountPercent}%
                            </Chip>
                        ) : null}
                        {goods.limitCount > 0 ? (
                            <Chip size="sm" variant="secondary">
                                {t('modules.shop.limitCount', { count: goods.limitCount }, `限购 ${goods.limitCount}`)}
                            </Chip>
                        ) : null}
                        {goods.limitRefreshType > 0 ? (
                            <Chip size="sm" variant="secondary">
                                {REFRESH_TYPE_LABELS[goods.limitRefreshType] ?? `刷新${goods.limitRefreshType}`}
                            </Chip>
                        ) : null}
                    </Card.Description>
                </div>
            </Card.Header>
            {extras.length > 0 ? (
                <Card.Content className="flex flex-wrap gap-2 text-sm text-muted">
                    {extras.map(item => (
                        <span key={item.itemId} className="inline-flex items-center gap-1">
                            <img
                                alt=""
                                className="size-5 object-contain"
                                decoding="async"
                                loading="lazy"
                                src={client.dataSource.resolveImageUrl(item.icon)}
                            />
                            {item.name}
                            {item.count > 1 ? ` ×${item.count}` : ''}
                        </span>
                    ))}
                </Card.Content>
            ) : null}
        </Card>
    );
}

function ShopGroupContent({ group, shops }: { group: ShopGroupSummary; shops: ShopTab[] }) {
    const { t } = useI18n();

    if (shops.length === 0) {
        return <p className="py-8 text-center text-muted">{t('modules.shop.empty', undefined, '暂无商品')}</p>;
    }

    return (
        <div className="space-y-6">
            <header>
                <div className="min-w-0">
                    <h2 className="truncate text-2xl font-semibold">{group.name}</h2>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                        {group.shopCount > 1 ? (
                            <Chip size="sm" variant="secondary">
                                {t('modules.shop.shopCount', { count: group.shopCount }, `${group.shopCount} 个分商店`)}
                            </Chip>
                        ) : null}
                        {group.isCashShop ? <Chip size="sm" variant="secondary">{t('modules.shop.cashShop', undefined, '现金')}</Chip> : null}
                        {group.isRecommend ? <Chip size="sm" variant="secondary">{t('modules.shop.recommend', undefined, '推荐')}</Chip> : null}
                    </div>
                </div>
            </header>

            <Separator />

            {shops.length === 1 ? (
                <div className="grid gap-3 md:grid-cols-2">
                    {shops[0]!.goods.map(goods => (
                        <GoodsCard key={goods.goodsId} goods={goods} />
                    ))}
                </div>
            ) : (
                <Tabs defaultSelectedKey={shops[0]!.shopId}>
                    <Tabs.ListContainer>
                        <Tabs.List aria-label={t('modules.shop.title', undefined, '商店')}>
                            {shops.map(shop => (
                                <Tabs.Tab key={shop.shopId} id={shop.shopId}>
                                    {shop.name}
                                    <Tabs.Indicator />
                                </Tabs.Tab>
                            ))}
                        </Tabs.List>
                    </Tabs.ListContainer>
                    {shops.map(shop => (
                        <Tabs.Panel key={shop.shopId} id={shop.shopId}>
                            <div className="grid gap-3 pt-4 md:grid-cols-2">
                                {shop.goods.map(goods => (
                                    <GoodsCard key={goods.goodsId} goods={goods} />
                                ))}
                            </div>
                        </Tabs.Panel>
                    ))}
                </Tabs>
            )}
        </div>
    );
}

function GroupDetail({ group }: { group: ShopGroupSummary | null }) {
    const { t } = useI18n();
    const { detail, error } = useShopGroupDetail(group?.shopGroupId ?? null);

    if (!group) {
        return (
            <p className="py-16 text-center text-muted">
                {t('modules.shop.select', undefined, '请选择商店')}
            </p>
        );
    }

    if (error) return <p className="py-16 text-center text-danger">{error.message}</p>;

    if (detail === null) {
        return (
            <div className="space-y-3">
                <Skeleton className="h-10 w-64" />
                <Skeleton className="h-40 w-full" />
            </div>
        );
    }

    const current = <ShopGroupContent group={group} shops={detail.shops} />;
    if (!detail.baseline || !detail.baseVersion) return current;

    return (
        <VersionDiff
            baseVersion={detail.baseVersion}
            baseline={<ShopGroupContent group={group} shops={detail.baseline.shops} />}
            current={current}
        />
    );
}

export function ShopModule() {
    const { t } = useI18n();
    const { route, setEntry } = useRouter();
    const { groups, error } = useShopGroupList();
    const { filters, setSearch, setFacet } = useListFilters(FACET_KEYS);

    const filtered = useMemo(
        () => filterItems(groups ?? [], filters, [], item => [item.name, item.shopGroupId]),
        [groups, filters]
    );

    const listItems = useMemo(
        () =>
            filtered.map(item => ({
                id: item.shopGroupId,
                name: item.name,
                icon: '',
                subtitle:
                    item.shopCount > 1
                        ? t('modules.shop.shopCount', { count: item.shopCount }, `${item.shopCount} 个分商店`)
                        : undefined,
                badge: <ChangeBadge changeType={item.changeType as 'added' | 'modified' | undefined} />
            })),
        [filtered, t]
    );

    const active = useMemo(
        () => (groups ?? []).find(item => item.shopGroupId === route.id) ?? null,
        [groups, route.id]
    );

    if (error) return <p className="p-6 text-center text-danger">{error.message}</p>;

    if (!groups) {
        return (
            <div className="flex h-full items-center justify-center">
                <Spinner />
            </div>
        );
    }

    return (
        <ListDetailLayout
            detail={<GroupDetail group={active} />}
            list={
                <EntityListPanel
                    activeId={route.id}
                    emptyText={t('modules.shop.noMatches', undefined, '无匹配商店')}
                    facets={[]}
                    filters={filters}
                    items={listItems}
                    listLabel={t('modules.shop.groupList', undefined, '商店组列表')}
                    searchPlaceholder={t('modules.shop.search', undefined, '搜索商店（名称/ID）')}
                    onFacetChange={setFacet}
                    onSearchChange={setSearch}
                    onSelect={setEntry}
                />
            }
            listTitle={t('modules.shop.select', undefined, '请选择商店')}
            selectionId={route.id}
        />
    );
}
