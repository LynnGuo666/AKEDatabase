import { useMemo, useState, type ReactNode } from 'react';
import { Button } from '@heroui/react';
import { useI18n } from '../../i18n/context';
import { parseLevelList, useSettings } from '../../settings/context';
import { text } from '../../data/TableStore';
import { PlaceholderText, removeDynamicFloorSegments } from './placeholders';
import { ValueTip } from './ValueTip';

/**
 * 技能等级表（动态列 + 展开/折叠 + settings 等级筛选）。
 *
 * character / weapon 的技能数据都用 SkillPatchDataBundle 结构，每级一行。
 * 根据数据自动决定显示哪些列（冷却 / 消耗 / 子描述 / blackboard 值），
 * 并支持设置页的等级筛选与展开全部等级。
 */

export interface SkillLevelRow {
    level: number;
    /** 技能名，通常只有第一级有。 */
    skillName?: unknown;
    /** 技能描述（含占位符）。 */
    description?: unknown;
    /** blackboard 参数，用于占位符计算。 */
    blackboard?: { key?: string; value?: unknown }[];
    /** 冷却时间。 */
    coolDown?: number;
    /** 消耗值。 */
    costValue?: number;
    /** 子描述（技能分支说明）。 */
    subDesc?: unknown;
}

export interface SkillLevelTableProps {
    /** 技能标题（如技能名），为空时用 skillName。 */
    title?: ReactNode;
    rows: readonly SkillLevelRow[];
    /** 等级上限，用于筛选回退。 */
    maxLevel?: number;
    /** 是否默认展开所有等级。 */
    defaultExpandAll?: boolean;
}

/** 检测列是否有数据，决定是否渲染该列。 */
function hasColumn(rows: readonly SkillLevelRow[], field: keyof SkillLevelRow): boolean {
    return rows.some(row => {
        const value = row[field];
        if (value === undefined || value === null) return false;
        if (typeof value === 'number') return value > 0;
        if (typeof value === 'object') return Array.isArray(value) ? value.length > 0 : true;
        return text(value as unknown) !== '';
    });
}

export function SkillLevelTable({ title, rows, maxLevel = 90, defaultExpandAll = false }: SkillLevelTableProps) {
    const { t } = useI18n();
    const { settings } = useSettings();
    const [showAll, setShowAll] = useState(defaultExpandAll);

    const skillLevels = settings.levelSettings.enabled
        ? parseLevelList(settings.levelSettings.characterLevels ?? settings.levelSettings.weaponLevels, maxLevel)
        : [];

    const showCoolDown = hasColumn(rows, 'coolDown');
    const showCostValue = hasColumn(rows, 'costValue');
    const showSubDesc = hasColumn(rows, 'subDesc');

    const visibleRows = useMemo(() => {
        if (skillLevels.length === 0 || showAll) return rows;
        const levelSet = new Set(skillLevels);
        const filtered = rows.filter(row => levelSet.has(row.level));
        if (filtered.length > 0) return filtered;
        // 没有匹配的等级时回退到最大等级
        const fallback = rows.filter(row => row.level === Math.max(...skillLevels));
        return fallback.length > 0 ? fallback : rows;
    }, [rows, skillLevels, showAll]);

    if (rows.length === 0) return null;

    const skillTitle = title ?? text(rows[0]?.skillName);

    return (
        <div className="space-y-1.5">
            {skillTitle ? <p className="text-sm font-medium">{skillTitle}</p> : null}
            <div className="overflow-x-auto">
                <table className="w-full text-sm">
                    <thead>
                        <tr className="border-b border-border text-muted">
                            <th className="px-2 py-1.5 text-left font-medium whitespace-nowrap">
                                {t('common.level', undefined, '等级')}
                            </th>
                            <th className="px-2 py-1.5 text-left font-medium">
                                {t('modules.shared.skillDescription', undefined, '描述')}
                            </th>
                            {showCoolDown ? (
                                <th className="px-2 py-1.5 text-left font-medium whitespace-nowrap">
                                    {t('modules.shared.coolDown', undefined, '冷却')}
                                </th>
                            ) : null}
                            {showCostValue ? (
                                <th className="px-2 py-1.5 text-left font-medium whitespace-nowrap">
                                    {t('modules.shared.cost', undefined, '消耗')}
                                </th>
                            ) : null}
                        </tr>
                    </thead>
                    <tbody>
                        {visibleRows.map((row, index) => {
                            const desc = removeDynamicFloorSegments(text(row.description));
                            const valueMap: Record<string, number> = {};
                            (row.blackboard ?? []).forEach(item => {
                                const value = item.value;
                                const number = typeof value === 'number' ? value : Number(String(value));
                                if (Number.isFinite(number)) valueMap[String(item.key ?? '')] = number;
                            });
                            return (
                                <tr key={index} className="border-b border-separator align-top last:border-0">
                                    <td className="px-2 py-1.5 whitespace-nowrap">
                                        <ValueTip display={row.level} details={{ rawValue: row.level }} />
                                    </td>
                                    <td className="px-2 py-1.5">
                                        <div className="min-w-0 whitespace-pre-wrap">
                                            <PlaceholderText desc={desc} valueMap={valueMap} />
                                        </div>
                                        {showSubDesc && text(row.subDesc) ? (
                                            <p className="mt-0.5 text-xs text-muted">{text(row.subDesc)}</p>
                                        ) : null}
                                    </td>
                                    {showCoolDown ? (
                                        <td className="px-2 py-1.5 whitespace-nowrap tabular-nums">
                                            {row.coolDown ? (
                                                <ValueTip display={row.coolDown} details={{ rawValue: row.coolDown }} />
                                            ) : null}
                                        </td>
                                    ) : null}
                                    {showCostValue ? (
                                        <td className="px-2 py-1.5 whitespace-nowrap tabular-nums">
                                            {row.costValue ? (
                                                <ValueTip display={row.costValue} details={{ rawValue: row.costValue }} />
                                            ) : null}
                                        </td>
                                    ) : null}
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </div>
            {skillLevels.length > 0 && rows.length > visibleRows.length ? (
                <Button size="sm" variant="secondary" onPress={() => setShowAll(prev => !prev)}>
                    {showAll
                        ? t('common.collapseExtraLevels', undefined, '收起多余等级')
                        : t('common.expandAllLevels', undefined, '展开所有等级')}
                </Button>
            ) : null}
        </div>
    );
}
