import { useEffect, useState } from 'react';
import { useTables } from '../../data/context';
import { text, type Table, type TableRow } from '../../data/TableStore';
import { diffSignature } from '../shared/versionDiff';
import { useVersionComparison } from '../shared/useVersionComparison';

const MEDAL_ICON_ROOT = '/public/images/assets/beyond/dynamicassets/gameplay/ui/sprites/medaliconbig';

export interface AchievementCategorySummary {
    categoryId: string;
    name: string;
    /** 该分类下的奖章总数。 */
    achievementCount: number;
    groupCount: number;
    /** 可镀层奖章数量，作为分类的特色统计。 */
    platedCount: number;
    priority: number;
    /** 分类级别的隐藏标记（noObtainCanView === false）。 */
    hidden: boolean;
    changeType?: string;
    changeBaseVersion?: string;
}

export interface AchievementLevel {
    level: number;
    description: string;
    icon: string;
    conditions: string[];
    progressToCompare: string[];
}

export interface AchievementEntry {
    achieveId: string;
    name: string;
    description: string;
    canBeUpgraded: boolean;
    canBePlated: boolean;
    /** 「止境认证」特效标记。 */
    applyRareEffect: boolean;
    /** 继承自分类的隐藏标记。 */
    noObtainCanView: boolean;
    /** 各等级的完成条件说明，按等级升序。 */
    levels: AchievementLevel[];
    /** 版本对比：基线中不存在此奖章时标记为新增。 */
    isAdded?: boolean;
}

export interface AchievementGroup {
    groupId: string;
    name: string;
    achievements: AchievementEntry[];
}

export interface AchievementCategoryDetail {
    categoryId: string;
    groups: AchievementGroup[];
    baseline: AchievementCategoryDetail | null;
    baseVersion: string | null;
}

interface TypeRow extends TableRow {
    categoryName?: unknown;
    categoryPriority?: number;
    noObtainCanView?: boolean;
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
    levelInfos?: Record<string, {
        achieveLevel?: number;
        completeDesc?: unknown;
        conditions?: { desc?: unknown; progressToCompare?: unknown }[];
    }>;
}

function medalIcon(achieveId: string, level: number): string {
    return `${MEDAL_ICON_ROOT}/${achieveId}_lv${String(level).padStart(2, '0')}.png`;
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

function buildLevels(achieveId: string, row: AchievementRow): AchievementLevel[] {
    return Object.values(row.levelInfos ?? {})
        .map(info => ({
            level: Number(info.achieveLevel ?? 0),
            description: text(info.completeDesc),
            icon: medalIcon(achieveId, Number(info.achieveLevel ?? 0)),
            conditions: (info.conditions ?? []).map(cond => text(cond.desc)),
            progressToCompare: (info.conditions ?? []).map(cond => {
                const val = cond.progressToCompare;
                if (val === undefined || val === null) return '';
                return String(val);
            })
        }))
        .filter(level => level.description || level.conditions.length > 0)
        .sort((a, b) => a.level - b.level);
}

function buildCategorySummary(
    categoryId: string,
    row: TypeRow,
    entries: [string, AchievementRow][]
): AchievementCategorySummary {
    return {
        categoryId,
        name: text(row.categoryName, categoryId),
        achievementCount: entries.length,
        groupCount: row.achievementGroupData?.length ?? 0,
        platedCount: entries.filter(([, item]) => item.canBePlated).length,
        priority: Number(row.categoryPriority ?? 0),
        hidden: row.noObtainCanView === false
    };
}

export function useAchievementCategoryList(): {
    categories: AchievementCategorySummary[] | null;
    error: Error | null;
} {
    const tables = useTables();
    const baseline = useVersionComparison();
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
                const current = Object.entries(types)
                    .map(([categoryId, row]) => {
                        const groups = row.achievementGroupData ?? [];
                        const entries = groups.flatMap(group => byGroup.get(String(group.groupId ?? '')) ?? []);
                        return buildCategorySummary(categoryId, row, entries);
                    })
                    .sort((a, b) => a.priority - b.priority || a.categoryId.localeCompare(b.categoryId, 'en'));

                if (!baseline) {
                    setCategories(current);
                    return;
                }

                const [oldTypes, oldAchievements] = await Promise.all([
                    tables.table<TypeRow>('AchievementTypeTable', baseline),
                    tables.table<AchievementRow>('AchievementTable', baseline)
                ]);
                if (cancelled) return;

                const oldByGroup = indexByGroup(oldAchievements);
                const oldById = new Map(
                    Object.entries(oldTypes).map(([categoryId, row]) => {
                        const groups = row.achievementGroupData ?? [];
                        const entries = groups.flatMap(group => oldByGroup.get(String(group.groupId ?? '')) ?? []);
                        return [categoryId, buildCategorySummary(categoryId, row, entries)];
                    })
                );

                const withDiff = current.map(item => {
                    const old = oldById.get(item.categoryId);
                    if (!old) return { ...item, changeType: 'added', changeBaseVersion: baseline.id };
                    const changed = diffSignature({ name: old.name, achievementCount: old.achievementCount, groupCount: old.groupCount }) !==
                        diffSignature({ name: item.name, achievementCount: item.achievementCount, groupCount: item.groupCount });
                    return changed ? { ...item, changeType: 'modified', changeBaseVersion: baseline.id } : item;
                });
                setCategories(withDiff);
            } catch (reason) {
                if (cancelled) return;
                setError(reason instanceof Error ? reason : new Error(String(reason)));
            }
        })();

        return () => {
            cancelled = true;
        };
    }, [tables, baseline]);

    return { categories, error };
}

