/**
 * 剥离译文里的装饰性 emoji。
 *
 * 历史文案把 emoji 直接写进了 i18n 数据（如「📘 AKEData 项目介绍」），
 * 而站点已统一使用矢量图标。改 14 份语言文件风险大且难以维护，
 * 因此在渲染时剥离，视觉由图标组件承担。
 *
 * 只处理装饰性用法：出现在首尾、或被空格包围的独立 emoji。
 * 句子中间用于强调的字符（如「左下角 ⚙️ 按钮」）也会被清掉多余空格，
 * 保持文案通顺。
 */

// 覆盖常见的 emoji 区段与变体选择符、零宽连接符
const EMOJI_PATTERN =
    /[\u{1F300}-\u{1FAFF}\u{1F000}-\u{1F2FF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0F}\u{200D}\u{20E3}]/gu;

export function stripEmoji(text: string): string {
    return text
        .replace(EMOJI_PATTERN, '')
        // emoji 移除后可能留下连续空格或首尾空格
        .replace(/\s{2,}/g, ' ')
        .trim();
}
