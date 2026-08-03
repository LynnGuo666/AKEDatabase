import { useMemo } from 'react';
import { Chip } from '../../ui/Chip';
import { Card, Separator, Skeleton, Spinner } from '@heroui/react';
import { useDataClient } from '../../data/context';
import { useI18n } from '../../i18n/context';
import { useRouter } from '../../router/context';
import { useSettings } from '../../settings/context';
import { RichText } from '../../lib/richtext';
import { EntityListPanel } from '../shared/EntityListPanel';
import { ListDetailLayout } from '../shared/ListDetailLayout';
import { filterItems, useListFilters } from '../shared/useListFilters';
import { ChangeBadge, VersionDiff } from '../shared/versionDiff';
import {
    useAchievementCategoryDetail,
    useAchievementCategoryList,
    type AchievementCategoryDetail,
    type AchievementCategorySummary,
    type AchievementEntry,
    type AchievementLevel
} from './useAchievementData';

/** 奖章分类只有 8 个，不需要额外的筛选维度。 */
const FACET_KEYS: readonly string[] = [];

function AchievementBadges({ achievement }: { achievement: AchievementEntry }) {
    const { t } = useI18n();
    const badges = [
        achievement.canBeUpgraded ? t('modules.achievement.badges.upgradable', undefined, '可升级') : null,
        achievement.canBePlated ? t('modules.achievement.badges.platable', undefined, '可镀层') : null,
        achievement.applyRareEffect ? t('modules.achievement.badges.rareEffect', undefined, '止境认证') : null,
        achievement.noObtainCanView
            ? null
            : t('modules.achievement.badges.hidden', undefined, '隐藏')
    ].filter((badge): badge is string => Boolean(badge));

    if (badges.length === 0) return null;

    return (
        <div className="flex flex-wrap gap-1.5 pt-1">
            {badges.map(badge => (
                <Chip
                    key={badge}
                    size="sm"
                    variant="secondary"
                    className={badge === '隐藏' ? 'border border-warning/40 text-warning' : undefined}
                >
                    {badge}
                </Chip>
            ))}
        </div>
    );
}

function LevelIcon({ level }: { level: AchievementLevel }) {
    const client = useDataClient();
    if (!level.icon) return null;
    return (
        <img
            alt=""
            className="size-10 shrink-0 rounded-medium object-contain"
            decoding="async"
            loading="lazy"
            src={client.dataSource.resolveImageUrl(level.icon)}
            onError={event => {
                event.currentTarget.style.display = 'none';
            }}
        />
    );
}

function AchievementLevels({ achievement }: { achievement: AchievementEntry }) {
    const { t } = useI18n();
    if (achievement.levels.length === 0) return null;
    const multiLevel = achievement.levels.length > 1;

    return (
        <Card.Content className="space-y-2 text-sm text-muted">
            {achievement.levels.map(level => (
                <div key={level.level} className="flex gap-2.5">
                    <LevelIcon level={level} />
                    <div className="min-w-0 flex-1 space-y-0.5">
                        {multiLevel ? (
                            <p className="font-medium text-foreground">
                                {t('modules.achievement.level', { level: level.level }, `Lv.${level.level}`)}
                            </p>
                        ) : null}
                        {level.description ? (
                            <p className="whitespace-pre-wrap">
                                <RichText text={level.description} />
                            </p>
                        ) : null}
                        {level.conditions.length > 0 ? (
                            <ul className="space-y-0.5">
                                {level.conditions.map((cond, index) => (
                                    <li key={index} className="flex items-baseline gap-1">
                                        <span className="text-muted">•</span>
                                        <span className="whitespace-pre-wrap">
                                            <RichText text={cond} />
                                        </span>
                                        {level.progressToCompare[index] ? (
                                            <span className="shrink-0 text-xs text-muted">
                                                ({level.progressToCompare[index]})
                                            </span>
                                        ) : null}
                                    </li>
                                ))}
                            </ul>
                        ) : null}
                    </div>
                </div>
            ))}
        </Card.Content>
    );
}

