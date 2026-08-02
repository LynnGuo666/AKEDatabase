import type { DataClient } from '../../data/DataClient';

/**
 * LevelScript 脚本 buff 加载器（对应旧版 ake-combat-data.js）。
 *
 * 脚本 buff 是条件性的（不同于 bornBuffs），通过 LevelScript 的 actionMap
 * 在运行时条件性应用。dungeon/season_tower/v3_cc 的敌人属性计算依赖脚本 buff。
 *
 * 迁移自旧版 plugin/js/ake-combat-data.js。
 */

export interface ScriptBuffApplication {
    buffId: string;
    blackboard: unknown[];
    conditional: true;
    scriptId?: string;
    actionId?: string | number;
    spawnerId: string;
    configId: string;
    confidence: 'exact' | 'script';
}

export interface ScriptEnemyEntry {
    enemyId: string;
    level: number;
    buffs: { buffId: string; blackboard: unknown[] }[];
    scriptId?: string;
    slotId: string;
}

interface ScriptNode {
    _ID?: number;
    $type?: string;
    _buffId?: { constValue?: unknown };
    _blackboardKVPairList?: { constValue?: unknown };
    _target?: { $type?: string };
    _targets?: { $type?: string };
    _targetEntity?: { $type?: string };
    [key: string]: unknown;
}

interface LevelScript {
    scriptId?: string;
    modules?: Record<string, { spawnerId?: string }>;
    enemies?: Record<string, {
        entityDataIdKey?: string;
        level?: number;
        buffs?: { buffId: string; blackboard: unknown[] }[];
    }>;
    actionMap?: {
        dataMap?: {
            headerList?: ScriptNode[];
            actionList?: ScriptNode[];
            getterList?: ScriptNode[];
        };
    };
}

interface LevelScriptManifest {
    scripts?: { id: string; hidden?: boolean }[];
}

/** 生成 configId（场景 + spawner 的唯一标识）。 */
function configId(sceneId: string, spawnerId: string): string {
    return `sc_${sceneId}_${spawnerId}`;
}

/** 取 action 节点列表（合并 headerList + actionList + getterList）。 */
function actionNodes(script: LevelScript): ScriptNode[] {
    const data = script.actionMap?.dataMap ?? {};
    return [...(data.headerList ?? []), ...(data.actionList ?? []), ...(data.getterList ?? [])];
}

/** 取参数的常量值。 */
function constValue(parameter: { constValue?: unknown } | undefined): unknown {
    if (!parameter) return undefined;
    return parameter.constValue;
}

/** 判断 action 的目标是否是玩家。 */
function isPlayerTarget(action: ScriptNode): boolean {
    const targetTypes = [action._target, action._targets, action._targetEntity]
        .map(t => t?.$type)
        .filter(Boolean);
    return targetTypes.some(type => /GetSquadMembers|GetMainCharacter|GetAllCharacter/.test(String(type)));
}

/** 递归遍历 action 节点查找 spawner ID。 */
function nodeSpawnerIds(node: ScriptNode, visited = new Set<number>()): string[] {
    const ids: string[] = [];
    const visit = (n: ScriptNode | undefined) => {
        if (!n || typeof n !== 'object') return;
        const id = (n as { _ID?: number })._ID;
        if (id !== undefined && visited.has(id)) return;
        if (id !== undefined) visited.add(id);

        if (n.$type === 'SpawnerGetSpawnedEntityList') {
            const spawnerPtr = (n as { _spawnerPtr?: { constValue?: unknown } })._spawnerPtr;
            const val = constValue(spawnerPtr);
            if (val !== undefined && val !== null) ids.push(String(val));
        }
        if (n.$type === 'OnSpawnerEntitySpawn') {
            const filter = (n as { _spawnerFilter?: { constValue?: unknown } })._spawnerFilter;
            const val = constValue(filter);
            if (val !== undefined && val !== null) ids.push(String(val));
        }

        // 递归子节点
        for (const value of Object.values(n)) {
            if (value && typeof value === 'object') {
                const child = value as ScriptNode;
                if (child.$type !== undefined || child._ID !== undefined) {
                    visit(child);
                } else if (Array.isArray(value)) {
                    value.forEach(item => visit(item as ScriptNode));
                }
            }
        }
    };
    visit(node);
    return ids;
}

/** 从 action 的目标参数中提取 spawner ID。 */
function targetSpawnerIds(action: ScriptNode): string[] {
    return nodeSpawnerIds(action);
}

/**
 * 从单个 LevelScript 提取脚本 buff 应用。
 *
 * 匹配 actionMap 中 $type 含 AddBuffsToTargets 的节点，
 * 排除 AddGlobalBuff，排除目标是玩家的。
 */
