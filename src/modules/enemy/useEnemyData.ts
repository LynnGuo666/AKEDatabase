import { useEffect, useState } from 'react';
import { useDataClient, useTables } from '../../data/context';
import { gameIcon } from '../../data/icons';
import { useGameMaps, type GameMaps } from '../../data/useGameMaps';
import { text, type Table, type TableRow } from '../../data/TableStore';
import { diffSignature, pick, valuesBy } from '../shared/versionDiff';
import { useVersionComparison } from '../shared/useVersionComparison';
import { analyzeAttrWithModifiers, FORMULA_TO_MODTYPE, type AttrModifier } from '../shared/stats';

/**
 * displayType → 排序权重。
 *
 * 游戏里敌人没有星级，用展示类型（普通 / 精英 / 领袖等）代替稀有度排序，
 * 数值沿用旧站点的约定，保证列表顺序一致。
 */
const RARITY_BY_DISPLAY_TYPE: Record<number, number> = { 0: 2, 3: 3, 1: 4, 4: 5, 2: 6 };

/** 旧版本的元素抗性属性编号（物理/自然/结晶/脉冲/火/以太）。 */
const LEGACY_ELEMENT_RESISTANCE_ATTR_TYPES = [80, 81, 82, 83, 84, 85];

const ELEMENT_RESISTANCE_ATTR_TYPES: Record<string, number> = {
    physicalResistance: 94,
    naturalResistance: 95,
    crystResistance: 96,
    pulseResistance: 97,
    fireResistance: 98,
    etherResistance: 99
};

export interface EnemySummary {
    templateId: string;
    name: string;
    displayTypeName: string;
    displayType: string;
    variantCount: number;
    rarity: number;
    icon: string;
    changeType?: string;
    changeBaseVersion?: string;
}

interface DisplayInfoRow extends TableRow {
    name?: unknown;
    description?: unknown;
    displayType?: number;
    abilityDescIds?: string[];
    distributionIds?: string[];
}

interface EnemyRow extends TableRow {
    templateId?: string;
    attrTemplateId?: string;
    attrModifiers?: { attrType?: number; modifierType?: number; attrValue?: number }[];
    bornBuffs?: string[];
    aiTemplateId?: string;
    isDangerous?: boolean;
    showBigEffect?: boolean;
    showBigHeadbar?: boolean;
}

interface AttrTemplateRow extends TableRow {
    levelDependentAttributes?: { attrs?: { attrType?: number; attrValue?: number }[] }[];
    levelIndependentAttributes?: { attrs?: { attrType?: number; attrValue?: number }[] };
    zeroPoiseSuperArmor?: number;
    breakingAttackedAtbObtain?: number;
    attackValueAgainstTower?: number;
    initialSuperArmor?: number;
    maxResilience?: number;
    pushedBackCoefficient?: number;
    resilienceDecreaseWhenHurt?: number;
    resilienceFullRecoverTime?: number;
    resilienceRecover?: number;
    resilienceRecoverInterval?: number;
    superArmorWhenResilienceZero?: number;
    poiseKnotPctList?: number[];
    poiseKnotBuffList?: string[];
}

interface DistributionRow extends TableRow {
    areaName?: unknown;
}

interface BuffData {
    attributeModifier?: { attributeModifiers?: { attributeType?: string; formulaItem?: string; param?: Record<string, unknown> }[] };
    blackboard?: { key?: string; valueFloat?: number; valueDouble?: number; value?: number }[];
}

/** Buff 数据（Json 域，非 TableCfg），按 id 缓存避免重复请求。 */
const buffCache = new Map<string, Promise<BuffData | null>>();

function loadBuff(client: ReturnType<typeof useDataClient>, id: string): Promise<BuffData | null> {
    if (!buffCache.has(id)) {
        buffCache.set(
            id,
            client
                .json<BuffData>(`/public/Json/BuffData/${id}.json`)
                .then(data => data ?? null)
                .catch(() => null)
        );
    }
    return buffCache.get(id)!;
}

