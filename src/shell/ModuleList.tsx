import { useMemo } from 'react';
import { ListBox, ScrollShadow } from '@heroui/react';
import { useI18n } from '../i18n/context';
import { UiIcon, type IconComponent } from '../ui/icons';
import type { ModuleDefinition } from '../modules/types';

interface ModuleItem {
    id: string;
    icon: IconComponent;
    title: string;
    hidden: boolean;
}

/**
 * 模块导航列表。
 *
 * 桌面侧栏与移动端抽屉共用。用 ListBox 而不是一堆 div，可以直接获得键盘
 * 导航、焦点管理与选中语义。
 */
export function ModuleList({
    modules,
    activeId,
    onSelect
}: {
    modules: readonly ModuleDefinition[];
    activeId: string | null;
    onSelect: (id: string) => void;
}) {
    const { t } = useI18n();

    /**
     * 把译文预先算进列表项。
     *
     * ListBox 的集合按 `items` 引用缓存，如果直接在渲染函数里调 t()，
     * 语言包异步到达后集合不会重建，界面会一直停在翻译键上。
     */
    const items = useMemo<ModuleItem[]>(
        () =>
            modules.map(module => ({
                id: module.id,
                icon: module.icon,
                title: t(module.titleKey),
                hidden: Boolean(module.hidden)
            })),
        [modules, t]
    );

    if (items.length === 0) {
        return (
            <p className="px-4 py-5 text-center text-sm text-muted">
                {t('nav.noVisibleModules', undefined, '没有可显示的模块')}
            </p>
        );
    }

    return (
        <ScrollShadow className="flex-1">
            <ListBox
                aria-label={t('nav.moduleList', undefined, '模块列表')}
                className="gap-1 border-none bg-transparent p-2"
                items={items}
                selectedKeys={activeId ? [activeId] : []}
                selectionMode="single"
                // 用 onAction 而不是 onSelectionChange：选中态完全由路由驱动，
                // 重复点击同一项时 onSelectionChange 不会再触发，导航会失效。
                onAction={key => onSelect(String(key))}
            >
                {item => (
                    <ListBox.Item id={item.id} textValue={item.title}>
                        <item.icon aria-hidden="true" className="size-4 shrink-0" />
                        <span className="truncate">{item.title}</span>
                        {item.hidden ? (
                            <UiIcon.locked
                                aria-label={t('settings.showHidden', undefined, '隐藏模块')}
                                className="ml-auto size-3.5 shrink-0 text-muted"
                            />
                        ) : null}
                    </ListBox.Item>
                )}
            </ListBox>
        </ScrollShadow>
    );
}
