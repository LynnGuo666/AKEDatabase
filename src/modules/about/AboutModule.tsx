import { useEffect, useState } from 'react';
import { Chip } from '../../ui/Chip';
import { Card, ScrollShadow, Separator, Spinner } from '@heroui/react';
import { useDataClient } from '../../data/context';
import { useI18n } from '../../i18n/context';
import { RarityLabel } from '../../ui/RarityLabel';

/** `public/<语言>/about/sponsors.json` 的条目。 */
interface Sponsor {
    name: string;
    money: string;
    /** 用稀有度表示赞助档位。 */
    rarity: number;
    time: string;
    content: string;
    priority: number;
}

/** 数据合作方，链接与 i18n 键固定对应。 */
const PARTNERS: { url: string; label: string; key: string }[] = [
    { url: 'https://bot.perlica.tech/', label: 'Perlica Bot', key: 'perlicaBot' },
    { url: 'https://opendfieldmap.cn/', label: 'Endfield Atlas', key: 'endfieldAtlas' },
    { url: 'https://end.canmoe.com/', label: 'CEP Planner', key: 'cepPlanner' },
    { url: 'https://www.end-axis.com/', label: 'EndAxis', key: 'endaxis' },
    { url: 'https://zmdlogs.com/', label: 'Combat Logs', key: 'combatLogs' },
    { url: 'https://ef.yituliu.cn/', label: '一图流', key: 'yituliu' }
];

function useSponsors() {
    const client = useDataClient();
    const { info } = useI18n();
    const [sponsors, setSponsors] = useState<Sponsor[] | null>(null);
    const [error, setError] = useState<Error | null>(null);

    useEffect(() => {
        let cancelled = false;

        void (async () => {
            try {
                const list = await client.json<Sponsor[]>(`/public/${info.directory}/about/sponsors.json`);
                if (cancelled) return;
                setSponsors([...list].sort((a, b) => a.priority - b.priority));
            } catch (reason) {
                if (cancelled) return;
                setError(reason instanceof Error ? reason : new Error(String(reason)));
            }
        })();

        return () => {
            cancelled = true;
        };
    }, [client, info.directory]);

    return { sponsors, error };
}

function ExternalLink({ href, children }: { href: string; children: React.ReactNode }) {
    return (
        <a
            className="text-accent underline underline-offset-2"
            href={href}
            rel="noopener noreferrer"
            target="_blank"
        >
            {children}
        </a>
    );
}

