import { useEffect, useMemo, useState } from 'react';
import { Card, Chip, Separator, Spinner } from '@heroui/react';
import { useDataClient } from '../../data/context';
import { useI18n } from '../../i18n/context';
import { formatDateOnly } from '../../lib/time';
import { useRouter } from '../../router/context';
import { EntityListPanel } from '../shared/EntityListPanel';
import { ListDetailLayout } from '../shared/ListDetailLayout';
import { filterItems, useFacetOptions, useListFilters, type FacetDefinition } from '../shared/useListFilters';
import { useActivityList, type ActivityStatus, type ActivitySummary } from './useActivityData';

const FACET_KEYS = ['status'] as const;

/**
 * 状态 → Chip 颜色，让进行中/已结束一眼可辨。
 * HeroUI 的 Chip 用 variant 控制样式强度、color 控制语义色，二者独立。
 */
const STATUS_COLOR: Record<ActivityStatus, 'success' | 'warning' | 'default'> = {
    active: 'success',
    upcoming: 'warning',
    closed: 'default',
    permanent: 'default'
};

/** 每秒刷新一次的当前时间，用于倒计时。 */
function useNow(enabled: boolean): number {
    const [now, setNow] = useState(() => Date.now());
    useEffect(() => {
        if (!enabled) return;
        const timer = window.setInterval(() => setNow(Date.now()), 1000);
        return () => window.clearInterval(timer);
    }, [enabled]);
    return now;
}

function ActivityDetail({ activity }: { activity: ActivitySummary | null }) {
    const { t } = useI18n();
    const client = useDataClient();
    // 只有进行中/即将开始的活动需要倒计时，其余不必每秒重渲染
    const needsCountdown = activity?.status === 'active' || activity?.status === 'upcoming';
    const now = useNow(needsCountdown);

    if (!activity) {
        return (
            <p className="py-16 text-center text-muted">
                {t('modules.activity.select', undefined, '请选择活动')}
            </p>
        );
    }

    const formatDuration = (ms: number): string => {
        const seconds = Math.max(0, Math.floor(ms / 1000));
        const days = Math.floor(seconds / 86400);
        const hours = Math.floor((seconds % 86400) / 3600);
        const minutes = Math.floor((seconds % 3600) / 60);
        const parts: string[] = [];
        if (days) parts.push(t('common.time.days', { count: days }, `${days}天`));
        if (hours) parts.push(t('common.time.hours', { count: hours }, `${hours}小时`));
        if (minutes) parts.push(t('common.time.minutes', { count: minutes }, `${minutes}分`));
        parts.push(t('common.time.seconds', { count: seconds % 60 }, `${seconds % 60}秒`));
        return parts.join(t('modules.activity.countdown.unitSeparator', undefined, ''));
    };

    const countdown = !needsCountdown
        ? null
        : activity.status === 'upcoming'
          ? t(
                'modules.activity.countdown.untilStart',
                { duration: formatDuration(activity.openAt - now) },
                `距开始还有 ${formatDuration(activity.openAt - now)}`
            )
          : t(
                'modules.activity.countdown.untilEnd',
                { duration: formatDuration(activity.closeAt - now) },
                `距结束还有 ${formatDuration(activity.closeAt - now)}`
            );

    return (
        <div className="space-y-6">
            <header className="flex items-center gap-4">
                {activity.image ? (
                    <img
                        alt=""
                        className="size-20 rounded-large bg-surface-secondary object-contain"
                        src={client.dataSource.resolveImageUrl(activity.image)}
                    />
                ) : null}
                <div className="min-w-0">
                    <h2 className="truncate text-2xl font-semibold">{activity.name}</h2>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                        <Chip color={STATUS_COLOR[activity.status]} size="sm">
                            {t(`modules.activity.statuses.${activity.status}`, undefined, activity.status)}
                        </Chip>
                        {activity.tags.map(tag => (
                            <Chip key={tag} size="sm" variant="secondary">
                                {tag}
                            </Chip>
                        ))}
                    </div>
                </div>
            </header>

            <Separator />

            <Card className="min-w-0">
                <Card.Content className="space-y-1 text-sm">
                    <p>
                        {activity.closeTime
                            ? t(
                                  'modules.activity.dates.range',
                                  { start: activity.openTime, end: activity.closeTime },
                                  `开放时间：${activity.openTime} 至 ${activity.closeTime}`
                              )
                            : t('modules.activity.dates.permanentContent', undefined, '常驻内容')}
                    </p>
                    {countdown ? <p className="text-muted tabular-nums">{countdown}</p> : null}
                </Card.Content>
            </Card>

            {activity.description ? (
                <Card className="min-w-0">
                    <Card.Content className="text-sm leading-relaxed whitespace-pre-wrap">
                        {activity.description}
                    </Card.Content>
                </Card>
            ) : null}
        </div>
    );
}

export function ActivityModule() {
    const { t } = useI18n();
    const { route, setEntry } = useRouter();
    const { activities, error } = useActivityList();
    const { filters, setSearch, setFacet } = useListFilters(FACET_KEYS);

    const facetDefinitions = useMemo<FacetDefinition<ActivitySummary>[]>(
        () => [
            {
                key: 'status',
                label: t('common.status', undefined, '状态'),
                valueOf: item => item.status,
                displayOf: item => t(`modules.activity.statuses.${item.status}`, undefined, item.status)
            }
        ],
        [t]
    );

    const facets = useFacetOptions(activities, facetDefinitions);

    const filtered = useMemo(
        () => filterItems(activities ?? [], filters, facetDefinitions, item => [item.name, item.activityId]),
        [activities, filters, facetDefinitions]
    );

    const listItems = useMemo(
        () =>
            filtered.map(item => ({
                id: item.activityId,
                name: item.name,
                icon: item.image,
                subtitle: t(`modules.activity.statuses.${item.status}`, undefined, item.status),
                badge: formatDateOnly(item.openTime) || undefined
            })),
        [filtered, t]
    );

    const active = useMemo(
        () => (activities ?? []).find(item => item.activityId === route.id) ?? null,
        [activities, route.id]
    );

    if (error) return <p className="p-6 text-center text-danger">{error.message}</p>;

    if (!activities) {
        return (
            <div className="flex h-full items-center justify-center">
                <Spinner />
            </div>
        );
    }

    return (
        <ListDetailLayout
            detail={<ActivityDetail activity={active} />}
            list={
                <EntityListPanel
                    activeId={route.id}
                    emptyText={t('modules.activity.noMatches', undefined, '无匹配活动')}
                    facets={facets}
                    filters={filters}
                    items={listItems}
                    listLabel={t('modules.activity.title', undefined, '活动')}
                    searchPlaceholder={t('modules.activity.search', undefined, '搜索活动（名称/ID）')}
                    onFacetChange={setFacet}
                    onSearchChange={setSearch}
                    onSelect={setEntry}
                />
            }
            listTitle={t('modules.activity.select', undefined, '请选择活动')}
        />
    );
}
