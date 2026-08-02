import { useEffect, useState } from 'react';
import { useTables } from '../../data/context';
import { gameIcon } from '../../data/icons';
import { text, type Table, type TableRow } from '../../data/TableStore';

/**
 * displayType → 排序权重。
 *
 * 游戏里敌人没有星级，用展示类型（普通 / 精英 / 领袖等）代替稀有度排序，
 * 数值沿用旧站点的约定，保证列表顺序一致。
 */
const RARITY_BY_DISPLAY_TYPE: Record<number, number> = { 0: 2, 3: 3, 1: 4, 4: 5, 2: 6 };

export interface EnemySummary {
    templateId: string;
    name: string;
    /** 展示类型显示名，如「精英」。 */
    displayTypeName: string;
    displayType: string;
    /** 该模板下的变体数量（同一敌人的不同等级/难度配置）。 */
    variantCount: number;
    rarity: number;
    icon: string;
}

interface DisplayInfoRow extends TableRow {
    name?: unknown;
    description?: unknown;
    displayType?: number;
    abilityDescIds?: string[];
    tags?: string[];
}

interface EnemyRow extends TableRow {
    templateId?: string;
}

interface DisplayTypeRow extends TableRow {
    name?: unknown;
}

function buildSummaries(
    display: Table<DisplayInfoRow>,
    enemies: Table<EnemyRow>,
    types: Table<DisplayTypeRow>
): EnemySummary[] {
    // 先统计每个模板有多少变体，避免在下面的 map 里反复扫描整张表
    const variantCounts = new Map<string, number>();
    for (const row of Object.values(enemies)) {
        const templateId = String(row.templateId ?? '');
        if (!templateId) continue;
        variantCounts.set(templateId, (variantCounts.get(templateId) ?? 0) + 1);
    }

    return Object.entries(display)
        .map(([templateId, row]) => {
            const displayType = Number(row.displayType ?? 0);
            return {
                templateId,
                name: text(row.name, templateId),
                displayTypeName: text(types[String(displayType)]?.name),
                displayType: String(displayType),
                variantCount: variantCounts.get(templateId) ?? 0,
                rarity: RARITY_BY_DISPLAY_TYPE[displayType] ?? 1,
                icon: gameIcon.enemy(templateId)
            };
        })
        .sort((a, b) => b.rarity - a.rarity || a.templateId.localeCompare(b.templateId, 'en'));
}

export function useEnemyList(): { enemies: EnemySummary[] | null; error: Error | null } {
    const tables = useTables();
    const [enemies, setEnemies] = useState<EnemySummary[] | null>(null);
    const [error, setError] = useState<Error | null>(null);

    useEffect(() => {
        let cancelled = false;

        void (async () => {
            try {
                const [display, rows, types] = await Promise.all([
                    tables.table<DisplayInfoRow>('EnemyTemplateDisplayInfoTable'),
                    tables.table<EnemyRow>('EnemyTable'),
                    tables.table<DisplayTypeRow>('DisplayEnemyTypeTable')
                ]);
                if (cancelled) return;
                setEnemies(buildSummaries(display, rows, types));
            } catch (reason) {
                if (cancelled) return;
                setError(reason instanceof Error ? reason : new Error(String(reason)));
            }
        })();

        return () => {
            cancelled = true;
        };
    }, [tables]);

    return { enemies, error };
}

export interface EnemyAbility {
    name: string;
    description: string;
}

export interface EnemyDetailData {
    info: DisplayInfoRow;
    abilities: EnemyAbility[];
}

interface AbilityRow extends TableRow {
    name?: unknown;
    description?: unknown;
}

export function useEnemyDetail(templateId: string | null) {
    const tables = useTables();
    const [detail, setDetail] = useState<EnemyDetailData | null>(null);
    const [error, setError] = useState<Error | null>(null);

    useEffect(() => {
        if (!templateId) {
            setDetail(null);
            return;
        }
        let cancelled = false;
        setDetail(null);
        setError(null);

        void (async () => {
            try {
                const [display, abilityTable] = await Promise.all([
                    tables.table<DisplayInfoRow>('EnemyTemplateDisplayInfoTable'),
                    tables.table<AbilityRow>('EnemyAbilityDescTable')
                ]);
                if (cancelled) return;
                const info = display[templateId] ?? {};
                const abilities = (info.abilityDescIds ?? [])
                    .map(id => ({
                        name: text(abilityTable[id]?.name),
                        description: text(abilityTable[id]?.description)
                    }))
                    // 名称与描述都为空的条目没有展示价值
                    .filter(ability => ability.name || ability.description);
                setDetail({ info, abilities });
            } catch (reason) {
                if (cancelled) return;
                setError(reason instanceof Error ? reason : new Error(String(reason)));
            }
        })();

        return () => {
            cancelled = true;
        };
    }, [tables, templateId]);

    return { detail, error };
}
