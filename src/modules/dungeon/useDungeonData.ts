import { useEffect, useState } from 'react';
import { useTables } from '../../data/context';
import { text, type TableRow } from '../../data/TableStore';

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
    dungeon_wuling_B: 'wulingB'
};

const DUNGEON_IMAGE_ROOT = '/public/images/assets/beyond/dynamicassets/gameplay/ui/sprites/dungeon';

export interface DungeonSeriesSummary {
    seriesId: string;
    name: string;
    gameCategory: string;
    /** 分类显示名，未收录的分类回退到原始值。 */
    categoryName: string;
    dungeonCount: number;
    /** 排序权重，沿用旧站点按玩法重要性排序的规则。 */
    weight: number;
    image: string;
}

export interface DungeonEntry {
    dungeonId: string;
    name: string;
    description: string;
    /** 推荐等级，0 表示无要求。 */
    recommendLevel: number;
    /** 单次消耗理智，0 表示不消耗。 */
    costStamina: number;
    mainGoal: string;
    extraGoal: string;
    enemyIds: string[];
}

export interface DungeonSeriesDetail {
    seriesId: string;
    description: string;
    dungeons: DungeonEntry[];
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
}

/**
 * 副本系列排序权重。
 *
 * 游戏没给统一的排序字段，旧站点按玩法类型赋权：高难 > 特殊行动 >
 * Boss 挑战 > 其余。这里保持一致，让列表顺序与既有页面相同。
 */
function seriesWeight(row: SeriesRow): number {
    if (row.gameCategory === 'dungeon_highdifficulty') return 6;
    if (row.gameCategory === 'dungeon_bossrush') return row.dungeonCategory === 3 ? 5 : 3;
    if (row.gameCategory === 'dungeon_ss') return 4;
    return 1;
}

export function useDungeonSeriesList(categoryName: (gameCategory: string) => string): {
    series: DungeonSeriesSummary[] | null;
    error: Error | null;
} {
    const tables = useTables();
    const [series, setSeries] = useState<DungeonSeriesSummary[] | null>(null);
    const [error, setError] = useState<Error | null>(null);

    useEffect(() => {
        let cancelled = false;

        void (async () => {
            try {
                const table = await tables.table<SeriesRow>('DungeonSeriesTable');
                if (cancelled) return;
                const rows = Object.entries(table)
                    // 没有 gameCategory 的是内部占位条目，不对外展示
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
                setSeries(rows);
            } catch (reason) {
                if (cancelled) return;
                setError(reason instanceof Error ? reason : new Error(String(reason)));
            }
        })();

        return () => {
            cancelled = true;
        };
    }, [tables, categoryName]);

    return { series, error };
}

export function useDungeonSeriesDetail(seriesId: string | null) {
    const tables = useTables();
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
                const [seriesTable, dungeonTable] = await Promise.all([
                    tables.table<SeriesRow>('DungeonSeriesTable'),
                    tables.table<DungeonRow>('DungeonTable')
                ]);
                if (cancelled) return;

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
                            enemyIds: row.enemyIds ?? []
                        };
                    })
                    // includeDungeonIds 已是游戏内顺序，保持不变
                    .filter(entry => entry.name);

                setDetail({ seriesId, description: text(series.desc), dungeons });
            } catch (reason) {
                if (cancelled) return;
                setError(reason instanceof Error ? reason : new Error(String(reason)));
            }
        })();

        return () => {
            cancelled = true;
        };
    }, [tables, seriesId]);

    return { detail, error };
}
