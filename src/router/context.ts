import { createContext, useContext } from 'react';

/**
 * 路由状态。
 *
 * 沿用旧站点的 `?plugin=<模块 id>&id=<条目 id>` 形式，保证已经分享出去的
 * 深链接继续可用。`plugin` 为 null 表示首页。
 */
export interface RouteState {
    plugin: string | null;
    id: string | null;
}

export interface RouterContextValue {
    route: RouteState;
    /** 打开模块（可带条目 id）。 */
    navigate: (plugin: string | null, id?: string | null) => void;
    /** 只更新当前模块内选中的条目。 */
    setEntry: (id: string | null) => void;
    /** 回到首页并清空 URL 参数。 */
    goHome: () => void;
}

export const RouterContext = createContext<RouterContextValue | null>(null);

export function useRouter(): RouterContextValue {
    const context = useContext(RouterContext);
    if (!context) throw new Error('useRouter 必须在 <RouterProvider> 内使用');
    return context;
}

export function readRouteFromLocation(): RouteState {
    const params = new URLSearchParams(window.location.search);
    return {
        plugin: params.get('plugin') || null,
        id: params.get('id') || null
    };
}

export function buildUrl(route: RouteState): string {
    const params = new URLSearchParams();
    if (route.plugin) params.set('plugin', route.plugin);
    if (route.id) params.set('id', route.id);
    const query = params.toString();
    return window.location.pathname + (query ? `?${query}` : '');
}
