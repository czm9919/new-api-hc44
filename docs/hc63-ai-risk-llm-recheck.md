# hc63：AI 风控的双层研判（规则 + 大模型）与总开关

> 版本：`v1.0.0-rc.63+hc63`
> 承接 hc62 的「AI 管理员」页面。hc62 只做了规则打分，本版补齐两件明确要求的事：
> 1. **总开关**：`/ai-risk` 页面上可直接启用/停用，一点就落库，改完即刻生效；
> 2. **真正的 AI**：规则层只做初筛，达到门槛的用户再交大模型做语义研判并生成处置建议。

---

## 1. 为什么必须分两层

规则打分能回答「有异常」，回答不了「这个异常是不是真风险」：

| 场景 | 规则看到 | 规则答不出的问题 |
| --- | --- | --- |
| 同一密钥 6 个 IP | 数量超标 → 加分 | 是出差/多设备，还是密钥被卖到第三方？ |
| 当日用量翻 4 倍 | 倍数超标 → 加分 | 是业务放量、压测，还是被盗刷？ |
| 登录失败 8 次 | 次数超标 → 加分 | 撞库，还是用户自己忘了密码？ |

所以把它们分开：

```
         ┌────────────────┐   分数 ≥ 门槛 (默认 40)   ┌──────────────────┐
信号 ──▶ │ 规则层(快/可解释) │ ────────────────────▶ │ 模型层(读懂上下文) │
         └────────────────┘  且本轮配额未用满       └──────────────────┘
                │                                        │
                │ 写分数/等级                             │ suspicious=true 才加分(+25)
                └───────────────┬────────────────────────┘
                                ▼
                     风险快照 + 处置建议（人工确认）
```

**规则分低于 30 的用户不落库、不通知**；模型判「不可疑」时**不加分，但仍把结论写进信号**——
这样管理员能看到「模型看过了，结论是正常」，而不是误以为系统漏掉了。

---

## 2. 总开关

### 2.1 位置

`/ai-risk` 页首卡片，左侧 `Gauge` 图标 + `运行中 / 已停用` 徽标，右侧一个 `Switch`。

- **开启**：卡片变绿框，后台巡检按 `AIRiskScanIntervalMinutes`（默认 30 分钟）开始跑；
- **关闭**：卡片变红框，后台巡检停止；**手动扫描与列表仍可用**（便于关掉自动跑、只在需要时手动扫一轮）。

用 `Switch` 而不是「保存」按钮，是因为这个动作语义上就是即时生效。点击时显示
`应用中...`，落库成功后自动刷新整页状态。

### 2.2 走的是哪条链路

```
PUT /api/ai-risk/config  {"enabled": true}
  → controller.PutAIRiskConfig
  → model.UpdateOption("AIRiskEnabled", "true")     // 与 /api/option/ 完全同一条
      → validateAIRiskOptionValue                   // 先校验，拦脏值
      → 写库
      → 回写 common.OptionMap + setting.AIRiskEnabled  // 内存热更新
```

因为最终落到 `setting.AIRiskEnabled`，后台任务每一轮 tick 读到的就是新值，
**不需要重启进程**。实测日志可作证：

```
SYSTEM | ai risk task started: interval=30min enabled=true     # 开
SYSTEM | ai risk task started: interval=30min enabled=false    # 关
```

### 2.3 一个防呆校验

「总开关开着，但四个信号全关」= 每轮扫描都不会产生任何记录，属于无效开启。
因此开启总开关时会先检查至少有一个信号开启，否则直接报错：

```json
{"success": false, "message": "至少要保留一个检测信号，否则扫描不会产生任何风险记录"}
```

> 这个校验曾经有 bug（`anySignal` 初值写成了 `true`，形同虚设），已在 hc63 修正并加了
> E2E 复验：先关掉四个信号 → 再开总开关 → 返回上面的错误。

---

## 3. 模型研判（真正的 AI）

### 3.1 怎么开启

配置卡片里「模型研判」区块：

1. 打开 `启用模型研判` 开关；
2. 填地址 / 密钥 / 模型池（**留空即继承 VGuard 内容审核的那一套**，页面会显示
   「已继承内容审核配置」提示）；
