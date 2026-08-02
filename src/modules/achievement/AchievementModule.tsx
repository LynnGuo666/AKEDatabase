import { useMemo } from 'react';
import { Card, Chip, Separator, Skeleton, Spinner } from '@heroui/react';
import { useI18n } from '../../i18n/context';
import { useRouter } from '../../router/context';
import { EntityListPanel } from '../shared/EntityListPanel';
import { ListDetailLayout } from '../shared/ListDetailLayout';
import { filterItems, useListFilters } from '../shared/useListFilters';
import {
    useAchievementCategoryDetail,
    useAchievementCategoryList,
    type AchievementCategorySummary,
    type AchievementEntry
} from './useAchievementData';

/** 奖章分类只有 8 个，不需要额外的筛选维度。 */
const FACET_KEYS: readonly string[] = [];

function AchievementBadges({ achievement }: { achievement: AchievementEntry }) {
    const { t } = useI18n();
    const badges = [
        achievement.canBeUpgraded ? t('modules.achievement.badges.upgradable', undefined, '可升级') : null,
        achievement.canBePlated ? t('modules.achievement.badges.platable', undefined, '可镀层') : null,
        achievement.applyRareEffect ? t('modules.achievement.badges.rareEffect', undefined, '止境认证') : null
    ].filter((badge): badge is string => Boolean(badge));

    if (badges.length === 0) return null;

    return (
        <div className="flex flex-wrap gap-1.5 pt-1">
            {badges.map(badge => (
                <Chip key={badge} size="sm" variant="secondary">
                    {badge}
                </Chip>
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
                </div>
            </header>

            <Separator />

            {detail === null ? (
                <div className="space-y-3">
                    <Skeleton className="h-6 w-40" />
                    <Skeleton className="h-40 w-full" />
                </div>
            ) : (
                detail.groups.map(group => (
                    <section key={group.groupId} className="space-y-3">
                        <h3 className="text-lg font-semibold">{group.name}</h3>
                        <div className="grid gap-3 md:grid-cols-2">
                            {group.achievements.map(achievement => (
                                <Card key={achievement.achieveId} className="min-w-0">
                                    <Card.Header>
                                        <Card.Title className="text-base">{achievement.name}</Card.Title>
                                        {achievement.description ? (
                                            <Card.Description>{achievement.description}</Card.Description>
                                        ) : null}
                                        <AchievementBadges achievement={achievement} />
                                    </Card.Header>
                                    {achievement.levels.length > 0 ? (
                                        <Card.Content className="space-y-1 text-sm text-muted">
                                            {achievement.levels.map(level => (
                                                <p key={level.level}>
                                                    {/* 只有一级时不显示等级前缀，避免冗余 */}
                                                    {achievement.levels.length > 1 ? (
                                                        <span className="mr-1 font-medium text-foreground">
                                                            {level.level}
                                                        </span>
                                                    ) : null}
                                                    {level.description}
                                                </p>
                                            ))}
                                        </Card.Content>
                                    ) : null}
                                </Card>
                            ))}
                        </div>
                    </section>
                ))
            )}
        </div>
    );
}

export function AchievementModule() {
    const { t } = useI18n();
    const { route, setEntry } = useRouter();
    const { categories, error } = useAchievementCategoryList();
    const { filters, setSearch, setFacet } = useListFilters(FACET_KEYS);

    const filtered = useMemo(
        () => filterItems(categories ?? [], filters, [], item => [item.name, item.categoryId]),
        [categories, filters]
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
                )
            })),
        [filtered, t]
    );

    const active = useMemo(
        () => (categories ?? []).find(item => item.categoryId === route.id) ?? null,
        [categories, route.id]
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
        />
    );
}
