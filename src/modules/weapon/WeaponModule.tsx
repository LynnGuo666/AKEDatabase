import { useMemo, useState } from 'react';
import { Chip } from '../../ui/Chip';
import { Button, Card, Skeleton, Spinner } from '@heroui/react';
import { useDataClient } from '../../data/context';
import { text } from '../../data/TableStore';
import { useI18n } from '../../i18n/context';
import { useRouter } from '../../router/context';
import { parseLevelList, useSettings } from '../../settings/context';
import { RichText } from '../../lib/richtext';
import { EntityListPanel } from '../shared/EntityListPanel';
import { RarityLabel, rarityText } from '../../ui/RarityLabel';
import { ListDetailLayout } from '../shared/ListDetailLayout';
import { filterItems, useFacetOptions, useListFilters, type FacetDefinition } from '../shared/useListFilters';
import { ChangeBadge, VersionDiff } from '../shared/versionDiff';
import { DetailSection } from '../shared/DetailSection';
import { PlaceholderText, blackboardValueMap } from '../shared/placeholders';
import { ValueTip } from '../shared/ValueTip';
import { useWeaponDetail, useWeaponList, type WeaponDetailTables, type WeaponSummary } from './useWeaponData';

const FACET_KEYS = ['rarity', 'weaponType'] as const;

