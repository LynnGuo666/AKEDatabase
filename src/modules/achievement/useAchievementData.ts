import { useEffect, useState } from 'react';
import { useTables } from '../../data/context';
import { text, type Table, type TableRow } from '../../data/TableStore';

export interface AchievementCategorySummary {
    categoryId: string;
    name: string;
    /** 该分类下的奖章总数。 */
    achievementCount: number;
    groupCount: number;
    /** 可镀层奖章数量，作为分类的特色统计。 */
    platedCount: number;
    priority: number;
}

export interface AchievementEntry {
    achieveId: string;
    name: string;
    description: string;
    canBeUpgraded: boolean;
    canBePlated: boolean;
    /** 「止境认证」特效标记。 */
    applyRareEffect: boolean;
    /** 各等级的完成条件说明，按等级升序。 */
    levels: { level: number; description: string }[];
}

export interface AchievementGroup {
    groupId: string;
    name: string;
    achievements: AchievementEntry[];
}

export interface AchievementCategoryDetail {
    categoryId: string;
    groups: AchievementGroup[];
}

interface TypeRow extends TableRow {
    categoryName?: unknown;
    categoryPriority?: number;
    achievementGroupData?: { groupId?: string; groupName?: unknown }[];
}

interface AchievementRow extends TableRow {
    name?: unknown;
    desc?: unknown;
    groupId?: string;
    order?: number;
    canBeUpgraded?: boolean;
    canBePlated?: boolean;
    applyRareEffect?: boolean;
    levelInfos?: Record<string, { achieveLevel?: number; completeDesc?: unknown }>;
}

/** 按 groupId 建索引，避免每个分类都全表扫描一遍。 */
function indexByGroup(achievements: Table<AchievementRow>): Map<string, [string, AchievementRow][]> {
    const index = new Map<string, [string, AchievementRow][]>();
    for (const entry of Object.entries(achievements)) {
        const groupId = String(entry[1].groupId ?? '');
        if (!groupId) continue;
        const bucket = index.get(groupId);
        if (bucket) bucket.push(entry);
        else index.set(groupId, [entry]);
    }
    return index;
}

export function useAchievementCategoryList(): {
    categories: AchievementCategorySummary[] | null;
    error: Error | null;
} {
    const tables = useTables();
    const [categories, setCategories] = useState<AchievementCategorySummary[] | null>(null);
    const [error, setError] = useState<Error | null>(null);

    useEffect(() => {
        let cancelled = false;

        void (async () => {
            try {
                const [types, achievements] = await Promise.all([
                    tables.table<TypeRow>('AchievementTypeTable'),
                    tables.table<AchievementRow>('AchievementTable')
                ]);
                if (cancelled) return;

                const byGroup = indexByGroup(achievements);
                const rows = Object.entries(types)
                    .map(([categoryId, row]) => {
                        const groups = row.achievementGroupData ?? [];
                        const entries = groups.flatMap(group => byGroup.get(String(group.groupId ?? '')) ?? []);
                        return {
                            categoryId,
                            name: text(row.categoryName, categoryId),
                            achievementCount: entries.length,
                            groupCount: groups.length,
                            platedCount: entries.filter(([, item]) => item.canBePlated).length,
                            priority: Number(row.categoryPriority ?? 0)
                        };
                    })
                    .sort((a, b) => a.priority - b.priority || a.categoryId.localeCompare(b.categoryId, 'en'));

                setCategories(rows);
            } catch (reason) {
                if (cancelled) return;
                setError(reason instanceof Error ? reason : new Error(String(reason)));
            }
        })();

        return () => {
            cancelled = true;
        };
    }, [tables]);

    return { categories, error };
}

export function useAchievementCategoryDetail(categoryId: string | null) {
    const tables = useTables();
    const [detail, setDetail] = useState<AchievementCategoryDetail | null>(null);
    const [error, setError] = useState<Error | null>(null);

    useEffect(() => {
        if (!categoryId) {
            setDetail(null);
            return;
        }
        let cancelled = false;
        setDetail(null);
        setError(null);

        void (async () => {
            try {
                const [types, achievements] = await Promise.all([
                    tables.table<TypeRow>('AchievementTypeTable'),
                    tables.table<AchievementRow>('AchievementTable')
                ]);
                if (cancelled) return;

                const byGroup = indexByGroup(achievements);
                const groups: AchievementGroup[] = (types[categoryId]?.achievementGroupData ?? []).map(group => {
                    const groupId = String(group.groupId ?? '');
                    const entries = byGroup.get(groupId) ?? [];
                    return {
                        groupId,
                        name: text(group.groupName, groupId),
                        achievements: entries
                            .map(([achieveId, row]) => ({
                                achieveId,
                                name: text(row.name, achieveId),
                                description: text(row.desc),
                                canBeUpgraded: Boolean(row.canBeUpgraded),
                                canBePlated: Boolean(row.canBePlated),
                                applyRareEffect: Boolean(row.applyRareEffect),
                                levels: Object.values(row.levelInfos ?? {})
                                    .map(info => ({
                                        level: Number(info.achieveLevel ?? 0),
                                        description: text(info.completeDesc)
                                    }))
                                    .filter(level => level.description)
                                    .sort((a, b) => a.level - b.level)
                            }))
                            .sort(
                                (a, b) =>
                                    Number(achievements[a.achieveId]?.order ?? 0) -
                                        Number(achievements[b.achieveId]?.order ?? 0) ||
                                    a.achieveId.localeCompare(b.achieveId, 'en')
                            )
                    };
                });

                setDetail({ categoryId, groups });
            } catch (reason) {
                if (cancelled) return;
                setError(reason instanceof Error ? reason : new Error(String(reason)));
            }
        })();

        return () => {
            cancelled = true;
        };
    }, [tables, categoryId]);

    return { detail, error };
}