interface EnemyMetaSnapshot {
    executionDamageScalar?: number;
    physicalDamageTakenScalar?: number;
    fireDamageTakenScalar?: number;
    electroDamageTakenScalar?: number;
    coldDamageTakenScalar?: number;
    naturalDamageTakenScalar?: number;
    etherDamageTakenScalar?: number;
    physicalResistance?: number;
    naturalResistance?: number;
    crystResistance?: number;
    pulseResistance?: number;
    fireResistance?: number;
    etherResistance?: number;
    normalAttackRange?: number;
    maxPoise?: number;
    poiseRecTime?: number;
    zeroPoiseSuperArmor?: number;
    breakingAttackedAtbObtain?: number;
    weight?: number;
    attackValueAgainstTower?: number;
    initialSuperArmor?: number;
    maxResilience?: number;
    pushedBackCoefficient?: number;
    resilienceDecreaseWhenHurt?: number;
    resilienceFullRecoverTime?: number;
    resilienceRecover?: number;
    resilienceRecoverInterval?: number;
    superArmorWhenResilienceZero?: number;
    criticalRate?: number;
    criticalDamage?: number;
    hatred?: number;
    attackSpeed?: number;
}

function buildBaseAttrSnapshot(attrData: AttrTemplateRow): EnemyMetaSnapshot {
    const m: Record<number, number> = {};
    (attrData.levelIndependentAttributes?.attrs ?? []).forEach(attr => {
        m[Number(attr.attrType ?? 0)] = Number(attr.attrValue ?? 0);
    });
    return {
        executionDamageScalar: m[27],
        physicalDamageTakenScalar: m[4],
        fireDamageTakenScalar: m[5],
        electroDamageTakenScalar: m[6],
        coldDamageTakenScalar: m[7],
        naturalDamageTakenScalar: m[48],
        etherDamageTakenScalar: m[60],
        physicalResistance: m[ELEMENT_RESISTANCE_ATTR_TYPES.physicalResistance],
        naturalResistance: m[ELEMENT_RESISTANCE_ATTR_TYPES.naturalResistance],
        crystResistance: m[ELEMENT_RESISTANCE_ATTR_TYPES.crystResistance],
        pulseResistance: m[ELEMENT_RESISTANCE_ATTR_TYPES.pulseResistance],
        fireResistance: m[ELEMENT_RESISTANCE_ATTR_TYPES.fireResistance],
        etherResistance: m[ELEMENT_RESISTANCE_ATTR_TYPES.etherResistance],
        normalAttackRange: m[12],
        maxPoise: m[20],
        poiseRecTime: m[21],
        zeroPoiseSuperArmor: attrData.zeroPoiseSuperArmor,
        breakingAttackedAtbObtain: attrData.breakingAttackedAtbObtain,
        weight: m[8],
        attackValueAgainstTower: attrData.attackValueAgainstTower,
        initialSuperArmor: attrData.initialSuperArmor,
        maxResilience: attrData.maxResilience,
        pushedBackCoefficient: attrData.pushedBackCoefficient,
        resilienceDecreaseWhenHurt: attrData.resilienceDecreaseWhenHurt,
        resilienceFullRecoverTime: attrData.resilienceFullRecoverTime,
        resilienceRecover: attrData.resilienceRecover,
        resilienceRecoverInterval: attrData.resilienceRecoverInterval,
        superArmorWhenResilienceZero: attrData.superArmorWhenResilienceZero,
        criticalRate: m[9],
        criticalDamage: m[10],
        hatred: m[11],
        attackSpeed: m[15]
    };
}

/** 把单个敌人变种格式化成展示结构。 */
export interface EnemyVariant {
    enemyId: string;
    attrTemplateId: string;
    attrModifiersStr: string;
    buffModifiersStr: string;
    bornBuffs: string[];
    isDangerous: boolean;
    showBigEffect: boolean;
    showBigHeadbar: boolean;
    isBase: boolean;
    levels: number[];
    hp: number[];
    atk: number[];
    def: number[];
    hpDetails: ReturnType<typeof analyzeAttrWithModifiers>[];
    atkDetails: ReturnType<typeof analyzeAttrWithModifiers>[];
    defDetails: ReturnType<typeof analyzeAttrWithModifiers>[];
    fullAttrs: EnemyMetaSnapshot;
    fullAttrDetails: Record<string, ReturnType<typeof analyzeAttrWithModifiers>>;
}

