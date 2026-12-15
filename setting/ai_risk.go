package setting

import (
	"strconv"
	"strings"
)

// AI 管理员风控配置。
//
// 设计口径：规则聚合打分（零外部依赖，默认可跑）+ 可选 LLM 复核（复用 VGuard 的模型池配置）。
// 只产生「风险提示 + 处置建议」，是否封禁/禁用/解锁由管理员在后台一键处置，
// 不做任何自动封禁，避免误伤正常用户。

// 风险等级
const (
	AIRiskLevelLow      = "low"
	AIRiskLevelMedium   = "medium"
	AIRiskLevelHigh     = "high"
	AIRiskLevelCritical = "critical"
)

// 快照状态
const (
	AIRiskStatusOpen     = "open"
	AIRiskStatusAcked    = "acked"
	AIRiskStatusResolved = "resolved"
)

// 信号类型
const (
	AIRiskSignalTokenLeak    = "token_leak"    // 同一 token 多 IP / 白名单外 IP
	AIRiskSignalViolation    = "violation"     // VGuard 违规内容事件
	AIRiskSignalLoginBrute   = "login_brute"   // 登录失败撞库 / 账号被锁定
	AIRiskSignalQuotaAnomaly = "quota_anomaly" // 用量远超基线
	AIRiskSignalLLMRecheck   = "llm_recheck"   // LLM 复核判定可疑
)

// 处置动作
const (
	AIRiskActionAck          = "ack"
	AIRiskActionResolve      = "resolve"
	AIRiskActionDisableToken = "disable_token"
	AIRiskActionUnlockLogin  = "unlock_login"
)

var (
	AIRiskEnabled = false

	// 巡检节奏与统计窗口
	AIRiskScanIntervalMinutes = 30
	AIRiskWindowDays          = 7
	AIRiskMaxUsersPerRun      = 300

	// 信号开关
	AIRiskSignalTokenEnabled  = true
	AIRiskSignalVGuardEnabled = true
	AIRiskSignalLoginEnabled  = true
	AIRiskSignalQuotaEnabled  = true

	// token 泄露阈值
	AIRiskTokenMultiIPThreshold = 3
	AIRiskTokenHighIPThreshold  = 5

	// 违规内容阈值（窗口内事件数）
	AIRiskVGuardEventThreshold       = 3
	AIRiskVGuardStrongEventThreshold = 1

	// 登录异常阈值（窗口内失败次数 / 是否存在锁定）
	AIRiskLoginFailureThreshold = 5

	// 用量异常：当日 / 近 N 日均值 的倍数门槛，以及最小 quota 门槛（避免小量噪声）
	AIRiskQuotaMultiplier = 3.0
	AIRiskQuotaMinQuota   = int64(100000)

	// 等级分界（0-100 分）
	AIRiskLevelMediumThreshold   = 30
	AIRiskLevelHighThreshold     = 55
	AIRiskLevelCriticalThreshold = 80

	// 通知与处置
	AIRiskNotifyAdmins     = true
	AIRiskNotifyUser       = true
	AIRiskAutoDisableToken = false
	AIRiskNotifyMaxPerRun  = 50
	AIRiskUserWhitelist    = ""

	// 模型研判（真正的 AI）：规则打分只做初筛，达到门槛的用户再交给大模型
	// 做语义复核与处置建议生成。地址/密钥/模型留空时自动回退到 VGuard 的
	// LLM 配置，所以已经配过内容审核的站点无需重复填写。
	AIRiskLLMRecheck          = false
	AIRiskLLMRecheckMinScore  = 40
	AIRiskLLMRecheckMaxPerRun = 5
	AIRiskLLMBaseURL          = ""
	AIRiskLLMKey              = ""
	// AIRiskLLMModel 支持多行，每行「模型名[,协议[,模式]]」，与 VGuard 模型池
	// 同格式；多行时按健康度做负载均衡与故障转移。留空则继承 VGuard 模型池。
	AIRiskLLMModel         = ""
	AIRiskLLMTimeoutSec    = 25
	AIRiskLLMMaxConcurrent = 2

	// 快照保留天数
	AIRiskSnapshotRetentionDays = 30
)

// AIRiskNormalizeInterval 归一化巡检间隔（分钟）。
func AIRiskNormalizeInterval(minutes int) int {
	if minutes < 5 {
		return 5
	}
	if minutes > 24*60 {
		return 24 * 60
	}
	return minutes
}

// AIRiskNormalizeWindowDays 归一化统计窗口（天）。
func AIRiskNormalizeWindowDays(days int) int {
	if days < 1 {
		return 1
	}
	if days > 90 {
		return 90
	}
	return days
}

// AIRiskNormalizeQuotaMultiplier 归一化用量倍数门槛。
func AIRiskNormalizeQuotaMultiplier(v float64) float64 {
	if v < 1.5 {
		return 1.5
	}
	if v > 50 {
		return 50
	}
	return v
}

// AIRiskUserWhitelistList 解析用户白名单（用户名，逗号/换行分隔，大小写不敏感）。
func AIRiskUserWhitelistList() []string {
	raw := strings.ReplaceAll(AIRiskUserWhitelist, "\r\n", "\n")
	parts := strings.FieldsFunc(raw, func(r rune) bool {
		return r == ',' || r == '\n' || r == ';' || r == ' ' || r == '\t'
	})
	out := make([]string, 0, len(parts))
	seen := make(map[string]struct{}, len(parts))
	for _, p := range parts {
		k := strings.ToLower(strings.TrimSpace(p))
		if k == "" {
			continue
		}
		if _, ok := seen[k]; ok {
			continue
		}
		seen[k] = struct{}{}
		out = append(out, k)
	}
	return out
}

