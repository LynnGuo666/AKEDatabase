import { useEffect, useState } from 'react';
import { useTables } from '../../data/context';
import { text, type Table, type TableRow } from '../../data/TableStore';
import { parseGameTime } from '../../lib/time';

const ACTIVITY_IMAGE_ROOT = '/public/images/assets/beyond/dynamicassets/gameplay/ui/sprites/activity';

/** 活动状态，同时用作排序权重（进行中最前）。 */
export type ActivityStatus = 'active' | 'upcoming' | 'closed' | 'permanent';

const STATUS_ORDER: Record<ActivityStatus, number> = {
    active: 0,
    upcoming: 1,
    closed: 2,
    permanent: 3
};

export interface ActivitySummary {
    activityId: string;
    name: string;
    description: string;
    tags: string[];
    /** 原始时间字符串，用于展示；空串表示未配置。 */
    openTime: string;
    closeTime: string;
    /** 解析后的时间戳，0 表示无效或未配置。 */
    openAt: number;
    closeAt: number;
    status: ActivityStatus;
    image: string;
    sortId: number;
}

interface ActivityRow extends TableRow {
    name?: unknown;
    desc?: unknown;
    tagIds?: string[];
    timeId?: string;
    tabImg?: string;
    sortId?: number;
    type?: string;
}

interface TagRow extends TableRow {
    name?: unknown;
}

interface TimeRangeRow extends TableRow {
    timeRangeList?: { openTime?: string; closeTime?: string }[];
}

function resolveStatus(openAt: number, closeAt: number, now: number): ActivityStatus {
    // 没有结束时间的是常驻内容，不参与开始/结束判定
    if (!closeAt) return 'permanent';
    if (openAt && openAt > now) return 'upcoming';
    if (closeAt < now) return 'closed';
    return 'active';
}

/**
 * 汇总活动的时间范围。
 *
 * `timeRangeList` 通常有多段（对应不同区服或阶段），且各段的 closeTime
 * 未必都填写。取所有段中最早的开始与最晚的结束作为活动整体范围，
 * 只有全部段都没有 closeTime 才视为常驻内容。
 */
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
            return {
                activityId,
                name: text(row.name, activityId),
                description: text(row.desc),
                tags: (row.tagIds ?? []).map(tagId => text(tags[tagId]?.name, tagId)),
                openTime: range.openTime,
                closeTime: range.closeTime,
                openAt: range.openAt,
                closeAt: range.closeAt,
                status: resolveStatus(range.openAt, range.closeAt, now),
                image: row.tabImg ? `${ACTIVITY_IMAGE_ROOT}/${row.tabImg}.png` : '',
                sortId: Number(row.sortId ?? index)
            };
        })
        .sort(
            (a, b) =>
                STATUS_ORDER[a.status] - STATUS_ORDER[b.status] ||
                // 同状态内按开始时间倒序，最新的活动排前面
                b.openAt - a.openAt ||
                a.sortId - b.sortId
        );
}

export function useActivityList(): { activities: ActivitySummary[] | null; error: Error | null } {
    const tables = useTables();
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
                setActivities(buildSummaries(activityTable, tagTable, timeTable, Date.now()));
            } catch (reason) {
                if (cancelled) return;
                setError(reason instanceof Error ? reason : new Error(String(reason)));
            }
        })();

        return () => {
            cancelled = true;
        };
    }, [tables]);

    return { activities, error };
}