3. 点 **测试模型** 按钮，看到结论再上线。

模型池格式与 VGuard 一致，一行一个：

```
gpt-4o-mini,chat
qwen-plus,chat
```

- 只使用 `protocol=chat` 的条目；`systemone` 是内容审核私有协议，读不懂自由文本，会被跳过；
- 一行都没解析成 chat 时，兜底把第一行当 chat 用（避免功能静默失效）；
- 多行之间按**健康度**排序做故障转移：未冷却优先、失败少优先。

### 3.2 送什么给模型（隐私边界）

**只发事实，不发原文。** 送审内容是规则聚合出的结构化清单：

```
账号：alice（ID 42，第 1 个待复核账号）
观察窗口：最近 7 天
规则命中的信号：
1) 密钥疑似泄露（规则给分 +24）
   明细：窗口内 6 个独立 IP，2 个 token 存在风险标记，其中 1 个出现白名单外 IP
   结构化事实：distinct_ips=6, outside_allowlist=1, risky_tokens=2
规则初筛：medium，62/100
```

不含任何对话内容、密钥明文、IP 原文。发给第三方模型时也不会造成二次泄露。

### 3.3 要模型回什么

强制结构化 JSON（`temperature=0`、`max_tokens=400`）：

```json
{
  "suspicious": true,
  "confidence": 78,
  "verdict": "同一账号短时间内出现多个异地 IP 且命中高风险口令，符合凭据外泄后集中试用的特征。",
  "advice": "建议立即冻结该密钥并通知用户重置密码，同时核查关联渠道是否有批量调用。"
}
```

解析做了三层容错：裸 JSON、fenced 代码块、以及 `suspicious: true/false` 或 `unsafe/safe`
的宽松文本；confidence 会 clamp 到 0–100。

**读不出结论时按失败处理（报错 + 记失败），不会静默当成「不可疑」**——
静默降级会让人误以为模型看过并放行了。

### 3.4 三道送审门槛

集中在 `aiRiskLLMShouldReview(score, used)`，缺一不可：

| 门槛 | 配置键 | 默认 | 作用 |
| --- | --- | --- | --- |
| 开关 + 配置就绪 | `AIRiskLLMRecheck` | `false` | 没开就是纯规则模式 |
| 规则分达到送审线 | `AIRiskLLMRecheckMinScore` | `40` | 太低的分纯属浪费调用 |
| 本轮送审数未用满 | `AIRiskLLMRecheckMaxPerRun` | `5` | 防止一次扫描烧光额度 |

### 3.5 熔断与并发

- **健康度独立**：`aiRiskModelHealths` 与 VGuard 的健康度互不干扰（同一模型两处分别计）；
- **冷却阶梯**：连续失败 2 次开始冷却 120s → 240s → 480s → 960s（封顶 16 分钟），
  一次失败只记账不冷却；
- **并发闸**：`AIRiskLLMMaxConcurrent`（1–8，默认 2）。容量变了就换一个新 channel，
  老 channel 在途请求各自释放，既不空放也不死锁；
- **排队也有超时**：等闸超过 `AIRiskLLMTimeoutSec` 就返回「模型研判排队超时」，
  不会把整轮扫描拖死。

---

## 4. 配置键全表（32 个）

全部可通过 `PUT /api/ai-risk/config` 批量改，也可走 `/api/option/` 单条改。

