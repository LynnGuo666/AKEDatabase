import { useMemo, useState } from 'react';
import { Chip } from '../../ui/Chip';
import { Button, Skeleton, Spinner } from '@heroui/react';
import { useI18n } from '../../i18n/context';
import { useRouter } from '../../router/context';
import { RichText } from '../../lib/richtext';
import { EntityListPanel } from '../shared/EntityListPanel';
import { ListDetailLayout } from '../shared/ListDetailLayout';
import { DetailSection } from '../shared/DetailSection';
import { PlaceholderText } from '../shared/placeholders';
import { filterItems, useListFilters } from '../shared/useListFilters';
import { useCcDetail, useCcList, type CcSeason, type CcTag } from './useCcData';

const FACET_KEYS: readonly string[] = [];

function CcDetailView({ season, tags }: { season: CcSeason; tags: CcTag[] }) {
    const { t } = useI18n();
    const [selectedTags, setSelectedTags] = useState<Set<string>>(new Set());
    const [totalScore, setTotalScore] = useState(0);

    const toggleTag = (tagId: string) => {
        setSelectedTags(current => {
            const next = new Set(current);
            if (next.has(tagId)) {
                next.delete(tagId);
            } else {
                // 检查冲突
                const tag = tags.find(t => t.tagId === tagId);
                if (tag?.conflictId) {
                    next.delete(tag.conflictId);
                }
                if (tag?.lockIds) {
                    tag.lockIds.forEach(id => next.delete(id));
                }
                next.add(tagId);
            }
            // 重算分数
            setTotalScore([...next].reduce((sum, id) => sum + (tags.find(t => t.tagId === id)?.score ?? 0), 0));
            return next;
        });
    };

    const reset = () => {
        setSelectedTags(new Set());
        setTotalScore(0);
    };

    return (
        <div className="space-y-6">
            <header>
                <h2 className="truncate text-2xl font-semibold">{season.name}</h2>
                <div className="mt-2 flex flex-wrap gap-1.5">
                    <Chip size="sm" variant="secondary">{season.seasonId}</Chip>
                    <Chip size="sm" color="accent">
                        {t('modules.cc.totalScore', undefined, '总分')}：{totalScore}
                    </Chip>
                    {selectedTags.size > 0 ? (
                        <Button size="sm" variant="ghost" onPress={reset}>
                            {t('modules.cc.reset', undefined, '重置')}
                        </Button>
                    ) : null}
                </div>
            </header>

            {season.description ? (
                <DetailSection title={t('modules.cc.sections.description', undefined, '赛季说明')}>
                    <p className="text-sm leading-relaxed whitespace-pre-wrap">
                        <RichText text={season.description} />
                    </p>
                </DetailSection>
            ) : null}

            {tags.length > 0 ? (
                <DetailSection title={t('modules.cc.sections.tags', undefined, '合约词条')}>
                    <div className="grid gap-2 sm:grid-cols-2">
                        {tags.map(tag => {
                            const isSelected = selectedTags.has(tag.tagId);
                            const isLocked = tag.lockIds?.some(id => selectedTags.has(id)) ||
                                tags.some(t => t.conflictId === tag.tagId && selectedTags.has(t.tagId));
                            return (
                                <button
                                    key={tag.tagId}
                                    type="button"
                                    disabled={isLocked && !isSelected}
                                    onClick={() => toggleTag(tag.tagId)}
                                    className={`rounded-medium border p-3 text-left text-sm transition-colors ${
                                        isSelected
                                            ? 'border-accent bg-accent/10'
                                            : isLocked
                                              ? 'border-border opacity-40'
                                              : 'border-border hover:bg-surface-hover'
                                    }`}
                                >
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="font-medium">{tag.name}</span>
                                        {tag.score ? (
                                            <Chip size="sm" variant="secondary">+{tag.score}</Chip>
                                        ) : null}
                                    </div>
                                    {tag.description ? (
                                        <p className="mt-1 text-xs text-muted">
                                            <PlaceholderText desc={tag.description} valueMap={tag.valueMap ?? {}} />
                                        </p>
                                    ) : null}
                                </button>
                            );
                        })}
                    </div>
                </DetailSection>
            ) : null}
        </div>
    );
}

function CcDetail({ season }: { season: CcSeason | null }) {
    const { t } = useI18n();
    const { tags, error } = useCcDetail(season?.seasonId ?? null);

    if (!season) {
        return <p className="py-16 text-center text-muted">{t('modules.cc.select', undefined, '请选择赛季')}</p>;
    }

    if (error) return <p className="py-16 text-center text-danger">{error.message}</p>;

    if (tags === null) {
        return (
            <div className="space-y-3">
                <Skeleton className="h-6 w-40" />
                <Skeleton className="h-40 w-full" />
            </div>
        );
    }

    return <CcDetailView season={season} tags={tags} />;
}

export function CcModule() {
    const { t } = useI18n();
    const { route, setEntry } = useRouter();
    const { seasons, error } = useCcList();
    const { filters, setSearch, setFacet } = useListFilters(FACET_KEYS);

    const filtered = useMemo(
        () => filterItems(seasons ?? [], filters, [], item => [item.name, item.seasonId]),
        [seasons, filters]
    );

    const listItems = useMemo(
        () =>
            filtered.map(item => ({
                id: item.seasonId,
                name: item.name,
                icon: '',
                subtitle: item.description
            })),
        [filtered]
    );

    const active = useMemo(
        () => (seasons ?? []).find(item => item.seasonId === route.id) ?? null,
        [seasons, route.id]
    );

    if (error) return <p className="p-6 text-center text-danger">{error.message}</p>;

    if (!seasons) {
        return (
            <div className="flex h-full items-center justify-center">
                <Spinner />
            </div>
        );
    }

    return (
        <ListDetailLayout
            detail={<CcDetail season={active} />}
            list={
                <EntityListPanel
                    activeId={route.id}
                    emptyText={t('modules.cc.noMatches', undefined, '无匹配赛季')}
                    facets={[]}
                    filters={filters}
                    items={listItems}
                    listLabel={t('modules.cc.title', undefined, '危机合约')}
                    searchPlaceholder={t('modules.cc.search', undefined, '搜索赛季（名称/ID）')}
                    onFacetChange={setFacet}
                    onSearchChange={setSearch}
                    onSelect={setEntry}
                />
            }
            listTitle={t('modules.cc.select', undefined, '请选择赛季')}
            selectionId={route.id}
        />
    );
}
