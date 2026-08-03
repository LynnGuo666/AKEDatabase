import { useMemo } from 'react';
import { Chip } from '../../ui/Chip';
import { Card } from '@heroui/react';
import { useDataClient } from '../../data/context';
import { useGameMaps } from '../../data/useGameMaps';
import { useI18n } from '../../i18n/context';
import { useSettings } from '../../settings/context';
import { RichText } from '../../lib/richtext';
import { DetailSection } from './DetailSection';
import { ValueTip } from './ValueTip';
import { getEnemyStatDetailsAtLevel, type AttrModifier } from './stats';
import { formatAttrModifiers } from './buffLoader';

/**
 * 通用敌人卡片组件（dungeon/season_tower/v3_cc 共用）。
 *
 * 渲染：header（图标+名称+等级）→ 描述 → flags → modifier summary → attr-grid。
 * 替代旧版 renderEnemyCard/renderCcEnemyCard/renderEnemy（三处 95% 相同）。
 */

export interface EnemyCardProps {
    enemyId: string;
    level?: number;
    attrTemplateData: {
        levelDependentAttributes?: { attrs?: { attrType?: number; attrValue?: number }[] }[];
        levelIndependentAttributes?: { attrs?: { attrType?: number; attrValue?: number }[] };
    } | null;
    bornBuffs?: string[];
    scriptedBuffs?: AttrModifier[];
    name?: string;
    icon?: string;
    displayTypeName?: string;
    description?: string;
    skillDescriptions?: string[];
}

function formatNumber(value: number): string {
    return Number.isInteger(value) ? String(value) : String(Number(value.toFixed(2)));
}

export function EnemyCard({
    enemyId,
    level = 1,
    attrTemplateData,
    bornBuffs = [],
    scriptedBuffs = [],
    name,
    icon,
    displayTypeName,
    description,
    skillDescriptions = []
}: EnemyCardProps) {
    const { t } = useI18n();
    const client = useDataClient();
    const { maps } = useGameMaps();
    const { settings } = useSettings();
    const showHidden = settings.showHidden;

    const attrMap = maps?.ATTR_MAP ?? {};
    const attrName = (type: number) => attrMap[String(type)] ?? t('modules.enemy.attributeFallback', { type }, `属性${type}`);

    const statResult = useMemo(
        () => getEnemyStatDetailsAtLevel(attrTemplateData, level, scriptedBuffs, {
            getAttrName: attrName,
            includeModifierOnlyAttrs: true
        }),
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [attrTemplateData, level, scriptedBuffs, attrMap]
    );

    const iconUrl = icon ? client.dataSource.resolveImageUrl(icon) : null;

    return (
        <Card variant="secondary"><Card.Content>
            <div className="flex items-start gap-3">
                {iconUrl ? (
                    <img
                        alt=""
                        className="size-12 shrink-0 rounded-medium bg-surface-secondary object-contain"
                        decoding="async"
                        loading="lazy"
                        src={iconUrl}
                        onError={event => {
                            event.currentTarget.style.display = 'none';
                        }}
                    />
                ) : null}
                <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-medium">{name ?? enemyId}</span>
                        {showHidden && enemyId ? (
                            <span className="text-xs text-muted">{enemyId}</span>
                        ) : null}
                    </div>
                    <div className="mt-1 flex flex-wrap gap-1.5">
                        {displayTypeName ? <Chip size="sm">{displayTypeName}</Chip> : null}
                        <Chip size="sm" variant="secondary">
                            {t('common.level', undefined, '等级')} {level}
                        </Chip>
                    </div>
                </div>
            </div>

            {description ? (
                <p className="mt-2 text-sm leading-relaxed whitespace-pre-wrap text-muted">
                    <RichText text={description} />
                </p>
            ) : null}

            {skillDescriptions.length > 0 ? (
                <div className="mt-2 space-y-1.5">
                    {skillDescriptions.map((skill, index) => (
                        <p key={index} className="text-sm whitespace-pre-wrap">
                            <RichText text={skill} />
                        </p>
                    ))}
                </div>
            ) : null}

            {scriptedBuffs.length > 0 ? (
                <p className="mt-2 text-xs text-muted">
                    <b>{t('modules.enemy.buffBonus', undefined, 'buff加成')}</b>{' '}
                    {formatAttrModifiers(scriptedBuffs, maps ?? { ATTR_MAP: {}, MODIFIER_TYPE_MAP: {} }, showHidden, () => '')}
                </p>
            ) : null}
            {showHidden && bornBuffs.length > 0 ? (
                <div className="mt-1.5 flex flex-wrap gap-1">
                    {bornBuffs.map(buffId => (
                        <Chip key={buffId} size="sm" variant="secondary">
                            {buffId}
                        </Chip>
                    ))}
                </div>
            ) : null}

            {statResult ? (
                <div className="mt-2 grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                    {Object.entries(statResult.details).map(([attrNameKey, detail]) => (
                        <div key={attrNameKey} className="flex items-baseline gap-1.5 rounded-medium bg-surface-secondary px-2 py-1 text-xs">
                            <span className="truncate text-muted">{attrNameKey}</span>
                            <span className="ml-auto shrink-0 font-medium">
                                <ValueTip
                                    display={formatNumber(detail.value)}
                                    details={{
                                        rawValue: detail.rawValue,
                                        value: detail.value,
                                        changed: detail.changed,
                                        formula: detail.formula
                                    }}
                                />
                            </span>
                        </div>
                    ))}
                </div>
            ) : null}
        </Card.Content>
        </Card>
    );
}

/**
 * 敌人卡片列表区块（多个敌人时用 DetailSection 包裹）。
 */
export function EnemyCardSection({
    title,
    enemies
}: {
    title: string;
    enemies: EnemyCardProps[];
}) {
    if (enemies.length === 0) return null;
    return (
        <DetailSection title={title}>
            <div className="space-y-3">
                {enemies.map((enemy, index) => (
                    <EnemyCard key={enemy.enemyId ?? index} {...enemy} />
                ))}
            </div>
        </DetailSection>
    );
}
