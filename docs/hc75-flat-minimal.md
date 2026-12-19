# hc75 · 扁平化极简重构（Flat Minimal）

对外版本：**v3.4.0**　｜　范围：`web/` 全站（营销页 + 认证页 + 控制台 + 弹层）

## 1. 为什么做这一轮

hc69–hc74 五轮改版都在"换皮"：术语、导航、控制台分场景、浅色 SaaS 工作台。
用户每轮的评价都是同一句——**"这不就一眼看出来了"**。判断依据不在某个具体组件，
而在一整套模板指纹：

| 模板指纹 | 上游 / hc74 的写法 | 为什么一眼可辨 |
| --- | --- | --- |
| 渐变卡 | `linear-gradient(115deg, indigo → violet)` + 24px 阴影 | 模板化 SaaS 的首屏标配 |
| 光斑 | `blur-3xl` 白色 / 琥珀色圆形叠加 | shadcn 落地页惯用手法 |
| 毛玻璃 | `backdrop-blur-sm` + `bg-background/95` | 顶栏、抽屉、表头的"高级感" |
| 大圆角 | `rounded-2xl`(16px) / `rounded-[20px]` / `rounded-[24px]` | 悬浮胶囊语汇 |
| 彩色投影 | `rgba(79,70,229,0.35)` 蓝紫光晕 | 让卡片"飘"起来 |
| 胶囊芯片 | `rounded-full` 筛选器、计数徽标 | pill 组件库默认形态 |

结论：**只要还在用这套装饰语汇，无论主色换成什么，都是同一个模板。**
所以 hc75 的做法不是再调一次色，而是把这套语汇整体删掉。

## 2. 目标形制

扁平极简 = 纸 + 墨 + 发丝线。三条硬规则：

1. **单一墨色，单一纸色。** 前景 `--foreground`（墨 `#141414` 系），
   画布 `--background`（纸白 `#fcfcfb` 系）。强调色只保留一个（默认 graphite，
   预设可切），不再出现三色渐变。
2. **零高程。** 所有 `--shadow-*` token 置为 `0 0 0 0 transparent`。
   层次靠 `border`（1px，`--border`）+ 留白 + 字重，不靠投影。
3. **小半径。** `--radius: 0.25rem`（4px），派生 `--radius-sm/md/lg/xl/2xl…`
   由此等比缩放。卡片 `rounded-md`(4px)，徽标 `rounded-sm`(2px)，
   chip 与图标底 2–3px。

### 2.1 排版作为唯一的"装饰"

去掉色彩与光影后，页面节奏由排版承担：

- **等宽小标**：`font-mono text-[10.5px] tracking-[0.14em] uppercase text-muted-foreground`
  作 eyebrow / 分组标签，替代彩色 pill。
- **超大标题**：`text-[26px] sm:text-[30px] font-semibold tracking-[-0.025em]`，
  靠字距收紧而非加粗。
- **发丝网格**：`divide-x` / `border-t` 组成表格化信息区，替代卡片嵌套。
- **编号**：`01 / 02 / 03` 等宽编号做步骤序列，替代渐变连接线。

## 3. 逐项改动清单

### 3.1 全局 token 与基础样式

| 文件 | 改动 |
| --- | --- |
| `src/styles/theme.css` | `--radius: 0.25rem`；`--shadow-*` 全透明；前景/画布收敛为单墨单纸 |
| `src/styles/theme-presets.css` | 半径轴收敛：`none=0 / sm=.125rem / md=.25rem / lg=.3125rem / xl=.375rem`（原为 0/.25/.5/.75/1rem，会把扁平体系重新圆化） |
| `src/styles/index.css` | 删除 `.bg-radial` 工具类（全仓零引用）与 `@utility faded-bottom`（渐变淡出）；`@keyframes appear` 去掉 `blur(0.5rem)→blur(0)`，只留 `opacity` + `translateY`；新增扁平 toast 规则 |
| `src/components/config-drawer.tsx` | 预设色板 `linear-gradient(135deg,…)` → 硬边双色块（两块 50% 平涂 + `rounded-sm` 描边） |

**保留的渐变**（属于功能语义，不是装饰）：

- `.skeleton-shimmer` 与 `auto-skeleton-fade` 的线性渐变 —— 骨架加载的"扫光"语义。
- `scrollbar` 的 `mask-image: linear-gradient` —— 遮罩，不是可见填充。

