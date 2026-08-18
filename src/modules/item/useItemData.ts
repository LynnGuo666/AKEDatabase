import { useEffect, useState } from 'react';
import { useTables } from '../../data/context';
import { gameIcon } from '../../data/icons';
import { useGameMaps, type GameMaps } from '../../data/useGameMaps';
import { useI18n } from '../../i18n/context';
import { text, type Table, type TableRow } from '../../data/TableStore';
import { diffSignature } from '../shared/versionDiff';
import { useVersionComparison } from '../shared/useVersionComparison';
import { buildValueMap } from '../shared/placeholders';

export interface ItemSummary {
    itemId: string;
    name: string;
    rarity: number;
    typeName: string;
    typeId: string;
    icon: string;
    sortId: number;
    changeType?: string;
    changeBaseVersion?: string;
}

interface ItemRow extends TableRow {
    name?: unknown;
    desc?: unknown;
    decoDesc?: unknown;
    rarity?: number;
    type?: number;
    iconId?: string;
    sortId1?: number;
    sortId2?: number;
    maxStackCount?: number;
    maxBackpackStackCount?: number;
    obtainWayIds?: string[];
}

interface ItemTypeRow extends TableRow {
    storageSpace?: number;
}

interface UseItemRow extends TableRow {
    itemUseDesc?: unknown;
    duration?: number;
    useActions?: {
        buffBBData?: { buffId?: string; blackboard?: { key?: string; value?: unknown; valueStr?: string }[] };
        skillBBData?: { skillId?: string; blackboard?: { key?: string; value?: unknown; valueStr?: string }[] };
    }[];
}

interface EquipItemRow extends TableRow {
    equipDesc?: unknown;
    equipExtraDesc?: unknown;
    chargeCount?: number;
    cooldown?: number;
    castTime?: number;
    recoverUpperCount?: number;
    recoverTime?: number;
    condParams?: number[];
}

interface SystemJumpRow extends TableRow {
    iconId?: string;
    desc?: unknown;
}

/** 合成配方（统一 7 种来源）。 */
export interface CraftRecipe {
    recipeId: string;
    kind: string;
    name: string;
    inputs: { id: string; count: number }[];
    outputs: { id: string; count: number }[];
    meta: string;
    durationMs: number;
}

function buildSummaries(items: Table<ItemRow>, maps: GameMaps, unknownLabel: string): ItemSummary[] {
    return Object.entries(items)
        .map(([itemId, row]) => {
            const typeId = String(row.type ?? '');
            return {
                itemId,
                name: text(row.name, itemId),
                rarity: Number(row.rarity ?? 0),
                typeName: maps.item_type_map?.[typeId] || unknownLabel,
                typeId,
                icon: gameIcon.item(itemId, row.iconId),
                sortId: Number(row.sortId1 ?? 0) * 1000 + Number(row.sortId2 ?? 0)
            };
        })
        .sort(
            (a, b) =>
                (b.rarity || 0) - (a.rarity || 0) ||
                a.sortId - b.sortId ||
                a.itemId.localeCompare(b.itemId, 'en')
        );
}

