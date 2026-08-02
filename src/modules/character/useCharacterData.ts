import { useEffect, useState } from 'react';
import { useTables } from '../../data/context';
import { gameIcon } from '../../data/icons';
import { useGameMaps, type GameMaps } from '../../data/useGameMaps';
import { text, type Table, type TableRow } from '../../data/TableStore';
import { diffSignature } from '../shared/versionDiff';
import { useVersionComparison } from '../shared/useVersionComparison';
import { buildValueMap } from '../shared/placeholders';
import { formatModifier, type AttrModifierLike } from '../shared/attrFormat';

/** 角色总览行：列表渲染与筛选所需的字段。 */
export interface CharacterSummary {
    charId: string;
    name: string;
    rarity: number;
    charType: string;
    charTypeId: string;
    profession: string;
    professionId: string;
    weaponType: string;
    weaponTypeId: string;
    icon: string;
    changeType?: string;
    changeBaseVersion?: string;
}

interface CharacterRow extends TableRow {
    name?: unknown;
    rarity?: number;
    charTypeId?: string;
    profession?: string | number;
    weaponType?: string | number;
    mainAttrType?: number;
    subAttrType?: number;
    cvName?: { ChiCVName?: unknown; JapCVName?: unknown; EngCVName?: unknown; KorCVName?: unknown };
    profileRecord?: { recordTitle?: unknown; recordDesc?: unknown }[];
    profileVoice?: { voiceTitle?: unknown; voiceDesc?: unknown }[];
    attributes?: { Attribute?: { attrs?: { attrType: number; attrValue: number }[] }; breakStage?: number }[];
    department?: string;
}

interface CharGrowthRow extends TableRow {
    subAttrType?: number;
    charBattleTag?: string[];
    talentNodeMap?: Record<string, {
        nodeType?: number;
        level?: number;
        passiveSkillNodeInfo?: { talentEffectId?: string; index?: number; name?: unknown };
        attributeNodeInfo?: { breakStage?: number; title?: unknown; desc?: unknown; attributeModifiers?: AttrModifierLike[]; requiredItem?: { id?: string; count?: number }[] };
        requiredItem?: { id?: string; count?: number }[];
    }>;
    skillGroupMap?: Record<string, {
        skillGroupType?: number;
        skillGroupId?: string;
        name?: unknown;
        desc?: unknown;
        icon?: string;
        skillIdList?: string[];
        conditionId1?: string;
        conditionName1?: unknown;
        conditionIcon1?: string;
        conditionDesc1?: unknown;
        conditionId2?: string;
        conditionName2?: unknown;
        conditionIcon2?: string;
        conditionDesc2?: unknown;
    }>;
    skillLevelUp?: {
        skillGroupId?: string;
        level?: number;
        goldCost?: number;
        itemBundle?: { id?: string; count?: number }[];
    }[];
}

interface PotentialEffectRow extends TableRow {
    name?: unknown;
    desc?: unknown;
    dataList?: {
        attachSkill?: { blackboard?: { key?: string; value?: unknown }[] };
        attachBuff?: { blackboard?: { key?: string; value?: unknown }[] };
        skillBbModifier?: { bbKey?: string; floatValue?: number };
        skillParamModifier?: { paramType?: number; paramValue?: unknown };
        attrModifier?: { attrType?: number; attrValue?: unknown };
    }[];
}

interface CharPotentialRow extends TableRow {
    potentialUnlockBundle?: {
        potentialEffectId?: string;
        name?: unknown;
        itemIds?: string[];
        itemCnts?: number[];
        unlockCharPictureItemList?: string[];
    }[];
}

interface SkillPatchRow extends TableRow {
    SkillPatchDataBundle?: {
        level?: number;
        skillName?: unknown;
        description?: unknown;
        blackboard?: { key?: string; value?: unknown }[];
        coolDown?: number;
        costValue?: number;
        subDescDataList?: { conditionId?: string; subDesc?: unknown }[];
    }[];
}

interface ItemRow extends TableRow {
    name?: unknown;
    desc?: unknown;
    rarity?: number;
    iconId?: string;
}

interface ProfessionRow extends TableRow {
    name?: unknown;
    desc?: unknown;
}

interface CostItemRow extends TableRow {
    name?: unknown;
    desc?: unknown;
    iconId?: string;
}