### 3.2 删除的纯装饰组件

先 grep 验证零引用，再整文件删除：

```
web/src/features/home/components/gateway-card.tsx        (bg-gradient-to-r, blur-3xl)
web/src/features/home/components/feature-item.tsx
web/src/features/home/components/stat-item.tsx
web/src/features/home/components/connection-line.tsx     (bg-gradient-to-br, bg-radial)
web/src/features/home/components/hero-buttons.tsx
web/src/features/home/components/hero-terminal-demo.tsx
web/src/features/home/components/icon-card.tsx
web/src/features/home/components/scrolling-icons.tsx
web/src/components/layout/components/glow.tsx            (bg-radial from-amber-500/60)
web/src/components/layout/components/mockup.tsx          (rounded-2xl)
```

`features/home/components/` 目录现在只剩 `index.ts`（只导出 5 个 sections）与 `sections/`。

### 3.3 控制台首屏（最强模板证据 → 最强扁平证据）

`src/features/dashboard/components/overview/overview-dashboard.tsx` 里的紫色
渐变引导卡是"一眼模板"最直接的证据，改写为细线卡片：

- 删除 `bg-[linear-gradient(115deg,#312e81_0%,#4f46e5_52%,#818cf8_100%)]`
- 删除 `shadow-[0_18px_48px_-24px_rgba(79,70,229,0.65)]`
- 删除 `rounded-[20px]`、`blur-3xl` 白色光斑
- 删除所有反色排版（`text-white/70`、`bg-white`、`border-white/25`）
- 标题改为 `text-[22px] sm:text-[26px] font-semibold tracking-[-0.025em]`，
  eyebrow 改为等宽大写小标
- `StartStepItem` / `RequestPreview` / `QuickActionItem` 全部 `rounded-lg|xl → rounded-sm`，
  去 `shadow-xs`，`bg-foreground/[0.035]` 代码块改 `bg-muted/40 + border`，
  signal 行改 `border-b` 分隔列表

同目录 `summary-cards.tsx`、`panel-wrapper.tsx`、`performance-health-panel.tsx`
的 `rounded-[20px]`/`rounded-xl`/`shadow-xs` 同步收敛。

### 3.4 全站卡片与数据面

| 位置 | 改动 |
| --- | --- |
| `features/pricing/components/model-card.tsx` | `rounded-2xl` + `hover:shadow-[0_16px_40px_-18px_rgba(79,70,229,0.35)]` → `rounded-md border`，hover 只变边框色；删除顶部 2.5px 渐变 hover 线；图标底 `bg-primary/[0.07] ring-1` → `bg-muted`；价格带 `bg-[#f5f8ff] ring-[#e3ecfb]` → `bg-muted/30 border` |
| `features/pricing/components/pricing-sidebar.tsx` | 删除 `shadow-[0_4px_10px_-4px_rgba(79,70,229,0.55)]`；筛选芯片 `h-7 rounded-full` → `h-6 rounded-sm font-[11.5px]`；计数徽标 → `rounded-[2px] font-mono` |
| `features/rankings/components/*-section.tsx`（5 个） | `ring-border/70 rounded-[20px] ring-1` → `border-border rounded-md border` |
| `components/data-table/core/data-table-view.tsx` | `rounded-2xl shadow-[0_1px_2px_…]` → `rounded-md`；分页徽标 `rounded-full bg-primary/10 text-primary` → `rounded-sm border font-mono` |
| `components/data-table/core/column-pinning.ts` | 列固定投影 `shadow-[±8px_0_10px_-10px]` → 边框（`border-r`/`border-l`） |
| `ai-elements/code-block.tsx` | 折叠期底部 `bg-linear-to-b from-muted/20 to-background` 渐隐 → 一道 `border-t` 发丝线；容器 `rounded-lg shadow-xs` → `rounded-sm` |
| `ai-elements/shimmer.tsx` | 文字扫光渐变（`bg-clip-text` + 双 `linear-gradient`）→ 纯透明度脉动（1 → .42 → 1），prop 签名保持不变 |

### 3.5 其余零散收敛（统一为 `rounded-md` + `border-border`）

