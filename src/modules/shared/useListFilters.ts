import { useMemo, useState } from 'react';
import type { ReactNode } from 'react';

/**
 * 列表模块共用的筛选状态。
 *
 * 各模块的筛选维度不同（角色有属性/职业/武器，武器只有类型），
 * 用一个「维度名 → 选中值集合」的通用结构承载，避免每个模块重写一遍。
 * 某个维度的集合为空表示该维度不过滤。
 */
export interface ListFilters {
    search: string;
    facets: Record<string, Set<string>>;
}

/** 一个筛选维度的定义。 */
export interface FacetDefinition<T> {
    /** 维度键，同时用作 React key。 */
    key: string;
    label: string;
    /** 从条目取该维度的值；返回空串表示该条目在此维度无取值。 */
    valueOf: (item: T) => string;
    /** 值对应的显示文本，缺省时直接显示值本身。同名的不同值会被合并。 */
    displayOf?: (item: T) => string;
    /** 选项的自定义渲染（例如用图标表示稀有度）；缺省时直接渲染 label。 */
    renderOf?: (item: T) => ReactNode;
    /** 选项排序，默认保持数据中首次出现的顺序。 */
    sort?: (a: FacetOption, b: FacetOption) => number;
}

export interface FacetOption {
    /** 选中此项时匹配的所有原始值 —— 多个 ID 可能对应同一个显示名。 */
    values: string[];
    /** 纯文本标签，用于无障碍名称、下拉摘要与排序。 */
    label: string;
    /** 可选的富内容，用于按钮组内展示图标。 */
    content?: ReactNode;
}

export interface FacetOptions {
    key: string;
    label: string;
    options: FacetOption[];
}

export function useListFilters(initialFacetKeys: readonly string[]) {
    const [filters, setFilters] = useState<ListFilters>(() => ({
        search: '',
        facets: Object.fromEntries(initialFacetKeys.map(key => [key, new Set<string>()]))
    }));

    const setSearch = (search: string) => setFilters(current => ({ ...current, search }));

    const setFacet = (key: string, values: Set<string>) =>
        setFilters(current => ({ ...current, facets: { ...current.facets, [key]: values } }));

    const reset = () =>
        setFilters({
            search: '',
            facets: Object.fromEntries(initialFacetKeys.map(key => [key, new Set<string>()]))
        });

    /** 已选中的筛选条件数量，用于在按钮上提示。 */
    const activeCount = useMemo(
        () => Object.values(filters.facets).reduce((sum, values) => sum + values.size, 0),
        [filters.facets]
    );

    return { filters, setSearch, setFacet, reset, activeCount };
}

/**
 * 从数据中汇总各维度的可选值。
 *
 * 按显示名合并：游戏数据里常有多个不同 ID 映射到同一个名称
 * （例如物品类型 1/2/79 都叫「货币」），分开列会让筛选出现重复按钮。
 */
export function useFacetOptions<T>(items: readonly T[] | null, facets: readonly FacetDefinition<T>[]): FacetOptions[] {
    return useMemo(
        () =>
            facets.map(facet => {
                const byLabel = new Map<string, FacetOption>();
                for (const item of items ?? []) {
                    const value = facet.valueOf(item);
                    if (!value) continue;
                    const label = facet.displayOf?.(item) ?? value;
                    const existing = byLabel.get(label);
                    if (existing) {
                        if (!existing.values.includes(value)) existing.values.push(value);
                    } else {
                        byLabel.set(label, { label, values: [value], content: facet.renderOf?.(item) });
                    }
                }
                const options = [...byLabel.values()];
                return {
                    key: facet.key,
                    label: facet.label,
                    options: facet.sort ? options.sort(facet.sort) : options
                };
            }),
        [items, facets]
    );
}

/** 按当前筛选条件过滤条目。`searchable` 返回参与关键词匹配的字段。 */
export function filterItems<T>(
    items: readonly T[],
    filters: ListFilters,
    facets: readonly FacetDefinition<T>[],
    searchable: (item: T) => readonly string[]
): T[] {
    const keyword = filters.search.trim().toLowerCase();

    return items.filter(item => {
        for (const facet of facets) {
            const selected = filters.facets[facet.key];
            if (!selected || selected.size === 0) continue;
            if (!selected.has(facet.valueOf(item))) return false;
        }
        if (!keyword) return true;
        return searchable(item).some(field => field.toLowerCase().includes(keyword));
    });
}
