import { useMemo } from 'react';
import { Chip } from '../../ui/Chip';
import { Card, Skeleton, Spinner } from '@heroui/react';
import { useDataClient } from '../../data/context';
import { useI18n } from '../../i18n/context';
import { useRouter } from '../../router/context';
import { RichText } from '../../lib/richtext';
import { EntityListPanel } from '../shared/EntityListPanel';
import { RarityLabel, rarityText } from '../../ui/RarityLabel';
import { ListDetailLayout } from '../shared/ListDetailLayout';
import { DetailSection } from '../shared/DetailSection';
import { PlaceholderText } from '../shared/placeholders';
import { ChangeBadge, VersionDiff } from '../shared/versionDiff';
import { filterItems, useFacetOptions, useListFilters, type FacetDefinition } from '../shared/useListFilters';
import { useItemDetail, useItemList, type CraftRecipe, type ItemDetailData, type ItemSummary } from './useItemData';
import { text } from '../../data/TableStore';

const FACET_KEYS = ['rarity', 'type'] as const;

function CraftRecipeCard({ recipe, isOutgoing, itemTable }: { recipe: CraftRecipe; isOutgoing: boolean; itemTable: ItemDetailData['itemTable'] }) {
    const client = useDataClient();
    const items = recipe[isOutgoing ? 'inputs' : 'outputs'];
    const title = isOutgoing
        ? `${recipe.kind} · 用途`
        : `${recipe.kind} · 来源`;

    return (
        <Card variant="secondary">
            <Card.Header>
                <Card.Title className="text-sm">{title}</Card.Title>
            </Card.Header>
            <Card.Content className="space-y-0.5">
                {items.map((item, index) => {
                    const row = itemTable[item.id] ?? {};
                    return (
                        <div key={`${item.id}-${index}`} className="flex items-center gap-2 text-sm">
                            <img
                                alt=""
                                className="size-5 rounded object-contain"
                                decoding="async"
                                loading="lazy"
                                src={client.dataSource.resolveImageUrl(`/public/images/assets/beyond/dynamicassets/gameplay/ui/sprites/itemiconbig/${item.id}.png`)}
                                onError={event => {
                                    event.currentTarget.style.display = 'none';
                                }}
                            />
                            <span className="min-w-0 flex-1 truncate">{text(row.name, item.id)}</span>
                            <span className="shrink-0 tabular-nums">×{item.count}</span>
                        </div>
                    );
                })}
            </Card.Content>
            {recipe.durationMs > 0 ? (
                <Card.Footer className="text-xs text-muted">
                    耗时 {(recipe.durationMs / 1000).toFixed(0)}s
                </Card.Footer>
            ) : null}
        </Card>
    );
}

