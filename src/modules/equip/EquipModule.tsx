import { useMemo } from 'react';
import { Chip } from '../../ui/Chip';
import { Card, Skeleton, Spinner } from '@heroui/react';
import { useDataClient } from '../../data/context';
import { useGameMaps } from '../../data/useGameMaps';
import { useI18n } from '../../i18n/context';
import { useRouter } from '../../router/context';
import { RarityLabel, rarityText } from '../../ui/RarityLabel';
import { formatModifier } from '../shared/attrFormat';
import { EntityListPanel } from '../shared/EntityListPanel';
import { ListDetailLayout } from '../shared/ListDetailLayout';
import { DetailSection } from '../shared/DetailSection';
import { PlaceholderText } from '../shared/placeholders';
import { ChangeBadge, VersionDiff } from '../shared/versionDiff';
import { filterItems, useFacetOptions, useListFilters, type FacetDefinition } from '../shared/useListFilters';
import { PART_KEYS, useEquipSuitDetail, useEquipSuitList, type AttrModifier, type EquipDetail, type EquipSuitSummary, type SuitDetailData } from './useEquipData';

const FACET_KEYS = ['rarity'] as const;

function usePartName() {
    const { t } = useI18n();
    return (partType: number) => {
        const key = PART_KEYS[partType];
        return key ? t(`modules.equip.parts.${key}`, undefined, key) : t('modules.equip.partFallback', { type: partType }, `部位${partType}`);
    };
}

function ModifierRow({ modifier, maps, showEnhanced }: { modifier: AttrModifier; maps: ReturnType<typeof useGameMaps>['maps']; showEnhanced: boolean }) {
    const { t } = useI18n();
    const attrFallback = (type: number) => t('modules.equip.attributeFallback', { type }, `属性${type}`);
    const baseText = formatModifier(modifier, maps, attrFallback);

    if (!showEnhanced || !modifier.enhancedAttrValues?.length) {
        return <p className="text-muted">{baseText}</p>;
    }

    return (
        <div className="flex flex-wrap items-baseline gap-2">
            <span>{baseText}</span>
            <span className="text-xs text-muted">
                {modifier.enhancedAttrValues.map((val, idx) => `+${idx + 1}: ${formatModifier({ ...modifier, attrValue: val }, maps, attrFallback)}`).join(' / ')}
            </span>
        </div>
    );
}

function EquipCard({ equip, maps }: { equip: EquipDetail; maps: ReturnType<typeof useGameMaps>['maps'] }) {
    const { t } = useI18n();
    const partName = usePartName();
    const client = useDataClient();

    return (
        <Card variant="secondary">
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
                            equip.minWearLevel ? `Lv.${equip.minWearLevel}` : ''
                        ].filter(Boolean).join(' · ')}
                    </Card.Description>
                </div>
            </Card.Header>
            <Card.Content className="space-y-1 text-sm">
                {equip.baseModifier ? (
                    <p className="font-medium">{formatModifier(equip.baseModifier, maps, (type: number) => t('modules.equip.attributeFallback', { type }, `属性${type}`))}</p>
                ) : null}
                {equip.modifiers.map((modifier, index) => (
                    <ModifierRow key={index} modifier={modifier} maps={maps} showEnhanced={Boolean(modifier.enhancedAttrValues?.length)} />
                ))}
            </Card.Content>
        </Card>
    );
}

function SuitDetailView({ suit, detail }: { suit: EquipSuitSummary; detail: SuitDetailData }) {
    const { t } = useI18n();
    const { maps } = useGameMaps();

    return (
        <div className="space-y-6">
            <header>
                <h2 className="text-2xl font-semibold">{suit.name}</h2>
                <div className="mt-2 flex flex-wrap gap-1.5">
                    {suit.rarity ? <Chip size="sm"><RarityLabel rarity={suit.rarity} /></Chip> : null}
                    <Chip size="sm" variant="secondary">
                        {t('modules.equip.equipCount', { count: suit.equipCount }, `${suit.equipCount} 件`)}
                    </Chip>
                </div>
            </header>

            {detail.effects.length > 0 ? (
                <DetailSection title={t('modules.equip.suitEffect', undefined, '套装效果')}>
                    <div className="space-y-3">
                        {detail.effects.map(effect => (
                            <div key={effect.skillId}>
                                <p className="text-sm font-medium">
                                    {t('modules.equip.effectCount', { count: effect.equipCount }, `${effect.equipCount} 件`)}
                                    <span className="ml-2 text-muted">{effect.name || effect.skillId}</span>
                                </p>
                                {effect.description ? (
                                    <p className="mt-0.5 text-sm text-muted whitespace-pre-wrap">
                                        <PlaceholderText desc={effect.description} valueMap={effect.valueMap} />
                                    </p>
                                ) : null}
                            </div>
                        ))}
                    </div>
                </DetailSection>
            ) : null}

            {detail.equipConst ? (
                <DetailSection title={t('modules.equip.sections.enhanceInfo', undefined, '强化信息')}>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                        {detail.equipConst.maxAttrEnhanceLevel ? (
                            <div className="rounded-medium bg-surface-secondary px-2 py-1 text-xs">
                                <span className="text-muted">最大强化等级</span>
                                <span className="ml-auto font-medium">+{detail.equipConst.maxAttrEnhanceLevel}</span>
                            </div>
                        ) : null}
                        {detail.equipConst.equipProduceMaxCount ? (
                            <div className="rounded-medium bg-surface-secondary px-2 py-1 text-xs">
                                <span className="text-muted">最大制造数</span>
                                <span className="ml-auto font-medium">{detail.equipConst.equipProduceMaxCount}</span>
                            </div>
                        ) : null}
                        {detail.equipConst.equipRecycleRatio ? (
                            <div className="rounded-medium bg-surface-secondary px-2 py-1 text-xs">
                                <span className="text-muted">回收返还率</span>
                                <span className="ml-auto font-medium">{(detail.equipConst.equipRecycleRatio * 100).toFixed(0)}%</span>
                            </div>
                        ) : null}
                    </div>
                </DetailSection>
            ) : null}

            <DetailSection title={t('modules.equip.sections.equipList', undefined, '装备列表')}>
                <div className="grid gap-3 md:grid-cols-2">
                    {detail.equips.map(equip => (
                        <EquipCard key={equip.itemId} equip={equip} maps={maps} />
                    ))}
                </div>
            </DetailSection>
        </div>
    );
}

function SuitDetail({ suit }: { suit: EquipSuitSummary | null }) {
    const { t } = useI18n();
    const { detail, error } = useEquipSuitDetail(suit?.suitId ?? null);

    if (!suit) {
        return <p className="py-16 text-center text-muted">{t('modules.equip.select', undefined, '选择装备套组')}</p>;
    }

    if (error) return <p className="py-16 text-center text-danger">{error.message}</p>;

    if (!detail) {
        return (
            <div className="space-y-3">
                <Skeleton className="h-6 w-40" />
                <Skeleton className="h-40 w-full" />
            </div>
        );
    }

    const current = <SuitDetailView suit={suit} detail={detail} />;
    if (!detail.baseline || !detail.baseVersion) return current;

    return (
        <VersionDiff
            baseVersion={detail.baseVersion}
            baseline={<SuitDetailView suit={suit} detail={detail.baseline} />}
            current={current}
        />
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
                badge: (
                    <span className="flex items-center gap-1.5">
                        <ChangeBadge changeType={item.changeType as 'added' | 'modified' | undefined} />
                        {item.rarity ? <RarityLabel rarity={item.rarity} /> : null}
                    </span>
                )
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
            selectionId={route.id}
        />
    );
}
