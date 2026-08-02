import { text } from '../../data/TableStore';
import type { TableRow } from '../../data/TableStore';

/**
 * SNS 对话工具函数（baker/mission 共用）。
 *
 * 迁移自旧版 plugin/js/baker.js (stickerUrl, speakerInfo) 和 mission.js (snsSpeaker)。
 */

/** 表情包每包的大小（游戏数据，更新时需手动同步）。 */
export const STICKER_PACK_SIZES = [16, 18, 20, 16, 16, 16, 16, 16];

/** 自身/管理员的 speakerId 集合。 */
export const SELF_SPEAKERS = new Set(['', 'endmin', 'player']);

const IMAGE_ROOT = '/public/images/assets/beyond/dynamicassets/gameplay/ui/sprites';

/**
 * 解析表情贴纸 URL。
 *
 * - `sns_sticker_NNN` → 直接路径
 * - `sns_emoji_NNN` → 用 STICKER_PACK_SIZES 扣减法定位包，转为 `sns_sticker_PP/sns_sticker_PP_II.png`
 */
export function resolveStickerUrl(resourceId: string): string {
    const resource = String(resourceId || '').toLowerCase();
    if (/^sns_sticker_\d{3}$/.test(resource)) {
        return `${IMAGE_ROOT}/sns/sticker/${resource}.png`;
    }
    const emojiMatch = resource.match(/^sns_emoji_(\d{3})$/);
    if (!emojiMatch) return '';
    let index = Number(emojiMatch[1]);
    for (let packIndex = 0; packIndex < STICKER_PACK_SIZES.length; packIndex += 1) {
        const packSize = STICKER_PACK_SIZES[packIndex]!;
        if (index <= packSize) {
            const pack = String(packIndex + 1).padStart(2, '0');
            const item = String(index).padStart(2, '0');
            return `${IMAGE_ROOT}/sns/sticker/sns_sticker_${pack}/sns_sticker_${pack}_${item}.png`;
        }
        index -= packSize;
    }
    return '';
}

/**
 * 解析 SNS 说话人。
 *
 * @returns { id, name, isSelf }
 */
export function resolveSnsSpeaker(
    speakerId: string,
    chats: Record<string, { name?: unknown }>,
    characters?: Record<string, { name?: unknown }>,
    npcs?: Record<string, { name?: unknown }>
): { id: string; name: string; isSelf: boolean } {
    const raw = String(speakerId || '');
    if (SELF_SPEAKERS.has(raw)) {
        return { id: 'endmin', name: '管理员', isSelf: true };
    }
    const id = raw.replace(/^sns_(?:npc|chr)_/, '');
    const chatName = chats[raw]?.name;
    const charName = characters?.[id]?.name;
    const npcName = npcs?.[id]?.name;
    const name = text(chatName) || text(charName) || text(npcName) || id || raw;
    return { id: raw, name, isSelf: false };
}

/**
 * 解析对话头像 URL。
 *
 * 先查 CharacterTable/NpcTable 的 iconId，路径为 charremoteicon。
 */
export function resolveDialogueAvatar(
    speakerId: string,
    characters?: Record<string, { name?: unknown; iconId?: string }>,
    npcs?: Record<string, { name?: unknown; iconId?: string }>
): string {
    if (SELF_SPEAKERS.has(String(speakerId || ''))) {
        return `${IMAGE_ROOT}/charremoteicon/endmin.png`;
    }
    const id = String(speakerId).replace(/^sns_(?:npc|chr)_/, '');
    const iconId = characters?.[id]?.iconId || npcs?.[id]?.iconId || id;
    return `${IMAGE_ROOT}/charremoteicon/${iconId}.png`;
}

/** SNS 消息的 contentType 枚举。 */
export const SNS_CONTENT_TYPE = {
    TEXT: 1,
    IMAGE: 2,
    VIDEO: 4,
    VOICE: 5,
    ITEM: 6,
    SYSTEM: 7,
    STICKER: 9,
    CONTACT: 8,
    PROFILE: 10,
    SPECIAL: 11,
    MISSION: 12
} as const;

/** contentType → 标签。 */
export const CONTENT_LABELS: Record<number, string> = {
    [SNS_CONTENT_TYPE.VIDEO]: '视频消息',
    [SNS_CONTENT_TYPE.VOICE]: '语音消息',
    [SNS_CONTENT_TYPE.ITEM]: '物品附件',
    [SNS_CONTENT_TYPE.CONTACT]: '联系人名片',
    [SNS_CONTENT_TYPE.PROFILE]: '档案条目',
    [SNS_CONTENT_TYPE.SPECIAL]: '特殊消息',
    [SNS_CONTENT_TYPE.MISSION]: '关联任务'
};

/** SNS 聊天表行类型。 */
export interface SNSChatRow extends TableRow {
    name?: unknown;
    chatType?: number;
}
