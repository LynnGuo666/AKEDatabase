import { createReadStream, existsSync, statSync } from 'node:fs';
import { cp } from 'node:fs/promises';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const publicRoot = resolve(repoRoot, 'public');

const MIME_TYPES: Record<string, string> = {
    '.json': 'application/json; charset=utf-8',
    '.md': 'text/markdown; charset=utf-8',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp',
    '.svg': 'image/svg+xml',
    '.txt': 'text/plain; charset=utf-8'
};

/**
 * 站点把语言包、公告、研究文档和游戏数据都放在 `public/` 下，并以 `/public/**`
 * 的绝对路径请求 —— 数据层的 classify()/resolveUrl() 正是靠这个前缀区分
 * TableCfg、Json、images 与站点自身资源的。Vite 默认的 publicDir 会把内容挂到
 * 根路径 `/`，那样 `/public/CH/i18n.json` 会 404，因此这里关掉默认行为，
 * 自行把 `/public/**` 映射到仓库的 public 目录，并在构建时整体复制到 dist，
 * 保证开发与生产的 URL 结构完全一致。
 */
function servePublicPrefix(): Plugin {
    return {
        name: 'ake-serve-public-prefix',
        configureServer(server) {
            server.middlewares.use((req, res, next) => {
                const rawUrl = req.url;
                if (!rawUrl || !rawUrl.startsWith('/public/')) return next();

                const pathname = decodeURIComponent(rawUrl.split('?')[0]!);
                // normalize 掉 `..` 后再校验前缀，避免路径穿越读到仓库外的文件
                const filePath = normalize(join(repoRoot, pathname));
                if (!filePath.startsWith(publicRoot)) {
                    res.statusCode = 403;
                    res.end('Forbidden');
                    return;
                }
                if (!existsSync(filePath) || !statSync(filePath).isFile()) return next();

                const mime = MIME_TYPES[extname(filePath).toLowerCase()];
                if (mime) res.setHeader('Content-Type', mime);
                // 本地数据经常变动，不缓存以免拿到旧的 TableCfg
                res.setHeader('Cache-Control', 'no-cache');
                createReadStream(filePath).pipe(res);
            });
        },
        async closeBundle() {
            if (!existsSync(publicRoot)) return;
            await cp(publicRoot, resolve(repoRoot, 'dist/public'), { recursive: true });
        }
    };
}

export default defineConfig({
    plugins: [react(), tailwindcss(), servePublicPrefix()],
    publicDir: false,
    resolve: {
        alias: {
            '@': resolve(repoRoot, 'src')
        }
    },
    server: {
        port: 5501,
        fs: { allow: [repoRoot] }
    },
    build: {
        outDir: 'dist',
        sourcemap: false,
        rolldownOptions: {
            output: {
                /**
                 * 把长期不变的框架代码单独分包，使其在业务代码更新后仍能命中
                 * 浏览器缓存。react-aria / heroui 是最大的两块，且升级频率远
                 * 低于站点自身代码。
                 */
                advancedChunks: {
                    groups: [
                        { name: 'react', test: /node_modules[/\\](react|react-dom|scheduler)[/\\]/ },
                        { name: 'react-aria', test: /node_modules[/\\](react-aria|react-stately|@react-aria|@react-stately|@react-types|@internationalized)[/\\]/ },
                        { name: 'heroui', test: /node_modules[/\\]@heroui[/\\]/ }
                    ]
                }
            }
        }
    }
});
