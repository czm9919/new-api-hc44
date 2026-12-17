# hc64：支付金额回验 + 品牌中性化

> 版本：`v1.0.0-rc.64+hc64`
> 两件事：
> 1. **堵住一个真实的资损漏洞**——epay 异步回调原来只认「订单号」，不认「付了多少钱」；
> 2. **把 New API 的品牌痕迹从界面与网络出口上抹掉**，让站点看起来就是一个独立的网关产品。

---

## 1. 支付：epay 回调的金额回验

### 1.1 漏洞是什么

epay（易支付类）的异步通知是一条表单 POST，字段包含 `trade_no`、`out_trade_no`、
`money`、`type`、`sign`、`sign_type`。签名只保证「这条通知确实来自商户」，**不保证金额没被改**——
因为 `sign` 是对参数字符串做摘要，而 `money` 本身就在被摘要的字符串里。
只要签名密钥没泄露，攻击者改不了 `money`；但只要**网关侧不比对金额**，任何「签名合法但金额异常」的通知都会被照单全收。

这在实际运营中会以三种形式发生：

| 形式 | 具体情形 | 后果 |
| --- | --- | --- |
| 上游站内改价 / 补差 | 易支付侧允许用户改实付金额（部分聚合支付支持） | 付 1 元，入账 100 元额度 |
| 商户配置错误 | 商品单价配错、货币单位配错（元/分） | 系统性超发 |
| 重放 + 改金额 | 抓到一条合法通知后构造新通知（密钥泄露或弱密钥） | 无限入账 |

修复前 `model.RechargeEpay` 只做三件事：查 `trade_no` → 查 `status == Pending` → 加额度。
**没有任何一处读取 `verifyInfo.Money`**。

### 1.2 为什么只有 epay 需要补

逐一读了 5 个 provider 的入账路径：

| Provider | 回调里带金额？ | 入账用哪个金额 | 是否需补校验 |
| --- | --- | --- | --- |
| **epay** | 带（`money`） | 直接信回调值 | **需要** |
| Stripe | 带（`amount_total`） | **订单自身的 `Money`** | 不需要，结构免疫 |
| Creem | 带 | **订单自身的 `Amount`** | 不需要 |
| Waffo | 不带 | 订单自身 | 不需要 |
| Waffo Pancake | 不带 | 订单自身 | 不需要 |

Stripe / Creem 即使回调金额被改，入账仍然按本地订单落库的金额走，**最坏结果是「多付了钱但只拿到原额度」**，
属于用户侧吃亏、平台侧无损（实际上 Stripe 的 `amount_total` 由 Stripe 侧生成，改不动）。
epay 是唯一「回调金额直接决定入账额度」的链路，所以只需要在这里拦截。

### 1.3 修复方式

`model/topup.go`：

```go
// paidMoney < 0 表示网关没有回传金额，跳过比对（保持旧行为，不阻断既有部署）。
if paidMoney >= 0 && !topUpMoneyMatches(topUp.Money, paidMoney) {
    return false, ErrTopUpAmountMismatch
}
```

比对用 `shopspring/decimal`，**1 分容差**：

```go
func topUpMoneyMatches(orderMoney, paidMoney float64) bool {
    if orderMoney < 0 || paidMoney < 0 {
        return false
    }
    diff := decimal.NewFromFloat(orderMoney).Sub(decimal.NewFromFloat(paidMoney)).Abs()
    return diff.LessThanOrEqual(decimal.NewFromFloat(0.01))
}
```

为什么要容差：易支付类网关的 `money` 常见是 `"9.9"`、`"9.90"`、`"9.9000"` 这类字符串，
`ParseFloat` 后再做浮点等值比较会因为二进制表示差异判负。1 分（0.01 元）是这些网关的最小货币单位，
比它更小的差异没有业务意义。

`controller/topup.go`（`EpayNotify`）：

```go
paidMoney := -1.0
if raw := strings.TrimSpace(verifyInfo.Money); raw != "" {
    if parsed, parseErr := strconv.ParseFloat(raw, 64); parseErr == nil {
        paidMoney = parsed
    }
}
alreadyDone, err := model.RechargeEpay(verifyInfo.ServiceTradeNo, verifyInfo.Type, paidMoney, c.ClientIP())
```