function ItemDetailView({ item, detail }: { item: ItemSummary; detail: ItemDetailData }) {
    const { t } = useI18n();
    const client = useDataClient();

    const incomingRecipes = detail.craftRecipes.filter(r => r.outputs.some(o => o.id === item.itemId));
    const outgoingRecipes = detail.craftRecipes.filter(r => r.inputs.some(i => i.id === item.itemId));

    return (
        <div className="space-y-6">
            <header className="flex items-start gap-4">
                <img
                    alt="" loading="lazy" decoding="async"
                    className="size-20 shrink-0 rounded-large bg-surface-secondary object-contain"
                    src={client.dataSource.resolveImageUrl(item.icon)}
                />
                <div className="min-w-0 flex-1">
                    <h2 className="truncate text-2xl font-semibold">{item.name}</h2>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                        {item.rarity ? <Chip size="sm"><RarityLabel rarity={item.rarity} /></Chip> : null}
                        {item.typeName ? <Chip size="sm" variant="secondary">{item.typeName}</Chip> : null}
                        <span className="text-xs text-muted">{item.itemId}</span>
                    </div>
                </div>
            </header>

            {detail.description ? (
                <DetailSection title={t('modules.item.sections.description', undefined, '描述')}>
                    <p className="text-sm leading-relaxed whitespace-pre-wrap">
                        <RichText text={detail.description} />
                    </p>
                </DetailSection>
            ) : null}

            {detail.flavor && detail.flavor !== detail.description ? (
                <DetailSection title={t('modules.item.sections.flavor', undefined, '图鉴描述')}>
                    <p className="text-sm leading-relaxed whitespace-pre-wrap text-muted">
                        <RichText text={detail.flavor} />
                    </p>
                </DetailSection>
            ) : null}

            {detail.properties.length > 0 ? (
                <DetailSection title={t('modules.item.sections.properties', undefined, '物品属性')}>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                        {detail.properties.map(prop => (
                            <div key={prop.label} className="flex items-baseline gap-1.5 rounded-medium bg-surface-secondary px-2 py-1 text-xs">
                                <span className="truncate text-muted">{prop.label}</span>
                                <span className="ml-auto font-medium">{prop.value}</span>
                            </div>
                        ))}
                    </div>
                </DetailSection>
            ) : null}

            {detail.useEffect?.description ? (
                <DetailSection title={t('modules.item.sections.useEffect', undefined, '使用效果')}>
                    <p className="text-sm whitespace-pre-wrap">
                        <PlaceholderText desc={detail.useEffect.description} valueMap={detail.useEffect.valueMap} />
                    </p>
                    {detail.useEffect.duration > 0 ? (
                        <p className="mt-1 text-xs text-muted">
                            {t('modules.item.duration', { seconds: detail.useEffect.duration }, `持续 ${detail.useEffect.duration}s`)}
                        </p>
                    ) : null}
                </DetailSection>
            ) : null}

            {detail.equipEffect?.description ? (
                <DetailSection title={t('modules.item.sections.equipEffect', undefined, '装备效果')}>
                    <p className="text-sm whitespace-pre-wrap">
                        <PlaceholderText desc={detail.equipEffect.description} valueMap={detail.equipEffect.valueMap} />
                    </p>
                    {detail.equipEffect.extraDesc ? (
                        <p className="mt-1 text-sm text-muted whitespace-pre-wrap">
                            <PlaceholderText desc={detail.equipEffect.extraDesc} valueMap={detail.equipEffect.valueMap} />
                        </p>
                    ) : null}
                    <div className="mt-2 flex flex-wrap gap-1.5">
                        {detail.equipEffect.chargeCount > 0 ? (
                            <Chip size="sm" variant="secondary">
                                {t('modules.item.chargeCount', { count: detail.equipEffect.chargeCount }, `次数 ${detail.equipEffect.chargeCount}`)}
                            </Chip>
                        ) : null}
                        {detail.equipEffect.cooldown > 0 ? (
                            <Chip size="sm" variant="secondary">
                                {t('modules.item.cooldown', { seconds: detail.equipEffect.cooldown }, `冷却 ${detail.equipEffect.cooldown}s`)}
                            </Chip>
                        ) : null}
                        {detail.equipEffect.castTime > 0 ? (
                            <Chip size="sm" variant="secondary">
                                {t('modules.item.castTime', { seconds: detail.equipEffect.castTime }, `施法 ${detail.equipEffect.castTime}s`)}
                            </Chip>
                        ) : null}
                    </div>
                </DetailSection>
            ) : null}

            {detail.craftRecipes.length > 0 ? (
                <DetailSection title={t('modules.item.sections.craftRecipes', undefined, '合成路径')}>
                    <div className="space-y-3">
                        {incomingRecipes.length > 0 ? (
                            <div className="grid gap-2 sm:grid-cols-2">
                                {incomingRecipes.map(recipe => (
                                    <CraftRecipeCard key={recipe.recipeId} recipe={recipe} isOutgoing={false} itemTable={detail.itemTable} />
                                ))}
                            </div>
                        ) : null}
                        {outgoingRecipes.length > 0 ? (
                            <div className="grid gap-2 sm:grid-cols-2">
                                {outgoingRecipes.map(recipe => (
                                    <CraftRecipeCard key={recipe.recipeId} recipe={recipe} isOutgoing={true} itemTable={detail.itemTable} />
                                ))}
                            </div>
                        ) : null}
                    </div>
                </DetailSection>
            ) : null}

            {detail.obtainWays.length > 0 ? (
                <DetailSection title={t('modules.item.sections.obtainWays', undefined, '获取途径')}>
                    <div className="flex flex-wrap gap-2">
                        {detail.obtainWays.map(way => (
                            <div key={way.id} className="flex items-center gap-1.5 rounded-medium bg-surface-secondary px-2 py-1 text-xs">
                                {way.icon ? (
                                    <img
                                        alt=""
                                        className="size-4 object-contain"
                                        decoding="async"
                                        loading="lazy"
                                        src={client.dataSource.resolveImageUrl(way.icon)}
                                        onError={event => {
                                            event.currentTarget.style.display = 'none';
                                        }}
                                    />
                                ) : null}
                                <span>{way.description}</span>
                            </div>
                        ))}
                    </div>
                </DetailSection>
            ) : null}
        </div>
    );
}

function ItemDetail({ item }: { item: ItemSummary | null }) {
    const { t } = useI18n();
    const { detail, error } = useItemDetail(item?.itemId ?? null);

    if (!item) {
        return <p className="py-16 text-center text-muted">{t('modules.item.select', undefined, '请选择物品')}</p>;
    }

    if (error) return <p className="py-16 text-center text-danger">{error.message}</p>;

    if (!detail) {
        return (
            <div className="space-y-3">
                <Skeleton className="h-6 w-40" />
                <Skeleton className="h-24 w-full" />
            </div>
        );
    }

    const current = <ItemDetailView item={item} detail={detail} />;
    if (!detail.baseline || !detail.baseVersion) return current;

    return (
        <VersionDiff
            baseVersion={detail.baseVersion}
            baseline={<ItemDetailView item={item} detail={detail.baseline} />}
            current={current}
        />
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
                badge: (
                    <span className="flex items-center gap-1.5">
                        <ChangeBadge changeType={entry.changeType as 'added' | 'modified' | undefined} />
                        {entry.rarity ? <RarityLabel rarity={entry.rarity} /> : null}
                    </span>
                )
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
            selectionId={route.id}
        />
    );
}
