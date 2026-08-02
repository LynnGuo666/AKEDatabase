import { Star } from '@gravity-ui/icons';

/**
 * 稀有度标签。
 *
 * 用 Star 图标而不是 `★` 字符 —— 与全站图标语言保持一致，
 * 且能通过 currentColor 跟随文字颜色、尺寸随字号缩放。
 */
export function RarityLabel({ rarity, className = '' }: { rarity: number; className?: string }) {
    if (!rarity) return null;
    return (
        <span className={`inline-flex items-center gap-0.5 tabular-nums ${className}`}>
            {rarity}
            <Star aria-hidden="true" className="size-3" />
        </span>
    );
}

/** 需要纯文本稀有度时（如筛选按钮文案、无障碍标签）使用。 */
export function rarityText(rarity: number): string {
    return `${rarity}★`;
}
