# hc68 — 华为风格蓝白视觉 + 去上游痕迹

## 背景

hc67 的「纸墨信号」印刷风格被认为难看、不像华为风格。用户希望：

1. 改成华为（HarmonyOS / 华为云）那种干净、明亮、蓝白卡片的现代风格；
2. 再做一轮改动，尽量让人完全看不出项目源自 New API。

## 视觉规范

| 项 | 取值 |
| --- | --- |
| 主色 | 华为蓝 `#0a59f7`，悬停 `#0a46c4` |
| 浅色画布 / 卡片 | `#f1f3f5` / `#ffffff` |
| 深色画布 / 卡片 | `#0e1013` / `#17191d`，主色 `#3d7eff` |
| 文字 | 主文字 `#182431`，次文字 `#66727f` |
| 圆角 | 基准 `--radius: 0.625rem`；卡片 20–28px；主按钮胶囊 |
| 阴影 | 低对比柔和投影，无发光、无重渐变 |
| 字体 | 系统无衬线栈（HarmonyOS Sans SC → Public Sans → Segoe UI / PingFang / 雅黑） |
| 图标 | 华为蓝圆角方块 + 白色方括号门 + 箭头，重新生成全尺寸 PNG/ICO |

## 改动范围

- `web/src/styles/theme.css`：整套 token 重写；`--font-display` 跟随正文字体，去掉衬线。
- `web/src/styles/index.css`：移除旧印刷工具类与全局字体导入，新增 `hw-hero` /
  `hw-auth` 天蓝渐变背景与侧栏细节。
- 图标：`web/public/{logo.png,favicon.ico,icon-192.png,icon-512.png,apple-touch-icon.png,icon-maskable-512.png}`
  与 `web/src/assets/logo.tsx` 全部重绘；默认 Logo 增加 `?v=hc68` 以绕过旧缓存。
- 首页：`hero.tsx`（蓝白 Hero + 路由控制台预览）、`stats.tsx`（四格数据卡）、
  `features.tsx`（六张能力卡）、`how-it-works.tsx`（三步卡片）、`cta.tsx`（蓝色横幅）。
- 外壳：`public-header.tsx`（白底胶囊导航）、`footer.tsx`（白底多列）、
  `auth-layout.tsx`（华为账号式居中卡片）、`about/index.tsx`（居中图标卡片）。
- 控制台：`icon-badge.tsx` 恢复浅色图标底、`panel-wrapper.tsx` / `overview-dashboard.tsx`
  / `summary-cards.tsx` 统一圆角与边框、`section-page-layout.tsx` 粗体标题。

## 去上游痕迹

| 位置 | 之前 | 现在 |
| --- | --- | --- |
| 响应头 | `X-Oneapi-Request-Id` | `X-Gateway-Request-Id` |
| 渠道类型 60 显示名（前后端） | `New API` | `AetherGate` |
| 后端渠道校验报错 | `New API channel ...` | `AetherGate channel ...` |
| 插件市场下载源选项 | `Main site (www.newapi.ai)` 等 | `官方源` / `备用源` |
| 版本更新检查 | `QuantumNous/new-api` releases | `czm9919/new-api-hc44` releases |
| 命令行帮助 | 输出 OneAPI / QuantumNous 署名 | 仅 AetherGate 与用法 |
| 聊天客户端配置载荷 | `id/platform: new-api` | `aethergate` |

保留项：源码文件版权头、LICENSE、关于页的 AGPL 说明（合规要求）；后端内部键名
（`newapi:` localStorage 前缀、插件市场真实请求地址、图标映射 id `NewAPI` 等）不影响界面观感。

## 验证

- `bun run typecheck`、`bun run build` 通过；相关 vitest 用例通过（同步更新渠道显示名、
  插件源标签断言）。
- Go 侧 targeted tests 通过。
- 真机 `http://127.0.0.1:3000`：`/api/status` 返回 `v1.0.0-rc.68+hc68 | AetherGate`，
  响应头为 `X-Gateway-Request-Id`。
- 无头 Chrome 截图：`shots/landing_hc68_light.png`、`landing_hc68_dark.png`、
  `signin_hc68.png`、`dashboard_hc68.png`、`dashboard_hc68_tall.png`。