export function extractScriptBuffs(sceneId: string, script: LevelScript): ScriptBuffApplication[] {
    const nodes = actionNodes(script);
    void nodes;
    const moduleSpawnerIds = [...new Set(
        Object.values(script.modules ?? {})
            .map(mod => mod.spawnerId)
            .filter(Boolean)
            .map(String)
    )];

    const applications: ScriptBuffApplication[] = [];
    const seen = new Set<string>();

    for (const action of script.actionMap?.dataMap?.actionList ?? []) {
        if (!/AddBuffs?ToTargets?/.test(action.$type ?? '')) continue;
        if (action.$type?.includes('AddGlobalBuff')) continue;

        const buffId = constValue(action._buffId);
        if (!buffId || buffId === 0) continue;
        if (isPlayerTarget(action)) continue;

        const blackboard = constValue(action._blackboardKVPairList) ?? [];
        let spawnerIds = targetSpawnerIds(action);
        let confidence: 'exact' | 'script' = 'exact';

        if (spawnerIds.length === 0 && moduleSpawnerIds.length === 1) {
            spawnerIds = moduleSpawnerIds;
            confidence = 'script';
        }

        for (const spawnerId of spawnerIds) {
            const key = `${spawnerId}:${buffId}:${JSON.stringify(blackboard)}`;
            if (seen.has(key)) continue;
            seen.add(key);
            applications.push({
                buffId: String(buffId),
                blackboard: blackboard as unknown[],
                conditional: true,
                scriptId: script.scriptId,
                actionId: action._ID,
                spawnerId,
                configId: configId(sceneId, spawnerId),
                confidence
            });
        }
    }

    return applications;
}

/** 从单个 LevelScript 提取敌人静态信息。 */
export function extractScriptEnemies(script: LevelScript): ScriptEnemyEntry[] {
    return Object.entries(script.enemies ?? {})
        .map(([slotId, enemy]) => ({
            enemyId: String(enemy.entityDataIdKey ?? ''),
            level: Number(enemy.level ?? 0),
            buffs: enemy.buffs ?? [],
            scriptId: script.scriptId,
            slotId
        }))
        .filter(enemy => enemy.enemyId);
}

/** 按 enemyId + level 查找脚本敌人的静态 buff。 */
export function staticEnemyBuffs(
    enemies: ScriptEnemyEntry[],
    enemyId: string,
    level?: number
): { buffId: string; blackboard: unknown[] }[] {
    const matches = enemies.filter(e => e.enemyId === enemyId);
    if (matches.length === 0) return [];
    if (level !== undefined) {
        const exact = matches.find(e => e.level === level);
        if (exact) return exact.buffs;
    }
    if (matches.length === 1) return matches[0]!.buffs;
    return matches[0]!.buffs;
}

/** 缓存：sceneId → { applications, enemies }。 */
const sceneScriptCache = new Map<string, Promise<{ applications: ScriptBuffApplication[]; enemies: ScriptEnemyEntry[] }>>();

/**
 * 加载场景的 LevelScript 数据，提取脚本 buff 和敌人信息。
 *
 * 从 `/public/Json/LevelScriptData/${sceneId}/manifest.json` 获取脚本列表，
 * 过滤 hidden 条目后并行加载各脚本 JSON。
 */
export function loadSceneScriptBuffs(
    client: DataClient,
    sceneId: string
): Promise<{ applications: ScriptBuffApplication[]; enemies: ScriptEnemyEntry[] }> {
    const cached = sceneScriptCache.get(sceneId);
    if (cached) return cached;

    const promise = (async () => {
        const manifest = await client.json<LevelScriptManifest>(
            `/public/Json/LevelScriptData/${sceneId}/manifest.json`
        ).catch(() => null);

        const scripts = (manifest?.scripts ?? []).filter(s => !s.hidden);
        const loaded = await Promise.all(
            scripts.map(s =>
                client.json<LevelScript>(`/public/Json/LevelScriptData/${sceneId}/${s.id}.json`).catch(() => null)
            )
        );

        const applications: ScriptBuffApplication[] = [];
        const enemies: ScriptEnemyEntry[] = [];

        for (const script of loaded) {
            if (!script) continue;
            if (!script.scriptId) script.scriptId = scripts[0]?.id;
            applications.push(...extractScriptBuffs(sceneId, script));
            enemies.push(...extractScriptEnemies(script));
        }

        return { applications, enemies };
    })();

    sceneScriptCache.set(sceneId, promise);
    return promise;
}

/** 加载场景的脚本敌人信息（复用 loadSceneScriptBuffs 的缓存）。 */
export async function loadSceneScriptEnemies(
    client: DataClient,
    sceneId: string
): Promise<ScriptEnemyEntry[]> {
    const { enemies } = await loadSceneScriptBuffs(client, sceneId);
    return enemies;
}

/**
 * 按 configId 分组脚本 buff（用于运行时叠加到敌人属性）。
 */
export function indexScriptBuffsByConfig(
    applications: ScriptBuffApplication[]
): Record<string, ScriptBuffApplication[]> {
    const result: Record<string, ScriptBuffApplication[]> = {};
    for (const app of applications) {
        (result[app.configId] ??= []).push(app);
    }
    return result;
}
