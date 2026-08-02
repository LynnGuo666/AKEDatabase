import { useCallback, useMemo } from 'react';
import { Card, Chip, Separator, Skeleton, Spinner } from '@heroui/react';
import { useDataClient } from '../../data/context';
import { useI18n } from '../../i18n/context';
import { useRouter } from '../../router/context';
import { EntityListPanel } from '../shared/EntityListPanel';
import { ListDetailLayout } from '../shared/ListDetailLayout';
import { filterItems, useFacetOptions, useListFilters, type FacetDefinition } from '../shared/useListFilters';
import {
    DUNGEON_CATEGORY_KEYS,
    useDungeonSeriesDetail,
    useDungeonSeriesList,
    type DungeonSeriesSummary
} from './useDungeonData';

const FACET_KEYS = ['category'] as const;

function SeriesDetail({ series }: { series: DungeonSeriesSummary | null }) {
    const { t } = useI18n();
    const client = useDataClient();
    const { detail, error } = useDungeonSeriesDetail(series?.seriesId ?? null);

    if (!series) {
        return (
            <p className="py-16 text-center text-muted">
                {t('modules.dungeon.select', undefined, '请选择副本')}
            </p>
        );
    }

    if (error) return <p className="py-16 text-center text-danger">{error.message}</p>;

    return (
        <div className="space-y-6">
            <header className="flex items-center gap-4">
                {series.image ? (
                    <img
                        alt=""
                        className="size-20 rounded-large bg-surface-secondary object-contain"
                        src={client.dataSource.resolveImageUrl(series.image)}
                    />
                ) : null}
                <div className="min-w-0">
                    <h2 className="truncate text-2xl font-semibold">{series.name}</h2>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                        <Chip size="sm">{series.categoryName}</Chip>
                        <Chip size="sm" variant="secondary">
                            {t(
                                'modules.dungeon.dungeonCount',
                                { count: series.dungeonCount },
                                `${series.dungeonCount} 个副本`
                            )}
                        </Chip>
                    </div>
                </div>
            </header>

            <Separator />

            {detail === null ? (
                <div className="space-y-3">
                    <Skeleton className="h-16 w-full" />
                    <Skeleton className="h-40 w-full" />
                </div>
            ) : (
                <>
                    {detail.description ? (
                        <Card className="min-w-0">
                            <Card.Content className="text-sm leading-relaxed whitespace-pre-wrap">
                                {detail.description}
                            </Card.Content>
                        </Card>
                    ) : null}

                    <div className="space-y-3">
                        {detail.dungeons.map(dungeon => (
                            <Card key={dungeon.dungeonId} className="min-w-0">
                                <Card.Header>
                                    <Card.Title className="text-base">{dungeon.name}</Card.Title>
                                    <Card.Description className="flex flex-wrap gap-1.5 pt-1">
                                        {dungeon.recommendLevel ? (
                                            <Chip size="sm" variant="secondary">
                                                {t(
                                                    'modules.dungeon.recommendLevel',
                                                    { level: dungeon.recommendLevel },
                                                    `推荐等级 ${dungeon.recommendLevel}`
                                                )}
                                            </Chip>
                                        ) : null}
                                        {dungeon.costStamina ? (
                                            <Chip size="sm" variant="secondary">
                                                {t(
                                                    'modules.dungeon.costStamina',
                                                    { count: dungeon.costStamina },
                                                    `理智 ${dungeon.costStamina}`
                                                )}
                                            </Chip>
                                        ) : null}
                                        {dungeon.enemyIds.length ? (
                                            <Chip size="sm" variant="secondary">
                                                {t(
                                                    'modules.dungeon.enemyCount',
                                                    { count: dungeon.enemyIds.length },
                                                    `${dungeon.enemyIds.length} 种敌人`
                                                )}
                                            </Chip>
                                        ) : null}
                                    </Card.Description>
                                </Card.Header>
                                {dungeon.description || dungeon.mainGoal || dungeon.extraGoal ? (
                                    <Card.Content className="space-y-2 text-sm">
                                        {dungeon.description ? (
                                            <p className="whitespace-pre-wrap">{dungeon.description}</p>
                                        ) : null}
                                        {dungeon.mainGoal ? (
                                            <p className="text-muted whitespace-pre-wrap">{dungeon.mainGoal}</p>
                                        ) : null}
                                        {dungeon.extraGoal ? (
                                            <p className="text-muted whitespace-pre-wrap">{dungeon.extraGoal}</p>
                                        ) : null}
                                    </Card.Content>
                                ) : null}
                            </Card>
                        ))}
                    </div>
                </>
            )}
        </div>
    );
}

export function DungeonModule() {
    const { t } = useI18n();
    const { route, setEntry } = useRouter();

    /** 分类名解析要稳定引用，否则会让数据 hook 反复重跑。 */
    const categoryName = useCallback(
        (gameCategory: string) => {
            const key = DUNGEON_CATEGORY_KEYS[gameCategory];
            return key ? t(`modules.dungeon.categories.${key}`, undefined, key) : gameCategory;
        },
        [t]
    );

    const { series, error } = useDungeonSeriesList(categoryName);
    const { filters, setSearch, setFacet } = useListFilters(FACET_KEYS);

    const facetDefinitions = useMemo<FacetDefinition<DungeonSeriesSummary>[]>(
        () => [
            {
                key: 'category',
                label: t('common.category', undefined, '分类'),
                valueOf: item => item.gameCategory,
                displayOf: item => item.categoryName
            }
        ],
        [t]
    );

    const facets = useFacetOptions(series, facetDefinitions);

    const filtered = useMemo(
        () => filterItems(series ?? [], filters, facetDefinitions, item => [item.name, item.seriesId]),
        [series, filters, facetDefinitions]
    );

    const listItems = useMemo(
        () =>
            filtered.map(item => ({
                id: item.seriesId,
                name: item.name,
                icon: item.image,
                subtitle: item.categoryName,
                badge: item.dungeonCount > 1 ? `×${item.dungeonCount}` : undefined
            })),
        [filtered]
    );

    const active = useMemo(
        () => (series ?? []).find(item => item.seriesId === route.id) ?? null,
        [series, route.id]
    );

    if (error) return <p className="p-6 text-center text-danger">{error.message}</p>;

    if (!series) {
        return (
            <div className="flex h-full items-center justify-center">
                <Spinner />
            </div>
        );
    }

    return (
        <ListDetailLayout
            detail={<SeriesDetail series={active} />}
            list={
                <EntityListPanel
                    activeId={route.id}
                    emptyText={t('modules.dungeon.noMatches', undefined, '无匹配副本')}
                    facets={facets}
                    filters={filters}
                    items={listItems}
                    listLabel={t('modules.dungeon.title', undefined, '副本')}
                    searchPlaceholder={t('modules.dungeon.search', undefined, '搜索副本（名称/ID）')}
                    onFacetChange={setFacet}
                    onSearchChange={setSearch}
                    onSelect={setEntry}
                />
            }
            listTitle={t('modules.dungeon.select', undefined, '请选择副本')}
        />
    );
}
