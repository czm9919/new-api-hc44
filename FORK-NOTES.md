# 这个仓库是什么

`czm9919/new-api-hc44` 是 [QuantumNous/new-api](https://github.com/QuantumNous/new-api)
的**定制分支**，基线 `v1.0.0-rc.51`。上游的 API 网关、渠道路由、计费内核全部保留，
在它之上加了三块与「QQ 社群运营」相关的能力，当前版本号 `v3.2.0`。

如果你只是要部署一个通用的 New API，用上游仓库即可。这里的改动是为了一套具体场景：
用 QQ 群发放免费额度，并且要能追到「谁领的」。

## 定制点

### 1. QQ 号绑定面板账号

- 站点新增 `/api/qq/agent/ping`、`/api/qq/agent/verify` 两个机器人接口，
  用 `X-QQ-Agent-Token` 鉴权（对应 option `qq_agent_token`）。
- 用户在面板生成 8 位一次性绑定码（10 分钟有效、用过即废、重新生成作废旧码），
  私聊机器人发 `/绑定 <码>` 完成绑定。
- 一个 QQ 只绑一个账号，一个账号只绑一个 QQ。
- 前端入口：幸运大转盘 → QQ 绑定。
- 配套的 AstrBot 插件在 [czm9919/astrbot_plugin_newapi_qq](https://github.com/czm9919/astrbot_plugin_newapi_qq)。

### 2. 幸运大转盘 / 免费额度门禁

- 抽奖可以要求先绑定 QQ（option `lottery_require_qq`）。
- 免费模型可以要求先绑定 QQ（option `qq_require_for_free`）。
- 签到只增加免费额度，不会把含免费的总额当成付费余额。

### 3. 官方价三源同步

`官方价` 来自三个公开价格表，合并优先级 **basellm > models.dev > LiteLLM**：

| 源 | 条目数 | 说明 |
| --- | --- | --- |
| basellm `ratio_config-v1-base.json` | 403 | 官方 `billing_expr`，用计费引擎求值 |
| models.dev `api.json` | 3399 | 各 provider 的 `$/1M` |
| LiteLLM `model_prices_and_context_window.json` | 4224 | 厂商价表，覆盖最广 |

- 名称匹配三级降级：精确 → 去厂商前缀 → 去版本/量化/上下文尾巴。
- 后台每 6 小时自动刷新快照（`options.OfficialPricingSnapshot`），也可在
  系统设置 → 模型 →「一键同步官方定价」手动触发。
- 换算：`ModelRatio = 官方 $/1M ÷ 2`，`CompletionRatio = 输出价 ÷ 输入价`。
- 价格表里没有按 token 报价的模型**不会被编价**，保持平台默认倍率。

### 4. 前端：扁平化 / 极简风

`--radius` 收紧、`--shadow-*` 全族置透明、默认配色改为石墨灰阶 ink；
深度关系由 1px 描边承担。改动集中在 `web/src/styles/theme.css` 与几个页面组件，
语义色与图表色保留。

### 5. 支付回调金额回验（hc64）

epay 的异步通知里带着 `money`，而入账链路原来只认 `trade_no`：任何签名合法但
金额被改小的通知都会被照单入账。现在在 `RechargeEpay` 的事务内比对订单金额
（decimal 比较、1 分容差），不符直接拒绝，订单保持 `Pending`。

Stripe / Creem / Waffo / WaffoPancake 按订单自身落库金额入账，不读回调金额，
结构上免疫，未改动。详见 `docs/hc64-payment-amount-guard-and-neutral-branding.md`。

### 6. 品牌中性化（hc64）

界面与**网络出口**上的上游项目痕迹一并处理：默认站点名、页面标题、PWA manifest、
错误页链接、渠道说明文案；响应头 `X-New-Api-Version` / `X-New-Api-Other-Ratios`、
CORS 里的 `New-Api-User`、OpenRouter 中转的 `HTTP-Referer`、插件安装上报
（改为默认关闭）、支付账单上的应用名、4 处对外 `User-Agent`。

AGPL 义务与真实协议名保留：copyright 头、关于页署名与 LICENSE 链接、页脚外链、
渠道类型 60 的显示名 `New API`。内部键名（localStorage 前缀、parserId、JWT issuer）
未动，改了会破坏已部署实例的会话。

### 7. 冒烟复查补漏（hc65）

真实进程冒烟时 `/api/status` 返回 `docs_link` 仍指向上游文档站，顺着又查出一批
Go 侧默认值：panic 响应的 GitHub 链接与 `new_api_panic` 类型、启动日志
`New API %s started`、备份文件名 `new-api-*.db`、Stripe 内部 reference 前缀、
Pyroscope 默认应用名、CLI `--help` usage、Waffo Pancake 买家标识、磁盘缓存目录名。
全部改为中性值；`DocsLink` 默认置空后前端自动回退 `/about/` 并隐藏错误页文档按钮。

Pancake 买家标识改为 `gateway-user-<id>`，校验同时接受旧值 `new-api-user-<id>`，
升级瞬间在途订单的回调不会因标识不匹配被拒。

未改动（改了会坏功能或丢数据）：默认 SQLite 文件名 `one-api.db`、插件市场默认源
地址、模型元数据同步地址（外部真实 API 路径）。

### 8. AetherGate 品牌与华为风格视觉（hc66 → hc67 → hc68）

从「去 New API 字样」升级为独立产品 **AetherGate**，并在 hc67 推翻 hc66 的
紫色渐变/极光/毛玻璃风格（AI 味过重），改为印刷编辑风格的「纸墨 + 信号橙」：

- 新品牌与图标：纯 Python 像素级生成 logo.png / favicon.ico / icon-192 / icon-512 /
  apple-touch-icon / maskable；SVG Logo 为扁平信号橙方块 + 墨色方括号门 + 纸色箭头，
  无渐变、无发光。
- 视觉系统（`theme.css` + `index.css`）：暖纸底 `#f1ede4` + 墨色 `#14130f` +
  单一朱橙 `#d63a1c`，深色为炭墨底 + 骨白字；4px 圆角、零发光阴影、发丝线；
  标题用 Lora 衬线（中文走思源/宋体），标签与数据用等宽字体，新增 `ag-label` /
  `ag-grid` 工具类与激活态信号边。
- 首页重写为印刷版式：左对齐衬线大标题「所有模型，一个出口。」+ 右侧「路由单」
  （字段表格 + 等宽 curl，取代极光/渐变字/圆点窗口）；无卡片栅格，四列规线数据带、
  编号式能力清单、反白「流程」色带、左对齐 CTA。
- 登录/注册页：左侧墨色品牌板（网格线 + 编号条目），右侧纸面表单仅用顶部双线界定，
  不套卡片阴影；关于页改为 Colophon 版式；顶栏统一为实心横线导航（去掉悬浮胶囊、
  毛玻璃与版本胶囊）。
- 控制台：图标徽章统一为单色（去掉彩色底片），面板标题改衬线，概览页移除渐变色块
  与水印，进度卡与侧栏激活态用墨块 + 信号边。
- 术语：渠道→线路、令牌→密钥、兑换码→充值码（精确整值替换，避免破坏长句）。
- 源码版权头与 LICENSE 保留（AGPL 合规）；系统更新检查、插件市场默认地址等
  仍指向上游真实接口，属功能依赖未改。

### 9. 华为风格重做与去上游痕迹（hc68）

hc67 的「纸墨印刷」风格被否定，改为华为 HarmonyOS 式的蓝白卡片体系，并继续清除
界面与网络出口中可辨认的上游名称：

- **色板**：浅色 `#f1f3f5` 冷灰画布 + 纯白卡片 + 华为蓝 `#0a59f7`（悬停 `#0a46c4`），
  深色为石墨底 `#0e1013` + `#17191d` 卡片 + `#3d7eff`；10px 基准圆角（卡片 20px、
  按钮胶囊），柔和低对比投影，去除全部衬线字体与印刷分隔线。
- **字体**：系统无衬线栈（HarmonyOS Sans SC → PingFang / 雅黑 / Segoe），移除
  Lora 与 Public Sans 的打包导入。
- **首页重写**：天空蓝 Hero + 左侧粗体大标题「一个入口，连接所有大模型。」+ 右侧
  白色圆角路由控制台预览（请求、线路、延迟/成本、自动故障转移浮层）；四格数据卡、
  六张能力卡片、三步快速开始、蓝色圆角 CTA 横幅、简洁页脚。
- **登录/注册**：华为账号式居中白卡 + 顶部 Logo，柔和蓝色顶部径向渐变，全宽蓝色
  胶囊按钮；关于页改为图标卡片 + 居中介绍。
- **顶栏/控制台**：纯白横线顶栏 + 胶囊导航与登录按钮；图标徽章恢复浅色底；面板、
  概览卡、数据看板统一 20px 圆角和轻阴影；侧栏白底浅蓝激活胶囊。
- **图标缓存**：默认 Logo 加 `?v=hc68` 查询串，manifest 与 apple-touch-icon 同步，
  避免旧图标被 7 天强缓存。
- **去上游痕迹**：响应头 `X-Oneapi-Request-Id` → `X-Gateway-Request-Id`；渠道类型 60
  显示名与 Go 报错文案改为 `AetherGate`；插件市场下载源标签改为「官方源 / 备用源」
  不再显示域名；验收/更新检查指向本仓库；CLI 帮助移除上游署名；聊天客户端配置
  载荷 id 改为 `aethergate`。源码版权头与 LICENSE 保留（AGPL 合规）。

详细清单见 `docs/hc68-huawei-style.md`。

### 10. 中文界面术语彻底统一（hc69）

hc66 只对少量整值词条做了精确替换，导致控制台里「线路」与「渠道」、「密钥」与
「令牌」、「充值码」与「兑换码」混用（例如侧栏叫「线路」、按钮却写「创建渠道」）。
本轮对文案做全量统一，并清理组件里硬编码的中文：

- **简体（zh）**：`渠道→线路` 429 处、`令牌→密钥` 172 处、`兑换码→充值码` 61 处。
- **繁体（zh-TW）**：`渠道→線路` 375 处、`令牌→金鑰` 123 处、`兌換碼→儲值碼` 66 处。
- **受保护语境不改**：支付渠道、平台或渠道、通知渠道（Channel notifications）、
  OAuth 的「访问令牌 / 存取令牌」「应用程序令牌 / 套用程式令牌」。
- **修正替换后的拗口组合**：如「查看 API 密钥密钥」→「查看 API 密钥」、
  「查看 API 密钥「x」的完整值」等 5 条审计文案。
- **组件硬编码**：增强设置、加速专线卡、号池管理面板/生成表单/共享视图中的
  渠道、令牌字样同步替换（页面按钮、字段提示与说明文字）。
- **测试同步**：审计明细、审计查看器、模型列表的 zh / zh-TW 断言更新。
- 验证：`bun run typecheck`、`bun run build`、前端全量 246 文件 2933 条测试全绿；
  重启后版本 `v1.0.0-rc.69+hc69`，控制台截图核对线路、线路健康、充值码等页面。

详细清单见 `docs/hc69-terminology-unification.md`。

### 11. 去 New API 识别度改造（hc70，对外版本 v3.2.0）

hc69 之后界面仍能一眼看出沿用上游形态，本轮从版本号、页面线索与信息架构三处下手：

- **版本号脱钩**：`VERSION` 改为独立版本 `v3.2.0`（不再带 `rc.xx+hcNN` 后缀），
  `/api/status`、`X-Gateway-Version`、页面版本徽标同步；Logo 缓存串由 `?v=hc68`
  改为 `?v=3`。
- **线索页面清理**：关于页移除「AGPL-3.0 开源组件 / 源码仓库」说明，改为
  `© 2026 AetherGate · 所有模型，一个出口。`；移除顶栏「Check for updates」版本
  徽标与系统维护页的更新入口（不再把 GitHub 仓库/发行版暴露到界面）；首页无文档
  链接时改显示「了解更多」并指向关于页。
- **公共导航重构**：去掉「主页 / 控制台 / 模型广场 / 排行榜 / 文档 / 关于」旧结构，
  改为产品化导航「产品 / 模型目录 / 热度榜 / 关于 AetherGate」，并移除无目标地址
  的文档入口。
- **控制台外壳换型**：登录后不再复用公开站顶栏；顶栏只保留品牌 + 「控制台」徽标、
  搜索与右侧工具。侧栏改为深海军蓝渐变导航栏（亮蓝渐变激活胶囊），分组重命名
  为「AI 工坊 / 工作台 / 账户中心 / 平台运营」，菜单改为 AetherGate 自有词表
  （总览、流量看板、调用记录、操作审计、资金账户、登录与安全、消息中心、密钥体检、
  共享号池、上游线路、线路巡检、安全体检、AI 风控、模型库、用户管理、消耗排行、
  系统管理等）。
- **模型目录页重做**：去掉上游定价页的网格背景 + 居中超大标题，改为蓝色渐变品牌
  横幅（标题、说明、白色搜索框、可用模型/供应商统计卡），筛选与卡片栅格对齐
  站点最大宽度。
- **后端零散线索**：插件 CLI 帮助由 `new-api plugin` 改为 `aethergate plugin`；
  统计脚本注入注释中的上游署名改为 AetherGate。

验证：`bun run typecheck`、`bun run build`、前端全量 246 文件 2933 条测试通过；
Go 相关包测试通过；重启后 `/api/status` 返回 `v3.2.0 | AetherGate`，局域网 200；
33 个控制台路由与首页/模型目录/登录/关于全量文本扫描无 newapi / QuantumNous /
GitHub / AGPL / rc.x 等字样。

详细清单见 `docs/hc70-stealth-redesign.md`。

## 从源码构建

```bash
# 前端（需要 bun）
cd web && bun install && bun run build

# 后端（前端产物会被 embed 进二进制）
go build -trimpath -ldflags "-s -w" -o new-api.exe .
```

`web/dist` 必须在 `go build` 之前存在，否则二进制里没有界面。

## 运行

```bash
PORT=3000 \
SQLITE_PATH="./data/new-api.db?_pragma=busy_timeout(30000)&_pragma=journal_mode(WAL)&_txlock=immediate" \
TZ=Asia/Shanghai \
./new-api.exe --port 3000 --log-dir ./data/logs
```

关键 option（管理端 → 系统设置）：

| option | 作用 |
| --- | --- |
| `qq_agent_token` | 机器人服务令牌，插件侧填同一个值；为空时机器人接口一律 503 |
| `lottery_require_qq` | 抽奖是否要求已绑定 QQ |
| `qq_require_for_free` | 免费模型是否要求已绑定 QQ |
| `OfficialPricingSnapshot` | 三源官方价快照（JSON，定时任务维护，不用手改） |

## 验证记录（hc44 发布时）

- `verify-hc44.py` 34/34：定价链路回归、价格榜与落库倍率一致、前端扁平化断言。
- `verify` 插件侧 21/21：管理端接口 + 绑定码全流程。
- 官方价同步探针 15/15：三源快照 8026 条 → 合并预设 → 落库 → 榜价差异 0。
- 85 个模型里 37 个命中真实官方价；其余 48 个四个公开源都没有按 token 报价
  （NVIDIA NIM 按 GPU 时/免费额度发放，或厂商已下架），保持默认倍率。

## 与上游的关系

- 本仓库是快照式导出：两个 commit，`base`（上游 rc.51 融合点）与 `hc44`（定制后的树）。
- 上游更新请直接 `git pull upstream` 或基于上游重建；这里不追上游历史。
- License 跟随上游（见 `LICENSE`）。