interface SpaceshipCharSkillRow extends TableRow {
    skillList?: { skillId?: string; icon?: string; talentName?: unknown; roomType?: number }[];
}

interface SpaceshipSkillRow extends TableRow {
    levels?: { postfix?: unknown; skillName?: unknown; skillDesc?: unknown; unlockHint?: unknown }[];
}

const SKILL_GROUP_ORDER: Record<number, number> = { 0: 0, 1: 1, 2: 3, 3: 2 };
const SKILL_GROUP_PREFIX: Record<number, string> = { 0: '基础攻击', 1: '战斗技能', 2: '连携技能', 3: '终极技能' };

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

export function useCharacterList(): {
    characters: CharacterSummary[] | null;
    error: Error | null;
} {
    const tables = useTables();
    const { maps, error: mapsError } = useGameMaps();
    const baseline = useVersionComparison();
    const [characters, setCharacters] = useState<CharacterSummary[] | null>(null);
    const [error, setError] = useState<Error | null>(null);

    useEffect(() => {
        if (!maps) return;
        let cancelled = false;

        void (async () => {
            try {
                const chars = await tables.table<CharacterRow>('CharacterTable');
                if (cancelled) return;
                const current = buildSummaries(chars, maps);
                if (!baseline) {
                    setCharacters(current);
                    return;
                }
                const oldChars = await tables.table<CharacterRow>('CharacterTable', baseline);
                if (cancelled) return;
                const old = buildSummaries(oldChars, maps);
                const oldById = new Map(old.map(c => [c.charId, c]));
                const withDiff = current.map(item => {
                    const prev = oldById.get(item.charId);
                    if (!prev) return { ...item, changeType: 'added', changeBaseVersion: baseline.id };
                    const changed = diffSignature({ name: prev.name, rarity: prev.rarity, charTypeId: prev.charTypeId, professionId: prev.professionId }) !==
                        diffSignature({ name: item.name, rarity: item.rarity, charTypeId: item.charTypeId, professionId: item.professionId });
                    return changed ? { ...item, changeType: 'modified', changeBaseVersion: baseline.id } : item;
                });
                setCharacters(withDiff);
            } catch (reason) {
                if (cancelled) return;
                setError(reason instanceof Error ? reason : new Error(String(reason)));
            }
        })();

        return () => {
            cancelled = true;
        };
    }, [tables, maps, baseline]);

    return { characters, error: error ?? mapsError };
}

/** 天赋/潜能条目。 */
export interface TalentEntry {
    name: string;
    description: string;
    valueMap: Record<string, number>;
    requiredItem: { id: string; count: number }[];
}

/** 属性节点。 */
export interface AttributeNode {
    title: string;
    description: string;
    modifiers: string[];
    requiredItem: { id: string; count: number }[];
}

/** 技能组。 */
export interface SkillGroup {
    skillKey: string;
    name: string;
    prefix: string;
    icon: string;
    description: string;
    valueMap: Record<string, number>;
    conditionVariants: { id: string; name: string; icon: string; conditionDesc: string }[];
    skillIds: string[];
    skillGroupId: string;
}

/** 技能等级数据。 */
export interface SkillLevelData {
    skillId: string;
    bundles: {
        level: number;
        description: string;
        blackboard: { key?: string; value?: unknown }[];
        coolDown?: number;
        costValue?: number;
        subDescDataList?: { conditionId?: string; subDesc?: unknown }[];
    }[];
}

/** 升级消耗。 */
export interface SkillCost {
    level: number;
    goldCost: number;
    items: { id: string; count: number }[];
}

/** 后勤技能。 */
export interface SpaceshipSkill {
    icon: string;
    talentName: string;
    roomTypeName: string;
    levels: { postfix: string; skillName: string; skillDesc: string; unlockHint: string }[];
}

export interface CharacterDetailTables {
    character: CharacterRow;
    growth: CharGrowthRow;
    potentialEffects: Table<PotentialEffectRow>;
    charPotential: CharPotentialRow;
    skillPatch: Table<SkillPatchRow>;
    items: Table<ItemRow>;
    profession: ProfessionRow;
    costItems: Table<CostItemRow>;
    spaceshipCharSkill: SpaceshipCharSkillRow;
    spaceshipSkill: Table<SpaceshipSkillRow>;
}