function buildGroups(
    types: Table<TypeRow>,
    achievements: Table<AchievementRow>,
    categoryId: string,
    noObtainCanView: boolean,
    addedIds?: Set<string>
): AchievementGroup[] {
    const byGroup = indexByGroup(achievements);
    return (types[categoryId]?.achievementGroupData ?? []).map(group => {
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
                    noObtainCanView,
                    levels: buildLevels(achieveId, row),
                    isAdded: addedIds?.has(achieveId)
                }))
                .sort(
                    (a, b) =>
                        Number(achievements[a.achieveId]?.order ?? 0) -
                            Number(achievements[b.achieveId]?.order ?? 0) ||
                        a.achieveId.localeCompare(b.achieveId, 'en')
                )
        };
    });
}

export function useAchievementCategoryDetail(categoryId: string | null) {
    const tables = useTables();
    const baseline = useVersionComparison();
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

                const noObtainCanView = types[categoryId]?.noObtainCanView !== false;
                const groups = buildGroups(types, achievements, categoryId, noObtainCanView);

                if (!baseline) {
                    setDetail({ categoryId, groups, baseline: null, baseVersion: null });
                    return;
                }

                const [oldTypes, oldAchievements] = await Promise.all([
                    tables.table<TypeRow>('AchievementTypeTable', baseline),
                    tables.table<AchievementRow>('AchievementTable', baseline)
                ]);
                if (cancelled) return;

                const oldGroups = buildGroups(oldTypes, oldAchievements, categoryId, noObtainCanView);
                const oldIds = new Set(oldGroups.flatMap(g => g.achievements.map(a => a.achieveId)));
                const addedIds = new Set(groups.flatMap(g => g.achievements).filter(a => !oldIds.has(a.achieveId)).map(a => a.achieveId));

                // 重新构建带 added 标记的 groups
                const groupsWithAdded = buildGroups(types, achievements, categoryId, noObtainCanView, addedIds);
                const currentSig = diffSignature(groupsWithAdded);
                const baselineSig = diffSignature(oldGroups);

                setDetail({
                    categoryId,
                    groups: groupsWithAdded,
                    baseline: currentSig === baselineSig ? null : { categoryId, groups: oldGroups, baseline: null, baseVersion: null },
                    baseVersion: currentSig === baselineSig ? null : baseline.id
                });
            } catch (reason) {
                if (cancelled) return;
                setError(reason instanceof Error ? reason : new Error(String(reason)));
            }
        })();

        return () => {
            cancelled = true;
        };
    }, [tables, categoryId, baseline]);

    return { detail, error };
}