| 分组 | 键 | 默认 |
| --- | --- | --- |
| 总开关 | `AIRiskEnabled` | `false` |
| 节奏 | `AIRiskScanIntervalMinutes` | `30`（5–1440） |
| 节奏 | `AIRiskWindowDays` | `7`（1–90） |
| 节奏 | `AIRiskMaxUsersPerRun` | `300` |
| 信号 | `AIRiskSignalTokenEnabled` | `true` |
| 信号 | `AIRiskSignalVGuardEnabled` | `true` |
| 信号 | `AIRiskSignalLoginEnabled` | `true` |
| 信号 | `AIRiskSignalQuotaEnabled` | `true` |
| 阈值 | `AIRiskTokenMultiIPThreshold` | `3` |
| 阈值 | `AIRiskTokenHighIPThreshold` | `5` |
| 阈值 | `AIRiskVGuardEventThreshold` | `3` |
| 阈值 | `AIRiskVGuardStrongEventThreshold` | `1` |
| 阈值 | `AIRiskLoginFailureThreshold` | `5` |
| 阈值 | `AIRiskQuotaMultiplier` | `3.0`（1.5–50） |
| 阈值 | `AIRiskQuotaMinQuota` | `100000` |
| 等级 | `AIRiskLevelMediumThreshold` | `30` |
| 等级 | `AIRiskLevelHighThreshold` | `55` |
| 等级 | `AIRiskLevelCriticalThreshold` | `80` |
| 通知 | `AIRiskNotifyAdmins` | `true` |
| 通知 | `AIRiskNotifyUser` | `true` |
| 通知 | `AIRiskNotifyMaxPerRun` | `50` |
| 通知 | `AIRiskAutoDisableToken` | `false`（恒 false，不做自动处置） |
| 白名单 | `AIRiskUserWhitelist` | 空 |
| 保留 | `AIRiskSnapshotRetentionDays` | `30` |
| 模型 | `AIRiskLLMRecheck` | `false` |
| 模型 | `AIRiskLLMRecheckMinScore` | `40` |
| 模型 | `AIRiskLLMRecheckMaxPerRun` | `5` |
| 模型 | `AIRiskLLMBaseURL` | 空（继承 VGuard） |
| 模型 | `AIRiskLLMKey` | 空（继承 VGuard） |
| 模型 | `AIRiskLLMModel` | 空（继承 VGuard） |
| 模型 | `AIRiskLLMTimeoutSec` | `25`（5–120） |
| 模型 | `AIRiskLLMMaxConcurrent` | `2`（1–8） |

### 4.1 读写键名的别名

`GET /api/ai-risk/status` 的 `config` 里，模型门槛回显用的是短名
`llm_min_score` / `llm_max_per_run`；而 `PUT` 写入用的是 `llm_recheck_min_score` /
`llm_recheck_max_per_run`。前端把整份回显原样回传时就会踩空。

因此 `PUT` 同时接受两套键名，**同时给值时以 `llm_recheck_*` 为准**：

```go
switch {
case req.LLMRecheckMinScore != nil:   // 正式键优先
    putInt("AIRiskLLMRecheckMinScore", req.LLMRecheckMinScore)
case req.LLMMinScore != nil:          // 回显别名兜底
    putInt("AIRiskLLMRecheckMinScore", req.LLMMinScore)
}
```

---

