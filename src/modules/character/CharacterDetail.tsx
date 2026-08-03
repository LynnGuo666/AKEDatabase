import { useMemo } from 'react';
import { Chip } from '../../ui/Chip';
import { Card, Skeleton } from '@heroui/react';
import { useDataClient } from '../../data/context';
import { useGameMaps, type GameMaps } from '../../data/useGameMaps';
import { useI18n } from '../../i18n/context';
import { parseLevelList, useSettings } from '../../settings/context';
import { RarityLabel } from '../../ui/RarityLabel';
import { RichText } from '../../lib/richtext';
import { DetailSection } from '../shared/DetailSection';
import { PlaceholderText } from '../shared/placeholders';
import { CostItemList } from '../shared/CostItemList';
import { SkillLevelTable } from '../shared/SkillLevelTable';
import { VersionDiff } from '../shared/versionDiff';
import { useCharacterDetail, type CharacterSummary, type CharacterDetailData } from './useCharacterData';

const LEVEL_ATTR_TYPE = 0;
const GROWTH_ATTRS: { attrType: number; precise?: boolean }[] = [
    { attrType: 39 }, { attrType: 40 }, { attrType: 41 }, { attrType: 42 },
    { attrType: 1 }, { attrType: 2 }, { attrType: 3 },
    { attrType: 49, precise: true }, { attrType: 25, precise: true }
];
const HP_ATTR_TYPE = 1;

function computeHp(level: number): number {
    return Math.round((500 + (5500 / 98) * (level - 1)) * 100) / 100;
}

