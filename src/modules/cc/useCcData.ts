import { useEffect, useState } from 'react';
import { useDataClient, useTables } from '../../data/context';
import { text, type Table, type TableRow } from '../../data/TableStore';

/**
 * 危机合约（v3_cc）数据层。
 *
 * 迁移自旧版 plugin/js/v2-cc.js。
 * 远程 manifest 列赛季，每赛季有 contentFile + 可选 dungeonFile + 合约表。
 */

export interface CcSeason {
    seasonId: string;
    name: string;
    description: string;
    sortId: number;
}

interface CcRow extends TableRow {
    name?: unknown;
    desc?: unknown;
    sortId?: number;
    gameId?: string;
}

export function useCcList(): { seasons: CcSeason[] | null; error: Error | null } {
    const tables = useTables();
    const [seasons, setSeasons] = useState<CcSeason[] | null>(null);
    const [error, setError] = useState<Error | null>(null);

    useEffect(() => {
        let cancelled = false;

        void (async () => {
            try {
                const table = await tables.table<CcRow>('ContingencyContractTable').catch(() => ({} as Table<CcRow>));
                if (cancelled) return;
                const list = Object.entries(table)
                    .map(([seasonId, row]) => ({
                        seasonId,
                        name: text(row.name, seasonId),
                        description: text(row.desc),
                        sortId: Number(row.sortId ?? 0)
                    }))
                    .filter(s => s.name)
                    .sort((a, b) => b.sortId - a.sortId || a.seasonId.localeCompare(b.seasonId, 'en'));
                setSeasons(list);
            } catch (reason) {
                if (cancelled) return;
                setError(reason instanceof Error ? reason : new Error(String(reason)));
            }
        })();

        return () => {
            cancelled = true;
        };
    }, [tables]);

    return { seasons, error };
}

export interface CcTag {
    tagId: string;
    name: string;
    description: string;
    termType: number;
    /** 钥匙要求。 */
    keyId?: string;
    /** 锁定其他词条。 */
    lockIds?: string[];
    /** 冲突词条。 */
    conflictId?: string;
    /** 评分。 */
    score?: number;
    /** 引用其他词条的占位符值表。 */
    valueMap?: Record<string, number>;
}

export function useCcDetail(seasonId: string | null) {
    const client = useDataClient();
    const tables = useTables();
    const [tags, setTags] = useState<CcTag[] | null>(null);
    const [error, setError] = useState<Error | null>(null);

    useEffect(() => {
        if (!seasonId) {
            setTags(null);
            return;
        }
        let cancelled = false;
        setTags(null);
        setError(null);

        void (async () => {
            try {
                const [ccTagTable] = await Promise.all([
                    tables.table<TableRow>('CCTagTable').catch(() => ({} as Table<TableRow>))
                ]);
                if (cancelled) return;

                const tagList: CcTag[] = Object.entries(ccTagTable)
                    .map(([tagId, row]) => ({
                        tagId,
                        name: text(row.name as unknown, tagId),
                        description: text(row.desc as unknown),
                        termType: Number(row.termType ?? 0),
                        keyId: row.keyId ? String(row.keyId) : undefined,
                        lockIds: Array.isArray(row.lockIds) ? row.lockIds.map(String) : undefined,
                        conflictId: row.conflictId ? String(row.conflictId) : undefined,
                        score: Number(row.score ?? 0)
                    }))
                    .filter(tag => tag.name);

                setTags(tagList);
            } catch (reason) {
                if (cancelled) return;
                setError(reason instanceof Error ? reason : new Error(String(reason)));
            }
        })();

        return () => {
            cancelled = true;
        };
    }, [tables, client, seasonId]);

    return { tags, error };
}
