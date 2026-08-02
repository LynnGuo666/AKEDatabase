import { useMemo } from 'react';
import { ScrollShadow } from '@heroui/react';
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
 * 桌面侧栏与移动端抽屉共用。
 *
 * 用原生 button 而非 react-aria ListBox：ListBox 的 selection/action 机制
 * 在详情页渲染后会出现点击无响应的问题（react-aria-components 1.19），
 * 改用 button 直接绑定 onClick 确保导航在任何状态下都可靠。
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
            <nav aria-label={t('nav.moduleList', undefined, '模块列表')} className="flex flex-col gap-1 p-2">
                {items.map(item => {
                    const isActive = item.id === activeId;
                    const Icon = item.icon;
                    return (
                        <button
                            key={item.id}
                            type="button"
                            aria-current={isActive ? 'page' : undefined}
                            aria-pressed={isActive}
                            onClick={() => onSelect(item.id)}
                            className={`flex min-h-[44px] items-center gap-2.5 rounded-medium px-3 py-2 text-left text-sm transition-colors hover:bg-surface-hover ${
                                isActive ? 'bg-surface-active font-medium' : 'text-foreground'
                            }`}
                        >
                            <Icon aria-hidden="true" className="size-4 shrink-0" />
                            <span className="min-w-0 flex-1 truncate">{item.title}</span>
                            {item.hidden ? (
                                <UiIcon.locked
                                    aria-label={t('settings.showHidden', undefined, '隐藏模块')}
                                    className="size-3.5 shrink-0 text-muted"
                                />
                            ) : null}
                        </button>
                    );
                })}
            </nav>
        </ScrollShadow>
    );
}
