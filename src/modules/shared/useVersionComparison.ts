import { useDataContext } from '../../data/context';
import type { DataVersionEntry } from '../../data/types';
import { useSettings } from '../../settings/context';

/**
 * 版本差异对比用的基线版本。
 *
 * 只有同时满足「设置里开启版本差异」与「数据源能算出对比基线」
 * 时才返回基线版本，否则返回 null（模块按无差异渲染）。
 */
export function useVersionComparison(): DataVersionEntry | null {
    const { state } = useDataContext();
    const { settings } = useSettings();
    if (!settings.showVersionChanges) return null;
    return state?.comparison?.baseline ?? null;
}
