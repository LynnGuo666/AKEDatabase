import { useEffect, useState } from 'react';
import { useTables } from '../../data/context';
import { gameIcon } from '../../data/icons';
import { useGameMaps, type GameMaps } from '../../data/useGameMaps';
import { text, type Table, type TableRow } from '../../data/TableStore';
import { diffSignature, pick } from '../shared/versionDiff';
import { useVersionComparison } from '../shared/useVersionComparison';
import { buildValueMap } from '../shared/placeholders';

/** partType → i18n 键后缀。游戏内固定三种部位。 */
export const PART_KEYS: Record<number, string> = { 0: 'armor', 1: 'gloves', 2: 'accessory' };

/** 独立装备（不属于任何套组）用这个虚拟套组 ID 归组。 */
export const INDEPENDENT_SUIT_ID = 'suit_none';

export interface EquipSuitSummary {
    suitId: string;
    name: string;
    rarity: number;
    equipCount: number;
    isIndependent: boolean;
    icon: string;
    changeType?: string;
    changeBaseVersion?: string;
}

/** 装备属性修正。 */
export interface AttrModifier {
    attrType: number;
    attrValue: number;
    modifierType: number;
    compositeAttr?: string;
    /** 增强值数组（+1/+2/+3）。 */
    enhancedAttrValues?: number[];
    /** 保底规则 id。 */
    enhanceGuaranteeTimesRuleId?: string;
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

/** 套装技能效果。 */
export interface SuitEffect {
    equipCount: number;
    name: string;
    skillId: string;
    description: string;
    valueMap: Record<string, number>;
}

export interface SuitDetailData {
    suitId: string;
    effects: SuitEffect[];
    equips: EquipDetail[];
    /** 强化保底规则表。 */
    guaranteeRules: Table<GuaranteeRuleRow>;
    /** 装备常量（最大强化等级/制造/回收比例）。 */
    equipConst: EquipConstRow | null;
    baseline: SuitDetailData | null;
    baseVersion: string | null;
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

interface SkillPatchRow extends TableRow {
    SkillPatchDataBundle?: {
        level?: number;
        skillName?: unknown;
        description?: unknown;
        blackboard?: { key?: string; value?: unknown }[];
    }[];
}

interface GuaranteeRuleRow extends TableRow {
    GuaranteeTimes1?: number;
    GuaranteeTimes2?: number;
    GuaranteeTimes3?: number;
}

interface EquipConstRow extends TableRow {
    equipProduceMaxCount?: number;
    equipRecycleRatio?: number;
    maxAttrEnhanceLevel?: number;
}

function buildSuits(suits: Table<SuitRow>, equips: Table<EquipRow>, items: Table<ItemRow>, independentLabel: string): EquipSuitSummary[] {
    const entries: [string, SuitRow][] = Object.entries(suits);
    const suitedIds = new Set(entries.flatMap(([, suit]) => suit.equipList ?? []));
    const independentIds = Object.keys(equips).filter(id => !suitedIds.has(id));
    if (independentIds.length > 0) {
        entries.unshift([INDEPENDENT_SUIT_ID, { equipList: independentIds, list: [] }]);
    }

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
                name: suitId === INDEPENDENT_SUIT_ID ? independentLabel : text(suit.list?.[0]?.suitName, suitId),
                rarity: Number(highest.rarity ?? 0),
                equipCount: equipIds.length,
                isIndependent: suitId === INDEPENDENT_SUIT_ID,
                icon: gameIcon.equip(highestId, highest.iconId)
            };
        })
        .sort((a, b) => {
            if (a.isIndependent !== b.isIndependent) return a.isIndependent ? -1 : 1;
            return b.rarity - a.rarity || a.suitId.localeCompare(b.suitId, 'en');
        });
}

