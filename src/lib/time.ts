/**
 * 游戏与站点配置中的时间解析。
 *
 * 两种格式并存：
 * - TableCfg：`2026/2/6 12:00:00`（斜杠分隔，月/日不补零）
 * - version.json：`2026-08-09 10:20:00`（连字符分隔，已补零）
 *
 * 都是本地时区。不能简单地把 `/` 换成 `-` —— 那会得到
 * `2026-2-6T12:00:00`，不是合法的 ISO 8601，各浏览器解析结果不一致
 * （Chrome 直接 NaN）。因此显式取出各字段构造 Date。
 */
const TIME_PATTERN = /^(\d{4})[/-](\d{1,2})[/-](\d{1,2})[ T](\d{1,2}):(\d{2})(?::(\d{2}))?$/;

/** 解析失败返回 0，表示时间未知。 */
export function parseGameTime(value: string | undefined | null): number {
    if (!value) return 0;
    const match = value.trim().match(TIME_PATTERN);
    if (!match) {
        // 兜底：万一将来数据换成标准 ISO 格式，仍能解析
        const fallback = new Date(value.trim()).getTime();
        return Number.isFinite(fallback) ? fallback : 0;
    }
    const [, year, month, day, hour, minute, second] = match;
    const time = new Date(
        Number(year),
        Number(month) - 1,
        Number(day),
        Number(hour),
        Number(minute),
        Number(second ?? 0)
    ).getTime();
    return Number.isFinite(time) ? time : 0;
}

/** 只取日期部分，用于列表徽标这类紧凑展示。 */
export function formatDateOnly(value: string | undefined | null): string {
    if (!value) return '';
    const match = value.trim().match(TIME_PATTERN);
    if (!match) return value.trim().split(/[ T]/)[0] ?? '';
    const [, year, month, day] = match;
    return `${year}/${month}/${day}`;
}
