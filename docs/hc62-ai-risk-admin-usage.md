# hc62：AI 管理员（AI 风控）使用说明

> 版本：`v1.0.0-rc.62+hc62`
> 定位：**只读分析 + 人工确认处置**。系统给每个用户打风险分、给处置建议，
> 但**不会自动封号、不会自动吊销密钥**（`AIRiskAutoDisableToken` 恒为 `false`）。
>
> ⚠️ **本文档描述的是 hc62 的初版形态（无总开关、仅规则打分）。**
> hc63 已补齐「页面总开关」与「大模型复核」，**新部署请看
> [`hc63-ai-risk-llm-recheck.md`](./hc63-ai-risk-llm-recheck.md)**，
> 本文仅作历史沿革参考。

---

## 1. 在哪儿进

| 项 | 值 |
| --- | --- |
| 侧边栏名称 | **AI 管理员**（英文 `AI Risk`） |
| 路由 | `/ai-risk` |
| 前端组件 | `web/src/features/ai-risk/index.tsx` |
| 后端路由前缀 | `/api/ai-risk` |

侧边栏条目定义在 `web/src/lib/nav-catalog.ts`：

```ts
{ id: 'admin.aiRisk', titleKey: 'AI Risk', url: '/ai-risk', icon: ShieldAlert, requiredRole: ROLE.ADMIN }
```

> ⚠️ **权限口径不一致（已知项）**：菜单按 `ROLE.ADMIN(10)` 显示，但后端
> `router/api-router.go` 里整个 `/api/ai-risk` 组都挂了 `middleware.RootAuth()`，
> 即**只有 root（role=100）能调通**。管理员（role=10）能看到菜单，点进去所有接口都会
> 返回 `AUTH_INSUFFICIENT_PRIVILEGE`。要给管理员用，需把 `RootAuth()` 换成
> `AdminAuth()` 或放宽 `nav-catalog` 的 `requiredRole`。

---

## 2. 怎么开启（默认是关闭的）

**默认 `AIRiskEnabled = false`，且前端没有任何开关可点。** 页面会显示红色提示条
`AI 风控扫描未启用` + 说明「后台扫描不会运行；手动扫描和下方按钮仍然可用」。

三种开启方式，任选其一：

### 方式 A：调接口（推荐，实测立即生效、无需重启）

```bash
TOKEN="<root 的 access_token>"

curl -X PUT http://<host>:3000/api/option/ \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"key":"AIRiskEnabled","value":true}'
# => {"message":"","success":true}
```

`model/option.go` 的 `updateOptionMap` 会把新值直接回写 `setting.AIRiskEnabled`，
**进程内即时生效**：`GET /api/ai-risk/status` 的 `config.enabled` 立刻变 `true`，
下一次 tick 就开始自动巡检。

### 方式 B：直接改库

```sql
UPDATE options SET value = 'true' WHERE key = 'AIRiskEnabled';
```

改完需重启容器（启动时 `model.LoadOptionsFromDatabase` 才回读）。

### 方式 C：其它配置键同理

所有 `AIRisk*` 键都走同一个 `PUT /api/option/` 接口，例如把扫描间隔改成 10 分钟：

```bash
curl -X PUT .../api/option/ -d '{"key":"AIRiskScanIntervalMinutes","value":10}'
```

> 注意：`AIRiskScanIntervalMinutes` 改了之后，**ticker 的周期不会热更新**，
> 要重启进程才按新间隔跑；改开关/阈值/信号开关这类判定参数是即时生效的。

---

## 3. 扫描是怎么触发的

### 3.1 自动巡检

`main.go:191` → `service.StartAIRiskTask()`：

- `gopool.Go` + `time.NewTicker(interval)`，间隔取 `AIRiskScanIntervalMinutes`（默认 **30 分钟**）
- 只有 `common.IsMasterNode` 的节点会跑，多节点不会重复扫
- `AIRiskEnabled=false` 时每轮空转，不查库
- 启动日志可见：`ai risk task started: interval=30min enabled=false|true`

### 3.2 手动扫描

页面右上角 **「立即扫描」**（`Scan now`）→ `POST /api/ai-risk/scan`。

- **不受 `AIRiskEnabled` 限制**：开关关着也能点（本轮实测关闭状态下手动扫描正常返回）
- CAS 防重入：上一轮没跑完时返回「AI 风险巡检正在执行中，请稍后再试」
- 返回结构：

```json
{"candidates":1,"evaluated":1,"risky":1,"persisted":1,
 "notify_admin":1,"notify_user":1,"duration_ms":10,"top_risks":[...]}
```

