import { useMemo } from 'react';
import { Spinner } from '@heroui/react';
import { useI18n } from '../../i18n/context';
import { useRouter } from '../../router/context';
import { EntityListPanel } from '../shared/EntityListPanel';
import { ListDetailLayout } from '../shared/ListDetailLayout';
import { DetailSection } from '../shared/DetailSection';
import { useSnsTables } from '../shared/useSnsTables';
import { useDialogPath } from '../shared/useDialogPath';
import { SnsMessageBubble, DialogChoiceButtons } from '../shared/SnsMessageBubble';
import { resolveSnsSpeaker } from '../shared/snsUtils';
import { filterItems, useListFilters } from '../shared/useListFilters';
import { useMissionList } from './useMissionData';

const FACET_KEYS: readonly string[] = [];

function MissionDetail({ missionId }: { missionId: string | null }) {
    const { t } = useI18n();
    const { tables, error: tablesError } = useSnsTables();

    // 查找与此任务相关的 SNS 对话
    const snsDialogs = useMemo(() => {
        if (!tables || !missionId) return [];
        return Object.entries(tables.dialogs)
            .filter(([, row]) => row.relatedMissionId === missionId || row.dialogId?.startsWith(`sns_${missionId}_`))
            .map(([dialogId, row]) => ({ dialogId, row }));
    }, [tables, missionId]);

    if (!missionId) {
        return <p className="py-16 text-center text-muted">{t('modules.mission.select', undefined, '请选择任务')}</p>;
    }

    if (tablesError) return <p className="py-16 text-center text-danger">{tablesError.message}</p>;

    if (!tables) {
        return <Spinner className="mx-auto my-16" />;
    }

    if (snsDialogs.length === 0) {
        return (
            <p className="py-16 text-center text-muted">
                {t('modules.mission.noDialogs', undefined, '暂无对话数据')}
            </p>
        );
    }

    return (
        <div className="space-y-4">
            {snsDialogs.map(({ dialogId, row }) => {
                const contentData = row.dialogContentData ?? {};
                const nodes: Record<string, Parameters<typeof useDialogPath>[0][string]> = {};
                const options: Record<string, Parameters<typeof useDialogPath>[1][string]> = {};
                for (const [contentId, node] of Object.entries(contentData)) {
                    nodes[contentId] = { ...node, contentId: node.contentId ?? contentId } as never;
                    for (const optionId of node.dialogOptionIds ?? []) {
                        const optRow = tables.options[optionId];
                        if (optRow) {
                            options[optionId] = {
                                id: optionId,
                                text: String(optRow.optionDesc?.text ?? optionId),
                                nextContentId: optRow.optionNextContentId ?? 0
                            };
                        }
                    }
                }
                return <SnsDialogSection key={dialogId} nodes={nodes} options={options} chats={tables.chats} />;
            })}
        </div>
    );
}

function SnsDialogSection({
    nodes,
    options,
    chats
}: {
    nodes: Record<string, Parameters<typeof useDialogPath>[0][string]>;
    options: Record<string, Parameters<typeof useDialogPath>[1][string]>;
    chats: Parameters<typeof SnsMessageBubble>[0]['chats'];
}) {
    const { t } = useI18n();
    const { path, selectOption } = useDialogPath(nodes as never, options as never);

    return (
        <DetailSection title={t('modules.mission.snsDialog', undefined, 'SNS对话')}>
            <div className="space-y-2">
                {path.map((entry, index) => {
                    if (entry.kind === 'line') {
                        const node = entry.node;
                        const speaker = resolveSnsSpeaker(String(node.speaker ?? ''), chats ?? {});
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
                                chats={chats}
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
    );
}

export function MissionModule() {
    const { t } = useI18n();
    const { route, setEntry } = useRouter();
    const { missions, error } = useMissionList();
    const { filters, setSearch, setFacet } = useListFilters(FACET_KEYS);

    const filtered = useMemo(
        () => filterItems(missions ?? [], filters, [], item => [item.name, item.missionId]),
        [missions, filters]
    );

    const listItems = useMemo(
        () =>
            filtered.map(item => ({
                id: item.missionId,
                name: item.name,
                icon: '',
                subtitle: item.description
            })),
        [filtered]
    );

    if (error) return <p className="p-6 text-center text-danger">{error.message}</p>;

    if (!missions) {
        return (
            <div className="flex h-full items-center justify-center">
                <Spinner />
            </div>
        );
    }

    return (
        <ListDetailLayout
            detail={<MissionDetail missionId={route.id} />}
            list={
                <EntityListPanel
                    activeId={route.id}
                    emptyText={t('modules.mission.noMatches', undefined, '无匹配任务')}
                    facets={[]}
                    filters={filters}
                    items={listItems}
                    listLabel={t('modules.mission.title', undefined, '任务')}
                    searchPlaceholder={t('modules.mission.search', undefined, '搜索任务（名称/ID）')}
                    onFacetChange={setFacet}
                    onSearchChange={setSearch}
                    onSelect={setEntry}
                />
            }
            listTitle={t('modules.mission.select', undefined, '请选择任务')}
            hasSelection={Boolean(route.id)}
        />
    );
}