export interface CharacterDetailData {
    detail: CharacterDetailTables;
    talents: TalentEntry[];
    potentials: TalentEntry[];
    attributeNodes: AttributeNode[];
    skills: SkillGroup[];
    skillLevels: Record<string, SkillLevelData>;
    skillCosts: Record<string, SkillCost[]>;
    spaceshipSkills: SpaceshipSkill[];
    potentialPics: string[];
    profileRecord: { title: string; desc: string }[];
    profileVoice: { title: string; desc: string }[];
    mainAttrType: string;
    subAttrType: string;
    charBattleTag: string[];
    cvNames: string[];
    profile: string;
    feature: string;
    portrait: string;
    baseline: CharacterDetailData | null;
    baseVersion: string | null;
}

const PORTRAIT_ROOT = '/public/images/assets/beyond/dynamicassets/gameplay/ui/sprites/characterportrait';

async function loadCharacterDetailTables(
    tables: ReturnType<typeof useTables>,
    charId: string,
    version?: Parameters<ReturnType<typeof useTables>['table']>[1]
): Promise<CharacterDetailTables> {
    const [charTable, growthTable, potentialEffectTable, charPotentialTable, skillPatchTable, itemTable, professionTable, costItemTable, spaceshipCharSkillTable, spaceshipSkillTable] = await Promise.all([
        tables.table<CharacterRow>('CharacterTable', version),
        tables.table<CharGrowthRow>('CharGrowthTable', version),
        tables.table<PotentialEffectRow>('PotentialTalentEffectTable', version),
        tables.table<CharPotentialRow>('CharacterPotentialTable', version),
        tables.table<SkillPatchRow>('SkillPatchTable', version),
        tables.table<ItemRow>('ItemTable', version),
        tables.table<ProfessionRow>('CharProfessionTable', version),
        tables.table<CostItemRow>('CostItemTable', version),
        tables.table<SpaceshipCharSkillRow>('SpaceshipCharSkillTable', version),
        tables.table<SpaceshipSkillRow>('SpaceshipSkillTable', version)
    ]);

    const character = charTable[charId] ?? {};
    const growth = growthTable[charId] ?? {};
    const professionId = String(character.profession ?? '');

    return {
        character,
        growth,
        potentialEffects: potentialEffectTable,
        charPotential: charPotentialTable[charId] ?? {},
        skillPatch: skillPatchTable,
        items: itemTable,
        profession: professionTable[professionId] ?? {},
        costItems: costItemTable,
        spaceshipCharSkill: spaceshipCharSkillTable[charId] ?? {},
        spaceshipSkill: spaceshipSkillTable
    };
}

