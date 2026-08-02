import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useSettings } from '../settings/context';
import {
    RouterContext,
    buildUrl,
    readRouteFromLocation,
    type RouteState,
    type RouterContextValue
} from './context';

export function RouterProvider({ children }: { children: ReactNode }) {
    const { settings } = useSettings();
    const [route, setRoute] = useState<RouteState>(readRouteFromLocation);

    // 支持浏览器前进/后退
    useEffect(() => {
        const onPopState = () => setRoute(readRouteFromLocation());
        window.addEventListener('popstate', onPopState);
        return () => window.removeEventListener('popstate', onPopState);
    }, []);

    /**
     * 同步地址栏。关闭“保持 URL 同步”时只更新内部状态，地址栏保持干净 ——
     * 用 replaceState 而非 pushState，与旧实现一致（避免污染后退历史）。
     */
    const syncUrl = useCallback(
        (next: RouteState) => {
            if (!settings.keepUrlSync) return;
            history.replaceState(null, '', buildUrl(next));
        },
        [settings.keepUrlSync]
    );

    const navigate = useCallback(
        (plugin: string | null, id: string | null = null) => {
            const next: RouteState = { plugin, id };
            setRoute(next);
            syncUrl(next);
        },
        [syncUrl]
    );

    const setEntry = useCallback(
        (id: string | null) => {
            setRoute(current => {
                const next = { ...current, id };
                syncUrl(next);
                return next;
            });
        },
        [syncUrl]
    );

    const goHome = useCallback(() => {
        setRoute({ plugin: null, id: null });
        // 回首页总是清掉参数，即使关闭了 URL 同步也不该留下上个模块的参数
        history.replaceState(null, '', window.location.pathname);
    }, []);

    const value = useMemo<RouterContextValue>(
        () => ({ route, navigate, setEntry, goHome }),
        [route, navigate, setEntry, goHome]
    );

    return <RouterContext.Provider value={value}>{children}</RouterContext.Provider>;
}
