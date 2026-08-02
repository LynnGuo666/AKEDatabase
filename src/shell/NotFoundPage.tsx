import { Button, Card, EmptyState } from '@heroui/react';
import { useI18n } from '../i18n/context';

/**
 * 模块不存在或不可访问时的页面。
 *
 * `isHidden` 为真表示目标是隐藏模块 —— 额外提示用户可以在设置里开启显示，
 * 或需要访问令牌。
 */
export function NotFoundPage({ isHidden, onGoHome }: { isHidden: boolean; onGoHome: () => void }) {
    const { t } = useI18n();

    return (
        <div className="flex min-h-full items-center justify-center p-6">
            <EmptyState className="max-w-lg text-center">
                <p aria-hidden="true" className="text-6xl font-bold text-foreground/10">
                    404
                </p>
                <h2 className="mt-2 text-xl font-semibold">{t('errors.notFoundTitle', undefined, '页面不存在')}</h2>
                <p className="mt-2 text-sm text-muted">
                    {t('errors.notFoundDesc', undefined, '找不到请求的模块')}
                </p>

                {isHidden ? (
                    <Card className="mt-6 text-left" variant="secondary">
                        <Card.Content className="space-y-1 text-sm text-muted">
                            <p>{t('errors.hiddenContentHint', undefined, '')}</p>
                            <p>{t('errors.hiddenContentHelp', undefined, '')}</p>
                        </Card.Content>
                    </Card>
                ) : null}

                <div className="mt-6">
                    <Button onPress={onGoHome}>{t('errors.returnHome', undefined, '返回首页')}</Button>
                </div>
            </EmptyState>
        </div>
    );
}
