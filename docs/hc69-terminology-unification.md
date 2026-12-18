# hc69 — 中文界面术语彻底统一

## 背景

hc66 只在 i18n 中做了少量整值替换（`Channel`、`Channels`、`Token`、`Redemption Code` 等）。
大量长句与组件硬编码仍保留旧词，界面出现同一概念两种叫法：

- 侧栏是「线路 / 线路健康」，列表页按钮却是「创建渠道」「批量更新渠道状态」；
- 侧栏是「API 密钥」，审计与日志里却写「API 令牌」；
- 侧栏是「充值码」，页内提示仍写「兑换码」。

## 改动

### 1. 语言包全量替换（只改 value，不改 key）

| 文件 | 替换 | 处数 |
| --- | --- | --- |
| `web/src/i18n/locales/zh.json` | 渠道 → 线路 | 429 |
| | 令牌 → 密钥 | 172 |
| | 兑换码 → 充值码 | 61 |
| `web/src/i18n/locales/zh-TW.json` | 渠道 → 線路 | 375 |
| | 令牌 → 金鑰 | 123 |
| | 兌換碼 → 儲值碼 | 66 |

保留原义的语境（先占位保护再替换）：

- 支付渠道（套餐价格、Stripe/Waffo 等支付配置）、平台或渠道；
- 通知渠道 `Channel notifications` 与对应说明；
- OAuth/Passkey 的「访问令牌 / 存取令牌」「应用程序令牌 / 套用程式令牌」。

### 2. 修正替换后的拗口组合

| 英文 key | 替换后 | 修正为 |
| --- | --- | --- |
| API token batch key access | API 密钥密钥批量查看 | 批量查看 API 密钥 |
| API token key access | API 密钥密钥查看 | 查看 API 密钥 |
| View API token key | 查看 API 密钥密钥 | 查看 API 密钥 |
| View API token keys in batch | 批量查看 API 密钥密钥 | 批量查看 API 密钥 |
| View key for API token “{{name}}” | 查看 API 密钥「{{name}}」的密钥 | 查看 API 密钥「{{name}}」的完整值 |

### 3. 组件硬编码中文

以下文件里直接写死的中文说明/提示同步统一（跳过注释）：

- `features/enhanced-settings/accel-line-card.tsx`
- `features/enhanced-settings/index.tsx`
- `features/key-pool/admin-panel.tsx`
- `features/key-pool/generator-form.tsx`
- `features/key-pool/index.tsx`
- `features/key-pool/shared.tsx`

并将上述文件中硬编码中文句子里的 22 处 `Token` 一并改为「密钥」（`号池 Token` → `号池密钥`、`Token 数量` → `密钥数量` 等），同时更新 `FORK-NOTES.md` 第 10 条。

### 4. 测试同步

- `features/usage-logs/audit/__tests__/details.test.tsx`：token 审计明细与充值码删除断言；
- `features/usage-logs/audit/__tests__/viewer.test.tsx`：zh / zh-TW 的线路状态审计断言；
- `features/models/__tests__/model-listing.test.tsx`：「线路 0 · 分组 0」。

## 验证

- `bun run typecheck` 通过；`bun run build` 通过。
- 前端全量测试：246 个文件 / 2933 条全部通过。
- 重新编译部署 `v1.0.0-rc.69+hc69`，`/api/status` 返回新版本，局域网 200。
- 截取 `/channels`、`/keys`、`/usage-logs`、`/users`、`/system-settings`、
  `/redemption-codes`、`/task-plugins` 核对：侧栏「线路健康」、按钮「创建线路」、
  页面「充值码」「创建充值码」、空态「未找到充值码」均已统一。
