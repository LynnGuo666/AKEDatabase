# HeroUI v3 迁移清理方案

## Context

HeroUI v3 迁移已基本完成：15 个模块全部 React 化，零旧版 `@nextui` 残留，TypeScript + Vite Build 通过。剩余 ~6 处手写 `<button>` 元素、1 处 `<details>/<summary>`、2 处手写骨架屏未用 HeroUI 组件。同时 `@heroui/react` 和 `@heroui/styles` 可升级到 3.2.4。

## 第一步：升级 HeroUI 3.2.3 → 3.2.4

### 变更内容
- `Autocomplete` 弹窗不再裁切最后几个选项
- `Modal` backdrop 点击恢复关闭（当 `scroll="outside"` 时）
- `Tabs.ListContainer` 滚动 chevron 在边缘不再超出
- `tailwind-variants` 升级到 3.3.1 — **修复 re-render 后 variant class 回退到错误值的 bug**（本项目大量使用 tv()，这个修复直接相关）
- React Aria 升级到 1.20.0
- `@heroui/react` 新增行为测试套件

### 操作
```bash
npm i @heroui/react@latest @heroui/styles@latest
```
无 breaking changes，直接安装后验证 `tsc --noEmit` + `vite build` 通过。

## 第二步：手写 button → HeroUI Button（P1）

### 2a. `App.tsx:102` — 侧栏标题按钮

将手写 `<button>` 替换为 HeroUI `<Button variant="ghost">`，保持现有布局和样式。

```tsx
// Before:
<button onClick={goHome} className="flex items-center gap-2 px-5 py-6 ...">
    AKEData <span>Wiki</span>
</button>

// After:
<Button variant="ghost" onPress={goHome} className="flex items-center gap-2 px-5 py-6 text-xl font-semibold">
    AKEData
    <Chip size="sm">Wiki</Chip>
</Button>
```

`App.tsx` 已导入 `Button`，直接使用。

### 2b. `EnemyModule.tsx:214` — "展开/收起等级"按钮

手写 `<button>` 替换为 HeroUI `<Button variant="light" size="sm">`。

此按钮条件渲染：`levelSettingsEnabled && enemyLevels.length > 0 && allRows.length > visibleRows.length`。使用 Tailwind `text-xs text-accent hover:underline` 实现文字链接外观。需要新增 `Button` 导入。

### 2c. `SpawnMap.tsx:52` — 波次切换按钮组

原生 `<button>` 循环替换为 HeroUI `<ToggleButtonGroup selectionMode="single">` + `<ToggleButton>`。

注意：该文件目前 **零 HeroUI 导入**，需要添加 `ToggleButtonGroup, ToggleButton` 导入。

```tsx
<ToggleButtonGroup
    selectionMode="single"
    selectedKeys={[String(activeWave)]}
    onSelectionChange={keys => setActiveWave(Number([...keys][0]))}
>
    {waves.map((w, index) => (
        <ToggleButton key={w.waveId} id={String(index)} size="sm">
            {`第 ${index + 1} 波`}{w.repeatable ? ' ↻' : ''}
        </ToggleButton>
    ))}
</ToggleButtonGroup>
```

### 2d. `CcModule.tsx:81` — 合约词条卡片按钮

手写 `<button>` + 手动 border/opacity 样式替换为 HeroUI `<Button>`。

`CcModule.tsx` 已导入 `Button`。按钮有 `disabled` 属性（锁定词条），`onClick` 切换选中，条件样式（选中时 `border-accent bg-accent/10`，锁定时 `opacity-40`）。

```tsx
<Button
    key={tag.tagId}
    variant={isSelected ? 'primary' : 'tertiary'}
    isDisabled={isLocked && !isSelected}
    fullWidth
    onPress={() => toggleTag(tag.tagId)}
    className="h-auto flex-col items-start gap-1 p-3 text-left text-sm"
>
    {/* 内容保持不变 */}
</Button>
```

### 2e. `SnsMessageBubble.tsx:192` — 对话选项按钮

`DialogChoiceButtons` 中的手写 `<button>` 替换为 HeroUI `<Button variant={selected ? 'primary' : 'tertiary'} fullWidth>`。

注意：该文件目前 **零 HeroUI 导入**（仅导入本地 `Chip`），需要添加 `Button` 导入。函数在 `options.length <= 1` 时返回 null。