/** 纯渲染视图：同一个视图用于当前版本与基线版本，供版本差异对比。 */
function WeaponDetailView({ weapon, detail }: { weapon: WeaponSummary; detail: WeaponDetailTables }) {
    const { t } = useI18n();
    const client = useDataClient();
    const { settings } = useSettings();
    const weaponLevels = settings.levelSettings.enabled ? parseLevelList(settings.levelSettings.weaponLevels, 90) : [];
    const [showAllLevels, setShowAllLevels] = useState(false);

    const name = text(detail.item.name, weapon.name);
    const desc = text(detail.item.desc);
    const decoDesc = text(detail.item.decoDesc);
    const weaponDesc = text(detail.weapon.weaponDesc);
    const iconId = detail.item.iconId || weapon.weaponId;
    const maxLevel = Number(detail.weapon.maxLv || weapon.maxLevel || 90);

    const upgradeRows = (detail.upgrade[String(detail.weapon.levelTemplateId ?? '')]?.list ?? [])
        .map(entry => ({ level: Number(entry.weaponLv ?? 0), atk: Number(entry.baseAtk ?? 0) }))
        .filter(row => row.level > 0);

    const visibleLevels = useMemo(() => {
        if (weaponLevels.length === 0 || showAllLevels) return upgradeRows;
        const levelSet = new Set(weaponLevels);
        const filtered = upgradeRows.filter(row => levelSet.has(row.level));
        if (filtered.length > 0) return filtered;
        const fallback = upgradeRows.filter(row => row.level === Math.max(...weaponLevels));
        return fallback.length > 0 ? fallback : upgradeRows;
    }, [upgradeRows, weaponLevels, showAllLevels]);

    const skillPatch = detail.skillPatch;
    const skillIds = detail.weapon.weaponSkillList ?? [];
    const breakthrough = detail.breakthrough[String(detail.weapon.breakthroughTemplateId ?? '')];
    const talents = detail.talents[String(detail.weapon.talentTemplateId ?? '')];

    return (
        <div className="space-y-6">
            <header className="flex items-start gap-4">
                <img
                    alt="" loading="lazy" decoding="async"
                    className="size-20 shrink-0 rounded-large bg-surface-secondary object-contain"
                    src={client.dataSource.resolveImageUrl(weapon.icon)}
                />
                <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                        <h2 className="truncate text-2xl font-semibold">{name}</h2>
                        <RarityLabel rarity={weapon.rarity} />
                        <span className="text-xs text-muted">{weapon.weaponId}</span>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                        {weapon.weaponType ? (
                            <Chip size="sm" variant="secondary">
                                {weapon.weaponType}
                            </Chip>
                        ) : null}
                        <Chip size="sm" variant="secondary">
                            {t('common.level', undefined, '等级')} {maxLevel}
                        </Chip>
                    </div>
                    {desc ? <p className="mt-2 text-sm whitespace-pre-wrap text-muted">{desc}</p> : null}
                    {decoDesc ? <p className="mt-1 text-sm whitespace-pre-wrap text-muted">{decoDesc}</p> : null}
                </div>
                <img
                    alt="" loading="lazy" decoding="async"
                    className="hidden h-40 w-40 shrink-0 rounded-large bg-surface-secondary object-contain lg:block"
                    src={client.dataSource.resolveImageUrl(`/public/images/assets/beyond/dynamicassets/gameplay/ui/sprites/gachaweapon/${iconId}.png`)}
                    onError={event => {
                        event.currentTarget.style.display = 'none';
                    }}
                />
            </header>

            {upgradeRows.length > 0 ? (
                <DetailSection title={t('modules.weapon.baseAttackRange', { max: upgradeRows.length }, `基础攻击力（1-${upgradeRows.length}级）`)}>
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                            <thead>
                                <tr className="border-b border-border text-muted">
                                    <th className="px-3 py-2 text-left font-medium">{t('common.level', undefined, '等级')}</th>
                                    <th className="px-3 py-2 text-left font-medium">{t('common.attack', undefined, '攻击力')}</th>
                                </tr>
                            </thead>
                            <tbody>
                                {visibleLevels.map(row => (
                                    <tr key={row.level} className="border-b border-separator last:border-0">
                                        <td className="px-3 py-1.5">
                                            <ValueTip display={row.level} details={{ rawValue: row.level }} />
                                        </td>
                                        <td className="px-3 py-1.5">
                                            <ValueTip display={row.atk} details={{ rawValue: row.atk }} />
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                    {weaponLevels.length > 0 && upgradeRows.length > visibleLevels.length ? (
                        <Button size="sm" variant="secondary" onPress={() => setShowAllLevels(prev => !prev)}>
                            {showAllLevels
                                ? t('common.collapseExtraLevels', undefined, '收起多余等级')
                                : t('common.expandAllLevels', undefined, '展开所有等级')}
                        </Button>
                    ) : null}
                </DetailSection>
            ) : null}

            {skillIds.length > 0 ? (
                <DetailSection title={t('modules.weapon.sections.skillData', undefined, '技能数据')}>
                    {skillIds.map(skillId => {
                        const bundle = skillPatch[skillId]?.SkillPatchDataBundle ?? [];
                        if (bundle.length === 0) return null;
                        const skillName = text(bundle[0]?.skillName, skillId);
                        return (
                            <div key={skillId} className="space-y-1.5">
                                <p className="text-sm font-medium">{skillName}</p>
                                {bundle.map((skill, index) => (
                                    <div key={index} className="flex gap-2 text-sm">
                                        <span className="shrink-0 text-muted">
                                            {t('modules.weapon.levelAbbreviation', { level: Number(skill.level ?? 0) }, `Lv.${skill.level ?? ''}`)}
                                        </span>
                                        <span className="min-w-0 flex-1 whitespace-pre-wrap">
                                            <PlaceholderText desc={text(skill.description)} valueMap={blackboardValueMap(skill.blackboard)} />
                                        </span>
                                    </div>
                                ))}
                            </div>
                        );
                    })}
                </DetailSection>
            ) : null}

            {breakthrough?.list?.length ? (
                <DetailSection title={t('modules.weapon.sections.breakthroughMaterials', undefined, '突破材料')}>
                    <div className="grid gap-2 sm:grid-cols-2">
                        {breakthrough.list.map((row, index) => {
                            const level = Number(row.breakthroughShowLv ?? 0);
                            const gold = Number(row.breakthroughGold ?? 0);
                            return (
                                <Card key={index} variant="secondary">
                                    <Card.Header>
                                        <Card.Title className="text-sm">
                                            {t('modules.weapon.breakthroughLevel', { level: level === 0 ? t('modules.weapon.initial', undefined, '初始') : level }, `突破 ${level}`)}
                                        </Card.Title>
                                    </Card.Header>
                                    <Card.Content className="space-y-0.5">
                                        {gold > 0 ? (
                                            <div className="flex items-center gap-2 py-0.5 text-sm">
                                                <span className="text-muted">{t('modules.weapon.gold', undefined, '金币')}</span>
                                                <span>{gold.toLocaleString()}</span>
                                            </div>
                                        ) : null}
                                                        {(row.breakItemList ?? []).map((item, itemIndex) =>
                                                            Number(item.count ?? 0) <= 0 ? null : (
                                                                <div key={itemIndex} className="flex items-center gap-2 py-0.5 text-sm">
                                                                    <img
                                                                        alt="" loading="lazy" decoding="async"
                                                                        className="size-5 rounded object-contain"
                                                                        src={client.dataSource.resolveImageUrl(`/public/images/assets/beyond/dynamicassets/gameplay/ui/sprites/itemiconbig/${detail.items[String(item.id ?? '')]?.iconId ?? item.id}.png`)}
                                                                        onError={event => {
                                                                            event.currentTarget.style.display = 'none';
                                                                        }}
                                                                    />
                                                                    <span className="min-w-0 flex-1 truncate">
                                                                        {text(detail.items[String(item.id ?? '')]?.name, String(item.id))}
                                                                    </span>
                                                                    <span>×{item.count}</span>
                                                                </div>
                                                            )
                                                        )}
                                        {(row.skillLevelBounds ?? []).some(bound => Number(bound.upperBound ?? 0) > 0) ? (
                                            <div className="mt-1.5 space-y-0.5 text-xs text-muted">
                                                {(row.skillLevelBounds ?? []).map((bound, boundIndex) => {
                                                    const lower = Number(bound.lowerBound ?? 0);
                                                    const upper = Number(bound.upperBound ?? 0);
                                                    if (upper <= 0) return null;
                                                    return (
                                                        <div key={boundIndex}>
                                                            {t('modules.weapon.skillLevelBounds', { skill: boundIndex + 1, lower, upper }, `技能${boundIndex + 1}：${lower}-${upper}`)}
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        ) : null}
                                    </Card.Content>
                                </Card>
                            );
                        })}
                    </div>
                </DetailSection>
            ) : null}

            {talents?.list?.length ? (
                <DetailSection title={t('modules.weapon.sections.potentials', undefined, '潜能')}>
                    <div className="grid gap-2 sm:grid-cols-2">
                        {talents.list.map((row, index) => (
                            <Card key={index} variant="secondary">
                                <Card.Header>
                                    <Card.Title className="text-sm">
                                        {t('modules.weapon.potentialLevel', { level: Number(row.talentLv ?? 0) }, `潜能 ${row.talentLv ?? ''}`)}
                                    </Card.Title>
                                </Card.Header>
                                <Card.Content className="space-y-0.5">
                                {(row.skillLevelExtraBounds ?? []).some(bound => Number(bound.upperBound ?? 0) > 0) ? (
                                    <div className="space-y-0.5 text-sm text-muted">
                                        {(row.skillLevelExtraBounds ?? []).map((bound, boundIndex) => {
                                            const upper = Number(bound.upperBound ?? 0);
                                            if (upper <= 0) return null;
                                            return (
                                                <div key={boundIndex}>
                                                    {t('modules.weapon.skillUpperBound', { skill: boundIndex + 1, upper }, `技能${boundIndex + 1} 上限 +${upper}`)}
                                                </div>
                                            );
                                        })}
                                    </div>
                                ) : (
                                    <p className="text-sm text-muted">{t('modules.weapon.noExtraEffect', undefined, '无额外效果')}</p>
                                )}
                                </Card.Content>
                            </Card>
                        ))}
                    </div>
                </DetailSection>
            ) : null}

            {weaponDesc ? (
                <DetailSection title={t('modules.weapon.sections.story', undefined, '武器故事')}>
                    <p className="text-sm leading-relaxed whitespace-pre-wrap">
                        <RichText text={weaponDesc} />
                    </p>
                </DetailSection>
            ) : null}
        </div>
    );
}

function WeaponDetail({ weapon }: { weapon: WeaponSummary | null }) {
    const { t } = useI18n();
    const { data, error } = useWeaponDetail(weapon?.weaponId ?? null);

    if (!weapon) {
        return <p className="py-16 text-center text-muted">{t('modules.weapon.select', undefined, '请选择武器')}</p>;
    }

    if (error) return <p className="py-16 text-center text-danger">{error.message}</p>;

    if (!data) {
        return (
            <div className="space-y-3">
                <Skeleton className="h-6 w-40" />
                <Skeleton className="h-24 w-full" />
            </div>
        );
    }

    const current = <WeaponDetailView weapon={weapon} detail={data.detail} />;
    if (!data.baseline || !data.baseVersion) return current;

    return (
        <VersionDiff
            baseVersion={data.baseVersion}
            baseline={<WeaponDetailView weapon={weapon} detail={data.baseline} />}
            current={current}
        />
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
                badge: (
                    <span className="flex items-center gap-1.5">
                        <ChangeBadge changeType={item.changeType as 'added' | 'modified' | undefined} />
                        {item.rarity ? <RarityLabel rarity={item.rarity} /> : null}
                    </span>
                )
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
            selectionId={route.id}
        />
    );
}
