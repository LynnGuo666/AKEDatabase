import { useEffect, useState } from 'react';
import { useTables } from '../../data/context';
import { text, type Table, type TableRow } from '../../data/TableStore';
import { diffSignature } from '../shared/versionDiff';
import { useVersionComparison } from '../shared/useVersionComparison';

/** gameCategory → i18n 键后缀，沿用旧站点的分类命名。 */
export const DUNGEON_CATEGORY_KEYS: Record<string, string> = {
    dungeon_highdifficulty: 'highDifficulty',
    dungeon_bossrush: 'bossRush',
    dungeon_ss: 'protocolSpace',
    dungeon_actmonster: 'eventCombat',
    dungeon_challenge: 'challenge',
    dungeon_resource: 'resource',
    dungeon_weeklyraid: 'weeklyRaid',
    dungeon_char: 'characterMission',
    dungeon_chartutorial: 'characterTutorial',
    dungeon_contract: 'contingencyContract',
    dungeon_train: 'training',
    dungeon_worldlevel: 'worldLevel',
    dungeon_wuling_A: 'wulingA',
    dungeon_wuling_B: 'wulingB',
    dungeon_puzzle: 'puzzle',
    dungeon_roguelike: 'roguelike'
};

const DUNGEON_IMAGE_ROOT = '/public/images/assets/beyond/dynamicassets/gameplay/ui/sprites/dungeon';

export interface DungeonSeriesSummary {
    seriesId: string;
    name: string;
    gameCategory: string;
    categoryName: string;
    dungeonCount: number;
    weight: number;
    image: string;
    changeType?: string;
    changeBaseVersion?: string;
}

export interface DungeonEntry {
    dungeonId: string;
    name: string;
    description: string;
    recommendLevel: number;
    costStamina: number;
    mainGoal: string;
    extraGoal: string;
    enemyIds: string[];
    /** 场景 id（用于加载 LevelScript 脚本 buff）。 */
    sceneId?: string;
    /** 固定奖励。 */
    rewardId?: string;
    /** 首通奖励。 */
    firstPassRewardId?: string;
    /** 猎手模式奖励。 */
    hunterRewardId?: string;
}

export interface DungeonSeriesDetail {
    seriesId: string;
    description: string;
    dungeons: DungeonEntry[];
    baseline: DungeonSeriesDetail | null;
    baseVersion: string | null;
}

interface SeriesRow extends TableRow {
    name?: unknown;
    desc?: unknown;
    gameCategory?: string;
    dungeonCategory?: number;
    includeDungeonIds?: string[];
    dungeonImg?: string;
    sortId?: number;
}

interface DungeonRow extends TableRow {
    dungeonName?: unknown;
    dungeonDesc?: unknown;
    recommendLv?: number;
    costStamina?: number;
    mainGoalDesc?: unknown;
    extraGoalDesc?: unknown;
    enemyIds?: string[];
    sortId?: number;
    sceneId?: string;
    rewardId?: string;
    firstPassRewardId?: string;
    hunterRewardId?: string;
}

function seriesWeight(row: SeriesRow): number {
    if (row.gameCategory === 'dungeon_highdifficulty') return 6;
    if (row.gameCategory === 'dungeon_bossrush') return row.dungeonCategory === 3 ? 5 : 3;
    if (row.gameCategory === 'dungeon_ss') return 4;
    return 1;
}

function buildSummaries(
    table: Table<SeriesRow>,
    categoryName: (gameCategory: string) => string
): DungeonSeriesSummary[] {
    return Object.entries(table)
        .filter(([, row]) => row.gameCategory)
        .map(([seriesId, row]) => ({
            seriesId,
            name: text(row.name, seriesId),
            gameCategory: String(row.gameCategory),
            categoryName: categoryName(String(row.gameCategory)),
            dungeonCount: (row.includeDungeonIds ?? []).length,
            weight: seriesWeight(row),
            image: row.dungeonImg ? `${DUNGEON_IMAGE_ROOT}/${row.dungeonImg}.png` : ''
        }))
        .sort(
            (a, b) =>
                b.weight - a.weight ||
                a.categoryName.localeCompare(b.categoryName, 'zh-Hans') ||
                a.seriesId.localeCompare(b.seriesId, 'en')
        );
}

