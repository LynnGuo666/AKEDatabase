import { useEffect, useState } from 'react';
import { useTables } from '../../data/context';
import { gameIcon } from '../../data/icons';
import { text, type Table, type TableRow } from '../../data/TableStore';
import { parseGameTime } from '../../lib/time';
import { diffSignature } from '../shared/versionDiff';
import { useVersionComparison } from '../shared/useVersionComparison';

const ACTIVITY_IMAGE_ROOT = '/public/images/assets/beyond/dynamicassets/gameplay/ui/sprites/activity';

/** 活动状态，同时用作排序权重（进行中最前）。 */
export type ActivityStatus = 'active' | 'upcoming' | 'closed' | 'permanent';

const STATUS_ORDER: Record<ActivityStatus, number> = {
    active: 0,
    upcoming: 1,
    closed: 2,
    permanent: 3
};

export interface ActivityTag {
    tagId: string;
    name: string;
}

export interface ActivitySummary {
    activityId: string;
    name: string;
    description: string;
    tags: ActivityTag[];
    /** 原始时间字符串，用于展示；空串表示未配置。 */
    openTime: string;
    closeTime: string;
    /** 解析后的时间戳，0 表示无效或未配置。 */
    openAt: number;
    closeAt: number;
    status: ActivityStatus;
    image: string;
    sortId: number;
    rawType: string;
    changeType?: string;
    changeBaseVersion?: string;
}

export interface ActivityReward {
    id: string;
    count: number;
    name: string;
    icon: string;
}

export interface ActivityStage {
    stageId: string;
    name: string;
    description: string;
    sortId: number;
    opentime: string;
    rewards: ActivityReward[];
}

export interface ActivityDetailData {
    activityId: string;
    name: string;
    description: string;
    conditions: string[];
    rewards: ActivityReward[];
    stageList: ActivityStage[];
    tabImgColor: string;
    baseline: ActivityDetailData | null;
    baseVersion: string | null;
}

interface ActivityRow extends TableRow {
    name?: unknown;
    desc?: unknown;
    tagIds?: string[];
    timeId?: string;
    tabImg?: string;
    tabImgColor?: string;
    sortId?: number;
    type?: string;
    conditions?: { desc?: unknown }[];
    rewardId?: string;
}

interface TagRow extends TableRow {
    name?: unknown;
}

interface TimeRangeRow extends TableRow {
    timeRangeList?: { openTime?: string; closeTime?: string }[];
}

interface ConditionalStageRow extends TableRow {
    stageList?: Record<string, {
        name?: unknown;
        desc?: unknown;
        sortId?: number;
        rewardId?: string;
        timeId?: string;
    }>;
}

interface DungeonFightingRow extends TableRow {
    dungeonName?: unknown;
    dungeonDesc?: unknown;
    sortId?: number;
    rewardId?: string;
    timeId?: string;
}

interface RewardRow extends TableRow {
    itemBundles?: { id?: string; count?: number }[];
}

interface ItemRow extends TableRow {
    name?: unknown;
    iconId?: string;
}

function resolveStatus(openAt: number, closeAt: number, now: number): ActivityStatus {
    if (!closeAt) return 'permanent';
    if (openAt && openAt > now) return 'upcoming';
    if (closeAt < now) return 'closed';
    return 'active';
}

function resolveTimeRange(ranges: { openTime?: string; closeTime?: string }[] | undefined): {
    openTime: string;
    closeTime: string;
    openAt: number;
    closeAt: number;
} {
    let openTime = '';
    let closeTime = '';
    let openAt = 0;
    let closeAt = 0;

    for (const range of ranges ?? []) {
        const start = parseGameTime(range.openTime);
        if (start && (!openAt || start < openAt)) {
            openAt = start;
            openTime = range.openTime ?? '';
        }
        const end = parseGameTime(range.closeTime);
        if (end && end > closeAt) {
            closeAt = end;
            closeTime = range.closeTime ?? '';
        }
    }

    return { openTime, closeTime, openAt, closeAt };
}

function buildSummaries(
    activities: Table<ActivityRow>,
    tags: Table<TagRow>,
    times: Table<TimeRangeRow>,
    now: number
): ActivitySummary[] {
    return Object.entries(activities)
        .map(([activityId, row], index) => {
            const range = resolveTimeRange(times[String(row.timeId ?? '')]?.timeRangeList);
            const tagList: ActivityTag[] = (row.tagIds ?? []).map(tagId => ({
                tagId,
                name: text(tags[tagId]?.name, tagId)
            }));
            return {
                activityId,
                name: text(row.name, activityId),
                description: text(row.desc),
                tags: tagList,
                openTime: range.openTime,
                closeTime: range.closeTime,
                openAt: range.openAt,
                closeAt: range.closeAt,
                status: resolveStatus(range.openAt, range.closeAt, now),
                image: row.tabImg ? `${ACTIVITY_IMAGE_ROOT}/${row.tabImg}.png` : '',
                sortId: Number(row.sortId ?? index),
                rawType: String(row.type ?? '')
            };
        })
        .sort(
            (a, b) =>
                STATUS_ORDER[a.status] - STATUS_ORDER[b.status] ||
                b.openAt - a.openAt ||
                a.sortId - b.sortId
        );
}

function rewardsToView(rewardId: string | undefined, rewards: Table<RewardRow>, items: Table<ItemRow>): ActivityReward[] {
    if (!rewardId) return [];
    const bundles = rewards[rewardId]?.itemBundles ?? [];
    return bundles.map(bundle => {
        const itemId = String(bundle.id ?? '');
        const item = items[itemId] ?? {};
        return {
            id: itemId,
            count: Number(bundle.count ?? 0),
            name: text(item.name, itemId),
            icon: gameIcon.item(itemId, item.iconId)
        };
    });
}