function normalizeCharacter(detail: CharacterDetailTables, charId: string, maps: GameMaps): Omit<CharacterDetailData, 'detail' | 'baseline' | 'baseVersion'> {
    const { character, growth, potentialEffects, charPotential, skillPatch, items, profession, spaceshipCharSkill, spaceshipSkill } = detail;
    const attrMap = maps.ATTR_MAP ?? {};
    const getAttrName = (type: number) => attrMap[String(type)] ?? `属性${type}`;

    // 头部
    const mainAttrType = character.mainAttrType !== undefined ? getAttrName(Number(character.mainAttrType)) : '';
    const subAttrType = growth.subAttrType !== undefined ? getAttrName(Number(growth.subAttrType)) : '';
    const charBattleTag = growth.charBattleTag ?? [];
    const cvNames: string[] = [];
    if (character.cvName) {
        const { ChiCVName, JapCVName, EngCVName, KorCVName } = character.cvName;
        [ChiCVName, JapCVName, EngCVName, KorCVName].forEach(cv => {
            const name = text(cv);
            if (name) cvNames.push(name);
        });
    }
    const profile = text(items[charId]?.desc);
    const feature = text(profession.desc);
    const portrait = `${PORTRAIT_ROOT}/${charId}.png`;

    // 天赋列表（nodeType === 4）
    const talents: TalentEntry[] = Object.values(growth.talentNodeMap ?? {})
        .filter(node => node.nodeType === 4 && node.passiveSkillNodeInfo?.talentEffectId)
        .sort((a, b) => (Number(a.passiveSkillNodeInfo?.index ?? 0) - Number(b.passiveSkillNodeInfo?.index ?? 0)) || (Number(a.level ?? 0) - Number(b.level ?? 0)))
        .map(node => {
            const effectId = String(node.passiveSkillNodeInfo!.talentEffectId);
            const effect = potentialEffects[effectId] ?? {};
            return {
                name: text(node.passiveSkillNodeInfo?.name) || text(effect.name, effectId),
                description: text(effect.desc),
                valueMap: buildValueMap(effect.dataList, maps),
                requiredItem: (node.requiredItem ?? []).map(item => ({ id: String(item.id ?? ''), count: Number(item.count ?? 0) }))
            };
        });

    // 潜能列表
    const potentials: TalentEntry[] = (charPotential.potentialUnlockBundle ?? []).map(p => {
        const effect = potentialEffects[String(p.potentialEffectId ?? '')] ?? {};
        const skillPatchBundle = skillPatch[String(p.potentialEffectId ?? '')]?.SkillPatchDataBundle?.[0];
        const desc = text(effect.desc) || text(skillPatchBundle?.description);
        const valueMap = buildValueMap(effect.dataList, maps) || buildValueMap(skillPatchBundle?.blackboard, maps);
        return {
            name: text(p.name),
            description: desc,
            valueMap,
            requiredItem: (p.itemIds ?? []).map((id, i) => ({ id: String(id), count: Number(p.itemCnts?.[i] ?? 0) }))
        };
    });

    // 属性节点（nodeType === 3）
    const attributeNodes: AttributeNode[] = Object.values(growth.talentNodeMap ?? {})
        .filter(node => node.nodeType === 3 && node.attributeNodeInfo)
        .sort((a, b) => (Number(a.attributeNodeInfo?.breakStage ?? 0) - Number(b.attributeNodeInfo?.breakStage ?? 0)))
        .map(node => {
            const info = node.attributeNodeInfo!;
            const mods = (info.attributeModifiers ?? []).filter(m => Math.abs(Number(m.attrValue)) > 0.0001);
            return {
                title: text(info.title),
                description: text(info.desc),
                modifiers: mods.map(m => formatModifier(m as AttrModifierLike, maps, getAttrName)),
                requiredItem: (info.requiredItem ?? []).map(item => ({ id: String(item.id ?? ''), count: Number(item.count ?? 0) }))
            };
        })
        .filter(node => node.title || node.modifiers.length > 0);

    // 技能组
    const skillGroups = Object.values(growth.skillGroupMap ?? {})
        .sort((a, b) => (SKILL_GROUP_ORDER[Number(a.skillGroupType ?? 0)] ?? 99) - (SKILL_GROUP_ORDER[Number(b.skillGroupType ?? 0)] ?? 99));

    const skills: SkillGroup[] = [];
    const skillLevels: Record<string, SkillLevelData> = {};
    const skillCosts: Record<string, SkillCost[]> = {};

    for (const group of skillGroups) {
        const skillGroupId = String(group.skillGroupId ?? '');
        const groupType = Number(group.skillGroupType ?? 0);
        const prefix = SKILL_GROUP_PREFIX[groupType] ?? '';
        const skillIds = group.skillIdList ?? [];
        const skillKey = `${skillGroupId}:${skillGroupId}`;
        const firstBundle = skillPatch[skillIds[0] ?? skillGroupId]?.SkillPatchDataBundle?.[0];

        skills.push({
            skillKey,
            name: text(group.name),
            prefix,
            icon: group.icon ? `/public/images/assets/beyond/dynamicassets/gameplay/ui/sprites/skillicon/${group.icon}.png` : '',
            description: text(group.desc),
            valueMap: buildValueMap(firstBundle?.blackboard, maps),
            conditionVariants: [
                group.conditionId1 ? { id: group.conditionId1, name: text(group.conditionName1), icon: group.conditionIcon1 ?? '', conditionDesc: text(group.conditionDesc1) } : null,
                group.conditionId2 ? { id: group.conditionId2, name: text(group.conditionName2), icon: group.conditionIcon2 ?? '', conditionDesc: text(group.conditionDesc2) } : null
            ].filter((v): v is NonNullable<typeof v> => v !== null),
            skillIds,
            skillGroupId
        });

        // 技能等级数据
        for (const skillId of skillIds.length > 0 ? skillIds : [skillGroupId]) {
            const patch = skillPatch[skillId];
            if (patch?.SkillPatchDataBundle?.length) {
                skillLevels[skillId] = {
                    skillId,
                    bundles: patch.SkillPatchDataBundle.map(b => ({
                        level: Number(b.level ?? 0),
                        description: text(b.description),
                        blackboard: b.blackboard ?? [],
                        coolDown: b.coolDown,
                        costValue: b.costValue,
                        subDescDataList: b.subDescDataList
                    }))
                };
            }
        }
    }

    // 技能升级消耗
    (growth.skillLevelUp ?? []).forEach(entry => {
        const gid = String(entry.skillGroupId ?? '');
        if (!skillCosts[gid]) skillCosts[gid] = [];
        skillCosts[gid]!.push({
            level: Number(entry.level ?? 0),
            goldCost: Number(entry.goldCost ?? 0),
            items: (entry.itemBundle ?? []).map(item => ({ id: String(item.id ?? ''), count: Number(item.count ?? 0) }))
        });
    });
    Object.values(skillCosts).forEach(costs => costs.sort((a, b) => a.level - b.level));

    // 后勤技能
    const roomTypeMap = maps.room_type_map ?? {};
    const spaceshipSkills: SpaceshipSkill[] = (spaceshipCharSkill.skillList ?? []).map(skill => {
        const skillData = spaceshipSkill[String(skill.skillId ?? '')] ?? {};
        return {
            icon: skill.icon ? `/public/images/assets/beyond/dynamicassets/gameplay/ui/sprites/spaceshipskillicon/${skill.icon}.png` : '',
            talentName: text(skill.talentName),
            roomTypeName: roomTypeMap[String(skill.roomType ?? '')] ?? '',
            levels: (skillData.levels ?? []).map(level => ({
                postfix: text(level.postfix),
                skillName: text(level.skillName),
                skillDesc: text(level.skillDesc),
                unlockHint: text(level.unlockHint)
            }))
        };
    });

    // 潜能立绘
    const potentialPics = (charPotential.potentialUnlockBundle ?? [])
        .flatMap(p => p.unlockCharPictureItemList ?? [])
        .map(img => `/public/images/assets/beyond/dynamicassets/gameplay/ui/sprites/imageposter/largesize/${String(img).replace(/^item_/, '')}.png`);

    // 档案/语音
    const profileRecord = (character.profileRecord ?? []).map(record => ({
        title: text(record.recordTitle),
        desc: text(record.recordDesc)
    })).filter(r => r.title || r.desc);

    const profileVoice = (character.profileVoice ?? []).map(voice => ({
        title: text(voice.voiceTitle),
        desc: text(voice.voiceDesc)
    })).filter(v => v.title || v.desc);

    return {
        talents, potentials, attributeNodes, skills, skillLevels, skillCosts,
        spaceshipSkills, potentialPics, profileRecord, profileVoice,
        mainAttrType, subAttrType, charBattleTag, cvNames, profile, feature, portrait
    };
}

