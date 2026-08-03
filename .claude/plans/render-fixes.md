# 渲染器与组件展示修复计划

对照 `plugin/js/` 旧实现逐条核对后的修复方案。分四组，按影响面排序。

---

## A 组：占位符渲染器正确性（`src/modules/shared/placeholders.tsx`）

影响 7 个模块的描述文本（weapon / character / equip / item / cc / skill表）。

### A1. `removeDynamicFloorSegments` 漏调用

**问题**：旧版 `replacePlaceholders` 第一步就是 `removeDynamicFloorSegments(desc)`（`v2-character.js:130`）。新版 `splitPlaceholders` 完全没调，只有 `SkillLevelTable.tsx:108` 单独调过一次。结果角色天赋/潜能里的 `（每层 {floor:xxx}）` 段落原样显示字面量。

**修复**：在 `splitPlaceholders` 开头对 `desc` 应用 `removeDynamicFloorSegments`，与旧版对齐。

**副作用**：`SkillLevelTable.tsx:108` 变成重复调用。该函数幂等（第二次无匹配），保留无害，但应删掉那行的显式调用以免误导。

### A2. `formatPlaceholderValue` 宽松回退偏离旧版

**问题**：旧版格式串不匹配 `^0(?:\.(0+))?(%)?$` 时直接 `String(value)`。新版加了 `format.includes('%')` → `×100`、`includes('.')` → `toFixed` 等回退（`:160-166`），会把 `%.1` 这类格式串从裸数字变成百分比，且对已是百分数的值重复 ×100。

**修复**：删除 `:159-166` 的宽松回退分支，严格式不匹配时返回 `String(value)`。

**风险**：若数据里真有非严格格式串且当前显示"看起来对"，改后会变裸数字——但那是旧站行为，属于回归对齐而非退步。

### A3. `splitTalentPlaceholders` 取不到值时产出假 `0`

**问题**：`finalValue` 为 undefined 时仍 `value = 0` 并产出 `kind: 'value'` 段（`:237-243`），渲染成带虚线下划线的 `0`，提示"原始值：0"。旧版在取不到值时保留原 `{0,1}` 字面量。

**修复**：`finalValue === undefined` 时改为 push `{ kind: 'text', text: match[0] }`，保留原文本，与 `splitPlaceholders` 的 `missingVar` 分支一致。

### A4. `CharacterDetail.tsx:89` 硬编码空 dataList

**问题**：`<TalentPlaceholderText desc={talent.description} dataList={[]} />` 传空数组，所有天赋占位符必然取不到值。这是 A3 的实际触发点——修了 A3 天赋描述会从"假 0"变成"裸 `{0,1}`"，仍不正确。

**修复**：需从 `useCharacterData.ts` 的天赋数据里取出真实 `dataList`（`attachBuff` / `skillBbModifier` / `skillParamModifier` / `attrModifier` 结构），传给组件。需先确认 `talents` 的数据形状是否已包含这些字段；若未加载，要补数据层。

**依赖**：A4 必须和 A3 一起做，否则天赋描述从一种错变成另一种错。

---

## B 组：富文本渲染器（`src/lib/richtext.tsx`）

### B1. `inline-flex` 破坏长文本换行（观感主因）

**问题**：`:218` 对所有 `<@tag>` 段落一律加 `inline-flex items-center gap-0.5`。flex 容器内文本不参与外层行盒换行，长句整体溢出不折行。旧版 `.textstyle-icon-text` 只在**有图标时**才加，纯配色走普通 `<span>`。

**修复**：拆成两条路径——有 `image` 时用 `inline-flex items-center gap-0.5`；无 image 时用普通 `<span>` 仅挂 color。

### B2. 有图标时 color 作用域错位

**问题**：旧版结构是 `<span class="textstyle-icon-text"><img><span style="color">内容</span></span>`，color 只作用于内层文字。新版把 `style={{color}}` 放在外层 flex 容器上（`:218`），图标一并继承，用 `currentColor` 的图标会被染色。

**修复**：外层容器不设 color，内层文字再包一层 `<span style={{color}}>`。同一处改动可与 B1 合并。

### B3. 多余 span 包裹层

**问题**：两处与旧版不一致地多包了 `<span>`——
- `:208-212` 样式缺失时旧版直接返回 `renderedInner`（仅 `info` 标签加灰色）
- `:239` depth≥2 的 `<#>` 标签旧版直接返回 `renderedInner`

**修复**：无样式/无 color 时直接 push `innerNodes`（用 `<Fragment key>` 承载 key），不包 span。

### B4. 逐字符 push 的性能问题

**问题**：`:306` 每个普通字符单独 `pushText(char)` → 一个数组元素。500 字描述产生 500 个 React 子节点。旧版是字符串拼接。

**修复**：主循环改为累积普通字符到缓冲区，遇到 `<` 或结尾时一次性 flush。属于纯优化，不改渲染结果。

**优先级**：低于 B1-B3，可单独提交。

---

## C 组：组件展示方式（上一轮已报告，一并列入）

### C1. `EntityListPanel` 未跟随布局重构改造（最影响观感，14 个模块）