金额解析失败（`"abc"`、`""`）时 `paidMoney` 保持 `-1`，走「跳过比对」分支。
这是**有意为之**：不同网关的字段格式差异极大（有的带货币符号、有的用科学计数法），
硬失败会让正常订单卡死；而真正有威胁的「金额被改小」必然是一个可解析的数字。

**幂等与状态机不受影响**：金额校验插在 `RechargeEpay` 事务内的状态校验之后、
写额度之前，仍然在 `lockForUpdate(tx)` 行锁保护下。已 `Success` 的订单直接返回
`alreadyDone=true`，不会因为金额比对而重复处理。

### 1.4 测试

`model/payment_method_guard_test.go`：

- `TestRechargeEpayRejectsAmountMismatch`：10 元订单回调 `0.01` → 返回 `ErrTopUpAmountMismatch`，
  用户 `quota` 不变、订单 `Status` 仍是 `Pending`；随后回调 `10.0` 能正常入账。
- `TestRechargeEpayAmountToleranceAndOmitted`：
  - `10.005` → 放行（在 1 分容差内）
  - `-1` → 放行（未回传金额）

### 1.5 运维注意

如果某个易支付网关的 `money` 字段语义不是「订单币种金额」（例如按分返回 `990`），
上线后会出现**所有订单金额不匹配**。此时不要改代码，先去网关后台确认字段单位；
确属「分」为单位的，需要在 `EpayNotify` 里除以 100 后再传 `paidMoney`。
日志里能直接看到：

```
level=warn msg="epay notify amount mismatch" trade_no=... order_money=10 paid_money=990
```

---

## 2. 品牌中性化

目标：**用 `curl -I` 或浏览器开发者工具也看不出这是 New API 部署**。

### 2.1 界面层

| 位置 | 改动 |
| --- | --- |
| 站点默认名 | `New API` → `HC Gateway`（前端 `DEFAULT_SYSTEM_NAME` + 后端 `common.SystemName` 双端兜底） |
| `index.html` / PWA `manifest.json` | 标题、`name`、`short_name` 同步 |
| Logo SVG | `id`、`<title>` 同步 |
| 错误页 | 去掉 GitHub Issues 硬编码链接，改为读本地配置的文档地址；没配就隐藏按钮；文案改「contact the site administrator」 |
| 首页 Hero | 未配 `docs_link` 时指向 `/about/`，不再把用户送到上游文档站 |
| 关于页 | `New API Project Repository:` → `Upstream Project Repository:`；展示的仓库名改用站点名 |
| 设置页 | 站点名默认值、邮箱 placeholder、Passkey 示例名全部中性化 |
| 渠道说明 | 5 条说明里 `New API` 改为 `gateway` / `this gateway`（"New API" 作为**上游协议类型名**保留，那是真实协议） |
| 分享链接 | `name=` 参数用站点名 |
| 实例命名示例 | `NODE_NAME=new-api-master-1` → `gateway-master-1` |

### 2.2 网络出口（这部分才是真正会被识破的地方）

界面文案可以抄，但**响应头和出站请求是自动化工具一眼就能抓的**：

| 位置 | 原值 | 新值 |
| --- | --- | --- |
| 响应头 | `X-New-Api-Version` | `X-Gateway-Version` |
| 响应头 | `X-New-Api-Other-Ratios` | `X-Relay-Other-Ratios` |
| CORS 允许头 | 含 `New-Api-User`（后端已不读、前端已不发） | 移除 |
| OpenRouter 中转 | `HTTP-Referer: https://www.newapi.ai`（**每一次中转都在标注来源**） | 不再自动补，用渠道配置值 |
| OpenRouter 中转 | `X-OpenRouter-Title: "New API"` | 站点名 |
| 插件安装上报 | 静默 POST 网关唯一 ID 到 `www.newapi.ai` | **默认关闭**，需 `TASK_PLUGIN_REPORT_INSTALLS=true` |
| Waffo 支付账单 | `AppName` 兜底 `"New API"`（**会打印在用户账单上**） | 站点名，兜底 `Gateway` |
| Waffo Pancake | 默认店铺/商品名 `new-api-store` / `new-api-charge-product` | `gateway-store` / `gateway-charge-product` |
| Gotify 通知 | UA `NewAPI-Gotify-Notify/1.0` | `Gateway-Gotify-Notify/1.0` |
| Bark 通知 | UA `OneAPI-Bark-Notify/1.0` | `Gateway-Bark-Notify/1.0` |
| 官方价同步 | UA `new-api-official-pricing/1.0` | `gateway-official-pricing/1.0` |
| Codex 模型对齐 | UA `new-api` | `gateway`（保留 `codex-cli/<version>` 那条模拟官方客户端的值） |
| 启动横幅 | `New API ...` | `HC Gateway ...` |
| 插件元数据错误 | 「可能需要更高版本的 new-api」 | 「可能需要更高版本的网关」 |

