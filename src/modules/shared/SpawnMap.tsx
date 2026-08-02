import { useMemo, useState } from 'react';
import { useI18n } from '../../i18n/context';
import { GROUP_MODE_LABELS, collectSpawnPositions, computeMapBounds, coordToPercent, type ParsedWave, type SpawnEntry } from './spawnerConfig';

/**
 * 生成位置地图（dungeon/season_tower/v3_cc 共用）。
 *
 * 无底图，纯 CSS 相对定位容器 + 图标点。坐标→百分比，波次切换(useState)、
 * 组高亮(onMouseEnter 同 groupKey)、依赖组高亮(groupModeTargetKey)、堆叠偏移。
 *
 * 迁移自旧版 renderSpawnMap。
 */

export function SpawnMap({ waves }: { waves: ParsedWave[] }) {
    const { t } = useI18n();
    const [activeWave, setActiveWave] = useState(0);
    const [hoverGroup, setHoverGroup] = useState<string | null>(null);

    const wave = waves[activeWave];

    const bounds = useMemo(() => {
        const positions = wave ? collectSpawnPositions([wave]) : [];
        return positions.length > 0 ? computeMapBounds(positions) : null;
    }, [wave]);

    if (!wave || !bounds) {
        return (
            <p className="py-8 text-center text-sm text-muted">
                {t('modules.shared.noSpawnData', undefined, '无生成位置数据')}
            </p>
        );
    }

    const stackOffsetPct = (0.3 * 100 / (2 * bounds.halfX)).toFixed(2);

    // 按 position 分组，检测堆叠
    const positionMap = new Map<string, SpawnEntry[]>();
    for (const group of wave.groups) {
        for (const spawn of group.spawns) {
            const key = `${spawn.position.x},${spawn.position.z}`;
            const bucket = positionMap.get(key);
            if (bucket) bucket.push(spawn);
            else positionMap.set(key, [spawn]);
        }
    }

    return (
        <div className="space-y-2">
            {waves.length > 1 ? (
                <div className="flex flex-wrap gap-1">
                    {waves.map((w, index) => (
                        <button
                            key={w.waveId}
                            type="button"
                            onClick={() => setActiveWave(index)}
                            className={`rounded-medium px-2.5 py-1 text-xs transition-colors ${
                                index === activeWave
                                    ? 'bg-accent text-accent-foreground'
                                    : 'bg-surface-secondary hover:bg-surface-hover'
                            }`}
                        >
                            {t('modules.shared.wave', { n: index + 1 }, `第 ${index + 1} 波`)}
                            {w.repeatable ? ' ↻' : ''}
                        </button>
                    ))}
                </div>
            ) : null}

            <div className="flex flex-wrap gap-1.5 text-xs text-muted">
                <span>{t('modules.shared.waveMode', undefined, '波次模式')}：{GROUP_MODE_LABELS[wave.waveMode] ?? wave.waveMode}</span>
                {wave.maxAlive > 0 ? (
                    <span>· {t('modules.shared.maxAlive', { count: wave.maxAlive }, `同时上限 ${wave.maxAlive}`)}</span>
                ) : null}
            </div>

            <div className="relative aspect-video w-full overflow-hidden rounded-medium border border-border bg-surface-secondary">
                {Array.from(positionMap.entries()).flatMap(([positionKey, spawns]) => {
                    const [x, z] = positionKey.split(',').map(Number);
                    const pct = coordToPercent(x, z, bounds.halfX, bounds.halfZ);
                    return spawns.map((spawn, stackIdx) => {
                        const group = wave.groups.find(g => g.spawns.includes(spawn));
                        const groupKey = group?.groupKey ?? '';
                        const isHighlighted = hoverGroup === groupKey;
                        const isDependent = group?.groupModeTargetKey && hoverGroup === group.groupModeTargetKey;
                        const marginLeft = stackIdx > 0 ? `${stackIdx * Number(stackOffsetPct)}%` : undefined;
                        const marginTop = stackIdx > 0 ? `-${stackIdx * Number(stackOffsetPct)}%` : undefined;
                        return (
                            <button
                                key={`${positionKey}-${stackIdx}`}
                                type="button"
                                title={`${spawn.name ?? spawn.templateId} ×${spawn.count} (Lv.${spawn.level})`}
                                onMouseEnter={() => setHoverGroup(groupKey)}
                                onMouseLeave={() => setHoverGroup(null)}
                                className="absolute flex size-7 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 text-[10px] font-bold transition-all"
                                style={{
                                    left: `${pct.left}%`,
                                    top: `${pct.top}%`,
                                    marginLeft,
                                    marginTop,
                                    zIndex: isHighlighted ? 20 : 10 - stackIdx,
                                    borderColor: isHighlighted ? 'var(--color-accent)' : isDependent ? 'var(--color-warning)' : 'var(--color-border)',
                                    backgroundColor: isHighlighted ? 'var(--color-accent)' : 'var(--color-surface)',
                                    color: isHighlighted ? 'var(--color-accent-foreground)' : 'var(--color-foreground)',
                                    opacity: hoverGroup && !isHighlighted && !isDependent ? 0.4 : 1
                                }}
                            >
                                {spawn.count > 1 ? spawn.count : '•'}
                            </button>
                        );
                    });
                })}
            </div>

            {/* 组模式说明 */}
            <div className="space-y-0.5 text-xs text-muted">
                {wave.groups.map(group => (
                    <div
                        key={group.groupKey}
                        onMouseEnter={() => setHoverGroup(group.groupKey)}
                        onMouseLeave={() => setHoverGroup(null)}
                        className={`cursor-default rounded px-1 py-0.5 transition-colors ${
                            hoverGroup === group.groupKey ? 'bg-surface-active' : ''
                        }`}
                    >
                        <span className="font-medium">{GROUP_MODE_LABELS[group.groupMode] ?? group.groupMode}</span>
                        {group.spawns.length > 0 ? (
                            <span> · {group.spawns.map(s => s.name ?? s.templateId).join(', ')}</span>
                        ) : null}
                        {group.groupModeTargetKey ? (
                            <span className="text-muted"> → {group.groupModeTargetKey}</span>
                        ) : null}
                    </div>
                ))}
            </div>
        </div>
    );
}
