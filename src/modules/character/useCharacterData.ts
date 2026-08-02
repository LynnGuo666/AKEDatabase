import { useEffect, useState } from 'react';
import { useTables } from '../../data/context';
import { gameIcon } from '../../data/icons';
import { useGameMaps, type GameMaps } from '../../data/useGameMaps';
import { text, type Table, type TableRow } from '../../data/TableStore';

/** 角色总览行：列表渲染与筛选所需的字段。 */
export interface CharacterSummary {
    charId: string;
    name: string;
    rarity: number;
    /** 元素属性显示名，如「灼热」。 */
    charType: string;
    charTypeId: string;
    /** 职业显示名，如「术师」。 */
    profession: string;
    professionId: string;
    /** 武器类型显示名，如「双手剑」。 */
    weaponType: string;
    weaponTypeId: string;
    icon: string;
}

interface CharacterRow extends TableRow {
    name?: unknown;
    rarity?: number;
    charTypeId?: string;
    profession?: string | number;
    weaponType?: string | number;
}

/** 按稀有度降序、同稀有度按 ID 升序 —— 与旧站点的排列保持一致。 */
function byRarityThenId(a: CharacterSummary, b: CharacterSummary): number {
    return (b.rarity || 0) - (a.rarity || 0) || a.charId.localeCompare(b.charId, 'en');
}

function buildSummaries(chars: Table<CharacterRow>, maps: GameMaps): CharacterSummary[] {
    return Object.entries(chars)
        .map(([charId, row]) => {
            const professionId = String(row.profession ?? '');
            const weaponTypeId = String(row.weaponType ?? '');
            const charTypeId = String(row.charTypeId ?? '');
            return {
                charId,
                name: text(row.name, charId),
                rarity: Number(row.rarity ?? 0),
                // 映射缺失时退回原始 ID，至少能看出是哪一类而不是空白
                charType: maps.char_type_map?.[charTypeId] ?? charTypeId,
                charTypeId,
                profession: maps.profession_id_map?.[professionId] ?? professionId,
                professionId,
                weaponType: maps.weapon_id_map?.[weaponTypeId] ?? weaponTypeId,
                weaponTypeId,
                icon: gameIcon.character(charId)
            };
        })
        .sort(byRarityThenId);
}

/** 加载角色总览列表。 */
export function useCharacterList(): {
    characters: CharacterSummary[] | null;
    error: Error | null;
} {
    const tables = useTables();
    const { maps, error: mapsError } = useGameMaps();
    const [characters, setCharacters] = useState<CharacterSummary[] | null>(null);
    const [error, setError] = useState<Error | null>(null);

    useEffect(() => {
        if (!maps) return;
        let cancelled = false;

        void (async () => {
            try {
                const chars = await tables.table<CharacterRow>('CharacterTable');
                if (cancelled) return;
                setCharacters(buildSummaries(chars, maps));
            } catch (reason) {
                if (cancelled) return;
                setError(reason instanceof Error ? reason : new Error(String(reason)));
            }
        })();

        return () => {
            cancelled = true;
        };
    }, [tables, maps]);

    return { characters, error: error ?? mapsError };
}