### 2f. 地图标记点 — **保留**

`SpawnMap.tsx:88` 的生成点标记按钮使用绝对定位 + 动态 inline style（位置/颜色/z-index），不适合通用组件，保留原生 `<button>`。

## 第三步：折叠面板 → Disclosure（P2）

### `versionDiff.tsx:146` — `<details>/<summary>` → HeroUI Disclosure

```tsx
// Before:
<details open={open}>
    <summary>...</summary>
    <div>...</div>
</details>

// After:
<Disclosure isExpanded={open} onExpandedChange={setOpen} variant="surface">
    <Disclosure.Heading>
        <Disclosure.Trigger>
            <Disclosure.Indicator>{'>'}</Disclosure.Indicator>
            <strong>{title}</strong>
            <span>{count} 处变更</span>
        </Disclosure.Trigger>
    </Disclosure.Heading>
    <Disclosure.Content>
        <div className="max-h-72 overflow-y-auto ...">...</div>
    </Disclosure.Content>
</Disclosure>
```

需改为受控组件（`isExpanded` + `onExpandedChange`），因为当前 `open` 是 prop。

该文件目前 **零 HeroUI 导入**，需要添加 `Disclosure` 导入。

## 第四步：手写骨架屏 → Skeleton（P3）

### 4a. `EmptyState.tsx:58` — `DetailSkeleton`

```tsx
// Before:
<div className="h-6 w-40 animate-pulse rounded-medium bg-surface-secondary" />
<div className="h-24 w-full animate-pulse rounded-medium bg-surface-secondary" />

// After:
<Skeleton className="h-6 w-40 rounded-medium" />
<Skeleton className="h-24 w-full rounded-medium" />
```

需要新增 `Skeleton` 导入。

### 4b. `ActivityModule.tsx:214` — 手写骨架屏

同上，替换为 HeroUI `<Skeleton>`。需要新增 `Skeleton` 导入。

## 第五步：依赖中 Gravity UI icons 保留（不替换）

HeroUI v3 官方文档也使用 `@gravity-ui/icons`，保留现有图标库。

## 不做的事

- `src/shell/ModuleList.tsx:60` 的原生 `<button>` — **保留**（react-aria ListBox bug，注释已说明原因）
- `SpawnMap.tsx:88` 的地图标记点 — **保留**（绝对定位 + 高度自定义 inline style，不适合通用组件）
- 所有 `<table>` 数据展示 — **保留**（HeroUI v3 有 Table 组件但适用于 collection 模式，本项目表格是固定列结构，原生 `<table>` 语义正确）

## 验证方案

1. `npm i @heroui/react@latest @heroui/styles@latest` 升级成功
2. `npx tsc --noEmit` 零错误
3. `npm run build` 成功
4. `npm run dev` 后逐页检查：
   - 首页标题按钮可点击跳转
   - 侧栏模块导航正常（ModuleList 不受影响）
   - 移动端 Drawer 抽屉正常打开关闭
   - 设置弹窗 Modal 正常
   - 公告弹窗 TipModal 正常
   - 敌人详情"展开所有等级"按钮样式与行为一致
   - 副本/合约 的生成器地图波次切换 ToggleButtonGroup 样式和交互一致
   - 合约详情词条卡片可点击切换、locked 状态灰显正确
   - Baker 对话选项按钮样式一致
   - 版本差异 Disclosure 展开/折叠正常

## 涉及文件

1. `package.json` — 依赖版本 3.2.3 → 3.2.4
2. `src/App.tsx` — 侧栏标题 button → Button（已有 Button 导入）
3. `src/modules/enemy/EnemyModule.tsx` — 展开按钮 → Button（需新增 Button 导入）
4. `src/modules/shared/SpawnMap.tsx` — 波次 → ToggleButtonGroup（需新增导入）
5. `src/modules/cc/CcModule.tsx` — 词条卡片 → Button（已有 Button 导入）
6. `src/modules/shared/SnsMessageBubble.tsx` — 对话选项 → Button（需新增导入）
7. `src/modules/shared/versionDiff.tsx` — details/summary → Disclosure（需新增导入）
8. `src/modules/shared/EmptyState.tsx` — DetailSkeleton → Skeleton（需新增导入）
9. `src/modules/activity/ActivityModule.tsx` — 骨架屏 → Skeleton（需新增导入）