export function useEquipSuitList(independentLabel: string): {
    suits: EquipSuitSummary[] | null;
    error: Error | null;
} {
    const tables = useTables();
    const baseline = useVersionComparison();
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
                const current = buildSuits(suitTable, equipTable, itemTable, independentLabel);
                if (!baseline) {
                    setSuits(current);
                    return;
                }
                const [oldSuits, oldEquips, oldItems] = await Promise.all([
                    tables.table<SuitRow>('EquipSuitTable', baseline),
                    tables.table<EquipRow>('EquipTable', baseline),
                    tables.table<ItemRow>('ItemTable', baseline)
                ]);
                if (cancelled) return;
                const old = buildSuits(oldSuits, oldEquips, oldItems, independentLabel);
                const oldById = new Map(old.map(s => [s.suitId, s]));
                const withDiff = current.map(s => {
                    const prev = oldById.get(s.suitId);
                    if (!prev) return { ...s, changeType: 'added', changeBaseVersion: baseline.id };
                    const changed = diffSignature({ name: prev.name, rarity: prev.rarity, equipCount: prev.equipCount }) !==
                        diffSignature({ name: s.name, rarity: s.rarity, equipCount: s.equipCount });
                    return changed ? { ...s, changeType: 'modified', changeBaseVersion: baseline.id } : s;
                });
                setSuits(withDiff);
            } catch (reason) {
                if (cancelled) return;
                setError(reason instanceof Error ? reason : new Error(String(reason)));
            }
        })();

        return () => {
            cancelled = true;
        };
    }, [tables, independentLabel, baseline]);

    return { suits, error };
}

async function loadSuitDetail(
    tables: ReturnType<typeof useTables>,
    maps: GameMaps | null,
    suitId: string,
    version?: Parameters<ReturnType<typeof useTables>['table']>[1]
): Promise<SuitDetailData> {
    const [suitTable, equipTable, itemTable, skillPatchTable, guaranteeRules, equipConst] = await Promise.all([
        tables.table<SuitRow>('EquipSuitTable', version),
        tables.table<EquipRow>('EquipTable', version),
        tables.table<ItemRow>('ItemTable', version),
        tables.table<SkillPatchRow>('SkillPatchTable', version),
        tables.table<GuaranteeRuleRow>('EquipEnhanceGuaranteeTimesRuleTable', version).catch(() => ({})),
        tables.table<EquipConstRow>('EquipConst', version).catch(() => ({}))
    ]);

    let equipIds: string[];
    let effects: SuitEffect[] = [];

    if (suitId === INDEPENDENT_SUIT_ID) {
        const suited = new Set(Object.values(suitTable).flatMap(suit => suit.equipList ?? []));
        equipIds = Object.keys(equipTable).filter(id => !suited.has(id));
    } else {
        const suit = suitTable[suitId] ?? {};
        equipIds = suit.equipList ?? [];
        const skillIds = (suit.list ?? []).map(entry => String(entry.skillID ?? '')).filter(Boolean);
        const skillPatches = pick(skillPatchTable, skillIds);
        effects = (suit.list ?? []).map(entry => {
            const skillId = String(entry.skillID ?? '');
            const bundle = skillPatches[skillId]?.SkillPatchDataBundle?.[0];
            return {
                equipCount: Number(entry.equipCnt ?? 0),
                name: text(entry.suitName),
                skillId,
                description: text(bundle?.description),
                valueMap: buildValueMap(bundle?.blackboard, maps)
            };
        }).filter(e => e.skillId);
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
        .sort(
            (a, b) =>
                a.partType - b.partType ||
                b.rarity - a.rarity ||
                a.itemId.localeCompare(b.itemId, 'en')
        );

    return { suitId, effects, equips, guaranteeRules, equipConst: Object.values(equipConst)[0] ?? null, baseline: null, baseVersion: null };
}

export function useEquipSuitDetail(suitId: string | null) {
    const tables = useTables();
    const { maps } = useGameMaps();
    const baseline = useVersionComparison();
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
                const current = await loadSuitDetail(tables, maps, suitId);
                if (cancelled) return;
                if (!baseline) {
                    setDetail(current);
                    return;
                }
                const oldDetail = await loadSuitDetail(tables, maps, suitId, baseline);
                if (cancelled) return;
                const same = diffSignature([current.effects, current.equips]) ===
                    diffSignature([oldDetail.effects, oldDetail.equips]);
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
    }, [tables, maps, suitId, baseline]);

    return { detail, error };
}
