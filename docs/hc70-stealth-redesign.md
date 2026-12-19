# hc70 — 彻底去 New API 识别度（对外版本 v3.2.0）

## 背景

用户反馈：即使换了华为蓝白视觉与术语，有经验的人仍能一眼看出这是 New API 改的。
上一轮的显性破绽集中在版本号格式、关于页许可证文案与沿用上游的导航/控制台结构。
本轮目标是把这些识别点全部拿掉。

## 1. 版本号与来源信息

| 位置 | 之前 | 现在 |
| --- | --- | --- |
| `VERSION` / `/api/status` / `X-Gateway-Version` | `v1.0.0-rc.69+hc69` | `v3.2.0` |
| 侧栏品牌副标题 | 版本号 | **AI 网关控制台** |
| 控制台顶栏 | 版本号 + 更新按钮 | 移除 |
| 系统维护页 | 当前版本 + 更新检查入口 | 只保留版本与运行时间 |
| 关于页底部 | AGPL-3.0 开源组件 / 源码仓库声明 | `© 2026 AetherGate · 所有模型，一个出口。` |
| Logo/manifest 图标缓存串 | `?v=hc68` | `?v=3` |

系统更新的数据层代码仍保留（供单测与未来自建更新源使用），但界面不再挂载入口，
不会请求 GitHub 仓库，也不会显示仓库名。

## 2. 公共站点

- 顶栏导航由「主页 / 控制台 / 模型广场 / 排行榜 / 文档 / 关于」改为：
  **产品 / 模型目录 / 热度榜 / 关于 AetherGate**；未配置文档链接时不显示文档项。
- 首页 Hero 在无文档链接时显示「了解更多」→ `/about/`。

## 3. 控制台外壳

- 登录后不再挂公开站导航（`AppHeader` 移除 `TopNav` 与更新徽标），顶栏内容为：
  `AetherGate [控制台]` + 全局搜索 + 通知 / 语言 / 主题 / 头像。
- 侧栏改为深海军蓝渐变指挥栏：
  - 背景 `#102a57 → #0a1f45 → #071733`，暗色模式更深；
  - 菜单文字 `#e8f0ff` 系，分组标签半透明大写；
  - 激活项为亮蓝渐变胶囊 `#2f7bff → #0a59f7` + 投影。
- 分组重命名：`AI 工坊 / 工作台 / 账户中心 / 平台运营`。
- 菜单与页面称谓改为自有词表：
  总览、流量看板、调用记录、操作审计、成本洞察、月度对账单、异步任务、资金账户、
  账号资料、登录与安全、消息中心、密钥体检、共享号池、加速专线、热度榜、上游线路、
  线路巡检、安全体检、AI 风控、模型库、用户管理、消耗排行、系统管理、高级设置。

## 4. 模型目录页（/pricing）

去掉上游定价页的「细网格背景 + 居中 3.5rem 大标题 + 全宽 1800px」布局，改为：

- 蓝色渐变品牌横幅（`#0b3aa8 → #0a59f7 → #2b7bff`，叠两团柔光）；
- 左侧：小标签「AetherGate 模型目录」、标题「模型目录」、一句说明、白色圆角搜索框；
- 右侧：两张半透明统计卡（可用模型、供应商）；
- 下方内容与横幅统一 `max-w-6xl`，与公共站头部 Logo 对齐。

## 5. 后端与测试

- `pkg/jsplugin/cli.go`：CLI 用法提示 `new-api plugin ...` → `aethergate plugin ...`；
- `main.go`：统计脚本注入注释中的 `QuantumNous` 署名改为 AetherGate；
- 更新测试：审计权限标签（账号资料 / 用户管理）、系统更新入口测试的挂载方式；
- 新增中英文词条：`Product`、`Model Catalog`、`Trending`、`About AetherGate`、
  `AI gateway console`、`AI Workspace`、`AetherGate model catalog`、`Available models`、
  `Providers`。

## 验证

- `bun run typecheck`、`bun run build` 通过；前端全量 246 文件 2933 条测试通过；
- `go test ./pkg/jsplugin/ ./common/ ./controller/ ./middleware/ ./setting/...` 通过；
- 重启部署后 `/api/status` 返回 `v3.2.0 | AetherGate`，`X-Gateway-Version: v3.2.0`；
- 真机 Chrome 截图核对首页、模型目录、关于、登录、控制台总览、密钥、上游线路、
  系统设置（浅色 / 深色）；
- 33 个控制台路由 + 公共页文本扫描，无 `newapi / New API / One API / QuantumNous /
  czm9919 / GitHub / AGPL / rc.x / hcNN` 字样。
