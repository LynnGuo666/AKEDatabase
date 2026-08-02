import { useState, type ReactNode } from 'react';
import { Button, Drawer, ScrollShadow, Separator } from '@heroui/react';
import { useI18n } from '../../i18n/context';

/**
 * 「左侧列表 + 右侧详情」布局。
 *
 * 角色、武器、敌人等多数模块都是这个结构，抽出来统一处理桌面/移动端差异：
 * 桌面为并排双栏，移动端把列表收进抽屉，由浮动按钮唤出。
 */
export function ListDetailLayout({
    list,
    detail,
    listTitle
}: {
    list: ReactNode;
    detail: ReactNode;
    listTitle: string;
}) {
    const { t } = useI18n();
    const [isListOpen, setListOpen] = useState(false);

    return (
        <div className="flex h-full min-h-0">
            {/* 桌面列表栏 */}
            <div className="hidden w-72 shrink-0 flex-col border-r border-border lg:flex">{list}</div>

            {/* 详情区 */}
            <ScrollShadow className="min-w-0 flex-1">
                <div className="p-4 lg:p-6">{detail}</div>
            </ScrollShadow>

            {/* 移动端唤出按钮 */}
            <Button
                className="fixed right-4 bottom-20 z-30 shadow-large lg:hidden"
                onPress={() => setListOpen(true)}
            >
                {t('common.list', undefined, '列表')}
            </Button>

            <Drawer isOpen={isListOpen} onOpenChange={setListOpen}>
                <Drawer.Backdrop>
                    <Drawer.Content>
                        <Drawer.Dialog>
                            <Drawer.Handle />
                            <Drawer.Header>
                                <Drawer.Heading>{listTitle}</Drawer.Heading>
                            </Drawer.Header>
                            <Separator />
                            <Drawer.Body className="p-0">
                                {/* 选中条目后由列表自身调用 onSelect，这里统一关闭抽屉 */}
                                <div onClick={() => setListOpen(false)}>{list}</div>
                            </Drawer.Body>
                        </Drawer.Dialog>
                    </Drawer.Content>
                </Drawer.Backdrop>
            </Drawer>
        </div>
    );
}
