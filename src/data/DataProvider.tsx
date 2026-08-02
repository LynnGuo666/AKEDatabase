import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { DataClient } from './DataClient';
import { TableStore } from './TableStore';
import { DataContext, type DataContextValue } from './context';
import { useI18n } from '../i18n/context';
import type { BootstrapVersion, DataSourceState } from './types';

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

    // DataClient 持有 IndexedDB 连接与内存缓存，整个会话只应创建一次
    const client = useMemo(
        () => new DataClient(bootstrap, forceRefreshTimestamp),
        [bootstrap, forceRefreshTimestamp]
    );
    // TableStore 的缓存按语言分键，切语言只需更新它内部的语言标记
    const tables = useMemo(() => new TableStore(client, info.table), [client, info.table]);

    const [state, setState] = useState<DataSourceState | null>(null);
    const [error, setError] = useState<Error | null>(null);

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
