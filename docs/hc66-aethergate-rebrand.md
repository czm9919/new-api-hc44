# hc66：AetherGate 品牌重塑

> 版本：`v1.0.0-rc.66+hc66`
> 目标：把项目变成独立产品 **AetherGate**，不再是「去掉字样的 New API」。

## 品牌

- 名称：**AetherGate**（AI 模型统一中继网关）
- 标语：AI Relay Fabric / 一个端点，接入所有模型 · 为智能体时代而生
- 标识：深靛蓝 → 电光紫渐变圆角方块，发光 "A" 与信号节点
- 资源：`web/public/{logo.png,favicon.ico,icon-192.png,icon-512.png,apple-touch-icon.png,icon-maskable-512.png}` 全部重新生成；`web/src/assets/logo.tsx` 新 SVG
- 默认站点名：前端 `DEFAULT_SYSTEM_NAME` / 后端 `common.SystemName` / `index.html` / `manifest.json` / 初始化安装默认值统一为 `AetherGate`

## 视觉系统（web/src/styles/theme.css）

- 主色：电光紫 `oklch(0.52 0.235 274)`；辅助渐变紫→品红→青
- 画布：浅色为瓷白微紫底；深色为深靛蓝黑底
- 侧栏：浅/深模式统一为深靛蓝控制台色，悬停/选中跟随 sidebar token，默认布局由 `inset` 改为 `sidebar`
- 圆角 12px，恢复柔和分层阴影（取代此前的全透明阴影）

## 页面重做

| 页面 | 改动 |
| --- | --- |
| 首页 `/` | 极光渐变 Hero + 品牌徽标 + 大标题；新增路由控制台预览（请求/响应、路由管线、回执）；四项指标条；bento 能力卡片；三步接入；渐变 CTA |
| 登录/注册 `/(auth)` | 桌面分屏：左侧品牌渐变面板（卖点列表），右侧毛玻璃表单卡片；移动端顶部品牌 |
| 后台壳层 | 深色侧栏 + 紫色主色 + 新 Logo；公开顶栏滚动后为毛玻璃胶囊 |
| 页脚 | 重写为 AetherGate 品牌 + 产品/工作台/账户三列自有链接，移除上游文档站与项目外链 |
| 关于页 | 新品牌介绍、三条能力卡片、版本徽标、通用 AGPL-3.0 说明；管理员自定义内容逻辑保留 |
| 文案 | 新增 60+ 中英 i18n 键；精确整值替换：渠道→线路、令牌→密钥、兑换码→充值码 |

## 合规与保留

- 源码文件版权头、`LICENSE` 保留；关于页展示通用 AGPL-3.0 义务说明。
- 系统更新检查（GitHub releases API）与任务插件市场默认源仍指向上游真实接口，属功能依赖，未改动。
- 默认 SQLite 文件名、内部缓存/加密命名空间、JWT issuer 等保持不变，避免破坏存量部署。

## 验证

- `bun run typecheck`、`bun run build` 通过
- 前端全量 vitest 通过
- `go build ./...` 通过；真实进程唤醒后用无头 Chrome 截图核对首页、登录页（浅/深）、后台概览页（浅色）均正常渲染
