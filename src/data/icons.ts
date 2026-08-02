/** 游戏图标路径构造。路径规则来自 R2 上 images 的实际目录结构，不要随意改写。 */

const ICON_ROOT = '/public/images/assets/beyond/dynamicassets/gameplay/ui/sprites';

export const gameIcon = {
    character: (charId: string) => `${ICON_ROOT}/charremoteicon/icon_${charId}.png`,
    weapon: (weaponId: string, iconId?: string) => `${ICON_ROOT}/itemiconbig/${iconId || weaponId}.png`,
    enemy: (templateId: string) => `${ICON_ROOT}/monstericonbig/${templateId}.png`,
    item: (itemId: string, iconId?: string) => `${ICON_ROOT}/itemiconbig/${iconId || itemId}.png`,
    equip: (suitId: string, iconId?: string) => `${ICON_ROOT}/itemiconbig/${iconId || suitId}.png`
};
