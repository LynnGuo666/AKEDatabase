import { useEffect, useState } from 'react';
import { useTables } from '../../data/context';
import { gameIcon } from '../../data/icons';
import { text, type TableRow } from '../../data/TableStore';

/**
 * Baker 通讯模块数据层。
 *
 * 加载 SNS 聊天/对话/选项/话题表 + ItemTable。
 * 迁移自旧版 plugin/js/baker.js。
 */

export interface BakerContact {
    chatId: string;
    name: string;
    /** 聊天类型（0=私聊, 1=群聊）。 */
    chatType: number;
    icon: string;
    /** 对话数量。 */
    dialogCount: number;
}

export interface BakerContactList {
    contacts: BakerContact[];
}

interface SNSChatRow extends TableRow {
    name?: unknown;
    chatType?: number;
    iconId?: string;
}

export function useBakerContactList(): { data: BakerContactList | null; error: Error | null } {
    const tables = useTables();
    const [data, setData] = useState<BakerContactList | null>(null);
    const [error, setError] = useState<Error | null>(null);

    useEffect(() => {
        let cancelled = false;

        void (async () => {
            try {
                const [chatTable] = await Promise.all([
                    tables.table<SNSChatRow>('SNSChatTable')
                ]);
                if (cancelled) return;

                const contacts = Object.entries(chatTable)
                    .map(([chatId, row]) => ({
                        chatId,
                        name: text(row.name, chatId),
                        chatType: Number(row.chatType ?? 0),
                        icon: gameIcon.item(chatId, row.iconId),
                        dialogCount: 0
                    }))
                    .sort((a, b) => a.chatId.localeCompare(b.chatId, 'en'));

                setData({ contacts });
            } catch (reason) {
                if (cancelled) return;
                setError(reason instanceof Error ? reason : new Error(String(reason)));
            }
        })();

        return () => {
            cancelled = true;
        };
    }, [tables]);

    return { data, error };
}