按钮 pending 时显示 `Scanning...` 且图标转圈；完成后 toast：
`扫描完成 - {{n}}/{{total}} 个用户需要关注`。

---

## 4. 什么样的用户会被扫到 / 什么情况才会落记录

### 4.1 候选集（`model.ListAIRiskCandidates`）

窗口内（`AIRiskWindowDays`，默认 7 天）**有消费的用户** ∪ **已有风险快照的用户**，
按 user_id 排序后截断到 `AIRiskMaxUsersPerRun`（默认 300 条/轮）。

> 所以：**全新库 / 没有任何消费流水的库，扫出来一定是 0 条**，这是正常的，不是坏了。

### 4.2 四个信号与权重

| 信号 | 常量 | 权重 | 触发条件 |
| --- | --- | --- | --- |
| 密钥疑似泄露 | `token_leak` | 30 | 同 token 独立 IP ≥ `TokenMultiIPThreshold`(3) 得 2/3 分；≥ `TokenHighIPThreshold`(5) 拿满分；出现白名单外 IP 再加 1/4 |
| 违规内容命中 | `violation` | 30 | `strong`/`upstream_strong` ≥ `StrongEventThreshold`(1) 或有过 `blocked` → 满分；<br>否则事件数 ≥ `EventThreshold`(3) → 2/3 分；事件数 > 0 → 1/3 分 |
| 登录撞库 | `login_brute` | 20 | 该用户名当前处于登录锁定，或失败次数 ≥ `LoginFailureThreshold`(5) |
| 用量异常 | `quota_anomaly` | 25 | 当日消耗 ≥ `QuotaMinQuota`(100000) 且 ≥ 近 N 日均值 × `QuotaMultiplier`(3.0)；≥ 6 倍拿满分。无基线时需当日 ≥ 5×MinQuota 才给 1/4 分 |
| ~~LLM 复核~~ | `llm_recheck` | 25 | **仅配置键与前端类型存在，服务层无实现**，当前永远不会被触发 |

总分相加后**封顶 100**。

### 4.3 等级阈值

| 分数 | 等级 |
| --- | --- |
| ≥ 80 | `critical` |
| ≥ 55 | `high` |
| ≥ 30 | `medium` |
| < 30 | `low` — **不落库、不提示**（防噪声） |

### 4.4 降级与去重

- 本轮零信号 → 把该用户已有快照置为 `resolved`（旧账不会一直挂在高风险列表）
- 已 `acked`/`resolved` 的快照被再次扫到：**分数 ≥ 旧分则保持原状态**，分数下降才回到 `open`
- 站内通知按 `yyyy-mm-dd|userId|level` 去重，同日同等级只推一次，升级会重推

### 4.5 白名单

`AIRiskUserWhitelist`（逗号或换行分隔的用户名）里的账号直接跳过评估。

---

## 5. 页面怎么用

### 5.1 顶部操作区

| 控件 | 作用 |
| --- | --- |
| `立即扫描` | 触发一轮巡检 |
| 风险等级下拉 | `all / critical / high / medium / low` |
| 状态下拉 | `all / open / acked / resolved` |
| 最低分输入 | `score >= N` 过滤 |
| 搜索框 | 模糊匹配 `username` 或 `summary` |
| `刷新` | 重新拉列表 |

### 5.2 统计卡

`总计` / `待处理(open)` / `高风险用户` / `已处置(resolved)`，`open > 0` 时显示 `待审核` 角标。

### 5.3 列表

列为：风险等级、分数、风险信号（Badge）、状态、更新时间、`详情`。
默认每页 20 条，后端上限 100。

### 5.4 详情抽屉（点 `详情`）

展示该用户的分数、等级、窗口、概要、处置建议、逐个信号的 detail，
以及**处置历史**（操作人 + 原因）。底部四个按钮：

| 按钮 | 接口 | 行为 | 是否破坏性 |
| --- | --- | --- | --- |
| **标记已知悉** | `POST /api/ai-risk/user/:id/ack` | 状态 → `acked`，记 `acked_by/at`，从"待处理"里退出但仍在列表 | 否 |
| **标记已处置** | `POST /api/ai-risk/user/:id/resolve` | 状态 → `resolved` | 否 |
| **禁用风险密钥** | `POST /api/ai-risk/user/:id/disable-token` | body 可传 `{"token_ids":[...]}`；不传则自动挑窗口内"有风险标记且仍在启用"的密钥，逐个置为 `disabled` 并失效缓存 | ✅ **唯一破坏性动作，强制二次确认** |
| **解除登录锁定** | `POST /api/ai-risk/user/:id/unlock-login` | `ResetLoginFailures(username)`，返回 `was_locked_seconds` | 否 |

