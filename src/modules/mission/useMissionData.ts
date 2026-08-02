import { useEffect, useState } from 'react';
import { useTables } from '../../data/context';
import { text, type Table, type TableRow } from '../../data/TableStore';

/**
 * 任务模块数据层。
 *
 * 迁移自旧版 plugin/js/mission.js。
 * 加载任务清单 + 对话表，支持标准剧情对话和 SNS 对话。
 */

export interface MissionSummary {
    missionId: string;
    name: string;
    description: string;
    sortId: number;
}

interface MissionRow extends TableRow {
    name?: unknown;
    desc?: unknown;
    sortId?: number;
    questDic?: Record<string, unknown>;
}

export function useMissionList(): { missions: MissionSummary[] | null; error: Error | null } {
    const tables = useTables();
    const [missions, setMissions] = useState<MissionSummary[] | null>(null);
    const [error, setError] = useState<Error | null>(null);

    useEffect(() => {
        let cancelled = false;

        void (async () => {
            try {
                const table = await tables.table<MissionRow>('MissionTable').catch(() => ({} as Table<MissionRow>));
                if (cancelled) return;
                const list = Object.entries(table)
                    .map(([missionId, row]) => ({
                        missionId,
                        name: text(row.name, missionId),
                        description: text(row.desc),
                        sortId: Number(row.sortId ?? 0)
                    }))
                    .filter(m => m.name)
                    .sort((a, b) => a.sortId - b.sortId || a.missionId.localeCompare(b.missionId, 'en'));
                setMissions(list);
            } catch (reason) {
                if (cancelled) return;
                setError(reason instanceof Error ? reason : new Error(String(reason)));
            }
        })();

        return () => {
            cancelled = true;
        };
    }, [tables]);

    return { missions, error };
}