export function useCharacterDetail(charId: string | null) {
    const tables = useTables();
    const { maps } = useGameMaps();
    const baseline = useVersionComparison();
    const [data, setData] = useState<CharacterDetailData | null>(null);
    const [error, setError] = useState<Error | null>(null);

    useEffect(() => {
        if (!charId || !maps) {
            setData(null);
            return;
        }
        let cancelled = false;
        setData(null);
        setError(null);

        void (async () => {
            try {
                const detail = await loadCharacterDetailTables(tables, charId);
                if (cancelled) return;
                const normalized = normalizeCharacter(detail, charId, maps);
                if (!baseline) {
                    setData({ detail, ...normalized, baseline: null, baseVersion: null });
                    return;
                }
                const baselineDetail = await loadCharacterDetailTables(tables, charId, baseline);
                if (cancelled) return;
                const baselineNormalized = normalizeCharacter(baselineDetail, charId, maps);
                const currentSig = diffSignature([normalized.talents, normalized.potentials, normalized.skills, normalized.attributeNodes]);
                const baselineSig = diffSignature([baselineNormalized.talents, baselineNormalized.potentials, baselineNormalized.skills, baselineNormalized.attributeNodes]);
                setData({
                    detail,
                    ...normalized,
                    baseline: currentSig === baselineSig ? null : { detail: baselineDetail, ...baselineNormalized, baseline: null, baseVersion: null },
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
    }, [tables, maps, charId, baseline]);

    return { data, error };
}
