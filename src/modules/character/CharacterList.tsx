import { Avatar, Chip, Label, ListBox, ScrollShadow, SearchField, Separator, ToggleButton, ToggleButtonGroup } from '@heroui/react';
import type { Selection } from 'react-aria-components';
import { useDataClient } from '../../data/context';
import { useI18n } from '../../i18n/context';
import type { CharacterSummary } from './useCharacterData';

export interface CharacterFilters {
    search: string;
    rarities: Set<number>;
    charTypes: Set<string>;
    professions: Set<string>;
    weaponTypes: Set<string>;
}

/** 一组多选筛选按钮。空集合表示「全部」，不额外放全部按钮。 */
function FilterGroup<T extends string | number>({
    label,
    options,
    selected,
    onChange
}: {
    label: string;
    options: readonly (readonly [T, string])[];
    selected: Set<T>;
    onChange: (next: Set<T>) => void;
}) {
    if (options.length === 0) return null;

    const handleChange = (keys: Selection) => {
        if (keys === 'all') {
            onChange(new Set(options.map(([value]) => value)));
            return;
        }
        // ToggleButtonGroup 的 key 是字符串，这里按原始类型还原
        const lookup = new Map(options.map(([value]) => [String(value), value]));
        const next = new Set<T>();
        for (const key of keys) {
            const value = lookup.get(String(key));
            if (value !== undefined) next.add(value);
        }
        onChange(next);
    };

    return (
        <div className="space-y-1.5">
            <p className="text-xs font-medium text-muted">{label}</p>
            <ToggleButtonGroup
                className="flex flex-wrap justify-start gap-1.5"
                selectedKeys={new Set([...selected].map(String))}
                selectionMode="multiple"
                onSelectionChange={handleChange}
            >
                {options.map(([value, display]) => (
                    <ToggleButton key={String(value)} id={String(value)} size="sm">
                        {display}
                    </ToggleButton>
                ))}
            </ToggleButtonGroup>
        </div>
    );
}

export function CharacterList({
    characters,
    filters,
    options,
    activeId,
    onFiltersChange,
    onSelect
}: {
    characters: readonly CharacterSummary[];
    filters: CharacterFilters;
    options: {
        rarities: number[];
        charTypes: [string, string][];
        professions: [string, string][];
        weaponTypes: [string, string][];
    };
    activeId: string | null;
    onFiltersChange: (next: CharacterFilters) => void;
    onSelect: (charId: string) => void;
}) {
    const { t } = useI18n();
    const client = useDataClient();

    return (
        <div className="flex h-full min-h-0 flex-col">
            <div className="space-y-3 p-3">
                <SearchField
                    aria-label={t('modules.character.search', undefined, '搜索角色')}
                    value={filters.search}
                    onChange={value => onFiltersChange({ ...filters, search: value })}
                >
                    <SearchField.Group>
                        <SearchField.SearchIcon />
                        <SearchField.Input
                            placeholder={t('modules.character.search', undefined, '搜索角色')}
                        />
                        <SearchField.ClearButton />
                    </SearchField.Group>
                </SearchField>

                <FilterGroup
                    label={t('common.rarity', undefined, '稀有度')}
                    options={options.rarities.map(rarity => [rarity, `${rarity}★`] as const)}
                    selected={filters.rarities}
                    onChange={next => onFiltersChange({ ...filters, rarities: next })}
                />
                <FilterGroup
                    label={t('modules.character.element', undefined, '属性')}
                    options={options.charTypes}
                    selected={filters.charTypes}
                    onChange={next => onFiltersChange({ ...filters, charTypes: next })}
                />
                <FilterGroup
                    label={t('modules.character.profession', undefined, '职业')}
                    options={options.professions}
                    selected={filters.professions}
                    onChange={next => onFiltersChange({ ...filters, professions: next })}
                />
                <FilterGroup
                    label={t('modules.character.weapon', undefined, '武器')}
                    options={options.weaponTypes}
                    selected={filters.weaponTypes}
                    onChange={next => onFiltersChange({ ...filters, weaponTypes: next })}
                />
            </div>

            <Separator />

            {characters.length === 0 ? (
                <p className="p-6 text-center text-sm text-muted">
                    {t('modules.character.noMatches', undefined, '没有匹配的角色')}
                </p>
            ) : (
                <ScrollShadow className="min-h-0 flex-1">
                    <ListBox
                        aria-label={t('modules.character.title', undefined, '角色')}
                        className="gap-1 border-none bg-transparent p-2"
                        items={characters}
                        selectedKeys={activeId ? [activeId] : []}
                        selectionMode="single"
                        // 同 ModuleList：选中态由路由驱动，导航必须走 onAction
                        onAction={key => onSelect(String(key))}
                    >
                        {character => (
                            <ListBox.Item id={character.charId} textValue={character.name}>
                                <Avatar size="sm">
                                    <Avatar.Image
                                        alt=""
                                        src={client.dataSource.resolveImageUrl(character.icon)}
                                    />
                                    <Avatar.Fallback>{character.name.slice(0, 1)}</Avatar.Fallback>
                                </Avatar>
                                <div className="flex min-w-0 flex-col">
                                    <Label className="truncate">{character.name}</Label>
                                    <span className="truncate text-xs text-muted">
                                        {[character.charType, character.profession].filter(Boolean).join(' · ')}
                                    </span>
                                </div>
                                <Chip className="ml-auto" size="sm" variant="secondary">
                                    {character.rarity}★
                                </Chip>
                            </ListBox.Item>
                        )}
                    </ListBox>
                </ScrollShadow>
            )}
        </div>
    );
}