已 `acked` 时「标记已知悉」置灰、已 `resolved` 时「标记已处置」置灰。
「禁用风险密钥」在弹确认框（`variant='destructive'`）后才会真正执行。

每次处置都写两处：

1. `ai_risk_actions` 表 —— 页面「处置历史」读这里（action / operator / reason / detail）
2. `audit_logs` —— `category=security`、`action=ai_risk.<action>`，可在审计日志里追溯

---

## 6. 通知会发到哪里

| 对象 | 时机 | 载体 |
| --- | --- | --- |
| **管理员** | 每轮巡检有风险用户时汇总一条 | 站内通知，标题 `AI 管理员风控汇总`，最多列 5 个用户，受 `AIRiskNotifyMaxPerRun` 限制 |
| **被风控用户** | 同上（`AIRiskNotifyUser=true`） | 站内通知，标题 `账号安全提醒`，文案只说「检测到异常活动，请自查」（不暴露具体信号） |
| **管理员额外告警** | 等级 = `critical` 时 | `notifyAdminAlert(ctx, "ai_risk:user:<id>", ...)`，走既有告警通道 |

本轮实测拿到的真实通知内容：

```
管理员：本轮巡检有 1 个账号超过风险阈值：risktest（76 分 · high）。
        请打开「AI 管理员」页面查看风险信号并决定处置方式。
用户：  系统检测到您的账号存在异常活动，风险等级：高。
        概要：密钥疑似泄露 / 违规内容命中 / 用量异常。
        如非本人操作，请尽快修改密码并停用不认识的 API 密钥。
```

---

## 7. 可调参数（27 个键，均走 `PUT /api/option/`）

页面顶部只**只读回显** 6 项（扫描间隔 / 统计窗口 / 快照保留 / 自动禁用密钥 / 通知管理员 / 通知用户），
其余需要自己调接口或改库。

| 键 | 默认 | 说明 |
| --- | --- | --- |
| `AIRiskEnabled` | `false` | 总开关（自动巡检） |
| `AIRiskScanIntervalMinutes` | `30` | 自动巡检间隔（改后需重启生效） |
| `AIRiskWindowDays` | `7` | 统计窗口（1–30 归一化） |
| `AIRiskMaxUsersPerRun` | `300` | 单轮最多评估多少人 |
| `AIRiskSignalTokenEnabled` | `true` | 密钥泄露信号开关 |
| `AIRiskSignalVGuardEnabled` | `true` | 违规内容信号开关 |
| `AIRiskSignalLoginEnabled` | `true` | 登录撞库信号开关 |
| `AIRiskSignalQuotaEnabled` | `true` | 用量异常信号开关 |
| `AIRiskTokenMultiIPThreshold` | `3` | 多 IP 判定下限（<2 会被抬到 2） |
| `AIRiskTokenHighIPThreshold` | `5` | 拿满分的 IP 数 |
| `AIRiskVGuardEventThreshold` | `3` | VGuard 事件数阈值 |
| `AIRiskVGuardStrongEventThreshold` | `1` | 强信号事件阈值 |
| `AIRiskLoginFailureThreshold` | `5` | 登录失败次数阈值 |
| `AIRiskQuotaMultiplier` | `3.0` | 用量倍数阈值 |
| `AIRiskQuotaMinQuota` | `100000` | 当日用量绝对值下限 |
| `AIRiskLevelMediumThreshold` | `30` | medium 阈值 |
| `AIRiskLevelHighThreshold` | `55` | high 阈值 |
| `AIRiskLevelCriticalThreshold` | `80` | critical 阈值 |
| `AIRiskNotifyAdmins` | `true` | 通知管理员 |
| `AIRiskNotifyUser` | `true` | 通知用户本人 |
| `AIRiskNotifyMaxPerRun` | `50` | 单轮通知条数上限 |
| `AIRiskAutoDisableToken` | `false` | **恒应保持 false**（自动禁用密钥，未接入执行路径） |
| `AIRiskUserWhitelist` | 空 | 白名单，逗号/换行分隔 |
| `AIRiskSnapshotRetentionDays` | `30` | 快照保留天数，超期由 `PruneAIRiskSnapshots` 清理 |
| `AIRiskLLMRecheck` | `false` | LLM 复核开关（**当前无实现**） |
| `AIRiskLLMRecheckMinScore` | `40` | 同上 |
| `AIRiskLLMRecheckMaxPerRun` | `5` | 同上 |

