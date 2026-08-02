import { Avatar, Chip, Label, ListBox, ScrollShadow, SearchField, Separator, ToggleButton, ToggleButtonGroup } from '@heroui/react';
import type { Selection } from 'react-aria-components';
import { useDataClient } from '../../data/context';
import type { FacetOptions, ListFilters } from './useListFilters';

/** 列表项的通用形状；各模块把自己的数据映射成这个结构。 */
export interface EntityListItem {
    id: string;
    name: string;
    icon: string;
    /** 副标题，通常是「属性 · 职业」这类摘要。 */
    subtitle?: string;
    /** 右侧徽标，通常是稀有度。 */
    badge?: string;
}

/** 一组多选筛选按钮。空集合表示「全部」。 */
function FacetGroup({
    facet,
    selected,
    onChange
}: {
    facet: FacetOptions;
    selected: Set<string>;
    onChange: (next: Set<string>) => void;
}) {
    if (facet.options.length === 0) return null;

    const handleChange = (keys: Selection) => {
        if (keys === 'all') {
            onChange(new Set(facet.options.map(([value]) => value)));
            return;
        }
        onChange(new Set([...keys].map(String)));
    };

    return (
        <div className="space-y-1.5">
            <p className="text-xs font-medium text-muted">{facet.label}</p>
            <ToggleButtonGroup
                className="flex flex-wrap justify-start gap-1.5"
                selectedKeys={selected}
                selectionMode="multiple"
                onSelectionChange={handleChange}
            >
                {facet.options.map(([value, display]) => (
                    <ToggleButton key={value} id={value} size="sm">
                        {display}
                    </ToggleButton>
                ))}
            </ToggleButtonGroup>
        </div>
    );
}

/**
 * 「搜索 + 多维筛选 + 条目列表」面板。
 *
 * 角色、武器、敌人等模块的左栏结构一致，统一在这里实现，
 * 各模块只需提供条目数据与筛选维度。
 */
export function EntityListPanel({
    items,
    facets,
    filters,
    activeId,
    searchPlaceholder,
    emptyText,
    listLabel,
    onSearchChange,
    onFacetChange,
    onSelect
}: {
    items: readonly EntityListItem[];
    facets: readonly FacetOptions[];
    filters: ListFilters;
    activeId: string | null;
    searchPlaceholder: string;
    emptyText: string;
    listLabel: string;
    onSearchChange: (value: string) => void;
    onFacetChange: (key: string, values: Set<string>) => void;
    onSelect: (id: string) => void;
}) {
    const client = useDataClient();

    return (
        <div className="flex h-full min-h-0 flex-col">
            <div className="space-y-3 p-3">
                <SearchField aria-label={searchPlaceholder} value={filters.search} onChange={onSearchChange}>
                    <SearchField.Group>
                        <SearchField.SearchIcon />
                        <SearchField.Input placeholder={searchPlaceholder} />
                        <SearchField.ClearButton />
                    </SearchField.Group>
                </SearchField>

                {facets.map(facet => (
                    <FacetGroup
                        key={facet.key}
                        facet={facet}
                        selected={filters.facets[facet.key] ?? new Set()}
                        onChange={values => onFacetChange(facet.key, values)}
                    />
                ))}
            </div>

            <Separator />

            {items.length === 0 ? (
                <p className="p-6 text-center text-sm text-muted">{emptyText}</p>
            ) : (
                <ScrollShadow className="min-h-0 flex-1">
                    <ListBox
                        aria-label={listLabel}
                        className="gap-1 border-none bg-transparent p-2"
                        items={items}
                        selectedKeys={activeId ? [activeId] : []}
                        selectionMode="single"
                        // 选中态由路由驱动，导航必须走 onAction：
                        // 重复点击同一项时 onSelectionChange 不会再触发
                        onAction={key => onSelect(String(key))}
                    >
                        {item => (
                            <ListBox.Item id={item.id} textValue={item.name}>
                                <Avatar size="sm">
                                    <Avatar.Image alt="" src={client.dataSource.resolveImageUrl(item.icon)} />
                                    <Avatar.Fallback>{item.name.slice(0, 1)}</Avatar.Fallback>
                                </Avatar>
                                <div className="flex min-w-0 flex-col">
                                    <Label className="truncate">{item.name}</Label>
                                    {item.subtitle ? (
                                        <span className="truncate text-xs text-muted">{item.subtitle}</span>
                                    ) : null}
                                </div>
                                {item.badge ? (
                                    <Chip className="ml-auto shrink-0" size="sm" variant="secondary">
                                        {item.badge}
                                    </Chip>
                                ) : null}
                            </ListBox.Item>
                        )}
                    </ListBox>
                </ScrollShadow>
            )}
        </div>
    );
}