export function useActivityList(): { activities: ActivitySummary[] | null; error: Error | null } {
    const tables = useTables();
    const baseline = useVersionComparison();
    const [activities, setActivities] = useState<ActivitySummary[] | null>(null);
    const [error, setError] = useState<Error | null>(null);

    useEffect(() => {
        let cancelled = false;

        void (async () => {
            try {
                const [activityTable, tagTable, timeTable] = await Promise.all([
                    tables.table<ActivityRow>('ActivityTable'),
                    tables.table<TagRow>('ActivityTagTable'),
                    tables.table<TimeRangeRow>('TimeRangeTable')
                ]);
                if (cancelled) return;
                const current = buildSummaries(activityTable, tagTable, timeTable, Date.now());
                if (!baseline) {
                    setActivities(current);
                    return;
                }
                const [oldActivity, oldTag, oldTime] = await Promise.all([
                    tables.table<ActivityRow>('ActivityTable', baseline),
                    tables.table<TagRow>('ActivityTagTable', baseline),
                    tables.table<TimeRangeRow>('TimeRangeTable', baseline)
                ]);
                if (cancelled) return;
                const old = buildSummaries(oldActivity, oldTag, oldTime, Date.now());
                const oldById = new Map(old.map(item => [item.activityId, item]));
                const withDiff = current.map(item => {
                    const prev = oldById.get(item.activityId);
                    if (!prev) return { ...item, changeType: 'modified', changeBaseVersion: baseline.id };
                    const changed = diffSignature({ name: prev.name, status: prev.status, tags: prev.tags }) !==
                        diffSignature({ name: item.name, status: item.status, tags: item.tags });
                    return changed ? { ...item, changeType: 'modified', changeBaseVersion: baseline.id } : item;
                });
                setActivities(withDiff);
            } catch (reason) {
                if (cancelled) return;
                setError(reason instanceof Error ? reason : new Error(String(reason)));
            }
        })();

        return () => {
            cancelled = true;
        };
    }, [tables, baseline]);

    return { activities, error };
}

async function loadActivityDetail(
    tables: ReturnType<typeof useTables>,
    activityId: string,
    version?: Parameters<ReturnType<typeof useTables>['table']>[1]
): Promise<ActivityDetailData> {
    const [activityTable, conditionalStages, dungeonFighting, rewards, items] = await Promise.all([
        tables.table<ActivityRow>('ActivityTable', version),
        tables.table<ConditionalStageRow>('ActivityConditionalMultiStageTable', version),
        tables.table<DungeonFightingRow>('ActivityDungeonFightingStageTable', version),
        tables.table<RewardRow>('RewardTable', version),
        tables.table<ItemRow>('ItemTable', version)
    ]);

    const row = activityTable[activityId] ?? {};
    const stageList: ActivityStage[] = [];

    // 条件多阶段
    const conditional = conditionalStages[activityId]?.stageList ?? {};
    for (const [stageId, stage] of Object.entries(conditional)) {
        stageList.push({
            stageId,
            name: text(stage.name, stageId),
            description: text(stage.desc),
            sortId: Number(stage.sortId ?? 0),
            opentime: '',
            rewards: rewardsToView(stage.rewardId, rewards, items)
        });
    }

    // 副本战斗阶段
    for (const [stageId, dungeon] of Object.entries(dungeonFighting)) {
        if (text(dungeon.dungeonName)) {
            stageList.push({
                stageId,
                name: text(dungeon.dungeonName, stageId),
                description: text(dungeon.dungeonDesc),
                sortId: Number(dungeon.sortId ?? 0),
                opentime: '',
                rewards: rewardsToView(dungeon.rewardId, rewards, items)
            });
        }
    }

    stageList.sort((a, b) => a.sortId - b.sortId);

    return {
        activityId,
        name: text(row.name, activityId),
        description: text(row.desc),
        conditions: (row.conditions ?? []).map(condition => text(condition.desc)),
        rewards: rewardsToView(row.rewardId, rewards, items),
        stageList,
        tabImgColor: String(row.tabImgColor ?? ''),
        baseline: null,
        baseVersion: null
    };
}

export function useActivityDetail(activityId: string | null) {
    const tables = useTables();
    const baseline = useVersionComparison();
    const [detail, setDetail] = useState<ActivityDetailData | null>(null);
    const [error, setError] = useState<Error | null>(null);

    useEffect(() => {
        if (!activityId) {
            setDetail(null);
            return;
        }
        let cancelled = false;
        setDetail(null);
        setError(null);

        void (async () => {
            try {
                const current = await loadActivityDetail(tables, activityId);
                if (cancelled) return;
                if (!baseline) {
                    setDetail(current);
                    return;
                }
                const oldDetail = await loadActivityDetail(tables, activityId, baseline);
                if (cancelled) return;
                const same = diffSignature([current.conditions, current.rewards, current.stageList]) ===
                    diffSignature([oldDetail.conditions, oldDetail.rewards, oldDetail.stageList]);
                setDetail({
                    ...current,
                    baseline: same ? null : oldDetail,
                    baseVersion: same ? null : baseline.id
                });
            } catch (reason) {
                if (cancelled) return;
                setError(reason instanceof Error ? reason : new Error(String(reason)));
            }
        })();

        return () => {
            cancelled = true;
        };
    }, [tables, activityId, baseline]);

    return { detail, error };
}
