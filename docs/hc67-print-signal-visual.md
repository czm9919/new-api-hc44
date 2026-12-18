# hc67 — Print & Signal 视觉重做

## 为什么

hc66 的 AetherGate 虽然换了名字与图标，但首页仍是「紫色渐变 + 极光光斑 + 毛玻璃 +
圆点窗口 + bento 卡片」的 AI 模板脸，控制台也仍是白底彩色徽章的通用后台观感，
与 New API 的差别只在配色和文案。

hc67 的目标：**第一眼看不出模板来源，也没有「AI 生成设计」的套话痕迹。**

## 设计方向：纸墨 + 信号橙（印刷编辑系统）

| 项 | 规则 |
| --- | --- |
| 浅色 | 暖纸底 `oklch(0.948 0.014 86)` ≈ `#f1ede4`，墨字 `#14130f`，卡片 `#fbf8f2` |
| 深色 | 炭墨底 `#151310`，骨白字 `#ece6da`，卡片 `#1b1916` |
| 强调色 | 单一朱橙 `#d63a1c`（浅）/ `#ff5a36`（深），不做渐变字、不做发光 |
| 圆角 | 基准 `--radius: 0.25rem`，所有组件约 2–6px，pill 仅保留给状态标签 |
| 阴影 | 全部压平为 1px 硬线或极短投影；强调用边框、规线、色块 |
| 字体 | UI 仍用 Public Sans；标题用 Lora（中文回退思源宋/宋体）；标签与数据用系统等宽 |
| 版式 | 左对齐、强网格、发丝线分区、编号（01/02/03）代替图标堆叠 |

新增工具类（`src/styles/index.css`）：`ag-label`（等宽大写标签）、`ag-grid`（纸面方格）、
控制台侧栏激活态左侧 3px 信号边。

## 改动清单

- `web/public/*`：新图标（纯 Python 无依赖渲染）——信号橙方块 + 墨色方括号门 + 纸色箭头。
- `web/src/assets/logo.tsx`：与 PNG 一致的扁平 SVG。
- `web/src/styles/theme.css`：整份色板、字体栈、阴影、侧栏 token 重写。
- `web/src/styles/index.css`：选区色、等宽代码栈、`ag-*` 工具类、侧栏细节。
- 首页 `features/home/components/sections/*`：
  - `hero.tsx`：衬线大标题 + 路由单（真实表格与 curl 示例），删除极光/渐变/窗口点。
  - `stats.tsx`：四列规线数字带。
  - `features.tsx`：编号式能力清单（无卡片、无图标块）。
  - `how-it-works.tsx`：`bg-foreground text-background` 反白步骤色带。
  - `cta.tsx`：左对齐大标题 + 双线。
- `components/layout/components/public-header.tsx`：实心顶栏 + 底边线（去掉胶囊/毛玻璃/版本号）。
- `components/layout/components/footer.tsx`：2px 顶线、等宽列标题、新标语。
- `features/auth/auth-layout.tsx`：墨色品牌板（网格 + 编号条目）+ 纸面表单。
- `features/about/index.tsx`：Colophon 式关于页。
- 控制台：`icon-badge.tsx` 全色调单色化、`panel-wrapper.tsx` / `section-page-layout.tsx`
  标题衬线化、`overview-dashboard.tsx` 去掉渐变背景与水印常量、`summary-cards.tsx`
  去掉侧栏渐变并改衬线标题、`rankings/index.tsx` 删除蓝色光斑。
- 元信息：`index.html` / `manifest.json` 的主题色与描述同步。
- i18n：补齐 17 个新键（zh / en）。

## 验证

- `bun run typecheck` 通过；`bun run build` 通过。
- 真机 3000 端口：`/api/status` 返回 `v1.0.0-rc.67+hc67`。
- 无头 Chrome 截图：`shots/landing_hc67_light.png`、`landing_hc67_dark.png`、
  `landing_hc67_full_dark.png`、`dashboard_hc67.png`、`signin_hc67.png`。
