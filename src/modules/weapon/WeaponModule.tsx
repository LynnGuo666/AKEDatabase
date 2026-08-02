import { useMemo } from 'react';
import { Card, Chip, Separator, Skeleton, Spinner } from '@heroui/react';
import { useDataClient } from '../../data/context';
import { text } from '../../data/TableStore';
import { useI18n } from '../../i18n/context';
import { useRouter } from '../../router/context';
import { EntityListPanel } from '../shared/EntityListPanel';
import { RarityLabel, rarityText } from '../../ui/RarityLabel';
import { ListDetailLayout } from '../shared/ListDetailLayout';
import { filterItems, useFacetOptions, useListFilters, type FacetDefinition } from '../shared/useListFilters';
import { useWeaponDetail, useWeaponList, type WeaponSummary } from './useWeaponData';

const FACET_KEYS = ['rarity', 'weaponType'] as const;

function WeaponDetail({ weapon }: { weapon: WeaponSummary | null }) {
    const { t } = useI18n();
    const client = useDataClient();
    const { detail, error } = useWeaponDetail(weapon?.weaponId ?? null);

    if (!weapon) {
        return (
            <p className="py-16 text-center text-muted">
                {t('modules.weapon.select', undefined, '请选择武器')}
            </p>
        );
    }

    if (error) return <p className="py-16 text-center text-danger">{error.message}</p>;

    const description = detail ? text(detail.weapon.weaponDesc) || text(detail.item.desc) : '';

    return (
        <div className="space-y-6">
            <header className="flex items-center gap-4">
                <img
                    alt=""
                    className="size-20 rounded-large bg-surface-secondary object-contain"
                    src={client.dataSource.resolveImageUrl(weapon.icon)}
                />
                <div className="min-w-0">
                    <h2 className="truncate text-2xl font-semibold">{weapon.name}</h2>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                        <Chip size="sm"><RarityLabel rarity={weapon.rarity} /></Chip>
                        {weapon.weaponType ? (
                            <Chip size="sm" variant="secondary">
                                {weapon.weaponType}
                            </Chip>
                        ) : null}
                        {weapon.maxLevel ? (
                            <Chip size="sm" variant="secondary">
                                {t('common.level', undefined, '等级')} {weapon.maxLevel}
                            </Chip>
                        ) : null}
                    </div>
                </div>
            </header>

            <Separator />

            {detail === null ? (
                <Skeleton className="h-24 w-full" />
            ) : description ? (
                <Card className="min-w-0">
                    <Card.Content className="text-sm leading-relaxed whitespace-pre-wrap">
                        {description}
                    </Card.Content>
                </Card>
            ) : null}
        </div>
    );
}

export function WeaponModule() {
    const { t } = useI18n();
    const { route, setEntry } = useRouter();
    const { weapons, error } = useWeaponList();
    const { filters, setSearch, setFacet } = useListFilters(FACET_KEYS);

    const facetDefinitions = useMemo<FacetDefinition<WeaponSummary>[]>(
        () => [
            {
                key: 'rarity',
                label: t('common.rarity', undefined, '稀有度'),
                valueOf: item => String(item.rarity || ''),
                displayOf: item => rarityText(item.rarity),
                renderOf: item => <RarityLabel rarity={item.rarity} />,
                sort: (a, b) => Number(b.values[0]) - Number(a.values[0])
            },
            {
                key: 'weaponType',
                label: t('modules.weapon.type', undefined, '类型'),
                valueOf: item => item.weaponTypeId,
                displayOf: item => item.weaponType
            }
        ],
        [t]
    );

    const facets = useFacetOptions(weapons, facetDefinitions);

    const filtered = useMemo(
        () => filterItems(weapons ?? [], filters, facetDefinitions, item => [item.name, item.weaponId]),
        [weapons, filters, facetDefinitions]
    );

    const listItems = useMemo(
        () =>
            filtered.map(item => ({
                id: item.weaponId,
                name: item.name,
                icon: item.icon,
                subtitle: item.weaponType,
                badge: item.rarity ? <RarityLabel rarity={item.rarity} /> : undefined
            })),
        [filtered]
    );

    const active = useMemo(
        () => (weapons ?? []).find(item => item.weaponId === route.id) ?? null,
        [weapons, route.id]
    );

    if (error) return <p className="p-6 text-center text-danger">{error.message}</p>;

    if (!weapons) {
        return (
            <div className="flex h-full items-center justify-center">
                <Spinner />
            </div>
        );
    }

    return (
        <ListDetailLayout
            detail={<WeaponDetail weapon={active} />}
            list={
                <EntityListPanel
                    activeId={route.id}
                    emptyText={t('modules.weapon.noMatches', undefined, '无匹配武器')}
                    facets={facets}
                    filters={filters}
                    items={listItems}
                    listLabel={t('modules.weapon.title', undefined, '武器')}
                    searchPlaceholder={t('modules.weapon.search', undefined, '搜索武器（名称/ID）')}
                    onFacetChange={setFacet}
                    onSearchChange={setSearch}
                    onSelect={setEntry}
                />
            }
            listTitle={t('modules.weapon.select', undefined, '请选择武器')}
        />
    );
}
