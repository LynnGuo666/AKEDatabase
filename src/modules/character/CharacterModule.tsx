import { useMemo, useState } from 'react';
import { Spinner } from '@heroui/react';
import { useI18n } from '../../i18n/context';
import { useRouter } from '../../router/context';
import { ListDetailLayout } from '../shared/ListDetailLayout';
import { CharacterDetail } from './CharacterDetail';
import { CharacterList, type CharacterFilters } from './CharacterList';
import { useCharacterList, useFilterOptions, type CharacterSummary } from './useCharacterData';

const EMPTY_FILTERS: CharacterFilters = {
    search: '',
    rarities: new Set(),
    charTypes: new Set(),
    professions: new Set(),
    weaponTypes: new Set()
};

/** 空集合表示该维度不筛选。 */
function matches(filters: CharacterFilters, character: CharacterSummary): boolean {
    if (filters.rarities.size > 0 && !filters.rarities.has(character.rarity)) return false;
    if (filters.charTypes.size > 0 && !filters.charTypes.has(character.charTypeId)) return false;
    if (filters.professions.size > 0 && !filters.professions.has(character.professionId)) return false;
    if (filters.weaponTypes.size > 0 && !filters.weaponTypes.has(character.weaponTypeId)) return false;

    const keyword = filters.search.trim().toLowerCase();
    if (!keyword) return true;
    // 同时匹配名称和 ID，方便按内部 ID 直接定位
    return (
        character.name.toLowerCase().includes(keyword) || character.charId.toLowerCase().includes(keyword)
    );
}

export function CharacterModule() {
    const { t } = useI18n();
    const { route, setEntry } = useRouter();
    const { characters, error } = useCharacterList();
    const options = useFilterOptions(characters);
    const [filters, setFilters] = useState<CharacterFilters>(EMPTY_FILTERS);

    const filtered = useMemo(
        () => (characters ?? []).filter(character => matches(filters, character)),
        [characters, filters]
    );

    const active = useMemo(
        () => (characters ?? []).find(character => character.charId === route.id) ?? null,
        [characters, route.id]
    );

    if (error) {
        return <p className="p-6 text-center text-danger">{error.message}</p>;
    }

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
                <CharacterList
                    activeId={route.id}
                    characters={filtered}
                    filters={filters}
                    options={options}
                    onFiltersChange={setFilters}
                    onSelect={setEntry}
                />
            }
            listTitle={t('modules.character.select', undefined, '选择角色')}
        />
    );
}
