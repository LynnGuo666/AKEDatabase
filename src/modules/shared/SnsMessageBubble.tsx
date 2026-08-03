import { Chip } from '../../ui/Chip';
import { useDataClient } from '../../data/context';
import { useI18n } from '../../i18n/context';
import { RichText } from '../../lib/richtext';
import { text } from '../../data/TableStore';
import { resolveStickerUrl, SNS_CONTENT_TYPE, type SNSChatRow } from './snsUtils';

/**
 * SNS 消息气泡（baker/mission 共用）。
 *
 * 按 contentType 分发渲染：
 * 1=文字(RichText)、2=图片网格、4/5/6/8/10/12=附件卡片、7=系统消息、9=表情回应。
 *
 * 迁移自旧版 plugin/js/baker.js (renderNode)。
 */

export interface SNSMessage {
    contentId: string | number;
    contentType: number;
    /** 文字内容（contentType=1/7 时用）。 */
    text?: unknown;
    /** 图片列表（contentType=2 时用）。 */
    images?: string[];
    /** 附件参数（contentType=4-12 时用）。 */
    contentParam?: unknown[];
    contentParams?: string;
    /** 说话人。 */
    speakerId?: string;
    speakerName?: string;
    isSelf?: boolean;
}

export function SnsMessageBubble({
    message,
    chats
}: {
    message: SNSMessage;
    chats?: Record<string, SNSChatRow>;
}) {
    const { t } = useI18n();
    const client = useDataClient();

    const isSystem = message.contentType === SNS_CONTENT_TYPE.SYSTEM;
    const isSticker = message.contentType === SNS_CONTENT_TYPE.STICKER;

    // 系统消息居中
    if (isSystem) {
        return (
            <div className="py-1 text-center text-xs text-muted">
                {text(message.text) || t('modules.shared.systemMessage', undefined, '系统消息')}
            </div>
        );
    }

    // 表情回应
    if (isSticker) {
        let stickerUrl = '';
        try {
            const params = message.contentParams ? JSON.parse(message.contentParams) : {};
            stickerUrl = resolveStickerUrl(params.emojiResPath ?? '');
        } catch {
            // ignore
        }
        if (!stickerUrl) return null;
        return (
            <div className={`flex ${message.isSelf ? 'justify-end' : 'justify-start'}`}>
                <img
                    alt=""
                    className="size-16 rounded-medium object-contain"
                    decoding="async"
                    loading="lazy"
                    src={client.dataSource.resolveImageUrl(stickerUrl)}
                    onError={event => {
                        event.currentTarget.style.display = 'none';
                    }}
                />
            </div>
        );
    }

    const ATTACHMENT_TYPES: number[] = [
        SNS_CONTENT_TYPE.VIDEO,
        SNS_CONTENT_TYPE.VOICE,
        SNS_CONTENT_TYPE.ITEM,
        SNS_CONTENT_TYPE.CONTACT,
        SNS_CONTENT_TYPE.PROFILE,
        SNS_CONTENT_TYPE.SPECIAL,
        SNS_CONTENT_TYPE.MISSION
    ];
    const isAttachment = ATTACHMENT_TYPES.includes(message.contentType);

    const images = message.contentType === SNS_CONTENT_TYPE.IMAGE
        ? (message.contentParam ?? []).map((p: unknown) => `/public/images/assets/beyond/dynamicassets/gameplay/ui/sprites/sns/picture/${String(p)}.png`)
        : [];

    return (
        <div className={`flex gap-2 ${message.isSelf ? 'flex-row-reverse' : 'flex-row'}`}>
            <div className={`max-w-[75%] rounded-medium px-3 py-2 text-sm ${
                message.isSelf ? 'bg-accent text-accent-foreground' : 'bg-surface-secondary'
            }`}>
                {/* 文字消息 */}
                {message.contentType === SNS_CONTENT_TYPE.TEXT ? (
                    <div className="whitespace-pre-wrap">
                        <RichText text={text(message.text)} />
                    </div>
                ) : null}

                {/* 图片网格 */}
                {images.length > 0 ? (
                    <div className={`grid gap-1 ${images.length > 1 ? 'grid-cols-2' : 'grid-cols-1'}`}>
                        {images.map((img, index) => (
                            <img
                                key={index}
                                alt=""
                                className="max-h-40 rounded-medium object-cover"
                                decoding="async"
                                loading="lazy"
                                src={client.dataSource.resolveImageUrl(img)}
                                onError={event => {
                                    event.currentTarget.style.display = 'none';
                                }}
                            />
                        ))}
                    </div>
                ) : null}

                {/* 附件卡片 */}
                {isAttachment ? (
                    <AttachmentCard
                        type={message.contentType}
                        params={message.contentParam}
                        chats={chats}
                    />
                ) : null}
            </div>
        </div>
    );
}

/** 附件卡片（物品/联系人/档案/任务等）。 */
function AttachmentCard({
    type,
    params,
    chats
}: {
    type: number;
    params?: unknown[];
    chats?: Record<string, SNSChatRow>;
}) {
    const label = ({
        [SNS_CONTENT_TYPE.VIDEO]: '视频消息',
        [SNS_CONTENT_TYPE.VOICE]: '语音消息',
        [SNS_CONTENT_TYPE.ITEM]: '物品附件',
        [SNS_CONTENT_TYPE.CONTACT]: '联系人名片',
        [SNS_CONTENT_TYPE.PROFILE]: '档案条目',
        [SNS_CONTENT_TYPE.SPECIAL]: '特殊消息',
        [SNS_CONTENT_TYPE.MISSION]: '关联任务'
    } as Record<number, string>)[type] ?? '附件';

    if (type === SNS_CONTENT_TYPE.CONTACT && params?.[0] && chats) {
        const chatId = String(params[0]);
        const chat = chats[chatId];
        return (
            <Chip size="sm" variant="secondary">
                {text(chat?.name, chatId)}
            </Chip>
        );
    }

    return (
        <div className="flex items-center gap-2 rounded-medium border border-border p-2">
            <Chip size="sm" variant="secondary">{label}</Chip>
            {params?.[0] ? <span className="text-xs text-muted">{String(params[0])}</span> : null}
        </div>
    );
}

/** 对话选项按钮组。 */
export function DialogChoiceButtons({
    options,
    selectedId,
    onSelect
}: {
    options: { id: string; text: string }[];
    selectedId: string;
    onSelect: (optionId: string) => void;
}) {
    if (options.length <= 1) return null;
    return (
        <div className="flex flex-col gap-1.5 py-1">
            {options.map(option => (
                <button
                    key={option.id}
                    type="button"
                    onClick={() => onSelect(option.id)}
                    className={`rounded-medium border px-3 py-1.5 text-left text-sm transition-colors ${
                        option.id === selectedId
                            ? 'border-accent bg-accent/10 text-accent'
                            : 'border-border hover:bg-surface-hover'
                    }`}
                >
                    {option.text}
                </button>
            ))}
        </div>
    );
}
