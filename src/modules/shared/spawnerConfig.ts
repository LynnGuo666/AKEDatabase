import type { Table, TableRow } from '../../data/TableStore';

/**
 * 波次/生成器解析（dungeon/season_tower/v3_cc 共用）。
 *
 * 统一三处旧版解析逻辑：waveMap → waves、groupMap → groups、
 * actionMap → spawns。含 findTemplateId 前缀匹配。
 *
 * 迁移自旧版 v2-dungeon.js / v2-cc.js / season-tower.js 的 parseDungeonWaves / parseWaves。
 */

export type GroupMode = 'Parallel' | 'Sequence' | 'PartKilled' | 'AllKilled' | 'Deadline' | string;

export interface SpawnEntry {
    /** 敌人实例 id（enemyLibrary 的 key）。 */
    instanceId: string;
    /** 敌人模板 id（EnemyTemplateDisplayInfoTable 的 key）。 */
    templateId: string;
    /** 属性模板 id。 */
    attrTemplateId?: string;
    name?: string;
    count: number;
    level: number;
    bornBuffList: string[];
    timestamp: number;
    spawnInterval: number;
    position: { x: number; y: number; z: number };
    faceMainCharacter: boolean;
    randomizeRadius: number;
    routeId: string | null;
    preWarnTime: number;
}

export interface ParsedGroup {
    groupKey: string;
    groupId?: string;
    groupMode: GroupMode;
    groupModeTargetKey: string;
    groupModeKillCount: number;
    maxCount: number;
    timestamp: number;
    spawns: SpawnEntry[];
}

export interface ParsedWave {
    waveId: string;
    waveMode: string;
    repeatable: boolean;
    maxAlive: number;
    hasPause: boolean;
    groups: ParsedGroup[];
}

interface EnemyLibEntry {
    enemyId?: string;
    templateId?: string;
    attrTemplateId?: string;
    enemyLevel?: number;
    bornBuffList?: string[];
    preWarnTime?: number;
}

interface SpawnerConfig {
    waveMap?: Record<string, {
        waveMode?: string;
        repeatable?: boolean;
        groupMap?: Record<string, {
            groupKey?: string;
            groupId?: string;
            groupMode?: string;
            groupModeTargetKey?: string;
            groupModeKillCount?: number;
            limitGroupMaxCount?: boolean;
            groupMaxCount?: number;
            timestamp?: number;
            actionMap?: Record<string, {
                $type?: string;
                enemyLibraryKey?: string;
                spawnCount?: number;
                position?: { x?: number; y?: number; z?: number };
                timestamp?: number;
                spawnInterval?: number;
                faceMainCharacter?: boolean;
                randomizeRadius?: number;
                routeId?: string;
            }>;
        }>;
    }>;
    enemyLibrary?: Record<string, EnemyLibEntry>;
}

interface DisplayInfoRow extends TableRow {
    name?: unknown;
}

/** 前缀匹配查找模板 id（迁移自旧版 findTemplateId）。 */
export function findTemplateId(instanceId: string, table: Record<string, unknown>): string {
    if (table[instanceId]) return instanceId;
    let best = '';
    Object.keys(table).forEach(key => {
        if (instanceId.startsWith(key) && key.length > best.length) best = key;
    });
    return best || instanceId;
}

/**
 * 解析生成器配置为波次结构。
 *
 * @param spawnerConfig 原始生成器配置（从远程 JSON 加载）
 * @param enemyTable EnemyTable（用于 findTemplateId 前缀匹配）
 * @param displayTable EnemyTemplateDisplayInfoTable（用于名称）
 * @param dungeonLv 可选的副本等级过滤（v2-dungeon 用）
 */
