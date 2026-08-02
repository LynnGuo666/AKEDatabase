import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import type { BootstrapVersion } from './data/types';
import './styles/globals.css';

/**
 * 读取根目录 `version.json`。
 *
 * 必须 no-store：这个文件决定了数据域、调试模式与公告版本，读到旧的会让
 * 整个站点指向错误的数据源。读取失败时用空配置启动 —— DataSource 会退回
 * 生产数据域，站点仍可使用。
 */
async function loadBootstrap(): Promise<BootstrapVersion> {
    try {
        const response = await fetch(`/version.json?t=${Date.now()}`, { cache: 'no-store' });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return (await response.json()) as BootstrapVersion;
    } catch (error) {
        console.warn('无法读取 version.json，使用默认数据源启动。', error);
        return {};
    }
}

async function bootstrap() {
    const container = document.getElementById('root');
    if (!container) throw new Error('缺少 #root 挂载点');

    const version = await loadBootstrap();
    // 设置里的“强制刷新网页缓存”通过 ?t= 回到页面，据此绕过所有缓存层
    const forceRefreshTimestamp = new URLSearchParams(window.location.search).get('t') || '';

    createRoot(container).render(
        <StrictMode>
            <App bootstrap={version} forceRefreshTimestamp={forceRefreshTimestamp} />
        </StrictMode>
    );
}

void bootstrap();