export function useDungeonSeriesList(categoryName: (gameCategory: string) => string): {
    series: DungeonSeriesSummary[] | null;
    error: Error | null;
} {
    const tables = useTables();
    const baseline = useVersionComparison();
    const [series, setSeries] = useState<DungeonSeriesSummary[] | null>(null);
    const [error, setError] = useState<Error | null>(null);

    useEffect(() => {
        let cancelled = false;

        void (async () => {
            try {
                const table = await tables.table<SeriesRow>('DungeonSeriesTable');
                if (cancelled) return;
                const current = buildSummaries(table, categoryName);
                if (!baseline) {
                    setSeries(current);
                    return;
                }
                const oldTable = await tables.table<SeriesRow>('DungeonSeriesTable', baseline);
                if (cancelled) return;
                const old = buildSummaries(oldTable, categoryName);
                const oldById = new Map(old.map(s => [s.seriesId, s]));
                const withDiff = current.map(item => {
                    const prev = oldById.get(item.seriesId);
                    if (!prev) return { ...item, changeType: 'added', changeBaseVersion: baseline.id };
                    const changed = diffSignature({ name: prev.name, dungeonCount: prev.dungeonCount }) !==
                        diffSignature({ name: item.name, dungeonCount: item.dungeonCount });
                    return changed ? { ...item, changeType: 'modified', changeBaseVersion: baseline.id } : item;
                });
                setSeries(withDiff);
            } catch (reason) {
                if (cancelled) return;
                setError(reason instanceof Error ? reason : new Error(String(reason)));
            }
        })();

        return () => {
            cancelled = true;
        };
    }, [tables, categoryName, baseline]);

    return { series, error };
}

async function loadSeriesDetail(
    tables: ReturnType<typeof useTables>,
    seriesId: string,
    version?: Parameters<ReturnType<typeof useTables>['table']>[1]
): Promise<DungeonSeriesDetail> {
    const [seriesTable, dungeonTable] = await Promise.all([
        tables.table<SeriesRow>('DungeonSeriesTable', version),
        tables.table<DungeonRow>('DungeonTable', version)
    ]);

    const series = seriesTable[seriesId] ?? {};
    const dungeons: DungeonEntry[] = (series.includeDungeonIds ?? [])
        .map(dungeonId => {
            const row = dungeonTable[dungeonId] ?? {};
            return {
                dungeonId,
                name: text(row.dungeonName, dungeonId),
                description: text(row.dungeonDesc),
                recommendLevel: Number(row.recommendLv ?? 0),
                costStamina: Number(row.costStamina ?? 0),
                mainGoal: text(row.mainGoalDesc),
                extraGoal: text(row.extraGoalDesc),
                enemyIds: row.enemyIds ?? [],
                sceneId: row.sceneId ? String(row.sceneId) : undefined,
                rewardId: row.rewardId ? String(row.rewardId) : undefined,
                firstPassRewardId: row.firstPassRewardId ? String(row.firstPassRewardId) : undefined,
                hunterRewardId: row.hunterRewardId ? String(row.hunterRewardId) : undefined
            };
        })
        .filter(entry => entry.name);

    return { seriesId, description: text(series.desc), dungeons, baseline: null, baseVersion: null };
}

export function useDungeonSeriesDetail(seriesId: string | null) {
    const tables = useTables();
    const baseline = useVersionComparison();
    const [detail, setDetail] = useState<DungeonSeriesDetail | null>(null);
    const [error, setError] = useState<Error | null>(null);

    useEffect(() => {
        if (!seriesId) {
            setDetail(null);
            return;
        }
        let cancelled = false;
        setDetail(null);
        setError(null);

        void (async () => {
            try {
                const current = await loadSeriesDetail(tables, seriesId);
                if (cancelled) return;
                if (!baseline) {
                    setDetail(current);
                    return;
                }
                const oldDetail = await loadSeriesDetail(tables, seriesId, baseline);
                if (cancelled) return;
                const same = diffSignature(current.dungeons.map(d => [d.name, d.enemyIds, d.description])) ===
                    diffSignature(oldDetail.dungeons.map(d => [d.name, d.enemyIds, d.description]));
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
    }, [tables, seriesId, baseline]);

    return { detail, error };
}
