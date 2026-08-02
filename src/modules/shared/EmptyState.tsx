import { Spinner } from '@heroui/react';
import type { ReactNode } from 'react';

/**
 * 统一的空状态 / 加载态 / 错误态展示。
 *
 * 各模块详情页在「未选中条目」「列表无匹配」「数据为空」「加载中」「出错」
 * 时复用，避免每个模块各写一套居中提示文案。
 *
 * 注意：HeroUI 自带同名的 `EmptyState` 组件（用于 NotFoundPage），
 * 本文件导出加 `Module` 前缀避免命名冲突。
 */

/** 未选中或无数据时的空状态。 */
export function ModuleEmptyState({
    icon,
    title,
    description
}: {
    icon?: ReactNode;
    title?: string;
    description?: string;
}) {
    return (
        <div className="flex flex-col items-center justify-center gap-2 py-16 text-center">
            {icon ? <div className="text-muted">{icon}</div> : null}
            {title ? <p className="text-sm font-medium">{title}</p> : null}
            {description ? (
                <p className="max-w-xs text-xs text-muted">{description}</p>
            ) : null}
        </div>
    );
}

/** 加载中状态。 */
export function LoadingState({ label }: { label?: string }) {
    return (
        <div className="flex h-full items-center justify-center gap-2">
            <Spinner />
            {label ? <span className="text-sm text-muted">{label}</span> : null}
        </div>
    );
}

/** 错误状态展示。 */
export function ErrorState({ message }: { message: string }) {
    return (
        <p className="py-16 text-center text-danger" role="alert">
            {message}
        </p>
    );
}

/** 加载骨架屏，用于详情页数据加载中。 */
export function DetailSkeleton({ rows = 2 }: { rows?: number }) {
    return (
        <div className="space-y-3">
            <div className="h-6 w-40 animate-pulse rounded-medium bg-surface-secondary" />
            {Array.from({ length: rows }, (_, index) => (
                <div
                    key={index}
                    className="h-24 w-full animate-pulse rounded-medium bg-surface-secondary"
                />
            ))}
        </div>
    );
}