export function AboutModule() {
    const { t } = useI18n();
    const client = useDataClient();
    const { sponsors, error } = useSponsors();

    return (
        <ScrollShadow className="h-full">
            <div className="mx-auto max-w-3xl space-y-8 p-6">
                <section className="space-y-2">
                    <h2 className="text-2xl font-semibold">
                        {t('modules.about.introduction.title', undefined, 'AKEData 项目介绍')}
                    </h2>
                    <p className="text-sm text-muted">
                        {t('modules.about.introduction.aiNotice', undefined, '')}
                    </p>
                    <p>{t('modules.about.introduction.summary', undefined, '')}</p>
                </section>

                <Separator />

                <section className="space-y-3">
                    <h3 className="text-lg font-semibold">
                        {t('modules.about.usage.title', undefined, '如何使用')}
                    </h3>
                    <p className="text-sm text-muted">{t('modules.about.usage.hint', undefined, '')}</p>
                    <div className="grid gap-3 sm:grid-cols-2">
                        {(['character', 'weapon', 'enemy', 'equipment', 'medal', 'dungeon'] as const).map(key => (
                            <Card key={key} className="min-w-0" variant="secondary">
                                <Card.Header>
                                    <Card.Title className="text-base">
                                        {t(`modules.about.usage.modules.${key}.name`, undefined, key)}
                                    </Card.Title>
                                    <Card.Description>
                                        {t(`modules.about.usage.modules.${key}.description`, undefined, '')}
                                    </Card.Description>
                                </Card.Header>
                            </Card>
                        ))}
                    </div>
                </section>

                <Separator />

                <section className="space-y-3">
                    <h3 className="text-lg font-semibold">
                        {t('modules.about.partners.title', undefined, '数据合作')}
                    </h3>
                    <p className="text-sm text-muted">
                        {t('modules.about.partners.introduction', undefined, '')}
                    </p>
                    <ul className="ml-5 list-disc space-y-1 text-sm">
                        {PARTNERS.map(partner => (
                            <li key={partner.key}>
                                <ExternalLink href={partner.url}>{partner.label}</ExternalLink>
                                <span className="text-muted">
                                    {' — '}
                                    {t(`modules.about.partners.${partner.key}`, undefined, '')}
                                </span>
                            </li>
                        ))}
                    </ul>
                </section>

                <Separator />

                <section className="space-y-3">
                    <h3 className="text-lg font-semibold">
                        {t('modules.about.sponsor.title', undefined, '赞助支持')}
                    </h3>
                    <p className="text-sm text-muted">
                        {t('modules.about.sponsor.description', undefined, '')}
                    </p>
                    <p className="text-sm text-muted">
                        {t('modules.about.sponsor.alipayNotice', undefined, '')}
                    </p>

                    <div className="flex flex-wrap gap-4">
                        {(['wechat', 'alipay'] as const).map(channel => (
                            <figure key={channel} className="text-center">
                                <img
                                    alt={t(`modules.about.sponsor.payment.${channel}Alt`, undefined, channel)}
                                    className="size-40 rounded-medium bg-surface-secondary object-contain"
                                    loading="lazy"
                                    src={client.dataSource.resolveImageUrl(`/public/images/about/${channel}.png`)}
                                />
                                <figcaption className="pt-1 text-sm">
                                    {t(`modules.about.sponsor.payment.${channel}`, undefined, channel)}
                                </figcaption>
                            </figure>
                        ))}
                    </div>

                    <h4 className="pt-2 font-medium">
                        {t('modules.about.sponsor.thanks', undefined, '感谢支持')}
                    </h4>
                    {error ? (
                        <p className="text-sm text-danger">
                            {t('modules.about.sponsor.loadFailed', undefined, error.message)}
                        </p>
                    ) : sponsors === null ? (
                        <div className="flex justify-center py-6">
                            <Spinner />
                        </div>
                    ) : sponsors.length === 0 ? (
                        <p className="text-sm text-muted">{t('modules.about.sponsor.empty', undefined, '')}</p>
                    ) : (
                        <div className="grid gap-2 sm:grid-cols-2">
                            {sponsors.map((sponsor, index) => (
                                <Card key={`${sponsor.name}-${index}`} className="min-w-0" variant="secondary">
                                    <Card.Header>
                                        <Card.Title className="flex items-center gap-2 text-base">
                                            <span className="truncate">{sponsor.name}</span>
                                            {sponsor.rarity ? (
                                                <Chip size="sm">
                                                    <RarityLabel rarity={sponsor.rarity} />
                                                </Chip>
                                            ) : null}
                                        </Card.Title>
                                        <Card.Description>
                                            {sponsor.money}
                                            {sponsor.time ? ` · ${sponsor.time}` : ''}
                                        </Card.Description>
                                    </Card.Header>
                                    <Card.Content className="text-sm text-muted">
                                        {sponsor.content || t('modules.about.sponsor.noRemarks', undefined, '无备注')}
                                    </Card.Content>
                                </Card>
                            ))}
                        </div>
                    )}
                </section>

                <Separator />

                <section className="space-y-2">
                    <h3 className="text-lg font-semibold">
                        {t('modules.about.contact.title', undefined, '联系我们')}
                    </h3>
                    <p className="text-sm text-muted">
                        {t('modules.about.contact.description', undefined, '')}
                    </p>
                    <p className="text-sm">
                        {t('modules.about.contact.bilibiliLabel', undefined, 'BiliBili：')}
                        <ExternalLink href="https://space.bilibili.com/694452100">渚汐奏梦</ExternalLink>
                    </p>
                    <p className="text-sm">
                        {t('modules.about.contact.feedbackGroupLabel', undefined, '用户反馈群：')}
                        1091817282
                        {t('modules.about.contact.feedbackGroupPurpose', undefined, '')}
                    </p>
                    <p className="text-sm">
                        {t('modules.about.contact.repositoryLabel', undefined, '项目地址：')}
                        <ExternalLink href="https://github.com/nagiyume/akedatabase">GitHub</ExternalLink>
                    </p>
                </section>
            </div>
        </ScrollShadow>
    );
}