export interface EnemyDetailData {
    info: DisplayInfoRow;
    name: string;
    displayTypeName: string;
    rarity: number;
    icon: string;
    description: string;
    skillDescriptions: string[];
    distribution: DistributionRow[];
    meta: EnemyMetaSnapshot;
    poiseKnotPct: string;
    poiseKnotBuffList: string[];
    poiseKnotBuffModifiersStr: string;
    variants: EnemyVariant[];
    baseSnapshot: EnemyMetaSnapshot;
}

interface EnemyRawDetail {
    info: DisplayInfoRow;
    enemies: Table<EnemyRow>;
    attrs: Table<AttrTemplateRow>;
    abilities: Table<TableRow>;
    types: Table<TableRow>;
    distributions: Table<DistributionRow>;
}

export const META_FIELDS: (keyof EnemyMetaSnapshot)[] = [
    'initialSuperArmor', 'zeroPoiseSuperArmor', 'superArmorWhenResilienceZero',
    'executionDamageScalar', 'breakingAttackedAtbObtain', 'physicalDamageTakenScalar',
    'naturalDamageTakenScalar', 'coldDamageTakenScalar', 'electroDamageTakenScalar',
    'fireDamageTakenScalar', 'etherDamageTakenScalar', 'physicalResistance',
    'naturalResistance', 'crystResistance', 'pulseResistance', 'fireResistance',
    'etherResistance', 'normalAttackRange', 'maxPoise', 'poiseRecTime',
    'weight', 'attackValueAgainstTower', 'maxResilience', 'pushedBackCoefficient',
    'resilienceDecreaseWhenHurt', 'resilienceFullRecoverTime', 'resilienceRecover',
    'resilienceRecoverInterval', 'criticalRate', 'criticalDamage', 'hatred', 'attackSpeed'
];

/** META 展示键：快照字段之外还有 poiseKnotPct 汇总串。 */
export type MetaDisplayKey = keyof EnemyMetaSnapshot | 'poiseKnotPct';

export const META_DISPLAY_KEYS: MetaDisplayKey[] = [...META_FIELDS, 'poiseKnotPct'];

/** META 值取数源：基础模板的 levelIndependent 快照加上 poiseKnotPct 汇总。 */
export function metaValues(snapshot: EnemyMetaSnapshot, poiseKnotPct: string): Partial<Record<MetaDisplayKey, number | string | undefined>> {
    return { ...snapshot, poiseKnotPct };
}

function buildSummaries(
    display: Table<DisplayInfoRow>,
    enemies: Table<EnemyRow>,
    types: Table<TableRow>
): EnemySummary[] {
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
    const baseline = useVersionComparison();
    const [enemies, setEnemies] = useState<EnemySummary[] | null>(null);
    const [error, setError] = useState<Error | null>(null);

    useEffect(() => {
        let cancelled = false;

        void (async () => {
            try {
                const [display, rows, types] = await Promise.all([
                    tables.table<DisplayInfoRow>('EnemyTemplateDisplayInfoTable'),
                    tables.table<EnemyRow>('EnemyTable'),
                    tables.table<TableRow>('DisplayEnemyTypeTable')
                ]);
                const current = buildSummaries(display, rows, types);
                if (cancelled) return;
                if (!baseline) {
                    setEnemies(current);
                    return;
                }
                const [oldDisplay, oldRows, oldTypes] = await Promise.all([
                    tables.table<DisplayInfoRow>('EnemyTemplateDisplayInfoTable', baseline),
                    tables.table<EnemyRow>('EnemyTable', baseline),
                    tables.table<TableRow>('DisplayEnemyTypeTable', baseline)
                ]);
                if (cancelled) return;
                const old = buildSummaries(oldDisplay, oldRows, oldTypes);
                const oldById = new Map(old.map(item => [item.templateId, item]));
                const withDiff = current.map(item => {
                    const previous = oldById.get(item.templateId);
                    if (!previous) return { ...item, changeType: 'added', changeBaseVersion: baseline.id };
                    const signature = diffSignature({ name: previous.name, rarity: previous.rarity, variantCount: previous.variantCount });
                    const changed = diffSignature({ name: item.name, rarity: item.rarity, variantCount: item.variantCount });
                    return changed !== signature ? { ...item, changeType: 'modified', changeBaseVersion: baseline.id } : item;
                });
                setEnemies(withDiff);
            } catch (reason) {
                if (cancelled) return;
                setError(reason instanceof Error ? reason : new Error(String(reason)));
            }
        })();

        return () => {
            cancelled = true;
        };
    }, [tables, baseline]);

    return { enemies, error };
}

