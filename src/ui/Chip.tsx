import { Chip as HeroChip } from '@heroui/react';
import type { ComponentProps } from 'react';

/**
 * 站内统一的 Chip。
 *
 * HeroUI v3 的 `Chip` 只在 children 恰好是单个 string / number 时才自动包
 * `Chip.Label`（见 @heroui/react 的 chip.js）。传入元素、或 `文案：{值}`
 * 这类多段 children 时，`chip__label` 的内边距就丢了，视觉上文字紧贴边缘。
 *
 * 这里统一补上 `Chip.Label`，调用方不必关心 children 的形状。
 */
export function Chip({ children, ...props }: ComponentProps<typeof HeroChip>) {
    return (
        <HeroChip {...props}>
            <HeroChip.Label>{children}</HeroChip.Label>
        </HeroChip>
    );
}