function CharacterDetailView({ character, data }: { character: CharacterSummary; data: CharacterDetailData }) {
    const { t } = useI18n();
    const client = useDataClient();
    const { settings } = useSettings();
    const { maps } = useGameMaps();
    const { detail, talents, potentials, attributeNodes, skills, skillLevels, spaceshipSkills, potentialPics, profileRecord, profileVoice, mainAttrType, subAttrType, charBattleTag, profile, feature, portrait } = data;

    return (
        <div className="space-y-6">
            <header className="flex items-start gap-4">
                <img
                    alt="" loading="lazy" decoding="async"
                    className="size-20 shrink-0 rounded-large bg-surface-secondary object-cover"
                    src={client.dataSource.resolveImageUrl(character.icon)}
                />
                <div className="min-w-0 flex-1">
                    <h2 className="truncate text-2xl font-semibold">{character.name}</h2>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                        <Chip size="sm"><RarityLabel rarity={character.rarity} /></Chip>
                        {[character.charType, character.profession, character.weaponType, detail.character.department]
                            .filter(Boolean)
                            .map(label => <Chip key={label} size="sm" variant="secondary">{label}</Chip>)}
                        {mainAttrType ? <Chip size="sm" variant="secondary">{mainAttrType}</Chip> : null}
                        {subAttrType ? <Chip size="sm" variant="secondary">{subAttrType}</Chip> : null}
                    </div>
                    {charBattleTag.length > 0 ? (
                        <div className="mt-1.5 flex flex-wrap gap-1">
                            {charBattleTag.map(tag => <Chip key={tag} size="sm">{tag}</Chip>)}
                        </div>
                    ) : null}
                </div>
                <img
                    alt="" loading="lazy" decoding="async"
                    className="hidden h-48 w-28 shrink-0 rounded-large bg-surface-secondary object-contain lg:block"
                    src={client.dataSource.resolveImageUrl(portrait)}
                    onError={event => { event.currentTarget.style.display = 'none'; }}
                />
            </header>

            {profile ? (
                <DetailSection title={t('modules.character.sections.profile', undefined, '档案')}>
                    <p className="text-sm leading-relaxed whitespace-pre-wrap"><RichText text={profile} /></p>
                </DetailSection>
            ) : null}

            {feature ? (
                <DetailSection title={t('modules.character.sections.feature', undefined, '职业特性')}>
                    <p className="text-sm leading-relaxed whitespace-pre-wrap text-muted"><RichText text={feature} /></p>
                </DetailSection>
            ) : null}

            <AttributeTable attributes={detail.character.attributes} levelInput={settings.levelSettings.enabled ? settings.levelSettings.characterLevels : ''} maps={maps} />

            {talents.length > 0 ? (
                <DetailSection title={t('modules.character.sections.talents', undefined, '天赋')}>
                    <div className="space-y-3">
                        {talents.map((talent, index) => (
                            <Card key={index} variant="secondary"><Card.Content className="space-y-1">
                                <p className="text-sm font-medium">{talent.name}</p>
                                {talent.description ? (
                                    <p className="mt-1 text-sm whitespace-pre-wrap">
                                        <PlaceholderText desc={talent.description} valueMap={talent.valueMap} />
                                    </p>
                                ) : null}
                                {talent.requiredItem.length > 0 ? (
                                    <div className="mt-2">
                                        <CostItemList items={talent.requiredItem} itemTable={detail.costItems as never} iconPath={(id, iconId) => `/public/images/assets/beyond/dynamicassets/gameplay/ui/sprites/itemiconbig/${iconId ?? id}.png`} />
                                    </div>
                                ) : null}
                            </Card.Content>
                            </Card>
                        ))}
                    </div>
                </DetailSection>
            ) : null}

            {potentials.length > 0 ? (
                <DetailSection title={t('modules.character.sections.potentials', undefined, '潜能')}>
                    <div className="space-y-3">
                        {potentials.map((potential, index) => (
                            <Card key={index} variant="secondary"><Card.Content className="space-y-1">
                                <p className="text-sm font-medium">{potential.name}</p>
                                {potential.description ? (
                                    <p className="mt-1 text-sm whitespace-pre-wrap">
                                        <PlaceholderText desc={potential.description} valueMap={potential.valueMap} />
                                    </p>
                                ) : null}
                                {potential.requiredItem.length > 0 ? (
                                    <div className="mt-2">
                                        <CostItemList items={potential.requiredItem} itemTable={detail.costItems as never} iconPath={(id, iconId) => `/public/images/assets/beyond/dynamicassets/gameplay/ui/sprites/itemiconbig/${iconId ?? id}.png`} />
                                    </div>
                                ) : null}
                            </Card.Content>
                            </Card>
                        ))}
                    </div>
                </DetailSection>
            ) : null}

            {attributeNodes.length > 0 ? (
                <DetailSection title={t('modules.character.sections.attributeNodes', undefined, '属性节点')}>
                    <div className="grid gap-2 sm:grid-cols-2">
                        {attributeNodes.map((node, index) => (
                            <Card key={index} variant="secondary"><Card.Content className="space-y-1">
                                {node.title ? <p className="text-sm font-medium">{node.title}</p> : null}
                                {node.description ? <p className="text-xs text-muted">{node.description}</p> : null}
                                <div className="mt-1 space-y-0.5 text-sm">
                                    {node.modifiers.map((mod, i) => <p key={i}>{mod}</p>)}
                                </div>
                            </Card.Content>
                            </Card>
                        ))}
                    </div>
                </DetailSection>
            ) : null}

            {skills.length > 0 ? (
                <DetailSection title={t('modules.character.sections.skills', undefined, '技能')}>
                    <div className="space-y-4">
                        {skills.map(skill => {
                            const levelData = skill.skillIds.map(id => skillLevels[id]).filter(Boolean).flatMap(d => d.bundles) ?? [];
                            return (
                                <div key={skill.skillKey} className="space-y-1.5">
                                    <div className="flex items-center gap-2">
                                        {skill.icon ? (
                                            <img alt="" loading="lazy" decoding="async" className="size-8 rounded object-contain" src={client.dataSource.resolveImageUrl(skill.icon)} onError={e => { e.currentTarget.style.display = 'none'; }} />
                                        ) : null}
                                        <span className="text-sm font-medium">{skill.prefix ? `${skill.prefix}·` : ''}{skill.name}</span>
                                    </div>
                                    {skill.description ? (
                                        <p className="text-sm whitespace-pre-wrap">
                                            <PlaceholderText desc={skill.description} valueMap={skill.valueMap} />
                                        </p>
                                    ) : null}
                                    {skill.conditionVariants.length > 0 ? (
                                        <div className="flex flex-wrap gap-1.5">
                                            {skill.conditionVariants.map(v => (
                                                <Chip key={v.id} size="sm" variant="secondary">{v.name}</Chip>
                                            ))}
                                        </div>
                                    ) : null}
                                    {levelData.length > 0 ? (
                                        <SkillLevelTable rows={levelData.map(b => ({ level: b.level, description: b.description, blackboard: b.blackboard, coolDown: b.coolDown, costValue: b.costValue }))} maxLevel={levelData.length} />
                                    ) : null}
                                </div>
                            );
                        })}
                    </div>
                </DetailSection>
            ) : null}

            {spaceshipSkills.length > 0 ? (
                <DetailSection title={t('modules.character.sections.spaceshipSkills', undefined, '后勤技能')}>
                    <div className="space-y-3">
                        {spaceshipSkills.map((skill, index) => (
                            <Card key={index} variant="secondary"><Card.Content className="space-y-1">
                                <div className="flex items-center gap-2">
                                    {skill.icon ? <img alt="" loading="lazy" decoding="async" className="size-6 rounded object-contain" src={client.dataSource.resolveImageUrl(skill.icon)} onError={e => { e.currentTarget.style.display = 'none'; }} /> : null}
                                    <span className="text-sm font-medium">{skill.talentName}</span>
                                    {skill.roomTypeName ? <Chip size="sm" variant="secondary">{skill.roomTypeName}</Chip> : null}
                                </div>
                                <div className="mt-2 space-y-1 text-sm text-muted">
                                    {skill.levels.map((level, i) => (
                                        <div key={i}>
                                            <span className="font-medium text-foreground">{level.postfix}</span>
                                            {level.skillDesc ? <p className="whitespace-pre-wrap"><RichText text={level.skillDesc} /></p> : null}
                                        </div>
                                    ))}
                                </div>
                            </Card.Content>
                            </Card>
                        ))}
                    </div>
                </DetailSection>
            ) : null}

            {potentialPics.length > 0 ? (
                <DetailSection title={t('modules.character.sections.potentialPics', undefined, '潜能立绘')}>
                    <div className="flex flex-wrap gap-3">
                        {potentialPics.map((pic, index) => (
                            <img key={index} alt="" className="h-48 rounded-medium object-contain" loading="lazy" src={client.dataSource.resolveImageUrl(pic)} onError={e => { e.currentTarget.style.display = 'none'; }} />
                        ))}
                    </div>
                </DetailSection>
            ) : null}

            {profileRecord.length > 0 ? (
                <DetailSection title={t('modules.character.sections.profileRecord', undefined, '档案记录')}>
                    <div className="space-y-3">
                        {profileRecord.map((record, index) => (
                            <div key={index}>
                                {record.title ? <p className="text-sm font-medium">{record.title}</p> : null}
                                {record.desc ? <p className="text-sm text-muted whitespace-pre-wrap"><RichText text={record.desc} /></p> : null}
                            </div>
                        ))}
                    </div>
                </DetailSection>
            ) : null}

            {profileVoice.length > 0 ? (
                <DetailSection title={t('modules.character.sections.profileVoice', undefined, '语音记录')}>
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                            <thead>
                                <tr className="border-b border-border text-muted">
                                    <th className="px-3 py-2 text-left font-medium">标题</th>
                                    <th className="px-3 py-2 text-left font-medium">内容</th>
                                </tr>
                            </thead>
                            <tbody>
                                {profileVoice.map((voice, index) => (
                                    <tr key={index} className="border-b border-separator last:border-0">
                                        <td className="px-3 py-1.5 align-top font-medium whitespace-nowrap">{voice.title}</td>
                                        <td className="px-3 py-1.5 text-muted"><RichText text={voice.desc} /></td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </DetailSection>
            ) : null}
        </div>
    );
}

function AttributeTable({ attributes, levelInput, maps }: {
    attributes: { Attribute?: { attrs?: { attrType: number; attrValue: number }[] }; breakStage?: number }[] | undefined;
    levelInput: string;
    maps: GameMaps | null;
}) {
    const { t } = useI18n();

    const byLevel = useMemo(() => {
        const result = new Map<number, { breakStage: number; values: Map<number, number> }>();
        for (const entry of attributes ?? []) {
            const attrs = entry.Attribute?.attrs ?? [];
            const level = attrs.find(attr => attr.attrType === LEVEL_ATTR_TYPE)?.attrValue;
            if (level === undefined) continue;
            const breakStage = entry.breakStage ?? 0;
            const existing = result.get(level);
            if (existing && breakStage < existing.breakStage) continue;
            result.set(level, { breakStage, values: new Map(attrs.map(attr => [attr.attrType, attr.attrValue])) });
        }
        return result;
    }, [attributes]);

    if (byLevel.size === 0 || !levelInput) return null;

    const maxLevel = Math.max(...byLevel.keys());
    const levels = parseLevelList(levelInput, maxLevel).filter(level => byLevel.has(level));
    if (levels.length === 0) return null;

    const attrName = (attrType: number) => maps?.ATTR_MAP?.[String(attrType)] ?? `属性${attrType}`;
    const format = (value: number | undefined, precise?: boolean) => {
        if (value === undefined) return '-';
        if (Number.isInteger(value)) return String(value);
        return value.toFixed(precise ? 2 : 1);
    };

    return (
        <DetailSection title={t('modules.character.attributes', undefined, '属性成长')}>
            <div className="-mx-1 overflow-x-auto px-1">
                <table className="w-max min-w-full text-sm">
                    <thead>
                        <tr className="border-b border-border text-left text-muted">
                            <th className="py-2 pr-4 font-medium whitespace-nowrap">{t('common.level', undefined, '等级')}</th>
                            {GROWTH_ATTRS.map(attr => (
                                <th key={attr.attrType} className="py-2 pr-4 font-medium whitespace-nowrap">{attrName(attr.attrType)}</th>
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
                                        <td key={attr.attrType} className="py-2 pr-4 tabular-nums whitespace-nowrap">
                                            {format(attr.attrType === HP_ATTR_TYPE ? computeHp(level) : values.get(attr.attrType), attr.precise)}
                                        </td>
                                    ))}
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </div>
        </DetailSection>
    );
}

export function CharacterDetail({ character }: { character: CharacterSummary | null }) {
    const { t } = useI18n();
    const { data, error } = useCharacterDetail(character?.charId ?? null);

    if (!character) {
        return <p className="py-16 text-center text-muted">{t('modules.character.select', undefined, '请选择角色')}</p>;
    }

    if (error) return <p className="py-16 text-center text-danger">{error.message}</p>;

    if (!data) {
        return (
            <div className="space-y-3">
                <Skeleton className="h-6 w-40" />
                <Skeleton className="h-40 w-full" />
            </div>
        );
    }

    const current = <CharacterDetailView character={character} data={data} />;
    if (!data.baseline || !data.baseVersion) return current;

    return (
        <VersionDiff
            baseVersion={data.baseVersion}
            baseline={<CharacterDetailView character={character} data={data.baseline} />}
            current={current}
        />
    );
}
