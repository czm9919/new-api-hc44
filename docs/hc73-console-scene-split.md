# hc73 — 控制台按场景分裂侧栏与页面骨架（v3.2.3）

## 背景

hc72 把顶栏拆成 6 种形态，但用户仍反馈「控制台所有导航栏和页面都很像」。
根因是两处共用骨架没动：

- **侧栏**：27 个后台页面共用同一个深海军蓝侧栏，无论总览、资金还是运营。
- **页头**：27 个页面共用同一个 `SectionPageLayout`——左侧蓝竖条标题 + 右侧
  操作按钮，结构完全一致。

顶栏换了但侧栏和页头没换，视觉锚点仍被复制。本轮把这两处也按场景分裂。

## 1. 场景广播（Context）

`header-context.ts` 新增 `ConsoleSectionContext`（默认 `default`）与
`useConsoleSection()`。`AuthenticatedLayout` 依据 `resolveHeaderContext()` 解析
当前 section 并注入；这样被 27 个页面共用的 `SectionPageLayout` / `AppSidebar`
无需各自挂载 Router，测试环境也能安全降级。

## 2. 侧栏按场景换色系

`AppSidebar` 根节点挂 `data-console-section={section}`，`index.css` 用 CSS 变量
为 6 个场景定义不同的侧栏底色渐变与激活胶囊色：

| 场景 | 侧栏底色 | 激活胶囊 |
| --- | --- | --- |
| overview 总览 | 深蓝 | 亮蓝 |
| workspace AI 工坊 | 深靛紫 | 紫色 |
| finance 资金 | 深墨绿 | 翠绿 |
| insight 数据洞察 | 深青蓝 | 天蓝 |
| admin 平台运营 | 深海军蓝 | 亮蓝 |
| default 账户中心 | 深蓝灰 |  steel 蓝 |

切到不同模块，整条命令栏的颜色与高亮色都不同。

## 3. 页头骨架按场景分化

`SectionPageLayout` 内部新增 `PageHeader`，按 section 渲染真正不同的结构：

- **overview**：无竖条大标题（26–30px）+ 宽松留白
- **workspace**：紫色圆角图标徽标 + 标题
- **finance**：翠绿竖条 + 标题
- **insight**：淡蓝底整条容器 + 图表图标 + 标题
- **admin**：蓝竖条 + 标题（保留原形态）
- **default**：简洁标题 + 底部分隔线

## 4. 验证

- `bun run typecheck`、`bun run build`、前端全量 vitest 通过。
- 真机截图核对：总览 / 工坊 / 资金 / 调用记录 / 用户管理 / 账户资料，
  侧栏底色与页头形态互不相同。
