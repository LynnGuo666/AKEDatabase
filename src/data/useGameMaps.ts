import { useEffect, useState } from 'react';
import { useDataClient } from './context';
import { useI18n } from '../i18n/context';

/**
 * `public/<语言>/maps.json`：把游戏内的数字/枚举 ID 映射为可读名称
 * （职业、属性、武器类型等）。各语言目录各有一份。
 */
export interface GameMaps {
    profession_map?: Record<string, string>;
    profession_id_map?: Record<string, string>;
    profession_name_to_id?: Record<string, string>;
    weapon_map?: Record<string, string>;
    weapon_id_map?: Record<string, string>;
    char_type_map?: Record<string, string>;
    room_type_map?: Record<string, string>;
    ATTR_MAP?: Record<string, string>;
    MODIFIER_TYPE_MAP?: Record<string, string>;
    param_type_map?: Record<string, string>;
    item_type_map?: Record<string, string>;
    [key: string]: Record<string, string> | undefined;
}

/** 按语言缓存，避免每个模块各拉一次同一份 maps。 */
const mapsCache = new Map<string, Promise<GameMaps>>();

export function useGameMaps(): { maps: GameMaps | null; error: Error | null } {
    const client = useDataClient();
    const { info } = useI18n();
    const [maps, setMaps] = useState<GameMaps | null>(null);
    const [error, setError] = useState<Error | null>(null);

    useEffect(() => {
        let cancelled = false;
        const directory = info.directory;

        if (!mapsCache.has(directory)) {
            const promise = client.json<GameMaps>(`/public/${directory}/maps.json`).catch((reason: unknown) => {
                // 失败时清缓存，切回该语言可重试
                mapsCache.delete(directory);
                throw reason;
            });
            mapsCache.set(directory, promise);
        }

        mapsCache.get(directory)!.then(
            value => {
                if (!cancelled) setMaps(value);
            },
            (reason: unknown) => {
                if (!cancelled) setError(reason instanceof Error ? reason : new Error(String(reason)));
            }
        );

        return () => {
            cancelled = true;
        };
    }, [client, info.directory]);

    return { maps, error };
}
