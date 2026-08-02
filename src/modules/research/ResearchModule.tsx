import { useMemo } from 'react';
import { Label, ListBox, ScrollShadow, Separator, Spinner } from '@heroui/react';
import { useDataClient } from '../../data/context';
import { useI18n } from '../../i18n/context';
import { renderMarkdown } from '../../lib/markdown';
import { useRouter } from '../../router/context';
import { useSettings } from '../../settings/context';
import { ListDetailLayout } from '../shared/ListDetailLayout';
import { useResearchDoc, useResearchManifest, type ResearchDoc } from './useResearchData';

function DocContent({ doc }: { doc: ResearchDoc | null }) {
    const { t } = useI18n();
    const client = useDataClient();
    const { markdown, error } = useResearchDoc(doc);

    const content = useMemo(
        () =>
            markdown === null
                ? null
                : renderMarkdown(markdown, {
                      // 文档里的图片是 public/images/** 相对路径，需要解析到数据域
                      resolveImage: src =>
                          client.dataSource.resolveImageUrl(src.startsWith('/') ? src : `/${src}`)
                  }),
        [markdown, client]
    );

    if (!doc) {
        return (
            <p className="py-16 text-center text-muted">
                {t('modules.research.select', undefined, '请选择文档')}
            </p>
        );
    }

    if (error) return <p className="py-16 text-center text-danger">{error.message}</p>;

    if (content === null) {
        return (
            <div className="flex h-40 items-center justify-center">
                <Spinner />
            </div>
        );
    }

    return (
        <article className="min-w-0 space-y-3 leading-relaxed">
            <h2 className="text-2xl font-semibold">{doc.name}</h2>
            {doc.summary ? <p className="text-muted">{doc.summary}</p> : null}
            <Separator className="my-4" />
            {content}
        </article>
    );
}

export function ResearchModule() {
    const { t } = useI18n();
    const { route, setEntry } = useRouter();
    const { settings } = useSettings();
    const { categories, error } = useResearchManifest({
        showHidden: settings.showHidden,
        unlockedTokens: settings.unlockedTokens
    });

    const active = useMemo(() => {
        for (const group of categories ?? []) {
            const found = group.docs.find(doc => doc.id === route.id);
            if (found) return found;
        }
        return null;
    }, [categories, route.id]);

    if (error) return <p className="p-6 text-center text-danger">{error.message}</p>;

    if (!categories) {
        return (
            <div className="flex h-full items-center justify-center">
                <Spinner />
            </div>
        );
    }

    const list = (
        <ScrollShadow className="h-full min-h-0">
            <div className="space-y-4 p-3">
                {categories.map(group => (
                    <section key={group.category}>
                        <p className="px-2 pb-1 text-xs font-medium text-muted">{group.category}</p>
                        <ListBox
                            aria-label={group.category}
                            className="gap-1 border-none bg-transparent p-0"
                            items={group.docs}
                            selectedKeys={route.id ? [route.id] : []}
                            selectionMode="single"
                            // 选中态由路由驱动，导航走 onAction
                            onAction={key => setEntry(String(key))}
                        >
                            {doc => (
                                <ListBox.Item id={doc.id} textValue={doc.name}>
                                    <div className="flex min-w-0 flex-col">
                                        <Label className="truncate">{doc.name}</Label>
                                        {doc.summary ? (
                                            <span className="truncate text-xs text-muted">{doc.summary}</span>
                                        ) : null}
                                    </div>
                                </ListBox.Item>
                            )}
                        </ListBox>
                    </section>
                ))}
            </div>
        </ScrollShadow>
    );

    return (
        <ListDetailLayout
            detail={<DocContent doc={active} />}
            list={list}
            listTitle={t('modules.research.select', undefined, '请选择文档')}
            hasSelection={Boolean(route.id)}
        />
    );
}
