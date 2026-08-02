import { useEffect, useState } from 'react';
import { useTables } from '../../data/context';
import { gameIcon } from '../../data/icons';
import { useGameMaps, type GameMaps } from '../../data/useGameMaps';
import { text, type Table, type TableRow } from '../../data/TableStore';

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
}

interface WeaponRow extends TableRow {
    rarity?: number;
    weaponType?: string | number;
    maxLv?: number;
    weaponDesc?: unknown;
    weaponSkillList?: string[];
}

interface ItemRow extends TableRow {
    name?: unknown;
    desc?: unknown;
    iconId?: string;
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

export function useWeaponList(): { weapons: WeaponSummary[] | null; error: Error | null } {
    const tables = useTables();
    const { maps, error: mapsError } = useGameMaps();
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
                if (cancelled) return;
                setWeapons(buildSummaries(basic, items, maps));
            } catch (reason) {
                if (cancelled) return;
                setError(reason instanceof Error ? reason : new Error(String(reason)));
            }
        })();

        return () => {
            cancelled = true;
        };
    }, [tables, maps]);

    return { weapons, error: error ?? mapsError };
}

export interface WeaponDetailData {
    weapon: WeaponRow;
    item: ItemRow;
}

export function useWeaponDetail(weaponId: string | null) {
    const tables = useTables();
    const [detail, setDetail] = useState<WeaponDetailData | null>(null);
    const [error, setError] = useState<Error | null>(null);

    useEffect(() => {
        if (!weaponId) {
            setDetail(null);
            return;
        }
        let cancelled = false;
        setDetail(null);
        setError(null);

        void (async () => {
            try {
                const [basic, items] = await Promise.all([
                    tables.table<WeaponRow>('WeaponBasicTable'),
                    tables.table<ItemRow>('ItemTable')
                ]);
                if (cancelled) return;
                setDetail({ weapon: basic[weaponId] ?? {}, item: items[weaponId] ?? {} });
            } catch (reason) {
                if (cancelled) return;
                setError(reason instanceof Error ? reason : new Error(String(reason)));
            }
        })();

        return () => {
            cancelled = true;
        };
    }, [tables, weaponId]);

    return { detail, error };
}