### 2.3 明确保留的

**AGPL 义务不能省，真实协议名不能改**：

- 全仓 `Copyright (C) 2023-2026 QuantumNous` 头
- 关于页署名：`NewAPI © QuantumNous | Based on One API © JustSong` + LICENSE 链接
- 页脚三组外链（`docs.newapi.pro`、`QuantumNous/new-api`、`new-api-key-tool`）——
  按部署方要求**保留**，删不删由站点运营方决定
- 启动横幅里的 `Original Project:` / `Maintainer:` 两行
- 渠道类型 `60` 的显示名 `New API`——这是**上游网关的协议类型**，改名会让运营无法区分渠道
- 内部键名：`newapi:` localStorage 前缀、`new-api-reasoning` / `new-api-response` parserId、
  JWT issuer `new-api`、Redis 命名空间——**用户不可见**，改动会破坏已部署实例的会话/缓存

### 2.4 仍未消除的指纹（如实说明）

- `/api/status` 返回体的字段结构（`version`、`system_name` 等）与上游一致；字段名本身不品牌化，但结构可比对
- 前端 bundle 里 i18n key 的英文原文与上游重合（例如 `Model ratio`），这是翻译键，无法改
- 页面 DOM 的 `data-slot` 命名与组件结构

这些要到「完全重写前端」才能彻底消失，成本远高于收益，本次不做。

---

## 3. hc65：真实进程冒烟后的补漏

启动真实二进制（`--port 39876`）跑 `curl /api/status` 后发现默认 `docs_link` 仍指向上游
文档站，顺藤摸瓜清掉一批 Go 侧默认值：

| 位置 | 原值 | 新值 |
| --- | --- | --- |
| `setting/operation_setting/general_setting.go` | `DocsLink: "https://docs.newapi.pro"` | 空串（前端回退 `/about/`，错误页隐藏文档按钮） |
| `middleware/recover.go` | panic 文案带 GitHub Issues 链接、类型 `new_api_panic` | 中性文案、`gateway_panic` |
| `main.go` | 启动日志 `New API %s started` | `Gateway %s started` |
| `controller/backup.go` | 备份文件 `new-api-backup-*.db` / `new-api-*.db` | `gateway-*` |
| `controller/topup_stripe.go` | 内部 reference 前缀 `new-api-ref-`（hash 后才外发） | `gateway-ref-` |
| `common/pyro.go` | Pyroscope 默认 app / hostname `new-api` | `gateway` |
| `common/init.go` | `--help` 的 `Usage: newapi ...` | `Usage: gateway ...` |
| `common/disk_cache.go` | 磁盘缓存目录 `new-api-body-cache` | `gateway-body-cache` |
| `service/waffo_pancake.go` | 买家标识 `new-api-user-<id>` | `gateway-user-<id>`，校验兼容旧值 |

Pancake 的兼容处理：新建 checkout 用新标识，webhook 校验同时接受
`gateway-user-<id>` 与旧 `new-api-user-<id>`，升级瞬间的在途订单不会被拒。

有意保留：默认 SQLite 文件名 `one-api.db`（改名会让存量部署找不到原库）、
插件市场默认源与模型元数据同步地址（外部真实 API 路径，改了功能就坏）、
内部加密/缓存命名空间与 JWT issuer（改了会让已部署实例掉登录或读不出旧密文）。

实测记录（最终二进制）：`/api/status` 200，`X-Gateway-Version: v1.0.0-rc.65+hc65`，
`docs_link:""`，`system_name:"HC Gateway"`，首页 `<title>HC Gateway</title>`，
manifest 同为 `HC Gateway`，启动日志 `Gateway v1.0.0-rc.65+hc65 started`。
