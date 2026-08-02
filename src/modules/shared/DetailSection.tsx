import { Card } from '@heroui/react';
import type { ReactNode } from 'react';

/** 详情页区块：标题 + 内容卡片。 */
export function DetailSection({ title, children, className }: { title: ReactNode; children: ReactNode; className?: string }) {
    return (
        <Card className={className}>
            <Card.Header>
                <Card.Title>{title}</Card.Title>
            </Card.Header>
            <Card.Content className="space-y-3">{children}</Card.Content>
        </Card>
    );
}
