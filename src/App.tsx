import { Suspense, useMemo, useState } from 'react';
import { Button, Drawer, Separator, Spinner } from '@heroui/react';
import { DataProvider } from './data/DataProvider';
import { useDataContext } from './data/context';
import type { BootstrapVersion } from './data/types';
import { I18nProvider } from './i18n/I18nProvider';
import { useI18n } from './i18n/context';
import { MODULES } from './modules/registry';
import { filterVisibleModules } from './modules/types';
import { RouterProvider } from './router/RouterProvider';
import { useRouter } from './router/context';
import { SettingsProvider } from './settings/SettingsProvider';
import { useSettings } from './settings/context';
import { DataLoadProgress } from './shell/DataLoadProgress';
import { HomePage } from './shell/HomePage';
import { ModuleList } from './shell/ModuleList';
import { NotFoundPage } from './shell/NotFoundPage';
import { SettingsModal } from './shell/SettingsModal';
import { TipModal } from './shell/TipModal';
import { ThemeProvider } from './theme/ThemeProvider';
import { UiIcon } from './ui/icons';

function Shell() {
    const { t } = useI18n();
    const { settings } = useSettings();
    const { route, navigate, goHome } = useRouter();
    const { error } = useDataContext();

    const [isSettingsOpen, setSettingsOpen] = useState(false);
    const [isTipOpen, setTipOpen] = useState(false);
    const [isMenuOpen, setMenuOpen] = useState(false);

    const visibleModules = useMemo(
        () =>
            filterVisibleModules(MODULES, {
                showHidden: settings.showHidden,
                unlockedTokens: settings.unlockedTokens
            }),
        [settings.showHidden, settings.unlockedTokens]
    );

    const activeModule = route.plugin ? MODULES.find(module => module.id === route.plugin) : null;
    // 模块存在但不在可见列表里（隐藏/未解锁）时，按 404 处理并给出提示
    const isBlocked = Boolean(route.plugin) && !visibleModules.some(module => module.id === route.plugin);

    const handleSelect = (id: string) => {
        navigate(id);
        setMenuOpen(false);
    };

    const renderContent = () => {
        if (error) {
            return (
                <div className="flex min-h-full items-center justify-center p-6 text-center">
                    <p className="text-danger">
                        {t('errors.startup', { message: error.message }, `启动失败：${error.message}`)}
                    </p>
                </div>
            );
        }
        if (!route.plugin) return <HomePage onShowTip={() => setTipOpen(true)} />;
        if (!activeModule || isBlocked) {
            return <NotFoundPage isHidden={Boolean(activeModule?.hidden)} onGoHome={goHome} />;
        }
        const ModuleComponent = activeModule.component;
        // 模块是 lazy() 加载的，需要 Suspense 边界承接首次加载
        return (
            <Suspense
                fallback={
                    <div className="flex h-full items-center justify-center">
                        <Spinner />
                    </div>
                }
            >
                <ModuleComponent />
            </Suspense>
        );
    };

    const sidebarFooter = (
        <div className="flex items-center gap-1 p-2">
            <Button
                aria-label={t('settings.title', undefined, '全局设置')}
                size="sm"
                variant="ghost"
                onPress={() => setSettingsOpen(true)}
            >
                <UiIcon.settings className="size-4" />
            </Button>
            {settings.showExportButton ? (
                <Button aria-label={t('nav.export', undefined, '导出长图')} size="sm" variant="ghost">
                    <UiIcon.export className="size-4" />
                </Button>
            ) : null}
        </div>
    );

    return (
        <div className="flex h-full">
            {/* 桌面侧栏 */}
            <aside className="hidden w-56 shrink-0 flex-col border-r border-border bg-surface md:flex">
                <button
                    className="flex items-center gap-2 px-5 py-6 text-left text-xl font-semibold transition-colors hover:bg-surface-hover"
                    title={t('nav.home', undefined, '返回起始页')}
                    type="button"
                    onClick={goHome}
                >
                    AKEData
                    <span className="rounded-full bg-accent px-2 py-0.5 text-xs font-normal text-accent-foreground">
                        Wiki
                    </span>
                </button>
                <Separator />
                <ModuleList activeId={route.plugin} modules={visibleModules} onSelect={handleSelect} />
                <Separator />
                {sidebarFooter}
            </aside>

            {/* 内容区 */}
            <main className="relative min-w-0 flex-1 overflow-y-auto pb-14 md:pb-0">{renderContent()}</main>

            {/* 移动端底部栏 */}
            <nav className="fixed inset-x-0 bottom-0 z-40 flex items-center justify-around border-t border-border bg-surface py-1.5 md:hidden">
                <Button
                    aria-label={t('nav.moduleList', undefined, '模块列表')}
                    variant="ghost"
                    onPress={() => setMenuOpen(true)}
                >
                    <UiIcon.menu className="size-5" />
                </Button>
                <Button aria-label={t('nav.home', undefined, '返回起始页')} variant="ghost" onPress={goHome}>
                    <UiIcon.home className="size-5" />
                </Button>
                <Button
                    aria-label={t('settings.title', undefined, '全局设置')}
                    variant="ghost"
                    onPress={() => setSettingsOpen(true)}
                >
                    <UiIcon.settings className="size-5" />
                </Button>
            </nav>

            {/* 移动端模块抽屉 */}
            <Drawer isOpen={isMenuOpen} onOpenChange={setMenuOpen}>
                <Drawer.Backdrop>
                    <Drawer.Content>
                        <Drawer.Dialog>
                            <Drawer.Handle />
                            <Drawer.Header>
                                <Drawer.Heading>{t('nav.selectModule', undefined, '选择模块')}</Drawer.Heading>
                            </Drawer.Header>
                            <Drawer.Body>
                                <ModuleList
                                    activeId={route.plugin}
                                    modules={visibleModules}
                                    onSelect={handleSelect}
                                />
                            </Drawer.Body>
                        </Drawer.Dialog>
                    </Drawer.Content>
                </Drawer.Backdrop>
            </Drawer>

            <SettingsModal isOpen={isSettingsOpen} onOpenChange={setSettingsOpen} />
            <TipModal isOpen={isTipOpen} onOpenChange={setTipOpen} />
            <DataLoadProgress />
        </div>
    );
}

export function App({
    bootstrap,
    forceRefreshTimestamp
}: {
    bootstrap: BootstrapVersion;
    forceRefreshTimestamp: string;
}) {
    return (
        <ThemeProvider>
            <I18nProvider>
                <SettingsProvider>
                    <DataProvider bootstrap={bootstrap} forceRefreshTimestamp={forceRefreshTimestamp}>
                        <RouterProvider>
                            <Shell />
                        </RouterProvider>
                    </DataProvider>
                </SettingsProvider>
            </I18nProvider>
        </ThemeProvider>
    );
}
