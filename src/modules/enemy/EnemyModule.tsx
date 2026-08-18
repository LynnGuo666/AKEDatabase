import { useMemo, useState } from 'react';
import { Chip } from '../../ui/Chip';
import { Button, Card, Skeleton, Spinner, Tooltip } from '@heroui/react';
import { useDataClient } from '../../data/context';
import { useGameMaps } from '../../data/useGameMaps';
import { useI18n } from '../../i18n/context';
import { useRouter } from '../../router/context';
import { parseLevelList, useSettings } from '../../settings/context';
import { RichText } from '../../lib/richtext';
import { EntityListPanel } from '../shared/EntityListPanel';
import { ListDetailLayout } from '../shared/ListDetailLayout';
import { filterItems, useFacetOptions, useListFilters, type FacetDefinition } from '../shared/useListFilters';
import { ChangeBadge, VersionDiff } from '../shared/versionDiff';
import { DetailSection } from '../shared/DetailSection';
import { ValueTip } from '../shared/ValueTip';
import { META_FIELDS, metaValues, useEnemyDetail, useEnemyList, type EnemyDetailData, type EnemySummary, type EnemyVariant } from './useEnemyData';

const FACET_KEYS = ['displayType'] as const;

const ENEMY_TYPE_KEYS: Record<number, string> = { 0: 'normal', 1: 'elite', 2: 'boss', 3: 'special', 4: 'dangerous' };

function formatNumber(value: number): string {
    return Number.isInteger(value) ? String(value) : String(Number(value.toFixed(2)));
}

function MetaGrid({ meta, labels }: { meta: Record<string, number | string | undefined>; labels: Record<string, string> }) {
    return (
        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
            {META_FIELDS.map(key => {
                const value = meta[key];
                if (value === undefined || value === null || value === '') return null;
                return (
                    <div key={key} className="flex items-baseline gap-1.5 rounded-medium bg-surface-secondary px-2 py-1 text-xs">
                        <span className="truncate text-muted">{labels[key]}</span>
                        <span className="ml-auto shrink-0 font-medium">
                            <ValueTip display={String(value)} details={{ rawValue: value }} />
                        </span>
                    </div>
                );
            })}
        </div>
    );
}

