import { useEffect, useMemo, useState } from 'react';
import { Chip } from '../../ui/Chip';
import { Card, Spinner } from '@heroui/react';
import { useDataClient } from '../../data/context';
import { useI18n } from '../../i18n/context';
import { formatDateOnly } from '../../lib/time';
import { useRouter } from '../../router/context';
import { RichText } from '../../lib/richtext';
import { DetailSection } from '../shared/DetailSection';
import { EntityListPanel } from '../shared/EntityListPanel';
import { ListDetailLayout } from '../shared/ListDetailLayout';
import { filterItems, useFacetOptions, useListFilters, type FacetDefinition } from '../shared/useListFilters';
import { ChangeBadge, VersionDiff } from '../shared/versionDiff';
import { useActivityDetail, useActivityList, type ActivityDetailData, type ActivityStatus, type ActivitySummary } from './useActivityData';

const FACET_KEYS = ['status', 'tag'] as const;

const STATUS_COLOR: Record<ActivityStatus, 'success' | 'warning' | 'default'> = {
    active: 'success',
    upcoming: 'warning',
    closed: 'default',
    permanent: 'default'
};

function useNow(enabled: boolean): number {
    const [now, setNow] = useState(() => Date.now());
    useEffect(() => {
        if (!enabled) return;
        const timer = window.setInterval(() => setNow(Date.now()), 1000);
        return () => window.clearInterval(timer);
    }, [enabled]);
    return now;
}

function RewardGrid({ rewards }: { rewards: ActivityDetailData['rewards'] }) {
    const client = useDataClient();
    if (rewards.length === 0) return null;
    return (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {rewards.map(reward => (
                <div key={reward.id} className="flex items-center gap-2 rounded-medium bg-surface-secondary p-2">
                    <img
                        alt=""
                        className="size-8 shrink-0 rounded object-contain"
                        decoding="async"
                        loading="lazy"
                        src={client.dataSource.resolveImageUrl(reward.icon)}
                        onError={event => {
                            event.currentTarget.style.display = 'none';
                        }}
                    />
                    <div className="min-w-0">
                        <p className="truncate text-xs">{reward.name}</p>
                        <p className="text-xs text-muted">×{reward.count}</p>
                    </div>
                </div>
            ))}
        </div>
    );
}

function ActivityDetailView({ activity, detail }: { activity: ActivitySummary; detail: ActivityDetailData }) {
    const { t } = useI18n();

    return (
        <div className="space-y-6">
            <header className="flex items-start gap-4">
                <img
                    alt="" loading="lazy" decoding="async"
                    className="size-20 shrink-0 rounded-large bg-surface-secondary object-contain"
                    src={activity.image}
                    onError={event => {
                        event.currentTarget.style.display = 'none';
                    }}
                />
                <div className="min-w-0 flex-1">
                    <h2 className="truncate text-2xl font-semibold">{detail.name}</h2>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                        <Chip color={STATUS_COLOR[activity.status]} size="sm">
                            {t(`modules.activity.statuses.${activity.status}`, undefined, activity.status)}
                        </Chip>
                        {activity.tags.map(tag => (
                            <Chip key={tag.tagId} size="sm" variant="secondary">
                                {tag.name}
                            </Chip>
                        ))}
                    </div>
                </div>
            </header>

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
                </Card.Content>
            </Card>

            {detail.description ? (
                <DetailSection title={t('modules.activity.sections.description', undefined, '活动说明')}>
                    <p className="text-sm leading-relaxed whitespace-pre-wrap">
                        <RichText text={detail.description} />
                    </p>
                </DetailSection>
            ) : null}

            {detail.conditions.length > 0 ? (
                <DetailSection title={t('modules.activity.sections.conditions', undefined, '参与条件')}>
                    <ul className="space-y-1 text-sm text-muted">
                        {detail.conditions.map((condition, index) => (
                            <li key={index} className="flex items-baseline gap-1.5">
                                <span>•</span>
                                <span className="whitespace-pre-wrap">
                                    <RichText text={condition} />
                                </span>
                            </li>
                        ))}
                    </ul>
                </DetailSection>
            ) : null}

            {detail.rewards.length > 0 ? (
                <DetailSection title={t('modules.activity.sections.rewards', undefined, '活动奖励')}>
                    <RewardGrid rewards={detail.rewards} />
                </DetailSection>
            ) : null}

            {detail.stageList.length > 0 ? (
                <DetailSection title={t('modules.activity.sections.stages', undefined, '活动阶段')}>
                    <div className="space-y-3">
                        {detail.stageList.map(stage => (
                            <Card key={stage.stageId} variant="secondary">
                                <Card.Header>
                                    <Card.Title className="text-base">{stage.name}</Card.Title>
                                </Card.Header>
                                {stage.description ? (
                                    <Card.Content className="text-sm text-muted">
                                        <RichText text={stage.description} />
                                    </Card.Content>
                                ) : null}
                                {stage.rewards.length > 0 ? (
                                    <Card.Content>
                                        <RewardGrid rewards={stage.rewards} />
                                    </Card.Content>
                                ) : null}
                            </Card>
                        ))}
                    </div>
                </DetailSection>
            ) : null}
        </div>
    );
}