---

## 8. 本轮实测结论（hc62 镜像 `ghcr.io/czm9919/new-api-hc44:hc62`）

用演示容器跑通了一次完整闭环：

1. `PUT /api/option/ {"key":"AIRiskEnabled","value":true}` → `success:true`，
   `status.config.enabled` 立即变 `true`，无需重启 ✅
2. 造了一份数据：同一密钥 6 个 IP 消费 480000、一条 VGuard `strong` 事件、
   过去 6 天基线 120000/天
3. `POST /api/ai-risk/scan` →
   `{"candidates":1,"evaluated":1,"risky":1,"persisted":1,"notify_admin":1,"notify_user":1}` ✅
4. 结果 **76 分 / `high`**，三个信号同时命中：
   - `token_leak` 30：`窗口内 6 个独立 IP，1 个 token 存在风险标记`
   - `violation` 30：`窗口内 1 次事件（强词 1 / 拦截 0 / LLM 0）`
   - `quota_anomaly` 16：`当日消耗 480000，是近 7 日均值 102857 的 4.7 倍`
5. 四个处置动作逐个实测，全部 200：
   - `ack` → `status:acked`
   - `disable-token {"token_ids":[2]}` → `{"count":1,"disabled_token_ids":[2]}`，密钥状态确实变 `disabled`
   - `unlock-login` → `{"was_locked_seconds":0}`（该用户当时未被锁，返回 0 属正常）
   - `resolve` → `status:resolved`
6. 处置历史 4 条全部落库，`operator=root`，同时在 `audit_logs` 记了 `ai_risk.*` ✅
7. 管理员与用户站内通知各 1 条，内容如上 ✅
8. 已 `resolved` 的记录再次扫描（同分 76）**保持 `resolved`**，不会反复弹回待处理 ✅
9. 关闭开关后手动扫描仍然可用（`enabled=False` 时 `POST /scan` 正常返回）✅
10. ADMIN(role=10) 账号调 `/api/ai-risk/status` 与 `/list` → `AUTH_INSUFFICIENT_PRIVILEGE` ✅（印证了第 1 节的权限问题）

---

## 9. 已知限制 / 上线前必读

1. **前端没有开关页**：`grep -rln "AIRisk" web/src` 只命中 `features/ai-risk/*`，
   所有配置必须走 `PUT /api/option/` 或改库。
2. **`llm_recheck` 是空壳**：配置键、前端类型、权重常量都在，但 `service/` 下没有任何
   调用点，这个信号永远不会产生。若需要"AI 二次复核"，得另行实现。
3. **权限不一致**：菜单 ADMIN 可见、接口要 root（见第 1 节）。
4. **`AIRiskAutoDisableToken` 即使设 true 也没有执行路径**，禁用动作永远只能人工点。
5. **空库/新装扫不出记录**是正常现象（候选集依赖消费流水）。
6. **多语言文案不全**：`fr / ja / ru / vi / zh-TW` 五个语言包缺这批 key，走 i18next
   fallback 显示英文原文；`zh.json` 已完整。
7. **改扫描间隔需重启**，其余判定参数即时生效。

---

## 10. 相关代码索引

| 文件 | 职责 |
| --- | --- |
| `setting/ai_risk.go` | 常量、默认值、归一化、等级映射、信号权重 |
| `model/ai_risk.go` | 快照/动作存取、列表查询、候选集 |
| `model/ai_risk_stats.go` | 四类信号的聚合 SQL |
| `service/ai_risk.go` | `newAIRiskScorer` 预加载 + `evaluate` + 四个信号函数 + `RunAIRiskScan` |
| `service/ai_risk_task.go` | ticker 调度、`AIRiskRunNow`、通知分发、快照清理 |
| `service/ai_risk_login.go` | 登录失败快照（供 `login_brute` 信号） |
| `service/ai_risk_glue.go` | 补齐 `TokenRiskLevelLow` 常量（不改动既有 `token_risk.go`） |
| `service/ai_risk_test.go` | 打分 / 等级 / 信号单元的 Go 测试 |
| `controller/ai_risk.go` | 9 个 handler，全部 `RootAuth` |
| `router/api-router.go` | `/api/ai-risk` 路由组 |
| `web/src/features/ai-risk/{index.tsx,api.ts}` | 前端页面与接口封装 |
| `web/src/lib/nav-catalog.ts` | 侧边栏条目 |