/** 单个变种的等级属性表 + 展开/折叠。 */
function VariantCard({
    variant,
    index,
    levelSettingsEnabled,
    enemyLevels,
    labels,
    baseMeta
}: {
    variant: EnemyVariant;
    index: number;
    levelSettingsEnabled: boolean;
    enemyLevels: number[];
    labels: Record<string, string>;
    baseMeta: EnemyDetailData['baseSnapshot'];
}) {    const { t } = useI18n();
    const { settings } = useSettings();
    const showHidden = settings.showHidden;
    const [showAll, setShowAll] = useState(false);

    const allRows = variant.levels.map((level, rowIndex) => ({
        level,
        hp: variant.hp[rowIndex],
        atk: variant.atk[rowIndex],
        def: variant.def[rowIndex],
        hpDetails: variant.hpDetails[rowIndex],
        atkDetails: variant.atkDetails[rowIndex],
        defDetails: variant.defDetails[rowIndex]
    }));
    const visibleRows = useMemo(() => {
        if (!levelSettingsEnabled || enemyLevels.length === 0 || showAll) return allRows;
        const levelSet = new Set(enemyLevels);
        const filtered = allRows.filter(row => levelSet.has(row.level));
        if (filtered.length > 0) return filtered;
        const fallback = allRows.filter(row => row.level === Math.max(...enemyLevels));
        return fallback.length > 0 ? fallback : allRows;
    }, [allRows, levelSettingsEnabled, enemyLevels, showAll]);

    const flags = [];
    if (variant.isDangerous) flags.push({ key: 'dangerous', className: 'bg-danger/15 text-danger' });
    if (variant.showBigEffect) flags.push({ key: 'globalEffect', className: 'bg-warning/15 text-warning' });
    if (variant.showBigHeadbar) flags.push({ key: 'pinnedHealthBar', className: 'bg-accent/15 text-accent' });

    const variantId = showHidden && variant.enemyId ? variant.enemyId : t('modules.enemy.variantFallback', { number: index + 1 }, `变种 ${index + 1}`);

    return (
        <Card variant="secondary"><Card.Content>
            <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-medium">{variantId}</span>
                {!variant.isBase ? (
                    <Tooltip.Root closeDelay={0} delay={0}>
                        <Tooltip.Trigger>
                            <span className="cursor-help rounded bg-surface-secondary px-1.5 py-0.5 text-xs text-muted">
                                {variant.attrTemplateId}
                            </span>
                        </Tooltip.Trigger>
                        <Tooltip.Content className="max-w-xs">
                            <div className="grid grid-cols-2 gap-x-3 gap-y-0.5">
                                {META_FIELDS.map(key => {
                                    const value = variant.fullAttrs[key];
                                    if (value === undefined || value === null) return null;
                                    return (
                                        <div key={key} className="flex justify-between gap-2 text-xs">
                                            <span className="text-muted">{labels[key]}</span>
                                            <span className="font-medium">{String(value)}</span>
                                        </div>
                                    );
                                })}
                            </div>
                        </Tooltip.Content>
                    </Tooltip.Root>
                ) : null}
                {flags.map(flag => (
                    <Chip key={flag.key} size="sm" className={flag.className}>
                        {t(`modules.enemy.flags.${flag.key}`, undefined, flag.key)}
                    </Chip>
                ))}
            </div>

            {variant.attrModifiersStr ? (
                <p className="mt-1.5 text-xs text-muted">{variant.attrModifiersStr}</p>
            ) : null}
            {showHidden ? (
                variant.bornBuffs.length > 0 ? (
                    <div className="mt-1.5 flex flex-wrap gap-1">
                        {variant.bornBuffs.map(buffId => (
                            <Chip key={buffId} size="sm" variant="secondary">
                                {buffId}
                            </Chip>
                        ))}
                    </div>
                ) : null
            ) : variant.buffModifiersStr ? (
                <p className="mt-1.5 text-xs text-muted">
                    <b>{t('modules.enemy.buffBonus', undefined, 'buff加成')}</b> {variant.buffModifiersStr}
                </p>
            ) : null}

            {!variant.isBase ? (
                <div className="mt-2 space-y-0.5 text-xs">
                    {META_FIELDS.map(key => {
                        const baseValue = baseMeta[key];
                        const currentValue = variant.fullAttrs[key];
                        if (baseValue === undefined && currentValue === undefined) return null;
                        if (baseValue === currentValue) return null;
                        if (typeof baseValue === 'number' && typeof currentValue === 'number' && Math.abs(baseValue - currentValue) < 0.0001) return null;
                        const diff = (currentValue ?? 0) - (baseValue ?? 0);
                        const sign = diff > 0 ? '+' : '';
                        const diffText = Number.isInteger(diff) ? String(diff) : diff.toFixed(2);
                        const detail = variant.fullAttrDetails[key];
                        return (
                            <div key={key} className="flex flex-wrap items-baseline gap-1">
                                <span className="text-muted">{labels[key]}:</span>
                                <ValueTip display={String(baseValue ?? '-')} details={{ rawValue: baseValue }} />
                                <span>→</span>
                                <ValueTip display={String(currentValue ?? '-')} details={detail ?? { rawValue: currentValue }} />
                                <span className={diff < 0 ? 'text-danger' : 'text-success'}>
                                    (
                                    <ValueTip
                                        display={`${sign}${diffText}`}
                                        details={{
                                            name: labels[key],
                                            rawValue: baseValue ?? 0,
                                            value: diff,
                                            changed: true,
                                            formula: `${currentValue ?? 0} - ${baseValue ?? 0} = ${diff}`
                                        }}
                                    />
                                    )
                                </span>
                            </div>
                        );
                    })}
                </div>
            ) : null}

            {allRows.length > 0 ? (
                <>
                    <div className="mt-2 overflow-x-auto">
                        <table className="w-full text-sm">
                            <thead>
                                <tr className="border-b border-border text-muted">
                                    <th className="px-2 py-1.5 text-left font-medium">{t('common.level', undefined, '等级')}</th>
                                    <th className="px-2 py-1.5 text-left font-medium">{t('modules.enemy.columns.maxHp', undefined, '最大生命')}</th>
                                    <th className="px-2 py-1.5 text-left font-medium">{t('common.attack', undefined, '攻击力')}</th>
                                    <th className="px-2 py-1.5 text-left font-medium">{t('modules.enemy.columns.defense', undefined, '防御力')}</th>
                                </tr>
                            </thead>
                            <tbody>
                                {visibleRows.map(row => (
                                    <tr key={row.level} className="border-b border-separator last:border-0">
                                        <td className="px-2 py-1">
                                            <ValueTip display={row.level} details={{ rawValue: row.level }} />
                                        </td>
                                        <td className="px-2 py-1">
                                            <ValueTip display={formatNumber(row.hp)} details={row.hpDetails ?? { rawValue: row.hp }} />
                                        </td>
                                        <td className="px-2 py-1">
                                            <ValueTip display={formatNumber(row.atk)} details={row.atkDetails ?? { rawValue: row.atk }} />
                                        </td>
                                        <td className="px-2 py-1">
                                            <ValueTip display={formatNumber(row.def)} details={row.defDetails ?? { rawValue: row.def }} />
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                    {levelSettingsEnabled && enemyLevels.length > 0 && allRows.length > visibleRows.length ? (
                        <Button
                            className="mt-1.5"
                            variant="ghost"
                            size="sm"
                            onPress={() => setShowAll(prev => !prev)}
                        >
                            {showAll
                                ? t('common.collapseExtraLevels', undefined, '收起多余等级')
                                : t('common.expandAllLevels', undefined, '展开所有等级')}
                        </Button>
                    ) : null}
                </>
            ) : null}
        </Card.Content>
        </Card>
    );
}

/** 纯渲染视图：当前与基线版本共用。 */
function EnemyDetailView({ enemy, detail }: { enemy: EnemySummary; detail: EnemyDetailData }) {
    const { t } = useI18n();
    const client = useDataClient();
    const { maps } = useGameMaps();
    const { settings } = useSettings();
    const showHidden = settings.showHidden;
    const enemyLevels = settings.levelSettings.enabled ? parseLevelList(settings.levelSettings.enemyLevels, 100) : [];

    const attrMap = maps?.ATTR_MAP ?? {};
    const labels = useMemo(() => {
        const resistanceByKey: Partial<Record<keyof EnemyDetailData['baseSnapshot'], number>> = {
            physicalResistance: 94,
            naturalResistance: 95,
            crystResistance: 96,
            pulseResistance: 97,
            fireResistance: 98,
            etherResistance: 99
        };
        const result: Record<string, string> = {};
        META_FIELDS.forEach(key => {
            const attrType = resistanceByKey[key];
            result[key] =
                attrType !== undefined ? attrMap[String(attrType)] ?? t(`modules.enemy.meta.${key}`, undefined, key) : t(`modules.enemy.meta.${key}`, undefined, key);
        });
        return result;
    }, [attrMap, t]);

    return (
        <div className="space-y-6">
            <header className="flex items-start gap-4">
                <img
                    alt="" loading="lazy" decoding="async"
                    className="size-20 shrink-0 rounded-large bg-surface-secondary object-contain"
                    src={client.dataSource.resolveImageUrl(enemy.icon)}
                />
                <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                        <h2 className="truncate text-2xl font-semibold">{detail.name}</h2>
                        <span className="text-xs text-muted">{enemy.templateId}</span>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                        {detail.displayTypeName ? <Chip size="sm">{detail.displayTypeName}</Chip> : null}
                        {detail.distribution.map(distribution => (
                            <Chip
                                key={String((distribution.areaName as { text?: unknown } | undefined)?.text ?? '')}
                                size="sm"
                                variant="secondary"
                            >
                                {text(distribution.areaName)}
                            </Chip>
                        ))}
                    </div>
                    <div className="mt-3">
                        <MetaGrid meta={metaValues(detail.meta, detail.poiseKnotPct)} labels={labels} />
                    </div>
                </div>
                <img
                    alt="" loading="lazy" decoding="async"
                    className="hidden h-40 w-40 shrink-0 rounded-large bg-surface-secondary object-contain lg:block"
                    src={client.dataSource.resolveImageUrl(`/public/images/assets/beyond/dynamicassets/gameplay/ui/sprites/monstericonbig/${enemy.templateId}.png`)}
                    onError={event => {
                        event.currentTarget.style.display = 'none';
                    }}
                />
            </header>

            {detail.description ? (
                <DetailSection title={t('modules.enemy.overview.description', undefined, '描述')}>
                    <p className="text-sm leading-relaxed whitespace-pre-wrap">
                        <RichText text={detail.description} />
                    </p>
                </DetailSection>
            ) : null}

            {detail.skillDescriptions.length > 0 ? (
                <DetailSection title={t('modules.enemy.abilities', undefined, '能力')}>
                    <div className="space-y-2">
                        {detail.skillDescriptions.map((description, index) => (
                            <p key={index} className="text-sm whitespace-pre-wrap">
                                <RichText text={description} />
                            </p>
                        ))}
                    </div>
                </DetailSection>
            ) : null}

            {detail.poiseKnotBuffList.length > 0 || detail.poiseKnotBuffModifiersStr ? (
                <DetailSection title={t('modules.enemy.sections.poiseBreakBuffs', undefined, '失衡打断 Buff')}>
                    {showHidden ? (
                        <div className="flex flex-wrap gap-1">
                            {detail.poiseKnotBuffList.map(buffId => (
                                <Chip key={buffId} size="sm" variant="secondary">
                                    {buffId}
                                </Chip>
                            ))}
                        </div>
                    ) : detail.poiseKnotBuffModifiersStr ? (
                        <p className="text-sm text-muted">
                            <b>{t('modules.enemy.buffBonus', undefined, 'buff加成')}</b> {detail.poiseKnotBuffModifiersStr}
                        </p>
                    ) : null}
                </DetailSection>
            ) : null}

            <DetailSection title={t('modules.enemy.sections.variantAttributes', undefined, '变种属性')}>
                {detail.variants.length === 0 ? (
                    <p className="text-sm text-muted">{t('modules.enemy.noVariants', undefined, '无变种数据')}</p>
                ) : (
                    <div className="space-y-3">
                        {detail.variants.map((variant, index) => (
                            <VariantCard
                                baseMeta={detail.baseSnapshot}
                                enemyLevels={enemyLevels}
                                index={index}
                                labels={labels}
                                levelSettingsEnabled={settings.levelSettings.enabled}
                                variant={variant}
                            />
                        ))}
                    </div>
                )}
            </DetailSection>
        </div>
    );
}

function EnemyDetail({ enemy }: { enemy: EnemySummary | null }) {
    const { t } = useI18n();
    const { result, error } = useEnemyDetail(enemy?.templateId ?? null, enemy);

    if (!enemy) {
        return <p className="py-16 text-center text-muted">{t('modules.enemy.select', undefined, '请选择敌人')}</p>;
    }

    if (error) return <p className="py-16 text-center text-danger">{error.message}</p>;

    if (!result) {
        return (
            <div className="space-y-3">
                <Skeleton className="h-6 w-40" />
                <Skeleton className="h-24 w-full" />
            </div>
        );
    }

    const current = <EnemyDetailView enemy={enemy} detail={result.detail} />;
    if (!result.baseline || !result.baseVersion) return current;

    return (
        <VersionDiff
            baseVersion={result.baseVersion}
            baseline={<EnemyDetailView enemy={enemy} detail={result.baseline} />}
            current={current}
        />
    );
}

function text(ref: unknown, fallback = ''): string {
    if (typeof ref === 'string') return ref;
    if (ref && typeof ref === 'object' && 'text' in ref) return String((ref as { text?: unknown }).text || fallback || '');
    return fallback;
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
                displayOf: item => item.displayTypeName || ENEMY_TYPE_KEYS[Number(item.displayType)] || item.displayType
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
                badge: (
                    <span className="flex items-center gap-1.5">
                        <ChangeBadge changeType={item.changeType as 'added' | 'modified' | undefined} />
                        {item.variantCount > 1 ? `×${item.variantCount}` : null}
                    </span>
                )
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
            selectionId={route.id}
        />
    );
}
