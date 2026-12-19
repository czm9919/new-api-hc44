# hc72 — 导航栏按场景分化（v3.2.2）

## 背景

hc71 重排了各页面内部的信息架构，但用户仍反馈「所有页面导航栏都是一样的，
一看就能看出来」。根因是两类页面都共用同一条顶栏：

- 公共站（首页 / 模型目录 / 热度榜 / 关于 / 法务）统一使用 `PublicHeader`，
  一条白底通栏 + 居中 Logo + 胶囊导航 + 右侧工具。
- 控制台所有后台页统一使用 `AppHeader`，一条 `SystemBrand + 搜索 + 通知 +
  语言 + 配置 + 头像` 工具栏。

顶栏是视觉锚点，结构完全相同会让页面差异被抵消。本轮让顶栏按路由呈现真正
不同的骨架，而不只是换文案或换颜色。

## 1. 场景解析（单一事实来源）

新增 `web/src/components/layout/lib/header-context.ts`：

- `resolveHeaderContext(pathname)` → `{ section, titleKey }`
  - `section`：`overview` / `workspace` / `finance` / `insight` / `admin` / `default`
  - 路由规则按「越具体越靠前」排序（例如 `/redemption-codes` 归运营后台，
    不归资金）；`titleKey` 从 `NAV_CATALOG` 反查，动态 `/chat/` 与
    `/system-settings/*` 单独兜底。
- `resolvePublicChrome(pathname)` → `PublicChrome`
  - `home` / `catalog` / `rankings` / `about` / `legal` / `default`

## 2. 公共站顶栏（6 种形态）

`web/src/components/layout/components/public-header.tsx` 重写为按 `chrome`
分支渲染，**结构不同**：

| 形态 | 顶栏结构 |
| --- | --- |
| `home` | 悬浮胶囊导航（圆角 + 毛玻璃 + 轻投影），透明叠在首页天空渐变上；滚动后切换为实底 + 深投影 |
| `catalog` | 白底工具条：品牌 + 竖线 + 栏目名（模型目录），链接为**下划线页签**（选中加粗 + 主色下划线），登录为描边按钮 |
| `rankings` | 蓝色渐变整栏 + 白字；居中分段胶囊导航（选中白底蓝字），主按钮反白，三栏网格（品牌 / 导航 / 工具） |
| `about` | 暖纸底刊头 + 底部细线；三栏网格「左链接 / 中品牌 / 右操作」，链接为下划线样式，登录为带箭头文字链 |
| `legal` | 极简文档栏：返回链接 + 品牌，右侧仅语言 / 主题，最窄 `max-w-5xl` |
| `default` | 其余通用页保留原白色通栏 |

移动端全屏菜单与登录拦截弹窗为六种形态共用，交互保持一致。

## 3. 控制台顶栏（6 种形态）

`web/src/components/layout/components/app-header.tsx` 重写为按 `section`
分支渲染：

| 形态 | 顶栏结构 |
| --- | --- |
| `overview` | 透明画布；左侧「总览 + AI 网关控制台」标题，右侧工具组收进**悬浮胶囊** |
| `workspace` | 深靛蓝渐变整栏 + 白字；Sparkles 图标 + AI 工坊标识 + 当前页名 |
| `finance` | 白底 + 顶部翠绿强调线；绿色钱袋图标 + 页面标题 + Billing 副标 |
| `insight` | 淡蓝渐变底；图表图标 +「平台 › 页面标题」面包屑上下文 |
| `admin` | 深海军蓝渐变整栏 + 白字；盾牌图标 + `OPS` 徽标 +「平台运营 › 页面标题」面包屑 |
| `default` | 账户中心 / 其他页保留白色品牌栏（`SystemBrand inline`） |

- 六种形态共用同一批工具按钮（搜索 / 通知 / 语言 / 配置 / 头像）与
  `--app-header-height`，布局高度、侧栏定位、交互不变。
- 深色顶栏统一挂 `.hc-header-dark`，在 `web/src/styles/index.css` 中集中反白
  内部图标按钮（下拉面板渲染在 portal 中不受影响）。

## 4. 验证

- `bun run typecheck`、`bun run build` 通过。
- 前端全量 vitest 通过。
- 真机截图核对：首页 / 模型目录 / 热度榜 / 关于 / 法务 / 总览 / AI 工坊 /
  资金 / 调用记录 / 用户管理 / 系统设置，顶栏形态互不相同。