/** 格式化属性修饰符（迁移自旧 formatAttrModifiers）。 */
export function formatAttrModifiers(
    modifiers: readonly AttrModifier[] | undefined,
    maps: GameMaps,
    showHidden: boolean,
    fallbackName: (attrType: number) => string
): string {
    if (!modifiers || modifiers.length === 0) return '';
    const attrMap = maps.ATTR_MAP ?? {};
    const modifierTypeMap = maps.MODIFIER_TYPE_MAP ?? {};
    return modifiers
        .filter(modifier => !LEGACY_ELEMENT_RESISTANCE_ATTR_TYPES.includes(modifier.attrType))
        .map(modifier => {
            const name = attrMap[String(modifier.attrType)] ?? fallbackName(modifier.attrType);
            const val = modifier.attrValue;
            const isMult = [1, 4, 6, 8].includes(modifier.modifierType);
            const converted = modifier.modifierType === 4 || modifier.modifierType === 8;
            const displayVal = converted ? val - 1 : val;
            const displayText = `${displayVal > 0 ? '+' : ''}${(displayVal * 100).toFixed(1)}%`;
            const textPart = isMult
                ? `${name} ${displayText}${converted ? '（转换）' : ''}`
                : `${name} ${val > 0 ? '+' : ''}${val}`;
            if (!showHidden) return textPart;
            const modName = modifierTypeMap[String(modifier.modifierType)] ?? '';
            return modName ? `${textPart} [${modName}]` : textPart;
        })
        .join(', ');
}

async function loadBuffModifiers(
    buffIds: string[],
    client: ReturnType<typeof useDataClient>,
    maps: GameMaps
): Promise<AttrModifier[]> {
    const attrEnMap = maps.ATTR_MAP_EN ?? {};
    const attrNameToId: Record<string, number> = {};
    for (const [id, name] of Object.entries(attrEnMap)) attrNameToId[name] = Number(id);

    const buffs = await Promise.all(buffIds.map(id => loadBuff(client, id)));
    return buffs.flatMap((buff): AttrModifier[] => {
        const modifiers = buff?.attributeModifier?.attributeModifiers ?? [];
        if (!modifiers.length) return [];
        const blackboard: Record<string, number> = {};
        (buff?.blackboard ?? []).forEach(row => {
            blackboard[String(row.key ?? '')] = Number(row.valueFloat ?? row.valueDouble ?? row.value ?? 0);
        });
        return modifiers.flatMap(modifier => {
            const attrType = attrNameToId[String(modifier.attributeType)];
            const modifierType = FORMULA_TO_MODTYPE[String(modifier.formulaItem)];
            if (attrType === undefined || modifierType === undefined) return [];
            const param = (modifier.param ?? {}) as Record<string, unknown>;
            const value = param.useBlackboardKey && param.blackboardKey
                ? blackboard[String(param.blackboardKey)] ?? Number(param.value ?? 0)
                : Number(param.value ?? 0);
            if (!Number.isFinite(value)) return [];
            return [{ attrType, modifierType, attrValue: value }];
        });
    });
}

