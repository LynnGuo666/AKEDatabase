import { useMemo, useState } from 'react';
import { Chip } from '../../ui/Chip';
import { Spinner } from '@heroui/react';
import { useI18n } from '../../i18n/context';
import { useRouter } from '../../router/context';
import { text } from '../../data/TableStore';
import { EntityListPanel } from '../shared/EntityListPanel';
import { ListDetailLayout } from '../shared/ListDetailLayout';
import { filterItems, useListFilters } from '../shared/useListFilters';
import { DetailSection } from '../shared/DetailSection';
import { useSnsTables, type SNSDialogRow, type SNSDialogOptionRow } from '../shared/useSnsTables';
import { useDialogPath, type DialogNode, type DialogOption } from '../shared/useDialogPath';
import { SnsMessageBubble, DialogChoiceButtons } from '../shared/SnsMessageBubble';
import { resolveSnsSpeaker } from '../shared/snsUtils';
import { useBakerContactList } from './useBakerData';

const FACET_KEYS: readonly string[] = [];

function ContactDetail({ contactId }: { contactId: string | null }) {
    const { t } = useI18n();
    const { tables, error: tablesError } = useSnsTables();
    const [selectedDialogId, setSelectedDialogId] = useState<string | null>(null);

    // 查找当前联系人的对话
    const dialogs = useMemo(() => {
        if (!tables || !contactId) return [];
        return Object.entries(tables.dialogs)
            .filter(([, row]) => row.chatId === contactId)
            .map(([dialogId, row]) => ({ dialogId, row: row as SNSDialogRow }));
    }, [tables, contactId]);

    const activeDialogId = selectedDialogId ?? dialogs[0]?.dialogId ?? null;
    const dialogRow = activeDialogId ? tables?.dialogs[activeDialogId] as SNSDialogRow | undefined : undefined;

    // 构建对话节点和选项
    const { nodes, options } = useMemo(() => {
        const contentData = dialogRow?.dialogContentData ?? {};
        const nodeMap: Record<string, DialogNode> = {};
        const optionMap: Record<string, DialogOption> = {};
        for (const [contentId, node] of Object.entries(contentData)) {
            nodeMap[contentId] = {
                contentId: node.contentId ?? contentId,
                preContentId: node.preContentId,
                contentType: node.contentType,
                text: node.content?.text,
                dialogOptionIds: node.dialogOptionIds,
                nextContentId: node.nextContentId,
                speaker: node.speaker
            };
            for (const optionId of node.dialogOptionIds ?? []) {
                const optRow = tables?.options[optionId] as SNSDialogOptionRow | undefined;
                if (optRow) {
                    optionMap[optionId] = {
                        id: optionId,
                        text: String(optRow.optionDesc?.text ?? optionId),
                        nextContentId: optRow.optionNextContentId ?? 0
                    };
                }
            }
        }
        return { nodes: nodeMap, options: optionMap };
    }, [dialogRow, tables]);

    const { path, selectOption } = useDialogPath(nodes, options);

    if (!contactId) {
        return <p className="py-16 text-center text-muted">{t('modules.baker.select', undefined, '请选择联系人')}</p>;
    }

    if (tablesError) return <p className="py-16 text-center text-danger">{tablesError.message}</p>;

    if (!tables) {
        return <Spinner className="mx-auto my-16" />;
    }

    if (dialogs.length === 0) {
        return <p className="py-16 text-center text-muted">{t('modules.baker.noDialogs', undefined, '暂无对话')}</p>;
    }

    return (
        <div className="space-y-4">
            {/* 对话选择器 */}
            {dialogs.length > 1 ? (
                <div className="flex flex-wrap gap-1.5">
                    {dialogs.map(({ dialogId, row }) => (
                        <Chip
                            key={dialogId}
                            size="sm"
                            variant={dialogId === activeDialogId ? 'primary' : 'secondary'}
                            className="cursor-pointer"
                            onClick={() => setSelectedDialogId(dialogId)}
                        >
                            {text(row.dialogId, dialogId)}
                        </Chip>
                    ))}
                </div>
            ) : null}

            {/* 对话内容 */}
            <DetailSection title={t('modules.baker.dialog', undefined, '对话')}>
                <div className="space-y-2">
                    {path.map((entry, index) => {
                        if (entry.kind === 'line') {
                            const node = entry.node;
                            const speaker = resolveSnsSpeaker(String(node.speaker ?? ''), tables.chats);
                            return (
                                <SnsMessageBubble
                                    key={index}
                                    message={{
                                        contentId: node.contentId,
                                        contentType: Number(node.contentType ?? 1),
                                        text: node.text,
                                        speakerId: speaker.id,
                                        speakerName: speaker.name,
                                        isSelf: speaker.isSelf
                                    }}
                                    chats={tables.chats}
                                />
                            );
                        }
                        return (
                            <DialogChoiceButtons
                                key={index}
                                options={entry.options}
                                selectedId={entry.selectedId}
                                onSelect={(optionId: string) => selectOption(entry.contentId, optionId)}
                            />
                        );
                    })}
                </div>
            </DetailSection>
        </div>
    );
}

export function BakerModule() {
    const { t } = useI18n();
    const { route, setEntry } = useRouter();
    const { data, error } = useBakerContactList();
    const { filters, setSearch, setFacet } = useListFilters(FACET_KEYS);

    const filtered = useMemo(
        () => filterItems(data?.contacts ?? [], filters, [], item => [item.name, item.chatId]),
        [data, filters]
    );

    const listItems = useMemo(
        () =>
            filtered.map(item => ({
                id: item.chatId,
                name: item.name,
                icon: item.icon,
                subtitle: item.chatType === 1 ? t('modules.baker.groupChat', undefined, '群聊') : undefined
            })),
        [filtered, t]
    );

    if (error) return <p className="p-6 text-center text-danger">{error.message}</p>;

    if (!data) {
        return (
            <div className="flex h-full items-center justify-center">
                <Spinner />
            </div>
        );
    }

    return (
        <ListDetailLayout
            detail={<ContactDetail contactId={route.id} />}
            list={
                <EntityListPanel
                    activeId={route.id}
                    emptyText={t('modules.baker.noMatches', undefined, '无匹配联系人')}
                    facets={[]}
                    filters={filters}
                    items={listItems}
                    listLabel={t('modules.baker.title', undefined, 'Baker')}
                    searchPlaceholder={t('modules.baker.search', undefined, '搜索联系人（名称/ID）')}
                    onFacetChange={setFacet}
                    onSearchChange={setSearch}
                    onSelect={setEntry}
                />
            }
            listTitle={t('modules.baker.select', undefined, '请选择联系人')}
            selectionId={route.id}
        />
    );
}
