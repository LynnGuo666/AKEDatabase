import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { DataClient } from './DataClient';
import { TableStore } from './TableStore';
import { DataContext, type DataContextValue } from './context';
import { useI18n } from '../i18n/context';
import type { BootstrapVersion, DataSourceState } from './types';

/**
 * DataClient 与 TableStore 的单例。
 *
 * 两者的构造都有副作用（打开 IndexedDB、拉取版本清单），且持有内存缓存，
 * 整个会话只应存在一份。不能用 useMemo 承载 —— useMemo 不保证只执行一次
 * （StrictMode 双调用、并发渲染重试都会重跑），那会导致 manifest.json 被
 * 重复请求、缓存被割裂。
 */
let sharedClient: DataClient | null = null;
let sharedTables: TableStore | null = null;

function getSharedInstances(bootstrap: BootstrapVersion, forceRefreshTimestamp: string, tableLanguage: string) {
    if (!sharedClient) {
        sharedClient = new DataClient(bootstrap, forceRefreshTimestamp);
    }
    if (!sharedTables) {
        sharedTables = new TableStore(sharedClient, tableLanguage);
    }
    return { client: sharedClient, tables: sharedTables };
}

export function DataProvider({
    bootstrap,
    forceRefreshTimestamp = '',
    children
}: {
    bootstrap: BootstrapVersion;
    forceRefreshTimestamp?: string;
    children: ReactNode;
}) {
    const { info } = useI18n();

    // useRef 保证首次渲染就拿到实例，且后续渲染不再重建
    const instances = useRef<{ client: DataClient; tables: TableStore } | null>(null);
    if (!instances.current) {
        instances.current = getSharedInstances(bootstrap, forceRefreshTimestamp, info.table);
    }
    const { client, tables } = instances.current;

    const [state, setState] = useState<DataSourceState | null>(() => client.dataSource.getState());
    const [error, setError] = useState<Error | null>(null);

    // TableStore 的缓存按语言分键，切语言只需更新它内部的语言标记
    useEffect(() => {
        tables.setLanguage(info.table);
    }, [tables, info.table]);

    useEffect(() => {
        let cancelled = false;
        client.dataSource.ready.then(
            next => {
                if (!cancelled) setState(next);
            },
            (reason: unknown) => {
                if (cancelled) return;
                setError(reason instanceof Error ? reason : new Error(String(reason)));
            }
        );
        return () => {
            cancelled = true;
        };
    }, [client]);

    const value = useMemo<DataContextValue>(
        () => ({ client, tables, state, error }),
        [client, tables, state, error]
    );

    return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}