## 5. 接口一览

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/ai-risk/status` | 总开关、全部配置、模型健康度 |
| GET | `/api/ai-risk/list` | 风险用户列表（分页 + 等级/状态/分数/关键词） |
| GET | `/api/ai-risk/user/:id` | 单用户快照与信号明细 |
| POST | `/api/ai-risk/scan` | 手动扫一轮，返回 `llm_reviews / llm_ok / llm_failed` |
| PUT | `/api/ai-risk/config` | **批量改配置（总开关就在这里）** |
| POST | `/api/ai-risk/llm-test` | 用自造证据测一次模型，返回 `verdict / models / health` |
| POST | `/api/ai-risk/user/:id/ack` \| `/resolve` | 标记已确认 / 已解决 |
| POST | `/api/ai-risk/user/:id/disable-token` \| `/unlock-login` | 人工处置 |

> 权限：整个 `/api/ai-risk` 组走 `RootAuth()`，**只有 root 能调通**。管理员能在侧边栏看到
> 菜单但接口会返回 `AUTH_INSUFFICIENT_PRIVILEGE`——这是延续 hc62 的已知项，要放宽需把
> `RootAuth()` 换成 `AdminAuth()`。

---

## 6. 实测记录

### 6.1 总开关链路（E2E，port 3999）

```
GET  /status → config.enabled = True          # 跨重启持久化生效
PUT  {"signal_*_enabled": false} ×4 → {"applied":4,"success":true}
PUT  {"enabled": true}            → {"success":false,"message":"至少要保留一个检测信号..."}   ✅ 拦截
PUT  {"signal_*_enabled": true} ×4  → {"applied":4,"success":true}
PUT  {"enabled": false}           → {"applied":1,"enabled":false,"success":true}
PUT  {"enabled": true}            → {"applied":1,"enabled":true,"success":true}
```

### 6.2 模型研判（本地 OpenAI 兼容桩 + httptest）

```
POST /api/ai-risk/llm-test  (指向 http://127.0.0.1:3911)
→ verdict.suspicious = true, confidence = 78
  verdict.verdict = "同一账号在短时间内出现多个异地 IP 且命中高风险口令..."
  verdict.model = "stub-model", latency_ms = 257
  health[0].ok_count = 1, last_latency = 257
```

桩服落盘的 prompt 已核对：只含账号名、窗口、信号标题/明细/结构化 facts，**无任何对话原文**。

### 6.3 单元测试（`service/ai_risk_test.go`，全部通过）

| 用例 | 覆盖点 |
| --- | --- |
| `TestAIRiskLLMReviewEndToEnd` | 拼 prompt → 发 HTTP → 读 choices → 解析 → 记成功健康度；校验 header 里的 key、`/v1/chat/completions` 路径、prompt 不含原文 |
| `TestAIRiskLLMReviewFailover` | 第一个模型 500 → 自动落到第二个；失败记到第一个头上 |
| `TestAIRiskLLMReviewAllFailed` | 全挂时返回错误，两模型各记一次失败 |
| `TestAIRiskLLMReviewGarbageResponse` | 模型回胡话 → 报错，不当成「不可疑」 |
| `TestAIRiskLLMReviewRespectsSwitch` | 开关关着时上游一次都不该被打 |
| `TestAIRiskLLMShouldReviewThreshold` | 39 不送 / 40 送 / 配额用满不送 / 开关关一律不送 |
| `TestAIRiskParseVerdict` | 裸 JSON、代码块包裹、`unsafe`/`safe`、读不出报错 |
| `TestAIRiskParseVerdictClampsConfidence` | 250 → 100、-30 → 0 |
| `TestAIRiskLLMApplySignal` | 80% → +20 分、正常 0 分、5% → 至少 5 分 |
| `TestAIRiskLLMPoolSkipsNonChat` | 跳过 systemone、空池兜底 |

> 这组测试的价值：**不依赖任何外部 API key、不需要网络**，但确实覆盖了完整 HTTP 链路，
> 可以随仓库长期回归。

---

## 7. 已知限制

1. **不做自动处置**。`AIRiskAutoDisableToken` 恒 `false`，封禁/吊销/解锁全部由 root 手动点。
   这是刻意的：模型会误判，自动封号的代价远高于晚几小时人工确认。
2. **模型只影响打分与建议**，不改变落库门槛——规则分 < 30 的用户即便模型认为可疑也不会入库，
   因为根本没被送去研判。
3. **每轮模型调用有上限**（默认 5）。用户量大的站点会排队，只研判最高分的那批；
   想要覆盖率就调高 `AIRiskLLMRecheckMaxPerRun`，但要自己承担 Token 成本。
4. **健康度是进程级内存态**，重启后清零。
5. **`/api/ai-risk` 仅 root 可访问**（见第 5 节）。

---

## 8. 相关文件

| 层 | 文件 |
| --- | --- |
| 配置与模型池解析 | `setting/ai_risk.go` |
| 规则打分 + 送审门槛 | `service/ai_risk.go`（`aiRiskLLMShouldReview`） |
| 模型研判本体 | `service/ai_risk_llm.go` |
| 接口 | `controller/ai_risk.go` |
| 路由 | `router/api-router.go`（`/ai-risk` 组） |
| 配置注册与校验 | `model/option.go`（`validateAIRiskOptionValue`） |
| 前端页面 | `web/src/features/ai-risk/index.tsx` |
| 前端配置面板 | `web/src/features/ai-risk/config-panel.tsx` |
| 前端类型与请求 | `web/src/features/ai-risk/api.ts` |
| 测试 | `service/ai_risk_test.go` |