export function useItemList(): { items: ItemSummary[] | null; error: Error | null } {
    const tables = useTables();
    const { t } = useI18n();
    const { maps, error: mapsError } = useGameMaps();
    const baseline = useVersionComparison();
    const [items, setItems] = useState<ItemSummary[] | null>(null);
    const [error, setError] = useState<Error | null>(null);

    useEffect(() => {
        if (!maps) return;
        let cancelled = false;
        const unknownLabel = t('common.unknown', undefined, '未知');

        void (async () => {
            try {
                const [itemTable] = await Promise.all([
                    tables.table<ItemRow>('ItemTable'),
                    tables.table<ItemTypeRow>('ItemTypeTable')
                ]);
                if (cancelled) return;
                const current = buildSummaries(itemTable, maps, unknownLabel);
                if (!baseline) {
                    setItems(current);
                    return;
                }
                const [oldItems] = await Promise.all([
                    tables.table<ItemRow>('ItemTable', baseline),
                    tables.table<ItemTypeRow>('ItemTypeTable', baseline)
                ]);
                if (cancelled) return;
                const old = buildSummaries(oldItems, maps, unknownLabel);
                const oldById = new Map(old.map(item => [item.itemId, item]));
                const withDiff = current.map(item => {
                    const prev = oldById.get(item.itemId);
                    if (!prev) return { ...item, changeType: 'added', changeBaseVersion: baseline.id };
                    const changed = diffSignature({ name: prev.name, rarity: prev.rarity, typeId: prev.typeId }) !==
                        diffSignature({ name: item.name, rarity: item.rarity, typeId: item.typeId });
                    return changed ? { ...item, changeType: 'modified', changeBaseVersion: baseline.id } : item;
                });
                setItems(withDiff);
            } catch (reason) {
                if (cancelled) return;
                setError(reason instanceof Error ? reason : new Error(String(reason)));
            }
        })();

        return () => {
            cancelled = true;
        };
    }, [tables, maps, t, baseline]);

    return { items, error: error ?? mapsError };
}

export interface ItemDetailData {
    row: ItemRow;
    description: string;
    flavor: string;
    properties: { label: string; value: string }[];
    useEffect?: {
        description: string;
        duration: number;
        valueMap: Record<string, number>;
    };
    equipEffect?: {
        description: string;
        extraDesc: string;
        chargeCount: number;
        cooldown: number;
        castTime: number;
        recoverUpperCount: number;
        recoverTime: number;
        valueMap: Record<string, number>;
    };
    craftRecipes: CraftRecipe[];
    obtainWays: { id: string; icon: string; description: string }[];
    itemTable: Table<ItemRow>;
    baseline: ItemDetailData | null;
    baseVersion: string | null;
}

async function loadItemDetail(
    tables: ReturnType<typeof useTables>,
    itemId: string,
    maps: GameMaps | null,
    version?: Parameters<ReturnType<typeof useTables>['table']>[1]
): Promise<ItemDetailData> {
    const [itemTable, typeTable, useItemTable, equipItemTable, systemJumpTable] = await Promise.all([
        tables.table<ItemRow>('ItemTable', version),
        tables.table<ItemTypeRow>('ItemTypeTable', version),
        tables.table<UseItemRow>('UseItemTable', version),
        tables.table<EquipItemRow>('EquipItemTable', version),
        tables.table<SystemJumpRow>('SystemJumpTable', version)
    ]);

    const row = itemTable[itemId] ?? {};
    const typeId = String(row.type ?? '');
    const typeRow = typeTable[typeId] ?? {};

    const properties: { label: string; value: string }[] = [];
    if (row.maxStackCount !== undefined && row.maxStackCount !== -1) {
        properties.push({ label: '最大堆叠', value: String(row.maxStackCount) });
    }
    if (row.maxBackpackStackCount !== undefined && row.maxBackpackStackCount !== -1) {
        properties.push({ label: '背包堆叠上限', value: String(row.maxBackpackStackCount) });
    }
    if (typeRow.storageSpace !== undefined) {
        properties.push({ label: '仓库占位', value: String(typeRow.storageSpace) });
    }

    // 使用效果
    const useItem = useItemTable[itemId];
    let useEffect: ItemDetailData['useEffect'];
    if (useItem) {
        const valueMap: Record<string, number> = {};
        (useItem.useActions ?? []).forEach(action => {
            const bb = action.buffBBData?.blackboard ?? action.skillBBData?.blackboard ?? [];
            Object.assign(valueMap, buildValueMap(bb, maps));
        });
        useEffect = {
            description: text(useItem.itemUseDesc),
            duration: Number(useItem.duration ?? 0),
            valueMap
        };
    }

    // 装备效果
    const equipItem = equipItemTable[itemId];
    let equipEffect: ItemDetailData['equipEffect'];
    if (equipItem) {
        const valueMap: Record<string, number> = {};
        (equipItem.condParams ?? []).forEach((param, index) => {
            valueMap[`param${index + 1}`] = Number(param);
        });
        if (equipItem.chargeCount) valueMap['count'] = Number(equipItem.chargeCount);
        equipEffect = {
            description: text(equipItem.equipDesc),
            extraDesc: text(equipItem.equipExtraDesc),
            chargeCount: Number(equipItem.chargeCount ?? 0),
            cooldown: Number(equipItem.cooldown ?? 0),
            castTime: Number(equipItem.castTime ?? 0),
            recoverUpperCount: Number(equipItem.recoverUpperCount ?? 0),
            recoverTime: Number(equipItem.recoverTime ?? 0),
            valueMap
        };
    }

    // 合成配方
    const craftRecipes = await loadCraftRecipes(tables, itemId, version);

    // 获取途径
    const obtainWays = (row.obtainWayIds ?? []).map(id => {
        const jump = systemJumpTable[id] ?? {};
        return {
            id,
            icon: jump.iconId ? `/public/images/assets/beyond/dynamicassets/gameplay/ui/sprites/itemtips/${jump.iconId}.png` : '',
            description: text(jump.desc, id)
        };
    }).filter(way => way.description);

    return {
        row,
        description: text(row.desc),
        flavor: text(row.decoDesc),
        properties,
        useEffect,
        equipEffect,
        craftRecipes,
        obtainWays,
        itemTable,
        baseline: null,
        baseVersion: null
    };
}

