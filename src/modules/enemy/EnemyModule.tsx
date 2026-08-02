import { useMemo } from 'react';
import { Card, Chip, Separator, Skeleton, Spinner } from '@heroui/react';
import { useDataClient } from '../../data/context';
import { text } from '../../data/TableStore';
import { useI18n } from '../../i18n/context';
import { useRouter } from '../../router/context';
import { EntityListPanel } from '../shared/EntityListPanel';
import { ListDetailLayout } from '../shared/ListDetailLayout';
import { filterItems, useFacetOptions, useListFilters, type FacetDefinition } from '../shared/useListFilters';
import { useEnemyDetail, useEnemyList, type EnemySummary } from './useEnemyData';

const FACET_KEYS = ['displayType'] as const;

function EnemyDetail({ enemy }: { enemy: EnemySummary | null }) {
    const { t } = useI18n();
    const client = useDataClient();
    const { detail, error } = useEnemyDetail(enemy?.templateId ?? null);

    if (!enemy) {
        return (
            <p className="py-16 text-center text-muted">
                {t('modules.enemy.select', undefined, '请选择敌人')}
            </p>
        );
    }

    if (error) return <p className="py-16 text-center text-danger">{error.message}</p>;

    const description = detail ? text(detail.info.description) : '';

    return (
        <div className="space-y-6">
            <header className="flex items-center gap-4">
                <img
                    alt=""
                    className="size-20 rounded-large bg-surface-secondary object-contain"
                    src={client.dataSource.resolveImageUrl(enemy.icon)}
                />
                <div className="min-w-0">
                    <h2 className="truncate text-2xl font-semibold">{enemy.name}</h2>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                        {enemy.displayTypeName ? <Chip size="sm">{enemy.displayTypeName}</Chip> : null}
                        {enemy.variantCount > 0 ? (
                            <Chip size="sm" variant="secondary">
                                {t('modules.enemy.variants', { count: enemy.variantCount }, `${enemy.variantCount} 个配置`)}
                            </Chip>
                        ) : null}
                    </div>
                </div>
            </header>

            <Separator />

            {detail === null ? (
                <div className="space-y-3">
                    <Skeleton className="h-6 w-40" />
                    <Skeleton className="h-24 w-full" />
                </div>
            ) : (
                <>
                    {description ? (
                        <Card className="min-w-0">
                            <Card.Content className="text-sm leading-relaxed whitespace-pre-wrap">
                                {description}
                            </Card.Content>
                        </Card>
                    ) : null}

                    {detail.abilities.length > 0 ? (
                        <Card className="min-w-0">
                            <Card.Header>
                                <Card.Title>{t('modules.enemy.abilities', undefined, '能力')}</Card.Title>
                            </Card.Header>
                            <Card.Content className="space-y-3">
                                {detail.abilities.map((ability, index) => (
                                    <div key={index}>
                                        {ability.name ? (
                                            <p className="text-sm font-medium">{ability.name}</p>
                                        ) : null}
                                        {ability.description ? (
                                            <p className="text-sm whitespace-pre-wrap text-muted">
                                                {ability.description}
                                            </p>
                                        ) : null}
                                    </div>
                                ))}
                            </Card.Content>
                        </Card>
                    ) : null}
                </>
            )}
        </div>
    );
}

export function EnemyModule() {
    const { t } = useI18n();
    const { route, setEntry } = useRouter();
    const { enemies, error } = useEnemyList();
    const { filters, setSearch, setFacet } = useListFilters(FACET_KEYS);

    const facetDefinitions = useMemo<FacetDefinition<EnemySummary>[]>(
        () => [
            {
                key: 'displayType',
                label: t('common.type', undefined, '类型'),
                valueOf: item => item.displayType,
                displayOf: item => item.displayTypeName || item.displayType
            }
        ],
        [t]
    );

    const facets = useFacetOptions(enemies, facetDefinitions);

    const filtered = useMemo(
        () => filterItems(enemies ?? [], filters, facetDefinitions, item => [item.name, item.templateId]),
        [enemies, filters, facetDefinitions]
    );

    const listItems = useMemo(
        () =>
            filtered.map(item => ({
                id: item.templateId,
                name: item.name,
                icon: item.icon,
                subtitle: item.displayTypeName,
                badge: item.variantCount > 1 ? `×${item.variantCount}` : undefined
            })),
        [filtered]
    );

    const active = useMemo(
        () => (enemies ?? []).find(item => item.templateId === route.id) ?? null,
        [enemies, route.id]
    );

    if (error) return <p className="p-6 text-center text-danger">{error.message}</p>;

    if (!enemies) {
        return (
            <div className="flex h-full items-center justify-center">
                <Spinner />
            </div>
        );
    }

    return (
        <ListDetailLayout
            detail={<EnemyDetail enemy={active} />}
            list={
                <EntityListPanel
                    activeId={route.id}
                    emptyText={t('modules.enemy.noMatches', undefined, '无匹配敌人')}
                    facets={facets}
                    filters={filters}
                    items={listItems}
                    listLabel={t('modules.enemy.title', undefined, '敌人')}
                    searchPlaceholder={t('modules.enemy.search', undefined, '搜索敌人（名称/ID）')}
                    onFacetChange={setFacet}
                    onSearchChange={setSearch}
                    onSelect={setEntry}
                />
            }
            listTitle={t('modules.enemy.select', undefined, '请选择敌人')}
        />
    );
}
