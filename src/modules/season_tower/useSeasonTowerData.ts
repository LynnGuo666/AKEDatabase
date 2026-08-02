import { useEffect, useState } from 'react';
import { useDataClient, useTables } from '../../data/context';
import { text, type Table, type TableRow } from '../../data/TableStore';

/**
 * 战争回响（season_tower）数据层。
 *
 * 迁移自旧版 plugin/js/season-tower.js。
 * 加载赛季列表 + 远程 SpawnerConfig/LevelScript JSON。
 */

export interface SeasonTowerSeason {
    seasonId: string;
    name: string;
    description: string;
    sortId: number;
    imageUrl: string;
}

interface SeasonRow extends TableRow {
    name?: unknown;
    desc?: unknown;
    sortId?: number;
    imageUrl?: string;
    contentFile?: string;
}

export function useSeasonTowerList(): { seasons: SeasonTowerSeason[] | null; error: Error | null } {
    const tables = useTables();
    const [seasons, setSeasons] = useState<SeasonTowerSeason[] | null>(null);
    const [error, setError] = useState<Error | null>(null);

    useEffect(() => {
        let cancelled = false;

        void (async () => {
            try {
                const table = await tables.table<SeasonRow>('SeasonTowerTable').catch(() => ({} as Table<SeasonRow>));
                if (cancelled) return;
                const list = Object.entries(table)
                    .map(([seasonId, row]) => ({
                        seasonId,
                        name: text(row.name, seasonId),
                        description: text(row.desc),
                        sortId: Number(row.sortId ?? 0),
                        imageUrl: row.imageUrl ?? ''
                    }))
                    .filter(s => s.name)
                    .sort((a, b) => b.sortId - a.sortId || a.seasonId.localeCompare(b.seasonId, 'en'));
                setSeasons(list);
            } catch (reason) {
                if (cancelled) return;
                setError(reason instanceof Error ? reason : new Error(String(reason)));
            }
        })();

        return () => {
            cancelled = true;
        };
    }, [tables]);

    return { seasons, error };
}

export function useSeasonTowerDetail(seasonId: string | null) {
    const client = useDataClient();
    const [detail, setDetail] = useState<unknown | null>(null);
    const [error, setError] = useState<Error | null>(null);

    useEffect(() => {
        if (!seasonId) {
            setDetail(null);
            return;
        }
        let cancelled = false;
        setDetail(null);
        setError(null);

        void (async () => {
            try {
                // 从远程 manifest 加载赛季详情
                const manifest = await client.json<{ contentFile?: string }>(
                    `/public/CH/v2_season_tower/${seasonId}/manifest.json`
                ).catch(() => null);
                if (cancelled) return;
                if (manifest?.contentFile) {
                    const content = await client.json(manifest.contentFile).catch(() => null);
                    if (cancelled) return;
                    setDetail(content);
                } else {
                    setDetail({});
                }
            } catch (reason) {
                if (cancelled) return;
                setError(reason instanceof Error ? reason : new Error(String(reason)));
            }
        })();

        return () => {
            cancelled = true;
        };
    }, [client, seasonId]);

    return { detail, error };
}