**问题**：`EntityListPanel` 仍是旧的竖向左栏设计——内部 `flex-col`、筛选区 `max-h-[45%]`、列表 `flex-1` 自行滚动（`:247-271`）。但 `ListDetailLayout` 现在把它放进 `max-h-[45vh]` 的横向通栏（`ListDetailLayout.tsx:41`）。后果：
- 列表实际只剩 ~24vh，配合 `ROW_HEIGHT = 52` 一屏仅 4-5 条
- 双层 `overflow-y-auto` 嵌套，出现嵌套滚动条、滚轮事件被吞
- `max-h-[45%]` 的百分比基于 `max-height` 容器，高度未定时不生效

**修复**：把 `EntityListPanel` 从"竖向栏"改造为"横向通栏"——
- 筛选区改单行 inline 布局（搜索框 + facet 横向排列，超出换行），去掉 `max-h-[45%]`
- 列表从单列改网格（`grid` 多列自适应），符合记忆中"横向流式或网格"的决策
- 去掉内部 `flex-col` + 自身滚动，滚动只保留 `ListDetailLayout` 外层一处
- 虚拟化路径需重新评估：`ListLayout` 是单列布局，改网格后要换 `GridLayout` 或对网格禁用虚拟化

**风险**：这是本计划最大的一块，涉及虚拟化策略变更，建议独立提交并逐模块回归。

### C2. `Chip` 丢失 `chip__label` 样式槽（53 处）

**问题**：`Chip` 仅在 children 是 string/number 时自动包 `Chip.Label`（`chip.js` 的 `chipChildren`）。传 ReactNode 就拿不到 `chip__label` 的 `px-0.5`，内边距塌掉。典型：`ItemModule.tsx:75` 的 `<Chip><RarityLabel/></Chip>`、`EntityListPanel.tsx:212` 的 `badge`。

**修复**：所有传非字符串 children 的 `Chip` 显式包 `<Chip.Label>`。可先批量 grep 定位再逐个改。

### C3. `ItemModule.tsx:73` 三元表达式恒等

**问题**：`{detail.description ? item.name : detail.description || item.name}` 两个分支都回到 `item.name`（false 分支里 `detail.description` 必为空）。整个表达式恒等于 `item.name`。

**修复**：简化为 `{item.name}`。若原意是"有描述时显示描述作副标题"，需确认意图后另行处理。

### C4. `ListDetailLayout` 渲染期 setState

**问题**：`:30-32` 在渲染函数体里 `queueMicrotask(() => setMobileView('detail'))`。这是把警告藏起来而非修掉——多跑一轮渲染，且 `hasSelection` 为真时用户无法手动切回列表（切回就被拽回详情）。

**修复**：改为从 `route.id` 派生视图状态，或用 `useEffect` + 允许用户覆盖的独立 state（记录"用户主动返回过"）。

### C5. `Card` 深色主题下无边界

**问题**：`.card` 只有 `shadow-surface` 无 border（`card.css`），而深色主题 `--surface-shadow` 是 `0 0 0 0 transparent`（`variables.css:234`）。卡片边界在深色下完全消失。上一轮提交刚把手写 div 换成 `Card`，深色下反而更糊。

**修复**：在 `globals.css` 里为 `.card` 补深色模式边框，或给 `DetailSection` 的 `Card` 加 `border border-border` className。倾向前者——全站统一，不用逐处传 className。

---

## D 组：不修改（已核实为刻意行为）

### D1. `attrFormat.ts` 的 `< 1` / `< 10` 阈值

`formatAttrValue`（`:37-48`）与旧版 `v2-equip.js:52-71` 逐行一致，含 `Math.abs(val) < 1` 判比率、`< 10` 上限、`AllDamageTakenScalar` 取 `1 - val`。规则本身不自洽（「力量 +0.5」会显示 `50.00%`；存成 15 的比率会显示 `15`），但这是刻意沿用的既有显示口径，改动会影响全站属性数值。**不在本次范围**；若要改需单独决策。

### D2. `escapeRegex` + `\b` 变量名替换

`placeholders.tsx:116` 的 `\b${name}\b`：`atk` 不会误匹配 `atk_scale`，因 `_` 是 word 字符使 `\b` 不成立。与旧版同写法，无 bug。

---

## 执行顺序

1. **A 组**（A1 → A2 → A3+A4 合并）：纯逻辑修复，改动集中在两个文件，可先做。A4 需先探查数据层。
2. **B 组**（B1+B2 合并 → B3 → B4）：B1/B2 同一处代码，一起改。
3. **C 组**：C3/C5 是小改；C2 机械但量大；C4 需想清交互；C1 最大，独立提交。
4. **验证**：每组后跑 `npm run typecheck`。视觉验证需要 Chrome MCP（当前连不上）或用户手动确认。

## 待确认

- A4：`useCharacterData.ts` 的 `talents` 是否已含 `attachBuff`/`skillBbModifier` 等字段，或需补数据加载。
- C1：列表改网格后每行显示几列、是否保留虚拟化。
- C3：`item.name` 是否就是原意。
