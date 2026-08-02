import { useState } from 'react';
import {
    Button,
    Checkbox,
    Description,
    Input,
    Label,
    ListBox,
    Modal,
    Select,
    Separator,
    Switch,
    TextField
} from '@heroui/react';
import type { Key } from 'react-aria-components';
import { useI18n } from '../i18n/context';
import { LANGUAGES, LANGUAGE_CODES, normalizeLanguage } from '../i18n/languages';
import { SKILL_LEVEL_COUNT, useSettings } from '../settings/context';
import { useTheme } from '../theme/context';
import { THEMES, normalizeTheme } from '../theme/context';
import { useDataContext } from '../data/context';

/** 单行设置项的统一排版。 */
function SettingRow({ children }: { children: React.ReactNode }) {
    return <div className="flex items-center justify-between gap-4 py-2">{children}</div>;
}

export function SettingsModal({ isOpen, onOpenChange }: { isOpen: boolean; onOpenChange: (open: boolean) => void }) {
    const { t, language, setLanguage } = useI18n();
    const { theme, setTheme } = useTheme();
    const { settings, update, updateLevels, submitToken, clearTokens, reset } = useSettings();
    const { client, state } = useDataContext();

    const [tokenInput, setTokenInput] = useState('');
    const [baseUrlInput, setBaseUrlInput] = useState(state?.baseUrl ?? '');

    const handleTokenSubmit = () => {
        submitToken(tokenInput);
        setTokenInput('');
    };

    /** 数据源变更需要重新拉取全部数据，直接重载页面最稳妥。 */
    const applyDataSource = async (selection?: string) => {
        const needsReload = await client.dataSource.configure({
            baseUrl: baseUrlInput || undefined,
            selection: selection ?? state?.selection
        });
        if (needsReload) window.location.reload();
    };

    const handleForceRefresh = async () => {
        await client.clearCache();
        // 带上时间戳绕过浏览器 HTTP 缓存，而不是去删用户的全局缓存
        const url = new URL(window.location.href);
        url.searchParams.set('t', String(Date.now()));
        window.location.replace(url.href);
    };

    return (
        <Modal isOpen={isOpen} onOpenChange={onOpenChange}>
            <Modal.Backdrop>
                <Modal.Container size="lg">
                    <Modal.Dialog>
                        <Modal.CloseTrigger />
                        <Modal.Header>
                            <Modal.Heading>{t('settings.heading', undefined, '全局设置')}</Modal.Heading>
                        </Modal.Header>
                        <Modal.Body className="gap-1">
                            <Select
                                placeholder={t('settings.language', undefined, '界面语言')}
                                value={language}
                                onChange={value => setLanguage(normalizeLanguage(value as Key))}
                            >
                                <Label>{t('settings.language', undefined, '界面语言')}</Label>
                                <Select.Trigger>
                                    <Select.Value />
                                    <Select.Indicator />
                                </Select.Trigger>
                                <Select.Popover>
                                    <ListBox>
                                        {LANGUAGE_CODES.map(code => (
                                            <ListBox.Item key={code} id={code} textValue={LANGUAGES[code].label}>
                                                <Label>{LANGUAGES[code].label}</Label>
                                                <ListBox.ItemIndicator />
                                            </ListBox.Item>
                                        ))}
                                    </ListBox>
                                </Select.Popover>
                            </Select>

                            <Select
                                className="mt-3"
                                value={theme}
                                onChange={value => setTheme(normalizeTheme(value as Key))}
                            >
                                <Label>{t('settings.theme', undefined, '主题')}</Label>
                                <Select.Trigger>
                                    <Select.Value />
                                    <Select.Indicator />
                                </Select.Trigger>
                                <Select.Popover>
                                    <ListBox>
                                        {THEMES.map(name => (
                                            <ListBox.Item
                                                key={name}
                                                id={name}
                                                textValue={t(`settings.themes.${name}`, undefined, name)}
                                            >
                                                <Label>{t(`settings.themes.${name}`, undefined, name)}</Label>
                                                <ListBox.ItemIndicator />
                                            </ListBox.Item>
                                        ))}
                                    </ListBox>
                                </Select.Popover>
                            </Select>

                            <Separator className="my-4" />

                            <SettingRow>
                                <Switch
                                    isSelected={settings.showHidden}
                                    onChange={value => update({ showHidden: value })}
                                >
                                    <Switch.Control>
                                        <Switch.Thumb />
                                    </Switch.Control>
                                    <Switch.Content>
                                        <Label>{t('settings.showHidden', undefined, '显示隐藏模块')}</Label>
                                    </Switch.Content>
                                </Switch>
                            </SettingRow>

                            <SettingRow>
                                <Switch
                                    isSelected={settings.showExportButton}
                                    onChange={value => update({ showExportButton: value })}
                                >
                                    <Switch.Control>
                                        <Switch.Thumb />
                                    </Switch.Control>
                                    <Switch.Content>
                                        <Label>{t('settings.showExport', undefined, '显示导出按钮')}</Label>
                                    </Switch.Content>
                                </Switch>
                            </SettingRow>

                            <SettingRow>
                                <Switch
                                    isSelected={settings.showVersionChanges}
                                    onChange={value => update({ showVersionChanges: value })}
                                >
                                    <Switch.Control>
                                        <Switch.Thumb />
                                    </Switch.Control>
                                    <Switch.Content>
                                        <Label>
                                            {t('settings.showVersionChanges', undefined, '显示版本间数据改动')}
                                        </Label>
                                    </Switch.Content>
                                </Switch>
                            </SettingRow>

                            <SettingRow>
                                <Switch
                                    isSelected={settings.keepUrlSync}
                                    onChange={value => update({ keepUrlSync: value })}
                                >
                                    <Switch.Control>
                                        <Switch.Thumb />
                                    </Switch.Control>
                                    <Switch.Content>
                                        <Label>{t('settings.keepUrlSync', undefined, '保持地址栏同步')}</Label>
                                    </Switch.Content>
                                </Switch>
                            </SettingRow>

                            <Separator className="my-4" />

                            <h4 className="text-sm font-semibold">
                                {t('settings.dataSource.title', undefined, '游戏数据')}
                            </h4>

                            <Select
                                className="mt-2"
                                value={state?.selection ?? 'latest'}
                                onChange={value => void applyDataSource(String(value))}
                            >
                                <Label>{t('settings.dataSource.version', undefined, '数据版本')}</Label>
                                <Select.Trigger>
                                    <Select.Value />
                                    <Select.Indicator />
                                </Select.Trigger>
                                <Select.Popover>
                                    <ListBox>
                                        <ListBox.Item id="latest" textValue="Latest">
                                            <Label>Latest</Label>
                                            <ListBox.ItemIndicator />
                                        </ListBox.Item>
                                        {(state?.manifest.versions ?? []).map(version => (
                                            <ListBox.Item key={version.id} id={version.id} textValue={version.id}>
                                                <Label>{`${version.gameVersion} · ${version.hotfixVersion}`}</Label>
                                                <ListBox.ItemIndicator />
                                            </ListBox.Item>
                                        ))}
                                    </ListBox>
                                </Select.Popover>
                            </Select>

                            <div className="mt-3 flex items-end gap-2">
                                <TextField
                                    className="flex-1"
                                    type="url"
                                    value={baseUrlInput}
                                    onChange={setBaseUrlInput}
                                >
                                    <Label>{t('settings.dataSource.baseUrl', undefined, '请求域名')}</Label>
                                    <Input placeholder="https://data.akedata.wiki" />
                                </TextField>
                                <Button variant="secondary" onPress={() => void applyDataSource()}>
                                    {t('settings.dataSource.apply', undefined, '应用')}
                                </Button>
                                <Button
                                    variant="tertiary"
                                    onPress={() => {
                                        client.dataSource.reset();
                                        window.location.reload();
                                    }}
                                >
                                    {t('settings.dataSource.reset', undefined, '恢复默认')}
                                </Button>
                            </div>

                            <Separator className="my-4" />

                            <h4 className="text-sm font-semibold">
                                {t('settings.levels.title', undefined, '默认等级')}
                            </h4>

                            <SettingRow>
                                <Switch
                                    isSelected={settings.levelSettings.enabled}
                                    onChange={value => updateLevels({ enabled: value })}
                                >
                                    <Switch.Control>
                                        <Switch.Thumb />
                                    </Switch.Control>
                                    <Switch.Content>
                                        <Label>{t('settings.levels.enabled', undefined, '启用等级设置')}</Label>
                                        <Description>{t('settings.levels.hint', undefined, '')}</Description>
                                    </Switch.Content>
                                </Switch>
                            </SettingRow>

                            <div className="grid gap-3 sm:grid-cols-2">
                                <TextField
                                    value={settings.levelSettings.characterLevels}
                                    onChange={value => updateLevels({ characterLevels: value })}
                                >
                                    <Label>{t('settings.levels.character', undefined, '角色等级')}</Label>
                                    <Input placeholder="1,20,40,60,80,90" />
                                </TextField>
                                <TextField
                                    value={settings.levelSettings.weaponLevels}
                                    onChange={value => updateLevels({ weaponLevels: value })}
                                >
                                    <Label>{t('settings.levels.weapon', undefined, '武器等级')}</Label>
                                    <Input placeholder="1,20,40,60,80,90" />
                                </TextField>
                                <TextField
                                    value={settings.levelSettings.enemyLevels}
                                    onChange={value => updateLevels({ enemyLevels: value })}
                                >
                                    <Label>{t('settings.levels.enemy', undefined, '敌人等级')}</Label>
                                    <Input placeholder="1,20,40,60,80,90" />
                                </TextField>
                            </div>

                            <div className="mt-3">
                                <p className="mb-2 text-sm">{t('settings.levels.skill', undefined, '技能等级')}</p>
                                <div className="flex flex-wrap gap-3">
                                    {Array.from({ length: SKILL_LEVEL_COUNT }, (_, index) => (
                                        <Checkbox
                                            key={index}
                                            isSelected={settings.levelSettings.skillLevels[index] ?? false}
                                            onChange={value => {
                                                const next = [...settings.levelSettings.skillLevels];
                                                next[index] = value;
                                                updateLevels({ skillLevels: next });
                                            }}
                                        >
                                            <Checkbox.Control>
                                                <Checkbox.Indicator />
                                            </Checkbox.Control>
                                            <Label>{index + 1}</Label>
                                        </Checkbox>
                                    ))}
                                </div>
                            </div>

                            <Separator className="my-4" />

                            <h4 className="text-sm font-semibold">
                                {t('settings.tokens.title', undefined, '访问令牌')}
                            </h4>
                            <p className="text-sm text-muted">{t('settings.tokens.hint', undefined, '')}</p>

                            <div className="mt-2 flex items-end gap-2">
                                <TextField className="flex-1" value={tokenInput} onChange={setTokenInput}>
                                    <Label>{t('settings.tokens.label', undefined, '令牌')}</Label>
                                    <Input placeholder={t('settings.tokens.placeholder', undefined, '')} />
                                </TextField>
                                <Button onPress={handleTokenSubmit}>
                                    {t('settings.tokens.submit', undefined, '提交')}
                                </Button>
                            </div>
                            <div className="mt-2 flex items-center justify-between">
                                <p className="text-sm text-muted">
                                    {t(
                                        'settings.tokens.unlocked',
                                        { count: settings.unlockedTokens.length },
                                        `已解锁 ${settings.unlockedTokens.length} 个令牌`
                                    )}
                                </p>
                                <Button variant="tertiary" onPress={clearTokens}>
                                    {t('settings.tokens.clear', undefined, '清空令牌')}
                                </Button>
                            </div>

                            <Separator className="my-4" />

                            <Button variant="secondary" onPress={() => void handleForceRefresh()}>
                                {t('settings.cache.forceRefresh', undefined, '强制刷新网页缓存')}
                            </Button>
                            <p className="mt-2 text-sm text-muted">{t('settings.cache.description', undefined, '')}</p>
                        </Modal.Body>
                        <Modal.Footer>
                            <Button variant="tertiary" onPress={reset}>
                                {t('settings.reset', undefined, '恢复默认设置')}
                            </Button>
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
