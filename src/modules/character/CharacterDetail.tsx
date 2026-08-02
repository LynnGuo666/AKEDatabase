import { useEffect, useMemo, useState } from 'react';
import { Card, Chip, Separator, Skeleton } from '@heroui/react';
import { useDataClient, useTables } from '../../data/context';
import { useGameMaps, type GameMaps } from '../../data/useGameMaps';
import type { TableRow } from '../../data/TableStore';
import { useI18n } from '../../i18n/context';
import { parseLevelList, useSettings } from '../../settings/context';
import { RarityLabel } from '../../ui/RarityLabel';
import type { CharacterSummary } from './useCharacterData';

/** `attrType: 0` 是等级本身，不作为属性列。 */
const LEVEL_ATTR_TYPE = 0;

/**
 * 属性成长表展示的属性及顺序。
 *
 * 角色数据里有近 30 项属性，大部分是恒定系数；这里沿用旧站点选定的 9 项
 * 核心属性与固定顺序，保证与既有页面一致。`precise` 标记倍率类属性 ——
 * 它们的值在 1 附近，需要更高精度才看得出差异。
 */
const GROWTH_ATTRS: { attrType: number; precise?: boolean }[] = [
    { attrType: 39 }, // 力量
    { attrType: 40 }, // 敏捷
    { attrType: 41 }, // 智识
    { attrType: 42 }, // 意志
    { attrType: 1 }, // 最大生命值
    { attrType: 2 }, // 攻击力
    { attrType: 3 }, // 防御力
    { attrType: 49, precise: true }, // 法术异常和爆发伤害系数
    { attrType: 25, precise: true } // 物理异常伤害系数
];

const HP_ATTR_TYPE = 1;

/**
 * 生命值按公式重算。
 *
 * 表里的 hp 是取整后的值，站点口径是「比游戏内精确一位」，
 * 因此用线性公式还原：1 级 500，98 级区间内均匀增长到 6000。
 */
function computeHp(level: number): number {
    return Math.round((500 + (5500 / 98) * (level - 1)) * 100) / 100;
}

/**
 * CharacterTable.attributes：按等级递增的属性快照数组。
 * 同一等级可能有多条（对应不同突破阶段），取 breakStage 最高的那条。
 */
interface AttributeEntry {
    Attribute?: { attrs?: { attrType: number; attrValue: number }[] };
    breakStage?: number;
}

interface CharacterRow extends TableRow {
    attributes?: AttributeEntry[];
    department?: string;
}

function useCharacterDetail(charId: string | null) {
    const tables = useTables();
    const [row, setRow] = useState<CharacterRow | null>(null);
    const [error, setError] = useState<Error | null>(null);

    useEffect(() => {
        if (!charId) {
            setRow(null);
            return;
        }
        let cancelled = false;
        setRow(null);
        setError(null);

        void (async () => {
            try {
                const chars = await tables.table<CharacterRow>('CharacterTable');
                if (cancelled) return;
                setRow(chars[charId] ?? {});
            } catch (reason) {
                if (cancelled) return;
                setError(reason instanceof Error ? reason : new Error(String(reason)));
            }
        })();

        return () => {
            cancelled = true;
        };
    }, [tables, charId]);

    return { row, error };
}

export function CharacterDetail({ character }: { character: CharacterSummary | null }) {
    const { t } = useI18n();
    const client = useDataClient();
    const { settings } = useSettings();
    const { maps } = useGameMaps();
    const { row, error } = useCharacterDetail(character?.charId ?? null);

    if (!character) {
        return (
            <p className="py-16 text-center text-muted">
                {t('modules.character.select', undefined, '请选择角色')}
            </p>
        );
    }

    if (error) return <p className="py-16 text-center text-danger">{error.message}</p>;

    return (
        <div className="space-y-6">
            <header className="flex items-center gap-4">
                <img
                    alt=""
                    className="size-20 rounded-large bg-surface-secondary object-cover"
                    src={client.dataSource.resolveImageUrl(character.icon)}
                />
                <div className="min-w-0">
                    <h2 className="truncate text-2xl font-semibold">{character.name}</h2>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                        <Chip size="sm">
                            <RarityLabel rarity={character.rarity} />
                        </Chip>
                        {[character.charType, character.profession, character.weaponType, row?.department]
                            .filter(Boolean)
                            .map(label => (
                                <Chip key={label} size="sm" variant="secondary">
                                    {label}
                                </Chip>
                            ))}
                    </div>
                </div>
            </header>

            <Separator />

            {row === null ? (
                <div className="space-y-3">
                    <Skeleton className="h-6 w-40" />
                    <Skeleton className="h-40 w-full" />
                </div>
            ) : (
                <AttributeTable
                    attributes={row.attributes}
                    levelInput={settings.levelSettings.enabled ? settings.levelSettings.characterLevels : ''}
                    maps={maps}
                />
            )}
        </div>
    );
}