function ActivityDetail({ activity }: { activity: ActivitySummary | null }) {
    const { t } = useI18n();
    const needsCountdown = activity?.status === 'active' || activity?.status === 'upcoming';
    const now = useNow(needsCountdown);
    const { detail, error } = useActivityDetail(activity?.activityId ?? null);

    if (!activity) {
        return (
            <p className="py-16 text-center text-muted">
                {t('modules.activity.select', undefined, '请选择活动')}
            </p>
        );
    }

    if (error) return <p className="py-16 text-center text-danger">{error.message}</p>;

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
        return parts.join('');
    };

    const countdown = !needsCountdown
        ? null
        : activity.status === 'upcoming'
          ? t('modules.activity.countdown.untilStart', { duration: formatDuration(activity.openAt - now) }, `距开始还有 ${formatDuration(activity.openAt - now)}`)
          : t('modules.activity.countdown.untilEnd', { duration: formatDuration(activity.closeAt - now) }, `距结束还有 ${formatDuration(activity.closeAt - now)}`);

    if (!detail) {
        return (
            <div className="space-y-6">
                <header className="flex items-start gap-4">
                    {activity.image ? (
                        <img alt="" loading="lazy" decoding="async" className="size-20 rounded-large bg-surface-secondary object-contain" src={activity.image} />
                    ) : null}
                    <div className="min-w-0">
                        <h2 className="truncate text-2xl font-semibold">{activity.name}</h2>
                        <div className="mt-2 flex flex-wrap gap-1.5">
                            <Chip color={STATUS_COLOR[activity.status]} size="sm">
                                {t(`modules.activity.statuses.${activity.status}`, undefined, activity.status)}
                            </Chip>
                        </div>
                        {countdown ? <p className="mt-1 text-sm text-muted tabular-nums">{countdown}</p> : null}
                    </div>
                </header>
                <div className="space-y-3">
                    <div className="h-6 w-40 animate-pulse rounded-medium bg-surface-secondary" />
                    <div className="h-24 w-full animate-pulse rounded-medium bg-surface-secondary" />
                </div>
            </div>
        );
    }

    const current = <ActivityDetailView activity={activity} detail={detail} />;
    if (!detail.baseline || !detail.baseVersion) return current;

    return (
        <VersionDiff
            baseVersion={detail.baseVersion}
            baseline={<ActivityDetailView activity={activity} detail={detail.baseline} />}
            current={current}
        />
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
            },
            {
                key: 'tag',
                label: t('common.tag', undefined, '标签'),
                valueOf: item => item.tags[0]?.tagId ?? '',
                displayOf: item => item.tags[0]?.name ?? ''
            }
        ],
        [t]
    );

    const facets = useFacetOptions(activities, facetDefinitions);

    const filtered = useMemo(
        () => filterItems(activities ?? [], filters, facetDefinitions, item => [item.name, item.activityId, ...item.tags.map(tag => tag.name)]),
        [activities, filters, facetDefinitions]
    );

    const listItems = useMemo(
        () =>
            filtered.map(item => ({
                id: item.activityId,
                name: item.name,
                icon: item.image,
                subtitle: t(`modules.activity.statuses.${item.status}`, undefined, item.status),
                badge: (
                    <span className="flex items-center gap-1.5">
                        <ChangeBadge changeType={item.changeType as 'added' | 'modified' | undefined} />
                        {formatDateOnly(item.openTime) || undefined}
                    </span>
                )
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
            selectionId={route.id}
        />
    );
}
