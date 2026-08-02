import { useEffect, useState } from 'react';
import { useDataClient } from '../../data/context';
import { useI18n } from '../../i18n/context';

/** `public/<语言>/research/manifest.json` 的条目。 */
export interface ResearchDoc {
    id: string;
    name: string;
    contentFile: string;
    hidden?: boolean;
    priority: number;
    category: string;
    categoryOrder: number;
    summary?: string;
    /** 需要访问令牌解锁；未解锁时不出现在列表中。 */
    token?: string;
}

/** 按分类归组后的文档，供侧栏分节展示。 */
export interface ResearchCategory {
    category: string;
    order: number;
    docs: ResearchDoc[];
}

export function useResearchManifest(options: {
    showHidden: boolean;
    unlockedTokens: readonly string[];
}): { categories: ResearchCategory[] | null; error: Error | null } {
    const client = useDataClient();
    const { info } = useI18n();
    const [categories, setCategories] = useState<ResearchCategory[] | null>(null);
    const [error, setError] = useState<Error | null>(null);
    const { showHidden, unlockedTokens } = options;

    useEffect(() => {
        let cancelled = false;

        void (async () => {
            try {
                const docs = await client.json<ResearchDoc[]>(`/public/${info.directory}/research/manifest.json`);
                if (cancelled) return;

                const visible = docs.filter(doc => {
                    if (doc.hidden && !showHidden) return false;
                    if (doc.token && !unlockedTokens.includes(doc.token)) return false;
                    return true;
                });

                const byCategory = new Map<string, ResearchCategory>();
                for (const doc of visible) {
                    const existing = byCategory.get(doc.category);
                    if (existing) existing.docs.push(doc);
                    else byCategory.set(doc.category, { category: doc.category, order: doc.categoryOrder, docs: [doc] });
                }

                const grouped = [...byCategory.values()]
                    .sort((a, b) => a.order - b.order || a.category.localeCompare(b.category, 'zh-Hans'))
                    .map(group => ({
                        ...group,
                        docs: group.docs.sort((a, b) => a.priority - b.priority)
                    }));

                setCategories(grouped);
            } catch (reason) {
                if (cancelled) return;
                setError(reason instanceof Error ? reason : new Error(String(reason)));
            }
        })();

        return () => {
            cancelled = true;
        };
    }, [client, info.directory, showHidden, unlockedTokens]);

    return { categories, error };
}

export function useResearchDoc(doc: ResearchDoc | null) {
    const client = useDataClient();
    const [markdown, setMarkdown] = useState<string | null>(null);
    const [error, setError] = useState<Error | null>(null);

    useEffect(() => {
        if (!doc) {
            setMarkdown(null);
            return;
        }
        let cancelled = false;
        setMarkdown(null);
        setError(null);

        void (async () => {
            try {
                // manifest 里的路径不带前导斜杠，补上以走站点资源解析
                const path = doc.contentFile.startsWith('/') ? doc.contentFile : `/${doc.contentFile}`;
                const response = await client.fetch(path);
                if (!response.ok) throw new Error(`HTTP ${response.status}`);
                const content = await response.text();
                if (cancelled) return;
                setMarkdown(content);
            } catch (reason) {
                if (cancelled) return;
                setError(reason instanceof Error ? reason : new Error(String(reason)));
            }
        })();

        return () => {
            cancelled = true;
        };
    }, [client, doc]);

    return { markdown, error };
}
