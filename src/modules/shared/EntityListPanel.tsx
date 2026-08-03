import {
    Avatar,
    Label,
    ListBox,
    ListLayout,
    SearchField,
    Select,
    Separator,
    ToggleButton,
    ToggleButtonGroup,
    Virtualizer
} from '@heroui/react';
import type { ReactNode } from 'react';
import type { Selection } from 'react-aria-components';
import { useDataClient } from '../../data/context';
import { useI18n } from '../../i18n/context';
import { Chip } from '../../ui/Chip';
import type { FacetOption, FacetOptions, ListFilters } from './useListFilters';

/** 列表项的通用形状；各模块把自己的数据映射成这个结构。 */
export interface EntityListItem {
    id: string;
    name: string;
    icon: string;
    /** 副标题，通常是「属性 · 职业」这类摘要。 */
    subtitle?: string;
    /** 右侧徽标内容，通常是稀有度；可以是节点以便使用图标。 */
    badge?: ReactNode;
}

/**
 * 超过这个条目数就退回单列并启用虚拟化。
 *
 * 网格能一屏铺开更多条目，但全量渲染上千个节点会让每次搜索/筛选都重排整个
 * 列表（物品模块五千多条，实测输入延迟到秒级）。阈值取得比一屏网格能显示的
 * 条目数（约 12-16）高不少，让常见的中等列表都保留网格。
 */
const VIRTUALIZE_THRESHOLD = 200;

/** 与实际渲染行高保持一致，虚拟化靠它计算滚动位置。 */
const ROW_HEIGHT = 52;

/**
 * 超过这个选项数就从按钮组改为下拉多选。
 * 物品分类有近百种，全铺成按钮会把列表挤出视口。
 */
const DROPDOWN_THRESHOLD = 12;

/** 把多选集合与选项的 values 数组互转。一个选项可能对应多个原始值。 */
function toSelectedKeys(options: readonly FacetOption[], selected: Set<string>): Set<string> {
    const keys = new Set<string>();
    options.forEach((option, index) => {
        if (option.values.some(value => selected.has(value))) keys.add(String(index));
    });
    return keys;
}

function fromSelectedKeys(options: readonly FacetOption[], keys: Iterable<string>): Set<string> {
    const values = new Set<string>();
    for (const key of keys) {
        const option = options[Number(key)];
        option?.values.forEach(value => values.add(value));
    }
    return values;
}

/** 一组筛选控件。空集合表示「全部」。 */
function FacetGroup({
    facet,
    selected,
    onChange
}: {
    facet: FacetOptions;
    selected: Set<string>;
    onChange: (next: Set<string>) => void;
}) {
    const { t } = useI18n();
    if (facet.options.length === 0) return null;

    const allLabel = t('common.all', undefined, '全部');
    const selectedKeys = toSelectedKeys(facet.options, selected);

    const handleChange = (keys: Selection) => {
        if (keys === 'all') {
            onChange(new Set(facet.options.flatMap(option => option.values)));
            return;
        }
        onChange(fromSelectedKeys(facet.options, [...keys].map(String)));
    };

    if (facet.options.length > DROPDOWN_THRESHOLD) {
        const summary =
            selectedKeys.size === 0
                ? undefined
                : facet.options
                      .filter((_, index) => selectedKeys.has(String(index)))
                      .map(option => option.label)
                      .join('、');

        return (
            <Select
                // placeholder 会在未选中时显示，不能与 Label 重复，用「全部」表意
                placeholder={allLabel}
                selectionMode="multiple"
                value={[...selectedKeys]}
                onChange={value => {
                    const keys = Array.isArray(value) ? value : value === null ? [] : [value];
                    onChange(fromSelectedKeys(facet.options, keys.map(String)));
                }}
            >
                <Label className="text-xs font-medium text-muted">{facet.label}</Label>
                <Select.Trigger>
                    <Select.Value>{summary}</Select.Value>
                    <Select.Indicator />
                </Select.Trigger>
                <Select.Popover>
                    <ListBox>
                        {facet.options.map((option, index) => (
                            <ListBox.Item key={option.label} id={String(index)} textValue={option.label}>
                                <Label>{option.content ?? option.label}</Label>
                                <ListBox.ItemIndicator />
                            </ListBox.Item>
                        ))}
                    </ListBox>
                </Select.Popover>
            </Select>
        );
    }

    return (
        <div className="space-y-1.5">
            <p className="text-xs font-medium text-muted">{facet.label}</p>
            <ToggleButtonGroup
                className="flex flex-wrap justify-start gap-1.5"
                selectedKeys={selectedKeys}
                selectionMode="multiple"
                onSelectionChange={handleChange}
            >
                {facet.options.map((option, index) => (
                    <ToggleButton key={option.label} aria-label={option.label} id={String(index)} size="sm">
                        {option.content ?? option.label}
                    </ToggleButton>
                ))}
            </ToggleButtonGroup>
        </div>
    );
}