function AttributeTable({
    attributes,
    levelInput,
    maps
}: {
    attributes: AttributeEntry[] | undefined;
    levelInput: string;
    maps: GameMaps | null;
}) {
    const { t } = useI18n();

    /**
     * 把 attributes 数组整理成「等级 → 属性值」。
     * 同一等级出现多次时以突破阶段更高的为准（与旧实现一致）。
     */
    const byLevel = useMemo(() => {
        const result = new Map<number, { breakStage: number; values: Map<number, number> }>();
        for (const entry of attributes ?? []) {
            const attrs = entry.Attribute?.attrs ?? [];
            const level = attrs.find(attr => attr.attrType === LEVEL_ATTR_TYPE)?.attrValue;
            if (level === undefined) continue;
            const breakStage = entry.breakStage ?? 0;
            const existing = result.get(level);
            if (existing && breakStage < existing.breakStage) continue;
            result.set(level, {
                breakStage,
                values: new Map(attrs.map(attr => [attr.attrType, attr.attrValue]))
            });
        }
        return result;
    }, [attributes]);

    if (byLevel.size === 0 || !levelInput) return null;

    const maxLevel = Math.max(...byLevel.keys());
    const levels = parseLevelList(levelInput, maxLevel).filter(level => byLevel.has(level));
    if (levels.length === 0) return null;

    const attrName = (attrType: number) =>
        maps?.ATTR_MAP?.[String(attrType)] ??
        t('modules.character.attributeFallback', { name: attrType }, `属性${attrType}`);

    /** 倍率类保留两位，其余保留一位（站点口径：比游戏内精确一位）。 */
    const format = (value: number | undefined, precise?: boolean) => {
        if (value === undefined) return '-';
        if (Number.isInteger(value)) return String(value);
        return value.toFixed(precise ? 2 : 1);
    };

    return (
        <Card className="min-w-0">
            <Card.Header>
                <Card.Title>{t('modules.character.attributes', undefined, '属性成长')}</Card.Title>
            </Card.Header>
            <Card.Content className="min-w-0">
                {/* 属性列较多，用独立滚动容器承载，避免撑破卡片或被裁切 */}
                <div className="-mx-1 overflow-x-auto px-1">
                    <table className="w-max min-w-full text-sm">
                        <thead>
                            <tr className="border-b border-border text-left text-muted">
                                <th className="py-2 pr-4 font-medium whitespace-nowrap">
                                    {t('common.level', undefined, '等级')}
                                </th>
                                {GROWTH_ATTRS.map(attr => (
                                    <th
                                        key={attr.attrType}
                                        className="py-2 pr-4 font-medium whitespace-nowrap"
                                    >
                                        {attrName(attr.attrType)}
                                    </th>
                                ))}
                            </tr>
                        </thead>
                        <tbody>
                            {levels.map(level => {
                                const values = byLevel.get(level)!.values;
                                return (
                                    <tr key={level} className="border-b border-separator last:border-0">
                                        <td className="py-2 pr-4 tabular-nums">{level}</td>
                                        {GROWTH_ATTRS.map(attr => (
                                            <td
                                                key={attr.attrType}
                                                className="py-2 pr-4 tabular-nums whitespace-nowrap"
                                            >
                                                {format(
                                                    attr.attrType === HP_ATTR_TYPE
                                                        ? computeHp(level)
                                                        : values.get(attr.attrType),
                                                    attr.precise
                                                )}
                                            </td>
                                        ))}
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            </Card.Content>
        </Card>
    );
}