export function parseSpawnerWaves(
    spawnerConfig: SpawnerConfig | null,
    enemyTable?: Table<TableRow>,
    displayTable?: Table<DisplayInfoRow>,
    dungeonLv?: number
): ParsedWave[] {
    if (!spawnerConfig?.waveMap) return [];
    const waves: ParsedWave[] = [];

    for (const [waveId, wave] of Object.entries(spawnerConfig.waveMap)) {
        const groups: ParsedGroup[] = [];
        let maxAlive = 0;
        let hasPause = false;

        for (const [groupKey, group] of Object.entries(wave.groupMap ?? {})) {
            const spawns: SpawnEntry[] = [];
            const actionMap = group.actionMap ?? {};

            for (const action of Object.values(actionMap)) {
                if (action.$type?.includes('Pause')) {
                    hasPause = true;
                }
                const libKey = action.enemyLibraryKey ?? '';
                const lib = spawnerConfig.enemyLibrary?.[libKey];
                if (!lib) continue;

                const enemyId = String(lib.enemyId ?? lib.templateId ?? libKey);
                const templateId = enemyTable
                    ? findTemplateId(enemyId, enemyTable)
                    : String(lib.templateId ?? enemyId);

                const level = Number(lib.enemyLevel ?? 0);
                if (level === 0 && dungeonLv !== undefined) continue;
                if (dungeonLv !== undefined && dungeonLv > 0 && level !== dungeonLv) continue;

                spawns.push({
                    instanceId: enemyId,
                    templateId,
                    attrTemplateId: lib.attrTemplateId ? String(lib.attrTemplateId) : undefined,
                    name: displayTable?.[templateId]?.name ? String(displayTable[templateId].name) : undefined,
                    count: Number(action.spawnCount ?? 1),
                    level,
                    bornBuffList: lib.bornBuffList ?? [],
                    timestamp: Number(action.timestamp ?? 0),
                    spawnInterval: Number(action.spawnInterval ?? 0),
                    position: {
                        x: Number(action.position?.x ?? 0),
                        y: Number(action.position?.y ?? 0),
                        z: Number(action.position?.z ?? 0)
                    },
                    faceMainCharacter: action.faceMainCharacter ?? true,
                    randomizeRadius: Number(action.randomizeRadius ?? 0),
                    routeId: action.routeId ?? null,
                    preWarnTime: Number(lib.preWarnTime ?? 0)
                });
            }

            const groupMaxCount = Number(group.groupMaxCount ?? 0);
            if (group.limitGroupMaxCount && groupMaxCount > 0) {
                maxAlive += groupMaxCount;
            }

            groups.push({
                groupKey: group.groupKey ?? groupKey,
                groupId: group.groupId,
                groupMode: (group.groupMode ?? 'Sequence') as GroupMode,
                groupModeTargetKey: group.groupModeTargetKey ?? '',
                groupModeKillCount: Number(group.groupModeKillCount ?? 0),
                maxCount: group.limitGroupMaxCount && groupMaxCount > 0 ? groupMaxCount : 0,
                timestamp: Number(group.timestamp ?? 0),
                spawns
            });
        }

        waves.push({
            waveId,
            waveMode: wave.waveMode ?? 'Parallel',
            repeatable: Boolean(wave.repeatable),
            maxAlive,
            hasPause,
            groups
        });
    }

    return waves;
}

/** groupMode → 显示标签。 */
export const GROUP_MODE_LABELS: Record<string, string> = {
    Parallel: '同时生成',
    Sequence: '顺序生成',
    PartKilled: '击杀指定数量后生成',
    AllKilled: '目标组全灭后生成',
    Deadline: '定时生成'
};

/** 收集所有波次中的所有 spawn 位置坐标。 */
export function collectSpawnPositions(waves: readonly ParsedWave[]): { x: number; z: number }[] {
    const positions: { x: number; z: number }[] = [];
    for (const wave of waves) {
        for (const group of wave.groups) {
            for (const spawn of group.spawns) {
                positions.push({ x: spawn.position.x, z: spawn.position.z });
            }
        }
    }
    return positions;
}

/** 计算坐标→百分比的映射参数（以原点为中心的对称范围）。 */
export function computeMapBounds(positions: readonly { x: number; z: number }[], pad = 2) {
    const halfX = Math.max(
        ...positions.map(p => Math.abs(p.x)),
        1
    ) + pad;
    const halfZ = Math.max(
        ...positions.map(p => Math.abs(p.z)),
        1
    ) + pad;
    return { halfX, halfZ };
}

/** 坐标 → 百分比（top 反转 Z 轴）。 */
export function coordToPercent(x: number, z: number, halfX: number, halfZ: number) {
    return {
        left: ((x + halfX) / (halfX * 2) * 100).toFixed(1),
        top: ((halfZ - z) / (halfZ * 2) * 100).toFixed(1)
    };
}
