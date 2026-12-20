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
	AIRiskSignalTokenEnabled   = true
	AIRiskSignalVGuardEnabled  = true
	AIRiskSignalLoginEnabled   = true
	AIRiskSignalQuotaEnabled   = true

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
	AIRiskNotifyAdmins      = true
	AIRiskNotifyUser        = true
	AIRiskAutoDisableToken  = false
	AIRiskNotifyMaxPerRun   = 50
	AIRiskUserWhitelist     = ""

	// 可选 LLM 复核：复用 VGuard LLM 的模型池/协议/熔断，只额外提供一个开关与复核范围
	AIRiskLLMRecheck          = false
	AIRiskLLMRecheckMinScore  = 40
	AIRiskLLMRecheckMaxPerRun = 5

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