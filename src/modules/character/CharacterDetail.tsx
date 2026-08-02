import { useEffect, useState } from 'react';
import { Card, Chip, Separator, Skeleton } from '@heroui/react';
import { useDataClient, useTables } from '../../data/context';
import { useGameMaps, type GameMaps } from '../../data/useGameMaps';
import type { TableRow } from '../../data/TableStore';
import { useI18n } from '../../i18n/context';
import { parseLevelList, useSettings } from '../../settings/context';
import type { CharacterSummary } from './useCharacterData';
import { RarityLabel } from '../../ui/RarityLabel';

/** `attrType: 0` 固定表示等级，不作为属性列展示。 */
const LEVEL_ATTR_TYPE = 0;

/**
 * CharacterTable.attributes：按等级递增的属性快照数组。
 * 每项是一个等级的全部属性，`breakStage` 表示所处的突破阶段。
 */
interface AttributeEntry {
    Attribute?: { attrs?: { attrType: number; attrValue: number }[] };
    breakStage?: number;
}

interface CharacterRow extends TableRow {
    attributes?: AttributeEntry[];
    department?: string;
    charBattleTagIds?: string[];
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

    if (error) {
        return <p className="py-16 text-center text-danger">{error.message}</p>;
    }

    const levels = settings.levelSettings.enabled
        ? parseLevelList(settings.levelSettings.characterLevels, row?.attributes?.length ?? 90)
        : [];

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
                        <Chip size="sm"><RarityLabel rarity={character.rarity} /></Chip>
                        {character.charType ? (
                            <Chip size="sm" variant="secondary">
                                {character.charType}
                            </Chip>
                        ) : null}
                        {character.profession ? (
                            <Chip size="sm" variant="secondary">
                                {character.profession}
                            </Chip>
                        ) : null}
                        {character.weaponType ? (
                            <Chip size="sm" variant="secondary">
                                {character.weaponType}
                            </Chip>
                        ) : null}
                        {row?.department ? (
                            <Chip size="sm" variant="secondary">
                                {row.department}
                            </Chip>
                        ) : null}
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
                <AttributeTable attributes={row.attributes} levels={levels} maps={maps} />
            )}
        </div>
    );
}

/**
 * 属性成长表。
 *
 * 只展示设置里指定的等级点，且只保留在这些等级间出现过变化的属性列 ——
 * 角色有近 30 项属性，其中大部分是恒定系数，全列出来反而看不到重点。
 */
function AttributeTable({
    attributes,
    levels,
    maps
}: {
    attributes: AttributeEntry[] | undefined;
    levels: number[];
    maps: GameMaps | null;
}) {
    const { t } = useI18n();
    if (!attributes || attributes.length === 0 || levels.length === 0) return null;

    // 等级 N 对应下标 N-1；超出表长的等级点直接跳过
    const rows = levels
        .filter(level => level >= 1 && level <= attributes.length)
        .map(level => ({
            level,
            values: new Map(
                (attributes[level - 1]?.Attribute?.attrs ?? []).map(attr => [attr.attrType, attr.attrValue])
            )
        }));
    if (rows.length === 0) return null;

    const changing = new Set<number>();
    const allTypes = new Set<number>();
    for (const { values } of rows) {
        for (const type of values.keys()) allTypes.add(type);
    }
    for (const type of allTypes) {
        if (type === LEVEL_ATTR_TYPE) continue;
        const seen = new Set(rows.map(({ values }) => values.get(type)));
        if (seen.size > 1) changing.add(type);
    }

    // 所有等级都相同的情况下（例如只选了一个等级点）退回展示全部属性
    const columns = [...(changing.size > 0 ? changing : allTypes)]
        .filter(type => type !== LEVEL_ATTR_TYPE)
        .sort((a, b) => a - b);
    if (columns.length === 0) return null;

    const attrName = (type: number) =>
        maps?.ATTR_MAP?.[String(type)] ?? t('modules.character.attributeFallback', { name: type }, `属性${type}`);

    /** 数值大多是长小数，保留一位小数即可（与站点“比游戏内精确一位”的口径一致）。 */
    const formatValue = (value: number | undefined) =>
        value === undefined ? '-' : Number.isInteger(value) ? String(value) : value.toFixed(1);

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
                                {columns.map(type => (
                                    <th key={type} className="py-2 pr-4 font-medium whitespace-nowrap">
                                        {attrName(type)}
                                    </th>
                                ))}
                            </tr>
                        </thead>
                        <tbody>
                            {rows.map(({ level, values }) => (
                                <tr key={level} className="border-b border-separator last:border-0">
                                    <td className="py-2 pr-4 tabular-nums">{level}</td>
                                    {columns.map(type => (
                                        <td key={type} className="py-2 pr-4 tabular-nums whitespace-nowrap">
                                            {formatValue(values.get(type))}
                                        </td>
                                    ))}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </Card.Content>
        </Card>
    );
}
