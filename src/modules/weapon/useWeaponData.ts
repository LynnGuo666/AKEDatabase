import { useEffect, useState } from 'react';
import { useTables } from '../../data/context';
import { gameIcon } from '../../data/icons';
import { useGameMaps, type GameMaps } from '../../data/useGameMaps';
import { text, type Table, type TableRow } from '../../data/TableStore';
import { diffSignature, pick } from '../shared/versionDiff';
import { useVersionComparison } from '../shared/useVersionComparison';

/** 武器总览行。 */
export interface WeaponSummary {
    weaponId: string;
    name: string;
    rarity: number;
    /** 武器类型显示名，如「双手剑」。 */
    weaponType: string;
    weaponTypeId: string;
    maxLevel: number;
    icon: string;
    /** 版本差异：'added' / 'modified' / '' */
    changeType?: string;
    changeBaseVersion?: string;
}

export interface WeaponRow extends TableRow {
    rarity?: number;
    weaponType?: string | number;
    maxLv?: number;
    weaponDesc?: unknown;
    weaponSkillList?: string[];
    breakthroughTemplateId?: string;
    levelTemplateId?: string;
    talentTemplateId?: string;
}

export interface ItemRow extends TableRow {
    name?: unknown;
    desc?: unknown;
    decoDesc?: unknown;
    iconId?: string;
}

export interface SkillPatchRow extends TableRow {
    SkillPatchDataBundle?: {
        level?: number;
        skillName?: unknown;
        description?: unknown;
        blackboard?: { key?: string; value?: unknown }[];
    }[];
}

export interface BreakthroughRow extends TableRow {
    list?: {
        breakthroughShowLv?: number;
        breakthroughGold?: number;
        breakItemList?: { id?: string; count?: number }[];
        skillLevelBounds?: { lowerBound?: number; upperBound?: number }[];
    }[];
}

export interface UpgradeRow extends TableRow {
    list?: { weaponLv?: number; baseAtk?: number }[];
}

export interface TalentRow extends TableRow {
    list?: { talentLv?: number; skillLevelExtraBounds?: { lowerBound?: number; upperBound?: number }[] }[];
}

function byRarityThenId(a: WeaponSummary, b: WeaponSummary): number {
    return (b.rarity || 0) - (a.rarity || 0) || a.weaponId.localeCompare(b.weaponId, 'en');
}

/**
 * 武器名称来自 ItemTable 而非 WeaponBasicTable —— 武器在游戏内同时是道具，
 * 名称、图标都挂在道具条目上。
 */
function buildSummaries(weapons: Table<WeaponRow>, items: Table<ItemRow>, maps: GameMaps): WeaponSummary[] {
    return Object.entries(weapons)
        .map(([weaponId, row]) => {
            const item = items[weaponId] ?? {};
            const weaponTypeId = String(row.weaponType ?? '');
            return {
                weaponId,
                name: text(item.name, weaponId),
                rarity: Number(row.rarity ?? 0),
                weaponType: maps.weapon_id_map?.[weaponTypeId] ?? weaponTypeId,
                weaponTypeId,
                maxLevel: Number(row.maxLv ?? 0),
                icon: gameIcon.weapon(weaponId, item.iconId)
            };
        })
        .sort(byRarityThenId);
}

function attachDiff(current: WeaponSummary[], baseline: WeaponSummary[] | null, baseVersion: string | undefined): WeaponSummary[] {
    if (!baseline) return current;
    const baselineById = new Map(baseline.map(item => [item.weaponId, item]));
    const baselineSignatures = new Map(baseline.map(item => [item.weaponId, item]));
    void baselineSignatures;
    return current.map(item => {
        const old = baselineById.get(item.weaponId);
        if (!old) return { ...item, changeType: 'added', changeBaseVersion: baseVersion };
        const changed =
            diffSignature({ rarity: old.rarity, weaponType: old.weaponTypeId, maxLevel: old.maxLevel, name: old.name }) !==
            diffSignature({ rarity: item.rarity, weaponType: item.weaponTypeId, maxLevel: item.maxLevel, name: item.name });
        return changed ? { ...item, changeType: 'modified', changeBaseVersion: baseVersion } : item;
    });
}

