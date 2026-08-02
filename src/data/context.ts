import { createContext, useContext } from 'react';
import type { DataClient } from './DataClient';
import type { TableStore } from './TableStore';
import type { DataSourceState } from './types';

export interface DataContextValue {
    client: DataClient;
    /** TableCfg 访问层，已绑定当前界面语言。 */
    tables: TableStore;
    /** 数据源初始化完成前为 null，此时不应发起数据请求。 */
    state: DataSourceState | null;
    error: Error | null;
}

export const DataContext = createContext<DataContextValue | null>(null);

export function useDataContext(): DataContextValue {
    const context = useContext(DataContext);
    if (!context) throw new Error('useDataContext 必须在 <DataProvider> 内使用');
    return context;
}

export function useDataClient(): DataClient {
    return useDataContext().client;
}

export function useTables(): TableStore {
    return useDataContext().tables;
}
