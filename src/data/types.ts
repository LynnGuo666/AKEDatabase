/** 数据源层的类型定义。 */

/** 根目录 `version.json`：站点自身的版本与发布配置。 */
export interface BootstrapVersion {
    appversion?: string;
    /** 为 true 时强制使用同源本地数据，便于本地开发。 */
    debugmode?: boolean;
    dataBaseUrl?: string;
    dataManifestPath?: string;
    tipversion?: string;
    updatedAt?: string;
    updatedBy?: string;
    /** 下次数据更新时间，首页倒计时用。 */
    totime?: string;
    desc?: string;
}

/** R2 `manifest.json` 中的单个游戏数据版本。 */
export interface DataVersionEntry {
    id: string;
    gameVersion: string;
    hotfixVersion: string;
    /** TableCfg 在数据域内的对象前缀，已去掉首尾斜杠。 */
    tableCfgPath: string;
    publishedAt: string;
}

/** R2 `manifest.json`。 */
export interface DataManifest {
    schemaVersion: 1;
    latest: string;
    /** Json 与 images 的共享修订号，作为这两类资源的缓存命名空间。 */
    sharedRevision: string;
    updatedAt: string;
    versions: readonly DataVersionEntry[];
}

/** 使用 latest 时，用于版本间 diff 的当前版本与基线版本。 */
export interface VersionComparison {
    current: DataVersionEntry;
    baseline: DataVersionEntry;
}

export type ManifestSource = 'network' | 'cache' | 'fallback';

export interface DataSourceState {
    baseUrl: string;
    defaultBaseUrl: string;
    localBaseUrl: string;
    manifest: DataManifest;
    manifestSource: ManifestSource;
    /** 'latest' 或某个具体版本 id。 */
    selection: string;
    selected: DataVersionEntry;
    comparison: VersionComparison | null;
    debugMode: boolean;
    /** debugmode 且选择 latest 时为真，此时 TableCfg 读同源本地目录。 */
    debugLocal: boolean;
}

/**
 * 资源分类。数据层据此决定请求指向哪个域、用哪个缓存命名空间：
 * - `table`  → `/public/TableCfg/**`，按游戏版本 + Hotfix 走不可变目录
 * - `shared` → `/public/Json/**` 与 `/public/images/**`，按 sharedRevision
 * - `site-public` → 其余 `/public/**`（语言包、公告、研究文档），走站点自身域
 */
export type ResourceType = 'table' | 'shared' | 'site-public' | 'external' | 'other';

export interface ClassifiedResource {
    type: ResourceType;
    url: URL;
}
