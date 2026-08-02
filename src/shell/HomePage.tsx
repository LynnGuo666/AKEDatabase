import { useEffect, useState } from 'react';
import { Button, Card } from '@heroui/react';
import { useI18n } from '../i18n/context';
import { useDataContext } from '../data/context';

/** 把毫秒差格式化为“x天x小时x分x秒”，用现有 i18n 的时间键。 */
function useCountdown(target: string | undefined): string | null {
    const { t } = useI18n();
    const [now, setNow] = useState(() => Date.now());

    useEffect(() => {
        if (!target) return;
        const timer = window.setInterval(() => setNow(Date.now()), 1000);
        return () => window.clearInterval(timer);
    }, [target]);

    if (!target) return null;
    // version.json 里的时间是 `YYYY-MM-DD HH:mm:ss`（本地时区），Safari 不接受
    // 空格分隔，需换成 ISO 的 T 分隔
    const targetTime = new Date(target.replace(' ', 'T')).getTime();
    if (!Number.isFinite(targetTime)) return null;

    const diff = targetTime - now;
    if (diff <= 0) return t('common.time.lessThanSecond', undefined, '不足 1 秒');

    const seconds = Math.floor(diff / 1000);
    const days = Math.floor(seconds / 86400);
    const hours = Math.floor((seconds % 86400) / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const parts: string[] = [];
    if (days) parts.push(t('common.time.days', { count: days }, `${days}天`));
    if (hours) parts.push(t('common.time.hours', { count: hours }, `${hours}小时`));
    if (minutes) parts.push(t('common.time.minutes', { count: minutes }, `${minutes}分`));
    parts.push(t('common.time.seconds', { count: seconds % 60 }, `${seconds % 60}秒`));
    return parts.join(' ');
}

export function HomePage({ onShowTip }: { onShowTip: () => void }) {
    const { t } = useI18n();
    const { client } = useDataContext();
    const bootstrap = client.getBootstrap();
    const countdown = useCountdown(bootstrap.totime);

    return (
        <div className="flex min-h-full flex-col items-center justify-center gap-6 px-6 py-12 text-center">
            <div className="absolute top-4 right-6">
                <Button size="sm" variant="secondary" onPress={onShowTip}>
                    {t('home.announcement', undefined, '网站公告')}
                </Button>
            </div>

            <img
                alt={t('home.heroImageAlt', undefined, '起始页图片')}
                className="max-h-[45vh] w-auto max-w-[80%] rounded-large shadow-medium"
                src={client.dataSource.resolveImageUrl('/public/images/index/main.jpg')}
            />

            <h1 className="text-xl font-semibold">{t('home.title', undefined, 'AKEData')}</h1>

            {countdown ? (
                <Card className="max-w-md" variant="secondary">
                    <Card.Content className="text-sm text-muted">
                        <p>{countdown}</p>
                        {bootstrap.desc ? <p className="mt-1">{bootstrap.desc}</p> : null}
                    </Card.Content>
                </Card>
            ) : null}

            <div className="max-w-xl space-y-1 text-sm text-muted">
                <p>{t('home.precisionNote', undefined, '')}</p>
                <p>{t('home.disclaimer', undefined, '')}</p>
                <p>{t('home.settingsHint', undefined, '')}</p>
            </div>

            <a
                className="text-xs text-muted underline-offset-2 hover:underline"
                href="https://beian.miit.gov.cn/#/Integrated/index"
                rel="noopener noreferrer"
                target="_blank"
            >
                浙ICP备2026014728号-1
            </a>
        </div>
    );
}