function CategoryDetailView({ category, detail }: { category: AchievementCategorySummary; detail: AchievementCategoryDetail }) {
    const { t } = useI18n();
    const { settings } = useSettings();
    const showHidden = settings.showHidden;

    return (
        <div className="space-y-6">
            <header>
                <h2 className="text-2xl font-semibold">{category.name}</h2>
                <div className="mt-2 flex flex-wrap gap-1.5">
                    <Chip size="sm">
                        {t(
                            'modules.achievement.overview.achievementCount',
                            { count: category.achievementCount },
                            `${category.achievementCount} 枚`
                        )}
                    </Chip>
                    <Chip size="sm" variant="secondary">
                        {t(
                            'modules.achievement.overview.groupCount',
                            { count: category.groupCount },
                            `${category.groupCount} 个分组`
                        )}
                    </Chip>
                    {category.platedCount > 0 ? (
                        <Chip size="sm" variant="secondary">
                            {t(
                                'modules.achievement.overview.platedCount',
                                { count: category.platedCount },
                                `${category.platedCount} 枚可镀层`
                            )}
                        </Chip>
                    ) : null}
                    {category.hidden ? (
                        <Chip size="sm" className="border border-warning/40 text-warning">
                            {t('modules.achievement.badges.hidden', undefined, '隐藏')}
                        </Chip>
                    ) : null}
                </div>
            </header>

            <Separator />

            {detail.groups.map(group => (
                <section key={group.groupId} className="space-y-3">
                    <h3 className="text-lg font-semibold">{group.name}</h3>
                    <div className="grid gap-3 md:grid-cols-2">
                        {group.achievements
                            .filter(achievement => showHidden || achievement.noObtainCanView)
                            .map(achievement => (
                                <Card key={achievement.achieveId} className="min-w-0">
                                    <Card.Header>
                                        <Card.Title className="flex items-center gap-2 text-base">
                                            {achievement.isAdded ? (
                                                <ChangeBadge changeType="added" />
                                            ) : null}
                                            {achievement.name}
                                        </Card.Title>
                                        {achievement.description ? (
                                            <Card.Description>{achievement.description}</Card.Description>
                                        ) : null}
                                        <AchievementBadges achievement={achievement} />
                                    </Card.Header>
                                    <AchievementLevels achievement={achievement} />
                                </Card>
                            ))}
                    </div>
                </section>
            ))}
        </div>
    );
}

function CategoryDetail({ category }: { category: AchievementCategorySummary | null }) {
    const { t } = useI18n();
    const { detail, error } = useAchievementCategoryDetail(category?.categoryId ?? null);

    if (!category) {
        return (
            <p className="py-16 text-center text-muted">
                {t('modules.achievement.select', undefined, '请选择分类')}
            </p>
        );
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

    const current = <CategoryDetailView category={category} detail={detail} />;
    if (!detail.baseline || !detail.baseVersion) return current;

    return (
        <VersionDiff
            baseVersion={detail.baseVersion}
            baseline={<CategoryDetailView category={category} detail={detail.baseline} />}
            current={current}
        />
    );
}

export function AchievementModule() {
    const { t } = useI18n();
    const { route, setEntry } = useRouter();
    const { settings } = useSettings();
    const { categories, error } = useAchievementCategoryList();
    const { filters, setSearch, setFacet } = useListFilters(FACET_KEYS);

    const visibleCategories = useMemo(
        () => (categories ?? []).filter(c => settings.showHidden || !c.hidden),
        [categories, settings.showHidden]
    );

    const filtered = useMemo(
        () => filterItems(visibleCategories, filters, [], item => [item.name, item.categoryId]),
        [visibleCategories, filters]
    );

    const listItems = useMemo(
        () =>
            filtered.map(item => ({
                id: item.categoryId,
                name: item.name,
                icon: '',
                subtitle: t(
                    'modules.achievement.overview.achievementCount',
                    { count: item.achievementCount },
                    `${item.achievementCount} 枚`
                ),
                badge: <ChangeBadge changeType={item.changeType as 'added' | 'modified' | undefined} />
            })),
        [filtered, t]
    );

    const active = useMemo(
        () => visibleCategories.find(item => item.categoryId === route.id) ?? null,
        [visibleCategories, route.id]
    );

    if (error) return <p className="p-6 text-center text-danger">{error.message}</p>;

    if (!categories) {
        return (
            <div className="flex h-full items-center justify-center">
                <Spinner />
            </div>
        );
    }

    return (
        <ListDetailLayout
            detail={<CategoryDetail category={active} />}
            list={
                <EntityListPanel
                    activeId={route.id}
                    emptyText={t('modules.achievement.noMatches', undefined, '无匹配分类')}
                    facets={[]}
                    filters={filters}
                    items={listItems}
                    listLabel={t('modules.achievement.overview.group', undefined, '奖章分类')}
                    searchPlaceholder={t('modules.achievement.search', undefined, '搜索奖章分类（名称/ID）')}
                    onFacetChange={setFacet}
                    onSearchChange={setSearch}
                    onSelect={setEntry}
                />
            }
            listTitle={t('modules.achievement.select', undefined, '请选择分类')}
            selectionId={route.id}
        />
    );
}