export function useWeaponList(): { weapons: WeaponSummary[] | null; error: Error | null } {
    const tables = useTables();
    const { maps, error: mapsError } = useGameMaps();
    const baseline = useVersionComparison();
    const [weapons, setWeapons] = useState<WeaponSummary[] | null>(null);
    const [error, setError] = useState<Error | null>(null);

    useEffect(() => {
        if (!maps) return;
        let cancelled = false;

        void (async () => {
            try {
                const [basic, items] = await Promise.all([
                    tables.table<WeaponRow>('WeaponBasicTable'),
                    tables.table<ItemRow>('ItemTable')
                ]);
                const current = buildSummaries(basic, items, maps);
                if (cancelled) return;
                if (!baseline) {
                    setWeapons(current);
                    return;
                }
                const [baselineBasic, baselineItems] = await Promise.all([
                    tables.table<WeaponRow>('WeaponBasicTable', baseline),
                    tables.table<ItemRow>('ItemTable', baseline)
                ]);
                if (cancelled) return;
                setWeapons(attachDiff(current, buildSummaries(baselineBasic, baselineItems, maps), baseline.id));
            } catch (reason) {
                if (cancelled) return;
                setError(reason instanceof Error ? reason : new Error(String(reason)));
            }
        })();

        return () => {
            cancelled = true;
        };
    }, [tables, maps, baseline]);

    return { weapons, error: error ?? mapsError };
}

export interface WeaponDetailTables {
    weapon: WeaponRow;
    item: ItemRow;
    items: Table<ItemRow>;
    skillPatch: Table<SkillPatchRow>;
    breakthrough: Table<BreakthroughRow>;
    upgrade: Table<UpgradeRow>;
    upgradeSum: Table<TableRow>;
    talents: Table<TalentRow>;
}

export interface WeaponDetailData {
    detail: WeaponDetailTables;
    baseline: WeaponDetailTables | null;
    baseVersion: string | null;
}

async function loadWeaponDetailTables(tables: ReturnType<typeof useTables>, weaponId: string, version?: Parameters<ReturnType<typeof useTables>['table']>[1]): Promise<WeaponDetailTables> {
    const [weapons, items, skills, breakthrough, upgrade, upgradeSum, talents] = await Promise.all([
        tables.table<WeaponRow>('WeaponBasicTable', version),
        tables.table<ItemRow>('ItemTable', version),
        tables.table<SkillPatchRow>('SkillPatchTable', version),
        tables.table<BreakthroughRow>('WeaponBreakThroughTemplateTable', version),
        tables.table<UpgradeRow>('WeaponUpgradeTemplateTable', version),
        tables.table<TableRow>('WeaponUpgradeTemplateSumTable', version),
        tables.table<TalentRow>('WeaponTalentTemplateTable', version)
    ]);
    const weapon = weapons[weaponId] ?? {};
    const bt = breakthrough[String(weapon.breakthroughTemplateId ?? '')] ?? {};
    const materialIds = (bt.list ?? []).flatMap(row => (row.breakItemList ?? []).map(item => String(item.id ?? '')).filter(Boolean));
    return {
        weapon,
        item: items[weaponId] ?? {},
        items: pick(items, [weaponId].concat(materialIds)),
        skillPatch: pick(skills, weapon.weaponSkillList ?? []),
        breakthrough: pick(breakthrough, [String(weapon.breakthroughTemplateId ?? '')]),
        upgrade: pick(upgrade, [String(weapon.levelTemplateId ?? '')]),
        upgradeSum: pick(upgradeSum, [String(weapon.levelTemplateId ?? '')]),
        talents: pick(talents, [String(weapon.talentTemplateId ?? '')])
    };
}

export function useWeaponDetail(weaponId: string | null) {
    const tables = useTables();
    const baseline = useVersionComparison();
    const [data, setData] = useState<WeaponDetailData | null>(null);
    const [error, setError] = useState<Error | null>(null);

    useEffect(() => {
        if (!weaponId) {
            setData(null);
            return;
        }
        let cancelled = false;
        setData(null);
        setError(null);

        void (async () => {
            try {
                const detail = await loadWeaponDetailTables(tables, weaponId);
                if (cancelled) return;
                if (!baseline) {
                    setData({ detail, baseline: null, baseVersion: null });
                    return;
                }
                const baselineDetail = await loadWeaponDetailTables(tables, weaponId, baseline);
                if (cancelled) return;
                const currentSignature = diffSignature([detail.weapon, detail.item, detail.breakthrough, detail.talents]);
                const baselineSignature = diffSignature([baselineDetail.weapon, baselineDetail.item, baselineDetail.breakthrough, baselineDetail.talents]);
                setData({
                    detail,
                    baseline: currentSignature === baselineSignature ? null : baselineDetail,
                    baseVersion: currentSignature === baselineSignature ? null : baseline.id
                });
            } catch (reason) {
                if (cancelled) return;
                setError(reason instanceof Error ? reason : new Error(String(reason)));
            }
        })();

        return () => {
            cancelled = true;
        };
    }, [tables, weaponId, baseline]);

    return { data, error };
}
