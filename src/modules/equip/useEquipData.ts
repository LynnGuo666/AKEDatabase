import { useEffect, useState } from 'react';
import { useTables } from '../../data/context';
import { gameIcon } from '../../data/icons';
import { text, type Table, type TableRow } from '../../data/TableStore';

/** partType → i18n 键后缀。游戏内固定三种部位。 */
export const PART_KEYS: Record<number, string> = { 0: 'armor', 1: 'gloves', 2: 'accessory' };

/** 独立装备（不属于任何套组）用这个虚拟套组 ID 归组。 */
export const INDEPENDENT_SUIT_ID = 'suit_none';

export interface EquipSuitSummary {
    suitId: string;
    name: string;
    /** 套组内最高稀有度，用于排序与徽标。 */
    rarity: number;
    equipCount: number;
    isIndependent: boolean;
    icon: string;
}

/** 装备属性修正。attrType 走 ATTR_MAP，modifierType 决定是加算还是乘算。 */
export interface AttrModifier {
    attrType: number;
    attrValue: number;
    modifierType: number;
    compositeAttr?: string;
}

export interface EquipDetail {
    itemId: string;
    name: string;
    rarity: number;
    partType: number;
    minWearLevel: number;
    icon: string;
    baseModifier: AttrModifier | null;
    modifiers: AttrModifier[];
}

export interface SuitDetailData {
    suitId: string;
    /** 套组效果：达到 equipCnt 件时激活 skillID。 */
    effects: { equipCount: number; name: string; skillId: string }[];
    equips: EquipDetail[];
}

interface SuitRow extends TableRow {
    equipList?: string[];
    list?: { equipCnt?: number; skillID?: string; suitName?: unknown }[];
}

interface EquipRow extends TableRow {
    itemId?: string;
    suitID?: string;
    partType?: number;
    minWearLv?: number;
    displayBaseAttrModifier?: AttrModifier;
    displayAttrModifiers?: AttrModifier[];
}

interface ItemRow extends TableRow {
    name?: unknown;
    rarity?: number;
    iconId?: string;
}

/**
 * 汇总装备套组。
 *
 * 不属于任何套组的散件会被归入一个虚拟的「独立装备」组并排在最前 ——
 * 与旧站点行为一致，否则这些装备无处可查。
 */
function buildSuits(
    suits: Table<SuitRow>,
    equips: Table<EquipRow>,
    items: Table<ItemRow>,
    independentLabel: string
): EquipSuitSummary[] {
    const entries: [string, SuitRow][] = Object.entries(suits);

    const suitedIds = new Set(entries.flatMap(([, suit]) => suit.equipList ?? []));
    const independentIds = Object.keys(equips).filter(id => !suitedIds.has(id));
    if (independentIds.length > 0) {
        entries.unshift([INDEPENDENT_SUIT_ID, { equipList: independentIds, list: [] }]);
    }

    /** 取套组内稀有度最高的装备作为代表图标。 */
    const highestOf = (equipIds: readonly string[]) =>
        equipIds.reduce<string>(
            (best, id) => (!best || (items[id]?.rarity ?? 0) > (items[best]?.rarity ?? 0) ? id : best),
            ''
        );

    return entries
        .map(([suitId, suit]) => {
            const equipIds = suit.equipList ?? [];
            const highestId = highestOf(equipIds);
            const highest = items[highestId] ?? {};
            return {
                suitId,
                name:
                    suitId === INDEPENDENT_SUIT_ID
                        ? independentLabel
                        : text(suit.list?.[0]?.suitName, suitId),
                rarity: Number(highest.rarity ?? 0),
                equipCount: equipIds.length,
                isIndependent: suitId === INDEPENDENT_SUIT_ID,
                icon: gameIcon.equip(highestId, highest.iconId)
            };
        })
        .sort((a, b) => {
            // 独立装备组始终置顶，其余按稀有度降序
            if (a.isIndependent !== b.isIndependent) return a.isIndependent ? -1 : 1;
            return b.rarity - a.rarity || a.suitId.localeCompare(b.suitId, 'en');
        });
}

export function useEquipSuitList(independentLabel: string): {
    suits: EquipSuitSummary[] | null;
    error: Error | null;
} {
    const tables = useTables();
    const [suits, setSuits] = useState<EquipSuitSummary[] | null>(null);
    const [error, setError] = useState<Error | null>(null);

    useEffect(() => {
        let cancelled = false;

        void (async () => {
            try {
                const [suitTable, equipTable, itemTable] = await Promise.all([
                    tables.table<SuitRow>('EquipSuitTable'),
                    tables.table<EquipRow>('EquipTable'),
                    tables.table<ItemRow>('ItemTable')
                ]);
                if (cancelled) return;
                setSuits(buildSuits(suitTable, equipTable, itemTable, independentLabel));
            } catch (reason) {
                if (cancelled) return;
                setError(reason instanceof Error ? reason : new Error(String(reason)));
            }
        })();

        return () => {
            cancelled = true;
        };
    }, [tables, independentLabel]);

    return { suits, error };
}

export function useEquipSuitDetail(suitId: string | null) {
    const tables = useTables();
    const [detail, setDetail] = useState<SuitDetailData | null>(null);
    const [error, setError] = useState<Error | null>(null);

    useEffect(() => {
        if (!suitId) {
            setDetail(null);
            return;
        }
        let cancelled = false;
        setDetail(null);
        setError(null);

        void (async () => {
            try {
                const [suitTable, equipTable, itemTable] = await Promise.all([
                    tables.table<SuitRow>('EquipSuitTable'),
                    tables.table<EquipRow>('EquipTable'),
                    tables.table<ItemRow>('ItemTable')
                ]);
                if (cancelled) return;

                let equipIds: string[];
                let effects: SuitDetailData['effects'] = [];

                if (suitId === INDEPENDENT_SUIT_ID) {
                    const suited = new Set(Object.values(suitTable).flatMap(suit => suit.equipList ?? []));
                    equipIds = Object.keys(equipTable).filter(id => !suited.has(id));
                } else {
                    const suit = suitTable[suitId] ?? {};
                    equipIds = suit.equipList ?? [];
                    effects = (suit.list ?? []).map(entry => ({
                        equipCount: Number(entry.equipCnt ?? 0),
                        name: text(entry.suitName),
                        skillId: String(entry.skillID ?? '')
                    }));
                }

                const equips: EquipDetail[] = equipIds
                    .map(itemId => {
                        const equip = equipTable[itemId] ?? {};
                        const item = itemTable[itemId] ?? {};
                        return {
                            itemId,
                            name: text(item.name, itemId),
                            rarity: Number(item.rarity ?? 0),
                            partType: Number(equip.partType ?? 0),
                            minWearLevel: Number(equip.minWearLv ?? 0),
                            icon: gameIcon.equip(itemId, item.iconId),
                            baseModifier: equip.displayBaseAttrModifier ?? null,
                            modifiers: equip.displayAttrModifiers ?? []
                        };
                    })
                    // 先按部位再按稀有度，同部位的不同档位排在一起便于对比
                    .sort(
                        (a, b) =>
                            a.partType - b.partType ||
                            b.rarity - a.rarity ||
                            a.itemId.localeCompare(b.itemId, 'en')
                    );

                setDetail({ suitId, effects, equips });
            } catch (reason) {
                if (cancelled) return;
                setError(reason instanceof Error ? reason : new Error(String(reason)));
            }
        })();

        return () => {
            cancelled = true;
        };
    }, [tables, suitId]);

    return { detail, error };
}