/** 从 7 种合成表组装配方。 */
async function loadCraftRecipes(
    tables: ReturnType<typeof useTables>,
    itemId: string,
    version?: Parameters<ReturnType<typeof useTables>['table']>[1]
): Promise<CraftRecipe[]> {
    const [factoryMachine, factoryManual, factoryHub, equipFormula, equipFormulaChain, growCabin, seedFormula, spaceshipMfg] = await Promise.all([
        tables.table<TableRow>('FactoryMachineCraftTable', version).catch(() => ({})),
        tables.table<TableRow>('FactoryManualCraftTable', version).catch(() => ({})),
        tables.table<TableRow>('FactoryHubCraftTable', version).catch(() => ({})),
        tables.table<TableRow>('EquipFormulaTable', version).catch(() => ({})),
        tables.table<TableRow>('EquipFormulaChainTable', version).catch(() => ({})),
        tables.table<TableRow>('SpaceshipGrowCabinFormulaTable', version).catch(() => ({})),
        tables.table<TableRow>('SpaceshipGrowCabinSeedFormulaTable', version).catch(() => ({})),
        tables.table<TableRow>('SpaceshipManufactureFormulaTable', version).catch(() => ({}))
    ]);

    const recipes: CraftRecipe[] = [];

    const addRecipe = (recipeId: string, kind: string, name: string, inputs: { id: string; count: number }[], outputs: { id: string; count: number }[], meta = '', durationMs = 0) => {
        recipes.push({ recipeId, kind, name, inputs, outputs, meta, durationMs });
    };

    // 工厂自动生产
    for (const [id, row] of Object.entries(factoryMachine)) {
        const outputs = (row.outcomes as { group?: { id?: string; count?: number }[] }[] | undefined)?.flatMap(o => o.group ?? []) ?? [];
        const inputs = (row.ingredients as { group?: { id?: string; count?: number }[] }[] | undefined)?.flatMap(i => i.group ?? []) ?? [];
        if (outputs.some(o => o.id === itemId) || inputs.some(i => i.id === itemId)) {
            addRecipe(id, '集成工业', text(row.name as unknown), inputs.map(i => ({ id: String(i.id ?? ''), count: Number(i.count ?? 0) })), outputs.map(o => ({ id: String(o.id ?? ''), count: Number(o.count ?? 0) })));
        }
    }

    // 手动制造
    for (const [id, row] of Object.entries(factoryManual)) {
        const outputs = (row.outcomes as { id?: string; count?: number }[] | undefined) ?? [];
        const inputs = (row.ingredients as { id?: string; count?: number }[] | undefined) ?? [];
        if (outputs.some(o => o.id === itemId) || inputs.some(i => i.id === itemId)) {
            addRecipe(id, '手动制造', text(row.name as unknown), inputs.map(i => ({ id: String(i.id ?? ''), count: Number(i.count ?? 0) })), outputs.map(o => ({ id: String(o.id ?? ''), count: Number(o.count ?? 0) })));
        }
    }

    // 枢纽制造
    for (const [id, row] of Object.entries(factoryHub)) {
        const outputs = (row.outcomes as { id?: string; count?: number }[] | undefined) ?? [];
        const inputs = (row.ingredients as { id?: string; count?: number }[] | undefined) ?? [];
        if (outputs.some(o => o.id === itemId) || inputs.some(i => i.id === itemId)) {
            addRecipe(id, '枢纽制造', text(row.name as unknown), inputs.map(i => ({ id: String(i.id ?? ''), count: Number(i.count ?? 0) })), outputs.map(o => ({ id: String(o.id ?? ''), count: Number(o.count ?? 0) })));
        }
    }

    // 装备制造：EquipFormulaTable 只给产出，材料在 EquipFormulaChainTable（按 formula.level → chain[level]）
    for (const [id, row] of Object.entries(equipFormula)) {
        const outcomeEquipId = String(row.outcomeEquipId ?? '');
        if (outcomeEquipId !== itemId) continue;
        const level = String(row.level ?? '');
        const chainRow = (equipFormulaChain as Record<string, { chainList?: { costItemId?: string[]; costItemNum?: number[]; isDefault?: boolean }[] }>)[level];
        const chains = chainRow?.chainList ?? [];
        // 优先默认链，缺失时退回第一条
        const chain = chains.find(c => c.isDefault) ?? chains[0];
        const costItemIds = chain?.costItemId ?? [];
        const costItemNums = chain?.costItemNum ?? [];
        addRecipe(id, '装备制造', '', costItemIds.map((cid, i) => ({ id: String(cid ?? ''), count: Number(costItemNums[i] ?? 0) })), [{ id: outcomeEquipId, count: 1 }]);
    }

    // 培养舱种植
    for (const [id, row] of Object.entries(growCabin)) {
        const seedId = String(row.seedItemId ?? '');
        const outcomeId = String(row.outcomeItemId ?? '');
        if (outcomeId === itemId || seedId === itemId) {
            addRecipe(id, '培养舱种植', '', [{ id: seedId, count: 1 }], [{ id: outcomeId, count: 1 }], '', Number(row.totalProgress ?? 0));
        }
    }

    // 种子采集
    for (const [id, row] of Object.entries(seedFormula)) {
        const materialId = String(row.materialItemId ?? '');
        const outcomeId = String(row.outcomeseedItemId ?? '');
        if (outcomeId === itemId || materialId === itemId) {
            addRecipe(id, '种子采集', '', [{ id: materialId, count: 1 }], [{ id: outcomeId, count: 1 }]);
        }
    }

    // 飞船制造
    for (const [id, row] of Object.entries(spaceshipMfg)) {
        const outcomeId = String(row.outcomeItemId ?? '');
        if (outcomeId === itemId) {
            addRecipe(id, '飞船制造', '', [], [{ id: outcomeId, count: 1 }]);
        }
    }

    return recipes;
}

export function useItemDetail(itemId: string | null) {
    const tables = useTables();
    const { maps } = useGameMaps();
    const baseline = useVersionComparison();
    const [detail, setDetail] = useState<ItemDetailData | null>(null);
    const [error, setError] = useState<Error | null>(null);

    useEffect(() => {
        if (!itemId) {
            setDetail(null);
            return;
        }
        let cancelled = false;
        setDetail(null);
        setError(null);

        void (async () => {
            try {
                const current = await loadItemDetail(tables, itemId, maps);
                if (cancelled) return;
                if (!baseline) {
                    setDetail(current);
                    return;
                }
                const oldDetail = await loadItemDetail(tables, itemId, maps, baseline);
                if (cancelled) return;
                const same = diffSignature([current.description, current.properties, current.craftRecipes]) ===
                    diffSignature([oldDetail.description, oldDetail.properties, oldDetail.craftRecipes]);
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
    }, [tables, itemId, maps, baseline]);

    return { detail, error };
}