/**
 * 「搜索 + 多维筛选 + 条目列表」面板。
 *
 * 角色、武器、敌人、物品等模块的左栏结构一致，统一在这里实现，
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

    const renderItem = (item: EntityListItem) => (
        <ListBox.Item
            id={item.id}
            textValue={item.name}
            // item 级 onAction：每次点击/回车都触发，不受选中态影响，
            // 重复点击当前条目或从详情切换条目都能正常导航
            onAction={() => onSelect(item.id)}
            // onClick 兜底：某些情况下 onAction 可能不触发（如 react-aria
            // selection 状态异常），用 onClick 确保导航可靠
            onClick={() => {
                if (item.id !== activeId) onSelect(item.id);
            }}
        >
            {/* 没有图标的模块（如奖章分类）不占位，否则 Fallback 的首字会与名称重复 */}
            {item.icon ? (
                <Avatar size="sm">
                    {/* 懒加载 + 异步解码：列表可能有上千项，避免一次性抢占全部连接 */}
                    <Avatar.Image
                        alt=""
                        decoding="async"
                        loading="lazy"
                        src={client.dataSource.resolveImageUrl(item.icon)}
                    />
                    <Avatar.Fallback>{item.name.slice(0, 1)}</Avatar.Fallback>
                </Avatar>
            ) : null}
            <div className="flex min-w-0 flex-col">
                <Label className="truncate">{item.name}</Label>
                {item.subtitle ? <span className="truncate text-xs text-muted">{item.subtitle}</span> : null}
            </div>
            {item.badge ? (
                <Chip className="ml-auto shrink-0" size="sm" variant="secondary">
                    {item.badge}
                </Chip>
            ) : null}
        </ListBox.Item>
    );

    const listBox = (className: string) => (
        <ListBox
            aria-label={listLabel}
            className={className}
            items={items}
            selectedKeys={activeId ? [activeId] : []}
            selectionMode="single"
            disallowEmptySelection
        >
            {renderItem}
        </ListBox>
    );

    let listContent: ReactNode;
    if (items.length === 0) {
        listContent = <p className="p-6 text-center text-sm text-muted">{emptyText}</p>;
    } else if (items.length > VIRTUALIZE_THRESHOLD) {
        // 超大列表（物品有五千多条）必须虚拟化：全量渲染会让每次搜索/筛选
        // 都重排上千个节点，输入延迟到秒级。
        //
        // 代价是退回单列 —— react-aria 的 ListLayout 是单列模型，按 rowHeight
        // 逐行定位，套到多列网格上会条目重叠、滚动高度算错；而 GridLayout 面向
        // GridList，不适配 ListBox 的语义。宁可在超大列表上牺牲列数，
        // 也不能牺牲可用性。
        listContent = (
            <Virtualizer layout={ListLayout} layoutOptions={{ rowHeight: ROW_HEIGHT }}>
                {listBox('h-[45vh] gap-1 overflow-y-auto border-none bg-transparent p-2')}
            </Virtualizer>
        );
    } else {
        // 中小列表用网格：条目横向铺开，一屏能看到的条目数远多于单列。
        // auto-fill + minmax 让列数随宽度自适应，窄屏自动退回单列。
        listContent = listBox(
            'grid grid-cols-[repeat(auto-fill,minmax(15rem,1fr))] gap-1 border-none bg-transparent p-2'
        );
    }

    return (
        <div className="flex flex-col">
            {/* 筛选区横向排布：搜索占一行，各筛选维度并排流式换行 */}
            <div className="shrink-0 space-y-2 p-3">
                <SearchField aria-label={searchPlaceholder} value={filters.search} onChange={onSearchChange}>
                    <SearchField.Group>
                        <SearchField.SearchIcon />
                        <SearchField.Input placeholder={searchPlaceholder} />
                        <SearchField.ClearButton />
                    </SearchField.Group>
                </SearchField>

                {facets.length > 0 ? (
                    <div className="flex flex-wrap items-start gap-x-4 gap-y-2">
                        {facets.map(facet => (
                            <FacetGroup
                                key={facet.key}
                                facet={facet}
                                selected={filters.facets[facet.key] ?? new Set()}
                                onChange={values => onFacetChange(facet.key, values)}
                            />
                        ))}
                    </div>
                ) : null}
            </div>

            <Separator />

            {listContent}
        </div>
    );
}
