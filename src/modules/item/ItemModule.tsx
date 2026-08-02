import { useMemo } from 'react';
import { Card, Chip, Separator, Skeleton, Spinner } from '@heroui/react';
import { useDataClient } from '../../data/context';
import { useI18n } from '../../i18n/context';
import { useRouter } from '../../router/context';
import { EntityListPanel } from '../shared/EntityListPanel';
import { RarityLabel, rarityText } from '../../ui/RarityLabel';
import { ListDetailLayout } from '../shared/ListDetailLayout';
import { filterItems, useFacetOptions, useListFilters, type FacetDefinition } from '../shared/useListFilters';
import { useItemDetail, useItemList, type ItemSummary } from './useItemData';

const FACET_KEYS = ['rarity', 'type'] as const;

function ItemDetail({ item }: { item: ItemSummary | null }) {
    const { t } = useI18n();
    const client = useDataClient();
    const { detail, error } = useItemDetail(item?.itemId ?? null);

    if (!item) {
        return (
            <p className="py-16 text-center text-muted">{t('modules.item.select', undefined, '请选择物品')}</p>
        );
    }

    if (error) return <p className="py-16 text-center text-danger">{error.message}</p>;

    return (
        <div className="space-y-6">
            <header className="flex items-center gap-4">
                <img
                    alt=""
                    className="size-20 rounded-large bg-surface-secondary object-contain"
                    src={client.dataSource.resolveImageUrl(item.icon)}
                />
                <div className="min-w-0">
                    <h2 className="truncate text-2xl font-semibold">{item.name}</h2>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                        {item.rarity ? <Chip size="sm"><RarityLabel rarity={item.rarity} /></Chip> : null}
                        {item.typeName ? (
                            <Chip size="sm" variant="secondary">
                                {item.typeName}
                            </Chip>
                        ) : null}
                    </div>
                </div>
            </header>

            <Separator />

            {detail === null ? (
                <Skeleton className="h-24 w-full" />
            ) : (
                <>
                    {detail.description ? (
                        <Card className="min-w-0">
                            <Card.Content className="text-sm leading-relaxed whitespace-pre-wrap">
                                {detail.description}
                            </Card.Content>
                        </Card>
                    ) : null}
                    {/* 图鉴描述是风味文本，与功能描述分开展示 */}
                    {detail.flavor && detail.flavor !== detail.description ? (
                        <Card className="min-w-0" variant="secondary">
                            <Card.Content className="text-sm leading-relaxed whitespace-pre-wrap text-muted">
                                {detail.flavor}
                            </Card.Content>
                        </Card>
                    ) : null}
                </>
            )}
        </div>
    );
}

export function ItemModule() {
    const { t } = useI18n();
    const { route, setEntry } = useRouter();
    const { items, error } = useItemList();
    const { filters, setSearch, setFacet } = useListFilters(FACET_KEYS);

    const facetDefinitions = useMemo<FacetDefinition<ItemSummary>[]>(
        () => [
            {
                key: 'rarity',
                label: t('common.rarity', undefined, '稀有度'),
                valueOf: entry => String(entry.rarity || ''),
                displayOf: entry => rarityText(entry.rarity),
                renderOf: entry => <RarityLabel rarity={entry.rarity} />,
                sort: (a, b) => Number(b.values[0]) - Number(a.values[0])
            },
            {
                key: 'type',
                label: t('common.category', undefined, '分类'),
                valueOf: entry => entry.typeId,
                displayOf: entry => entry.typeName,
                // 类型有近百种，按名称排序便于查找
                sort: (a, b) => a.label.localeCompare(b.label, 'zh-Hans')
            }
        ],
        [t]
    );

    const facets = useFacetOptions(items, facetDefinitions);

    const filtered = useMemo(
        () => filterItems(items ?? [], filters, facetDefinitions, entry => [entry.name, entry.itemId]),
        [items, filters, facetDefinitions]
    );

    const listItems = useMemo(
        () =>
            filtered.map(entry => ({
                id: entry.itemId,
                name: entry.name,
                icon: entry.icon,
                subtitle: entry.typeName,
                badge: entry.rarity ? <RarityLabel rarity={entry.rarity} /> : undefined
            })),
        [filtered]
    );

    const active = useMemo(
        () => (items ?? []).find(entry => entry.itemId === route.id) ?? null,
        [items, route.id]
    );

    if (error) return <p className="p-6 text-center text-danger">{error.message}</p>;

    if (!items) {
        return (
            <div className="flex h-full items-center justify-center">
                <Spinner />
            </div>
        );
    }

    return (
        <ListDetailLayout
            detail={<ItemDetail item={active} />}
            list={
                <EntityListPanel
                    activeId={route.id}
                    emptyText={t('modules.item.noMatches', undefined, '无匹配物品')}
                    facets={facets}
                    filters={filters}
                    items={listItems}
                    listLabel={t('modules.item.title', undefined, '物品')}
                    searchPlaceholder={t('modules.item.search', undefined, '搜索物品（名称/ID）')}
                    onFacetChange={setFacet}
                    onSearchChange={setSearch}
                    onSelect={setEntry}
                />
            }
            listTitle={t('modules.item.select', undefined, '请选择物品')}
        />
    );
}
