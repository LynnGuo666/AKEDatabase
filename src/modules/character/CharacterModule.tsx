import { useMemo } from 'react';
import { Spinner } from '@heroui/react';
import { useI18n } from '../../i18n/context';
import { useRouter } from '../../router/context';
import { EntityListPanel } from '../shared/EntityListPanel';
import { RarityLabel, rarityText } from '../../ui/RarityLabel';
import { ListDetailLayout } from '../shared/ListDetailLayout';
import { filterItems, useFacetOptions, useListFilters, type FacetDefinition } from '../shared/useListFilters';
import { CharacterDetail } from './CharacterDetail';
import { useCharacterList, type CharacterSummary } from './useCharacterData';

const FACET_KEYS = ['rarity', 'charType', 'profession', 'weaponType'] as const;

export function CharacterModule() {
    const { t } = useI18n();
    const { route, setEntry } = useRouter();
    const { characters, error } = useCharacterList();
    const { filters, setSearch, setFacet } = useListFilters(FACET_KEYS);

    const facetDefinitions = useMemo<FacetDefinition<CharacterSummary>[]>(
        () => [
            {
                key: 'rarity',
                label: t('common.rarity', undefined, '稀有度'),
                valueOf: item => String(item.rarity || ''),
                displayOf: item => rarityText(item.rarity),
                renderOf: item => <RarityLabel rarity={item.rarity} />,
                // 稀有度按数值从高到低，其余维度保持数据顺序
                sort: (a, b) => Number(b.values[0]) - Number(a.values[0])
            },
            {
                key: 'charType',
                label: t('modules.character.element', undefined, '属性'),
                valueOf: item => item.charTypeId,
                displayOf: item => item.charType
            },
            {
                key: 'profession',
                label: t('modules.character.profession', undefined, '职业'),
                valueOf: item => item.professionId,
                displayOf: item => item.profession
            },
            {
                key: 'weaponType',
                label: t('modules.character.weapon', undefined, '武器'),
                valueOf: item => item.weaponTypeId,
                displayOf: item => item.weaponType
            }
        ],
        [t]
    );

    const facets = useFacetOptions(characters, facetDefinitions);

    const filtered = useMemo(
        () =>
            filterItems(characters ?? [], filters, facetDefinitions, item => [item.name, item.charId]),
        [characters, filters, facetDefinitions]
    );

    const listItems = useMemo(
        () =>
            filtered.map(item => ({
                id: item.charId,
                name: item.name,
                icon: item.icon,
                subtitle: [item.charType, item.profession].filter(Boolean).join(' · '),
                badge: item.rarity ? <RarityLabel rarity={item.rarity} /> : undefined
            })),
        [filtered]
    );

    const active = useMemo(
        () => (characters ?? []).find(item => item.charId === route.id) ?? null,
        [characters, route.id]
    );

    if (error) return <p className="p-6 text-center text-danger">{error.message}</p>;

    if (!characters) {
        return (
            <div className="flex h-full items-center justify-center">
                <Spinner />
            </div>
        );
    }

    return (
        <ListDetailLayout
            detail={<CharacterDetail character={active} />}
            list={
                <EntityListPanel
                    activeId={route.id}
                    emptyText={t('modules.character.noMatches', undefined, '无匹配角色')}
                    facets={facets}
                    filters={filters}
                    items={listItems}
                    listLabel={t('modules.character.title', undefined, '角色')}
                    searchPlaceholder={t('modules.character.search', undefined, '搜索角色（名称/ID）')}
                    onFacetChange={setFacet}
                    onSearchChange={setSearch}
                    onSelect={setEntry}
                />
            }
            listTitle={t('modules.character.select', undefined, '请选择角色')}
            hasSelection={Boolean(route.id)}
        />
    );
}