// AIRiskLevelFromScore 按配置阈值把分数映射为等级。
func AIRiskLevelFromScore(score int) string {
	switch {
	case score >= AIRiskLevelCriticalThreshold:
		return AIRiskLevelCritical
	case score >= AIRiskLevelHighThreshold:
		return AIRiskLevelHigh
	case score >= AIRiskLevelMediumThreshold:
		return AIRiskLevelMedium
	default:
		return AIRiskLevelLow
	}
}

// AIRiskLevelRank 等级排序权重（越大越严重），供列表排序使用。
func AIRiskLevelRank(level string) int {
	switch level {
	case AIRiskLevelCritical:
		return 4
	case AIRiskLevelHigh:
		return 3
	case AIRiskLevelMedium:
		return 2
	case AIRiskLevelLow:
		return 1
	default:
		return 0
	}
}

// AIRiskSignalWeight 单个信号的满分权重，供打分与展示共用。
func AIRiskSignalWeight(signal string) int {
	switch signal {
	case AIRiskSignalTokenLeak:
		return 30
	case AIRiskSignalViolation:
		return 30
	case AIRiskSignalLoginBrute:
		return 20
	case AIRiskSignalQuotaAnomaly:
		return 25
	case AIRiskSignalLLMRecheck:
		return 25
	default:
		return 0
	}
}

// AIRiskQuotaMultiplierString 供配置页回显。
func AIRiskQuotaMultiplierString() string {
	return strconv.FormatFloat(AIRiskQuotaMultiplier, 'f', 1, 64)
}

// ============================================================
// 模型研判（真正的 AI 研判）
//
// 规则只负责「初筛」：把四类信号折算成分数，过门槛的用户才送模型。
// 模型负责「读证据、下结论」：它看到的是一段结构化的事实描述（不是
// 原始用户隐私内容），要求返回结构化 JSON——是否可疑、置信度、
// 人话结论、以及具体处置建议。
//
// 模型地址/密钥/模型名留空时自动继承 VGuard LLM 的配置，避免管理员
// 在两处重复填同一套上游参数。
// ============================================================

// DefaultAIRiskLLMPrompt 送模型研判的提示词模板。{evidence} 会被替换成
// 该用户的信号事实清单，{level}/{score} 是规则初筛的结论。
const DefaultAIRiskLLMPrompt = `你是一名 API 网关的风控分析师。下面给出某个账号在观察窗口内的异常证据（由规则系统初步聚合，可能有误报）。

请只依据给出的事实判断：这个账号是否真的存在需要管理员介入的风险？是否存在更合理的正常解释？

只输出一个 JSON 对象，不要输出任何其他文字、不要用代码块包裹，字段固定为：
{"suspicious": true/false, "confidence": 0-100 的整数, "verdict": "不超过 60 字的中文结论", "advice": "不超过 120 字的中文处置建议"}

判定要点：
- 同一密钥短时间内出现在多个地理位置/IP，且这些 IP 不在白名单内 → 高度可疑（密钥泄露/共享）。
- 命中违规内容强词、被拦截，或模型判过 unsafe → 结合次数看是否偶发。
- 登录失败集中在短时间窗、或账号已被锁定 → 疑似撞库，但也可能是用户忘记密码。
- 当日用量突然放大数倍 → 可能是业务放量、压测、也可能是被盗刷；若同时伴随多 IP 则更可疑。
- 证据不足时 suspicious 给 false，confidence 相应降低，verdict 写明「证据不足」。

规则初筛结论（仅供参考，可推翻）：等级 {level}，分数 {score}/100。

证据清单：
{evidence}`

// AIRiskLLMReady 模型研判是否可用：开关打开 + 有可用的上游地址与模型。
func AIRiskLLMReady() bool {
	if !AIRiskLLMRecheck {
		return false
	}
	return strings.TrimSpace(AIRiskLLMResolvedBaseURL()) != "" &&
		strings.TrimSpace(AIRiskLLMResolvedModel()) != ""
}

// AIRiskLLMResolvedBaseURL 实际使用的上游地址：优先 AI 风控自己的配置，
// 留空时回退到 VGuard LLM 的地址。
func AIRiskLLMResolvedBaseURL() string {
	if v := strings.TrimSpace(AIRiskLLMBaseURL); v != "" {
		return v
	}
	return strings.TrimSpace(VGuardLLMBaseURL)
}

// AIRiskLLMResolvedKey 实际使用的密钥，回退顺序同上。
func AIRiskLLMResolvedKey() string {
	if v := strings.TrimSpace(AIRiskLLMKey); v != "" {
		return v
	}
	return strings.TrimSpace(VGuardLLMKey)
}

// AIRiskLLMResolvedModel 实际使用的模型声明（可能多行），回退顺序同上。
func AIRiskLLMResolvedModel() string {
	if v := strings.TrimSpace(AIRiskLLMModel); v != "" {
		return v
	}
	return strings.TrimSpace(VGuardLLMModels)
}

// AIRiskLLMInheritsVGuard 是否正在复用 VGuard 的上游配置（供后台回显提示）。
func AIRiskLLMInheritsVGuard() bool {
	return strings.TrimSpace(AIRiskLLMBaseURL) == "" ||
		strings.TrimSpace(AIRiskLLMModel) == ""
}