async function normalizeRawDetail(
    raw: EnemyRawDetail,
    templateId: string,
    baseName: string,
    rarity: number,
    icon: string,
    client: ReturnType<typeof useDataClient>,
    maps: GameMaps
): Promise<EnemyDetailData> {
    const info = raw.info;
    const attrTemplateId = templateId;
    const attrData = raw.attrs[attrTemplateId] ?? {};
    const abilityDescs = raw.abilities;

    const skillDescriptions = (info.abilityDescIds ?? [])
        .map(id => text(abilityDescs[id]?.description))
        .filter(Boolean);

    const baseSnapshot = buildBaseAttrSnapshot(attrData);

    const attrTypeReverse: Record<string, number> = {};
    for (const [key, attrType] of Object.entries(ELEMENT_RESISTANCE_ATTR_TYPES)) attrTypeReverse[key] = attrType;

    const variants: EnemyVariant[] = [];
    for (const [enemyId, entry] of Object.entries(raw.enemies)) {
        const variantAttrTemplateId = String(entry.attrTemplateId ?? attrTemplateId);
        const variantAttrData = raw.attrs[variantAttrTemplateId] ?? {};
        const levelDepAttrs = variantAttrData.levelDependentAttributes ?? [];

        const levels: number[] = [];
        const hp: number[] = [];
        const atk: number[] = [];
        const def: number[] = [];
        const hpDetails: ReturnType<typeof analyzeAttrWithModifiers>[] = [];
        const atkDetails: ReturnType<typeof analyzeAttrWithModifiers>[] = [];
        const defDetails: ReturnType<typeof analyzeAttrWithModifiers>[] = [];
        const inlineModifiers = (entry.attrModifiers ?? []).map(modifier => ({
            attrType: Number(modifier.attrType ?? 0),
            modifierType: Number(modifier.modifierType ?? 0),
            attrValue: Number(modifier.attrValue ?? 0)
        }));
        const bornBuffModifiers = await loadBuffModifiers(entry.bornBuffs ?? [], client, maps);
        const mods = [...inlineModifiers, ...bornBuffModifiers];

        levelDepAttrs.forEach(ld => {
            const attrs = ld.attrs ?? [];
            let lv = 0, hpValue = 0, atkValue = 0, defValue = 0;
            attrs.forEach(attr => {
                if (attr.attrType === 0) lv = Number(attr.attrValue ?? 0);
                if (attr.attrType === 1) hpValue = Number(attr.attrValue ?? 0);
                if (attr.attrType === 2) atkValue = Number(attr.attrValue ?? 0);
                if (attr.attrType === 3) defValue = Number(attr.attrValue ?? 0);
            });
            if (lv > 0) {
                levels.push(lv);
                const hpDetail = analyzeAttrWithModifiers(hpValue, mods, 1);
                const atkDetail = analyzeAttrWithModifiers(atkValue, mods, 2);
                const defDetail = analyzeAttrWithModifiers(defValue, mods, 3);
                hp.push(hpDetail.value);
                atk.push(atkDetail.value);
                def.push(defDetail.value);
                hpDetails.push(hpDetail);
                atkDetails.push(atkDetail);
                defDetails.push(defDetail);
            }
        });

        const isBase = enemyId === attrTemplateId;
        const variantFullAttrs = buildBaseAttrSnapshot(variantAttrData);
        const fullAttrDetails: Record<string, ReturnType<typeof analyzeAttrWithModifiers>> = {};
        if (!isBase && mods.length > 0) {
            for (const key of Object.keys(variantFullAttrs) as (keyof EnemyMetaSnapshot)[]) {
                const attrType = attrTypeReverse[key];
                if (attrType !== undefined && mods.some(modifier => modifier.attrType === attrType)) {
                    const baseValue = variantFullAttrs[key] ?? 0;
                    const detail = analyzeAttrWithModifiers(baseValue, mods, attrType);
                    variantFullAttrs[key] = detail.value;
                    fullAttrDetails[key] = detail;
                }
            }
        }

        variants.push({
            enemyId,
            attrTemplateId: variantAttrTemplateId,
            attrModifiersStr: formatAttrModifiers(inlineModifiers, maps, false, () => ''),
            buffModifiersStr: formatAttrModifiers(bornBuffModifiers, maps, false, () => ''),
            bornBuffs: entry.bornBuffs ?? [],
            isDangerous: entry.isDangerous ?? false,
            showBigEffect: entry.showBigEffect ?? false,
            showBigHeadbar: entry.showBigHeadbar ?? false,
            isBase,
            levels,
            hp,
            atk,
            def,
            hpDetails,
            atkDetails,
            defDetails,
            fullAttrs: variantFullAttrs,
            fullAttrDetails
        });
    }

    variants.sort((a, b) => Number(a.isBase) - Number(b.isBase));

    return {
        info,
        name: text(info.name, baseName),
        displayTypeName: text(raw.types[String(info.displayType ?? '')]?.name),
        rarity,
        icon,
        description: text(info.description),
        skillDescriptions,
        distribution: Object.values(raw.distributions),
        meta: baseSnapshot,
        poiseKnotPct: (attrData.poiseKnotPctList ?? []).join(', '),
        poiseKnotBuffList: attrData.poiseKnotBuffList ?? [],
        poiseKnotBuffModifiersStr: formatAttrModifiers(
            await loadBuffModifiers(attrData.poiseKnotBuffList ?? [], client, maps),
            maps,
            false,
            () => ''
        ),
        variants,
        baseSnapshot
    };
}

