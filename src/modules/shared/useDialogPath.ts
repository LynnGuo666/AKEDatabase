import { useCallback, useState } from 'react';

/**
 * SNS 对话路径遍历 hook（baker/mission 共用）。
 *
 * 统一 baker 的 dialogPath 和 mission 的 snsTimeline 算法，
 * 并补上 mission 缺失的 500 步上限保护。
 *
 * 迁移自旧版 plugin/js/baker.js (dialogPath) 和 plugin/js/mission.js (snsTimeline)。
 */

export interface DialogNode {
    contentId: number | string;
    preContentId?: number | string;
    contentType?: number;
    text?: string;
    dialogOptionIds?: string[];
    nextContentId?: number | string;
    [key: string]: unknown;
}

export interface DialogOption {
    id: string;
    text: string;
    nextContentId: number | string;
}

export interface DialogPathItem {
    kind: 'line';
    node: DialogNode;
}

export interface DialogPathChoice {
    kind: 'choice';
    contentId: string;
    options: DialogOption[];
    selectedId: string;
}

export type DialogPathEntry = DialogPathItem | DialogPathChoice;

export interface UseDialogPathResult {
    path: DialogPathEntry[];
    selectOption: (contentId: string, optionId: string) => void;
    resetChoices: () => void;
}

const MAX_STEPS = 500;

/**
 * @param nodes 对话节点表（contentId → node）
 * @param options 选项表（optionId → option）
 * @param startContentId 起始节点 id（可选，自动检测 preContentId===0）
 */
export function useDialogPath(
    nodes: Record<string, DialogNode>,
    options: Record<string, DialogOption>,
    startContentId?: string | number
): UseDialogPathResult {
    const [choices, setChoices] = useState<Map<string, string>>(new Map());

    const resolveStart = useCallback((): string | undefined => {
        if (startContentId !== undefined) return String(startContentId);
        // 查找 preContentId === 0 且 contentId >= 0 的节点
        const candidates = Object.values(nodes)
            .filter(node => Number(node.preContentId) === 0 && Number(node.contentId) >= 0)
            .sort((a, b) => Number(a.contentId) - Number(b.contentId));
        if (candidates.length > 0) return String(candidates[0]!.contentId);
        // 回退：最小的 contentId >= 0
        const fallback = Object.values(nodes)
            .filter(node => Number(node.contentId) >= 0)
            .sort((a, b) => Number(a.contentId) - Number(b.contentId));
        return fallback[0] ? String(fallback[0].contentId) : undefined;
    }, [nodes, startContentId]);

    const path = buildPath(nodes, options, resolveStart(), choices);

    const selectOption = useCallback((contentId: string, optionId: string) => {
        setChoices(current => {
            const next = new Map(current);
            // 清除当前选项之后的所有选择（mission 的 selectSnsOption 逻辑）
            // 需要重新计算路径来确定哪些选项在当前选择之后
            const rebuilt = buildPath(nodes, options, resolveStart(), current);
            const choiceItems = rebuilt.filter((item): item is DialogPathChoice => item.kind === 'choice');
            const selectedIndex = choiceItems.findIndex(item => item.contentId === contentId);
            if (selectedIndex >= 0) {
                choiceItems.slice(selectedIndex + 1).forEach(item => next.delete(item.contentId));
            }
            next.set(contentId, optionId);
            return next;
        });
    }, [nodes, options, resolveStart]);

    const resetChoices = useCallback(() => setChoices(new Map()), []);

    return { path, selectOption, resetChoices };
}

/** 构建对话路径（统一算法，含 500 步上限）。 */
function buildPath(
    nodes: Record<string, DialogNode>,
    options: Record<string, DialogOption>,
    startId: string | undefined,
    choices: Map<string, string>
): DialogPathEntry[] {
    const items: DialogPathEntry[] = [];
    const visited = new Set<string>();
    let currentId = startId;

    while (currentId !== undefined && Number(currentId) >= 0 && items.length < MAX_STEPS) {
        const key = String(currentId);
        const node = nodes[key];
        if (!node || visited.has(key)) break;
        visited.add(key);

        items.push({ kind: 'line', node });

        const optionIds = (node.dialogOptionIds ?? []).filter(id => options[id]);
        if (optionIds.length > 0) {
            const optionList = optionIds.map(id => options[id]);
            const selectedId = choices.get(key) ?? optionList[0]!.id;
            items.push({ kind: 'choice', contentId: key, options: optionList, selectedId });
            const selected = optionList.find(opt => opt.id === selectedId) ?? optionList[0]!;
            currentId = String(selected.nextContentId);
            continue;
        }

        if (Number(node.nextContentId) !== 0 && node.nextContentId !== undefined) {
            currentId = String(node.nextContentId);
            continue;
        }

        // 回退：查找 preContentId === 当前 contentId 且未访问的节点
        const next = Object.values(nodes).find(
            candidate =>
                Number(candidate.preContentId) === Number(node.contentId) &&
                !visited.has(String(candidate.contentId))
        );
        currentId = next ? String(next.contentId) : undefined;
    }

    return items;
}
