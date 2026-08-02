import { useMemo } from 'react';
import { Card, Chip, Separator, Skeleton, Spinner } from '@heroui/react';
import { useDataClient } from '../../data/context';
import { useGameMaps } from '../../data/useGameMaps';
import { useI18n } from '../../i18n/context';
import { useRouter } from '../../router/context';
import { RarityLabel, rarityText } from '../../ui/RarityLabel';
import { formatModifier } from '../shared/attrFormat';
import { EntityListPanel } from '../shared/EntityListPanel';
import { ListDetailLayout } from '../shared/ListDetailLayout';
import { filterItems, useFacetOptions, useListFilters, type FacetDefinition } from '../shared/useListFilters';
import { PART_KEYS, useEquipSuitDetail, useEquipSuitList, type EquipSuitSummary } from './useEquipData';

const FACET_KEYS = ['rarity'] as const;

function SuitDetail({ suit }: { suit: EquipSuitSummary | null }) {
    const { t } = useI18n();
    const client = useDataClient();
    const { maps } = useGameMaps();
    const { detail, error } = useEquipSuitDetail(suit?.suitId ?? null);

    if (!suit) {
        return (
            <p className="py-16 text-center text-muted">
                {t('modules.equip.select', undefined, '选择装备套组')}
            </p>
        );
    }

    if (error) return <p className="py-16 text-center text-danger">{error.message}</p>;

    const partName = (partType: number) => {
        const key = PART_KEYS[partType];
        return key
            ? t(`modules.equip.parts.${key}`, undefined, key)
            : t('modules.equip.partFallback', { type: partType }, `部位${partType}`);
    };
    const attrFallback = (type: number) =>
        t('modules.equip.attributeFallback', { type }, `属性${type}`);

    return (
        <div className="space-y-6">
            <header className="flex items-center gap-4">
                <img
                    alt=""
                    className="size-20 rounded-large bg-surface-secondary object-contain"
                    src={client.dataSource.resolveImageUrl(suit.icon)}
                />
                <div className="min-w-0">
                    <h2 className="truncate text-2xl font-semibold">{suit.name}</h2>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                        {suit.rarity ? (
                            <Chip size="sm">
                                <RarityLabel rarity={suit.rarity} />
                            </Chip>
                        ) : null}
                        <Chip size="sm" variant="secondary">
                            {t('modules.equip.equipCount', { count: suit.equipCount }, `${suit.equipCount} 件`)}
                        </Chip>
                    </div>
                </div>
            </header>

            <Separator />

            {detail === null ? (
                <div className="space-y-3">
                    <Skeleton className="h-20 w-full" />
                    <Skeleton className="h-40 w-full" />
                </div>
            ) : (
                <>
                    {detail.effects.length > 0 ? (
                        <Card className="min-w-0">
                            <Card.Header>
                                <Card.Title>{t('modules.equip.suitEffect', undefined, '套装效果')}</Card.Title>
                            </Card.Header>
                            <Card.Content className="space-y-2 text-sm">
                                {detail.effects.map(effect => (
                                    <p key={effect.skillId}>
                                        <span className="font-medium">
                                            {t(
                                                'modules.equip.effectCount',
                                                { count: effect.equipCount },
                                                `${effect.equipCount} 件`
                                            )}
                                        </span>
                                        <span className="text-muted"> · {effect.skillId}</span>
                                    </p>
                                ))}
                            </Card.Content>
                        </Card>
                    ) : null}

                    <div className="grid gap-3 md:grid-cols-2">
                        {detail.equips.map(equip => (
                            <Card key={equip.itemId} className="min-w-0">
                                <Card.Header className="flex-row items-center gap-3">
                                    <img
                                        alt=""
                                        className="size-12 shrink-0 rounded-medium bg-surface-secondary object-contain"
                                        decoding="async"
                                        loading="lazy"
                                        src={client.dataSource.resolveImageUrl(equip.icon)}
                                    />
                                    <div className="min-w-0">
                                        <Card.Title className="truncate text-base">{equip.name}</Card.Title>
                                        <Card.Description className="text-xs">
                                            {[
                                                partName(equip.partType),
                                                equip.rarity ? rarityText(equip.rarity) : '',
                                                equip.minWearLevel
                                                    ? t(
                                                          'modules.equip.levelAbbreviation',
                                                          { level: equip.minWearLevel },
                                                          `Lv.${equip.minWearLevel}`
                                                      )
                                                    : ''
                                            ]
                                                .filter(Boolean)
                                                .join(' · ')}
                                        </Card.Description>
                                    </div>
                                </Card.Header>
                                <Card.Content className="space-y-1 text-sm">
                                    {equip.baseModifier ? (
                                        <p className="font-medium">
                                            {formatModifier(equip.baseModifier, maps, attrFallback)}
                                        </p>
                                    ) : null}
                                    {equip.modifiers.map((modifier, index) => (
                                        <p key={index} className="text-muted">
                                            {formatModifier(modifier, maps, attrFallback)}
                                        </p>
                                    ))}
                                </Card.Content>
                            </Card>
                        ))}
                    </div>
                </>
            )}
        </div>
    );
}

export function EquipModule() {
    const { t } = useI18n();
    const { route, setEntry } = useRouter();
    const independentLabel = t('modules.equip.independentEquipment', undefined, '独立装备');
    const { suits, error } = useEquipSuitList(independentLabel);
    const { filters, setSearch, setFacet } = useListFilters(FACET_KEYS);

    const facetDefinitions = useMemo<FacetDefinition<EquipSuitSummary>[]>(
        () => [
            {
                key: 'rarity',
                label: t('common.rarity', undefined, '稀有度'),
                valueOf: item => String(item.rarity || ''),
                displayOf: item => rarityText(item.rarity),
                renderOf: item => <RarityLabel rarity={item.rarity} />,
                sort: (a, b) => Number(b.values[0]) - Number(a.values[0])
            }
        ],
        [t]
    );

    const facets = useFacetOptions(suits, facetDefinitions);

    const filtered = useMemo(
        () => filterItems(suits ?? [], filters, facetDefinitions, item => [item.name, item.suitId]),
        [suits, filters, facetDefinitions]
    );

    const listItems = useMemo(
        () =>
            filtered.map(item => ({
                id: item.suitId,
                name: item.name,
                icon: item.icon,
                subtitle: t('modules.equip.equipCount', { count: item.equipCount }, `${item.equipCount} 件`),
                badge: item.rarity ? <RarityLabel rarity={item.rarity} /> : undefined
            })),
        [filtered, t]
    );

    const active = useMemo(
        () => (suits ?? []).find(item => item.suitId === route.id) ?? null,
        [suits, route.id]
    );

    if (error) return <p className="p-6 text-center text-danger">{error.message}</p>;

    if (!suits) {
        return (
            <div className="flex h-full items-center justify-center">
                <Spinner />
            </div>
        );
    }

    return (
        <ListDetailLayout
            detail={<SuitDetail suit={active} />}
            list={
                <EntityListPanel
                    activeId={route.id}
                    emptyText={t('modules.equip.noMatches', undefined, '无匹配套组')}
                    facets={facets}
                    filters={filters}
                    items={listItems}
                    listLabel={t('modules.equip.equipmentSets', undefined, '装备套组')}
                    searchPlaceholder={t('modules.equip.search', undefined, '搜索装备套组（名称/ID）')}
                    onFacetChange={setFacet}
                    onSearchChange={setSearch}
                    onSelect={setEntry}
                />
            }
            listTitle={t('modules.equip.select', undefined, '选择装备套组')}
        />
    );
}
