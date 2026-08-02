import { useEffect, useState, type ReactNode } from 'react';
import { Button, Modal, Spinner } from '@heroui/react';
import { useDataClient } from '../data/context';
import { useI18n } from '../i18n/context';
import { STORAGE_KEYS, storage } from '../lib/storage';
import { renderMarkdown } from '../lib/markdown';

/**
 * 网站公告弹窗。
 *
 * 内容来自 `public/<语言>/tip.md`。已读版本记在 localStorage 的
 * `akedata-tipversion` 里，与 version.json 的 `tipversion` 比较来决定是否自动弹出。
 */
export function TipModal({ isOpen, onOpenChange }: { isOpen: boolean; onOpenChange: (open: boolean) => void }) {
    const { t, info } = useI18n();
    const client = useDataClient();
    const [content, setContent] = useState<ReactNode | null>(null);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        if (!isOpen) return;
        let cancelled = false;
        setContent(null);
        setError(null);

        void (async () => {
            try {
                const response = await client.fetch(`/public/${info.directory}/tip.md`);
                if (!response.ok) throw new Error(`HTTP ${response.status}`);
                const markdown = await response.text();
                if (cancelled) return;
                setContent(renderMarkdown(markdown));
                // 成功显示后才标记为已读，加载失败的公告下次仍会弹出
                const tipVersion = client.getBootstrap().tipversion;
                if (tipVersion) storage.set(STORAGE_KEYS.tipVersion, tipVersion);
            } catch (reason) {
                if (cancelled) return;
                setError(reason instanceof Error ? reason.message : String(reason));
            }
        })();

        return () => {
            cancelled = true;
        };
    }, [isOpen, client, info.directory]);

    return (
        <Modal isOpen={isOpen} onOpenChange={onOpenChange}>
            <Modal.Backdrop>
                <Modal.Container size="lg">
                    <Modal.Dialog>
                        <Modal.CloseTrigger />
                        <Modal.Header>
                            <Modal.Heading>AKEData</Modal.Heading>
                        </Modal.Header>
                        <Modal.Body>
                            {error ? (
                                <p className="text-danger">{error}</p>
                            ) : content === null ? (
                                <div className="flex justify-center py-8">
                                    <Spinner />
                                </div>
                            ) : (
                                <div className="space-y-3 leading-relaxed">{content}</div>
                            )}
                        </Modal.Body>
                        <Modal.Footer>
                            <Button onPress={() => onOpenChange(false)}>
                                {t('common.close', undefined, '关闭')}
                            </Button>
                        </Modal.Footer>
                    </Modal.Dialog>
                </Modal.Container>
            </Modal.Backdrop>
        </Modal>
    );
}
