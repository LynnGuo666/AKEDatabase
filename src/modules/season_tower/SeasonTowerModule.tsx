import { useMemo } from 'react';
import { Chip } from '../../ui/Chip';
import { Skeleton, Spinner } from '@heroui/react';
import { useDataClient } from '../../data/context';
import { useI18n } from '../../i18n/context';
import { useRouter } from '../../router/context';
import { RichText } from '../../lib/richtext';
import { EntityListPanel } from '../shared/EntityListPanel';
import { ListDetailLayout } from '../shared/ListDetailLayout';
import { DetailSection } from '../shared/DetailSection';
import { filterItems, useListFilters } from '../shared/useListFilters';
import { useSeasonTowerDetail, useSeasonTowerList, type SeasonTowerSeason } from './useSeasonTowerData';

const FACET_KEYS: readonly string[] = [];

function SeasonDetail({ season }: { season: SeasonTowerSeason | null }) {
    const { t } = useI18n();
    const client = useDataClient();
    const { detail, error } = useSeasonTowerDetail(season?.seasonId ?? null);

    if (!season) {
        return <p className="py-16 text-center text-muted">{t('modules.season_tower.select', undefined, '请选择赛季')}</p>;
    }

    if (error) return <p className="py-16 text-center text-danger">{error.message}</p>;

    if (detail === null) {
        return (
            <div className="space-y-3">
                <Skeleton className="h-6 w-40" />
                <Skeleton className="h-40 w-full" />
            </div>
        );
    }

    return (
        <div className="space-y-6">
            <header className="flex items-start gap-4">
                {season.imageUrl ? (
                    <img
                        alt="" loading="lazy" decoding="async"
                        className="size-20 shrink-0 rounded-large bg-surface-secondary object-contain"
                        src={client.dataSource.resolveImageUrl(season.imageUrl)}
                        onError={event => { event.currentTarget.style.display = 'none'; }}
                    />
                ) : null}
                <div className="min-w-0">
                    <h2 className="truncate text-2xl font-semibold">{season.name}</h2>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                        <Chip size="sm" variant="secondary">{season.seasonId}</Chip>
                    </div>
                </div>
            </header>

            {season.description ? (
                <DetailSection title={t('modules.season_tower.sections.description', undefined, '玩法说明')}>
                    <p className="text-sm leading-relaxed whitespace-pre-wrap">
                        <RichText text={season.description} />
                    </p>
                </DetailSection>
            ) : null}
        </div>
    );
}

export function SeasonTowerModule() {
    const { t } = useI18n();
    const { route, setEntry } = useRouter();
    const { seasons, error } = useSeasonTowerList();
    const { filters, setSearch, setFacet } = useListFilters(FACET_KEYS);

    const filtered = useMemo(
        () => filterItems(seasons ?? [], filters, [], item => [item.name, item.seasonId]),
        [seasons, filters]
    );

    const listItems = useMemo(
        () =>
            filtered.map(item => ({
                id: item.seasonId,
                name: item.name,
                icon: '',
                subtitle: item.description
            })),
        [filtered]
    );

    const active = useMemo(
        () => (seasons ?? []).find(item => item.seasonId === route.id) ?? null,
        [seasons, route.id]
    );

    if (error) return <p className="p-6 text-center text-danger">{error.message}</p>;

    if (!seasons) {
        return (
            <div className="flex h-full items-center justify-center">
                <Spinner />
            </div>
        );
    }

    return (
        <ListDetailLayout
            detail={<SeasonDetail season={active} />}
            list={
                <EntityListPanel
                    activeId={route.id}
                    emptyText={t('modules.season_tower.noMatches', undefined, '无匹配赛季')}
                    facets={[]}
                    filters={filters}
                    items={listItems}
                    listLabel={t('modules.season_tower.title', undefined, '战争回响')}
                    searchPlaceholder={t('modules.season_tower.search', undefined, '搜索赛季（名称/ID）')}
                    onFacetChange={setFacet}
                    onSearchChange={setSearch}
                    onSelect={setEntry}
                />
            }
            listTitle={t('modules.season_tower.select', undefined, '请选择赛季')}
            selectionId={route.id}
        />
    );
}
