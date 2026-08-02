import { useEffect, useState } from 'react';
import { useTables } from '../../data/context';
import type { Table, TableRow } from '../../data/TableStore';

/**
 * 加载 SNS 相关表（baker/mission 共用）。
 *
 * 返回 chats / dialogs / options / topics 四张表。
 */

export interface SNSDialogRow extends TableRow {
    dialogId?: string;
    chatId?: string;
    relatedMissionId?: string;
    dialogContentData?: Record<string, {
        contentId?: number | string;
        preContentId?: number | string;
        contentType?: number;
        content?: { text?: string };
        dialogOptionIds?: string[];
        nextContentId?: number | string;
        speaker?: string;
    }>;
}

export interface SNSDialogOptionRow extends TableRow {
    optionDesc?: { text?: string };
    optionNextContentId?: number | string;
}

export interface SNSDialogTopicRow extends TableRow {
    topicName?: { text?: string };
    dialogIds?: string[];
}

export interface SNSChatTableRow extends TableRow {
    name?: unknown;
    chatType?: number;
}

export interface SnsTables {
    chats: Table<SNSChatTableRow>;
    dialogs: Table<SNSDialogRow>;
    options: Table<SNSDialogOptionRow>;
    topics: Table<SNSDialogTopicRow>;
}

export function useSnsTables(): { tables: SnsTables | null; error: Error | null } {
    const store = useTables();
    const [tables, setTables] = useState<SnsTables | null>(null);
    const [error, setError] = useState<Error | null>(null);

    useEffect(() => {
        let cancelled = false;

        void (async () => {
            try {
                const [chats, dialogs, options, topics] = await Promise.all([
                    store.table<SNSChatTableRow>('SNSChatTable'),
                    store.table<SNSDialogRow>('SNSDialogTable'),
                    store.table<SNSDialogOptionRow>('SNSDialogOptionTable'),
                    store.table<SNSDialogTopicRow>('SNSDialogTopicTable')
                ]);
                if (cancelled) return;
                setTables({ chats, dialogs, options, topics });
            } catch (reason) {
                if (cancelled) return;
                setError(reason instanceof Error ? reason : new Error(String(reason)));
            }
        })();

        return () => {
            cancelled = true;
        };
    }, [store]);

    return { tables, error };
}