`features/auth/auth-layout.tsx`（`rounded-[24px] shadow-[0_16px_40px_rgba(16,24,40,0.08)]`）、
`features/lab/index.tsx`（`from-primary/10 via-card to-card bg-gradient-to-br rounded-2xl`）、
`features/playground/components/input/playground-input.tsx`（`shadow-[0_18px_60px_-32px] ring-1 rounded-xl`）、
`components/floating-window.tsx`、`components/model-group-selector.tsx`、
`components/ui/{alert-dialog,command,dialog,drawer,sheet,empty,icon-badge,sidebar}.tsx`、
`features/{setup,task-plugins,keys,usage-logs,system-settings,wallet,profile,security,channels}/*` 等
50 个文件，`rounded-xl|2xl|3xl` 批量替换为 `rounded-md`。

**过渡背板**统一为墨色半透明（`bg-foreground/25~40`），不再 `bg-black/50 + backdrop-blur`。
表头 / 抽屉页脚 / 输入区工具栏的 `backdrop-blur` 全部移除（改为不透明底色 + 边框）。

### 3.6 语义性圆形（有意保留）

以下 `rounded-full` 不是装饰，是"状态/身份"的表达，保留：

- 用户头像、模型/渠道图标底
- 状态点 `size-2 rounded-full`（在线/离线/告警）
- 进度环、开关 `switch`、radio、slider 手柄
- 分页点

> 注意：`features/keys/components/__tests__/api-key-group-cell.test.tsx`
> 显式断言倍率徽标必须含 `rounded-full`，该处**不得**改动（业务上它是倍率标记点）。

### 3.7 顶部加载条发光

`src/components/navigation-progress.tsx` 使用 `react-top-loading-bar`，
默认 `shadow: true` 会生成 `box-shadow: 0 0 10px var(--color), 0 0 10px var(--color)`
的发光拖尾。改为 `shadow={false}`，颜色 `var(--muted-foreground) → var(--foreground)`，
回归"一条墨色进度线"。

## 4. 验收标准与实测结果

探针脚本 `shot-hc75.mjs`（项目根）用 CDP 驱动 headless Edge，
在真实登录态下逐页统计 DOM 的装饰节点，并输出 1920 / 1440 / 390 三档截图。

判定项：

| 指标 | 标准 | 实测（1920 & 1440） |
| --- | --- | --- |
| `--radius` | 0.25rem | ✅ `0.25rem` |
| `gradientNodes`（`backgroundImage` 含 gradient） | 0 | ✅ `/`、`/pricing`、`/rankings`、`/about`、`/dashboard/overview`、`/keys`、`/usage-logs/common` 全为 0 |
| `bigRadiusNodes`（`borderTopLeftRadius ≥ 16px`） | 仅头像等语义圆形 | ✅ 定价页 41 → 4（仅头像），其余页 0–6 |
| `shadowNodes`（`boxShadow` ≠ none 且非全透明） | 0 | ✅ 关闭加载条发光、toast 投影、列固定投影后为 0 |
| `hScroll`（`scrollWidth > clientWidth`） | false | ✅ 全部页面 false |

其他验证：

- `bun run typecheck`（`tsgo -b`）→ exit 0
- `bun run build` → `Total: 27546.4 kB / gzip 9417.0 kB`，CSS `386.5 kB / gzip 58.8 kB`
- `bunx vitest run` → 246 files / 2933 tests 全通过
- `go build -trimpath -ldflags "-s -w"` → 单二进制，内嵌 `web/dist`
- 本地部署 `gateway-deploy/hc-gateway.exe --port 3000` → `/api/status` 200

## 5. 后续维护须知

1. **不要给卡片加投影。** 需要层次就加边框或加留白；`shadow-*` token 恒为透明。
2. **不要用渐变做装饰。** 仅骨架扫光与滚动遮罩允许线性渐变。
3. **不要用 `rounded-xl` 及以上。** 卡片 `rounded-md` 封顶；徽标 `rounded-sm`。
4. **不要让主题预设破坏扁平。** 新增半径预设时同步收敛 `theme-presets.css`。
5. **新增第三方带阴影/渐变的组件时**，在挂载处显式关闭（如 `shadow={false}`），
   或用 `!important` 的扁平覆盖规则（参考 `[data-sonner-toast]` 一节）。