async function loadEnemyRawDetail(
    tables: ReturnType<typeof useTables>,
    templateId: string,
    version?: Parameters<ReturnType<typeof useTables>['table']>[1]
): Promise<EnemyRawDetail> {
    const [display, enemies, attrs, abilities, types, distributions] = await Promise.all([
        tables.table<DisplayInfoRow>('EnemyTemplateDisplayInfoTable', version),
        tables.table<EnemyRow>('EnemyTable', version),
        tables.table<AttrTemplateRow>('EnemyAttributeTemplateTable', version),
        tables.table<TableRow>('EnemyAbilityDescTable', version),
        tables.table<TableRow>('DisplayEnemyTypeTable', version),
        tables.table<DistributionRow>('DistributionInfoTable', version)
    ]);
    const info = display[templateId] ?? {};
    const variants = valuesBy(enemies, 'templateId', templateId);
    const attrIds = new Set([templateId]);
    Object.values(variants).forEach(row => attrIds.add(String(row.attrTemplateId ?? '')));
    return {
        info,
        enemies: variants,
        attrs: pick(attrs, Array.from(attrIds)),
        abilities: pick(abilities, info.abilityDescIds ?? []),
        types,
        distributions: pick(distributions, info.distributionIds ?? [])
    };
}

export interface EnemyDetailResult {
    detail: EnemyDetailData;
    baseline: EnemyDetailData | null;
    baseVersion: string | null;
}

export function useEnemyDetail(templateId: string | null, summary: EnemySummary | null) {
    const tables = useTables();
    const client = useDataClient();
    const { maps } = useGameMaps();
    const baseline = useVersionComparison();
    const [result, setResult] = useState<EnemyDetailResult | null>(null);
    const [error, setError] = useState<Error | null>(null);

    useEffect(() => {
        if (!templateId || !summary || !maps) {
            setResult(null);
            return;
        }
        let cancelled = false;
        setResult(null);
        setError(null);

        void (async () => {
            try {
                const raw = await loadEnemyRawDetail(tables, templateId);
                if (cancelled) return;
                const detail = await normalizeRawDetail(raw, templateId, summary.name, summary.rarity, summary.icon, client, maps);
                if (cancelled) return;
                if (!baseline) {
                    setResult({ detail, baseline: null, baseVersion: null });
                    return;
                }
                const oldRaw = await loadEnemyRawDetail(tables, templateId, baseline);
                const oldDetail = await normalizeRawDetail(oldRaw, templateId, summary.name, summary.rarity, summary.icon, client, maps);
                if (cancelled) return;
                const same =
                    diffSignature({ meta: detail.meta, variants: detail.variants.map(v => [v.levels, v.hp, v.atk, v.def]), description: detail.description }) ===
                    diffSignature({ meta: oldDetail.meta, variants: oldDetail.variants.map(v => [v.levels, v.hp, v.atk, v.def]), description: oldDetail.description });
                setResult({
                    detail,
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
    }, [tables, client, maps, templateId, summary, baseline]);

    return { result, error };
}
