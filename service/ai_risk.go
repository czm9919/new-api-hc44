package service

// =============================================================================
// AI 管理员 · 风险识别与打分
//
// 纯规则聚合，零外部依赖：把「密钥泄露 / 违规内容 / 登录撞库 / 用量异常」
// 四类信号各自折算成 0~满分 的分值，加权汇总成 0~100 总分，再映射成
// low / medium / high / critical 四档。
//
// 只输出评估结果与处置建议，不自动处置。封禁、禁用 token、解锁等动作
// 全部由管理员在后台点按钮执行（controller/ai_risk.go）。
// =============================================================================

import (
	"context"
	"fmt"
	"sort"
	"strings"
	"time"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/model"
	"github.com/QuantumNous/new-api/setting"
)

// AIRiskEvaluation 单个用户的评估结果。
type AIRiskEvaluation struct {
	UserId      int                  `json:"user_id"`
	Username    string               `json:"username"`
	Score       int                  `json:"score"`
	Level       string               `json:"level"`
	Signals     []model.AIRiskSignal `json:"signals"`
	Suggestion  string               `json:"suggestion"`
	Summary     string               `json:"summary"`
	WindowDays  int                  `json:"window_days"`
	EvaluatedAt int64                `json:"evaluated_at"`
}

// AIRiskScanResult 一轮巡检的汇总。
type AIRiskScanResult struct {
	ScannedAt   int64 `json:"scanned_at"`
	WindowDays  int   `json:"window_days"`
	Candidates  int   `json:"candidates"`
	Evaluated   int   `json:"evaluated"`
	Risky       int   `json:"risky"`
	Persisted   int   `json:"persisted"`
	NotifyAdmin int   `json:"notify_admin"`
	NotifyUser  int   `json:"notify_user"`
	DurationMs  int64 `json:"duration_ms"`
	// 模型研判统计：本轮实际送模型复核的人数 / 成功数 / 失败数。
	LLMEnabled bool               `json:"llm_enabled"`
	LLMReviews int                `json:"llm_reviews"`
	LLMOK      int                `json:"llm_ok"`
	LLMFailed  int                `json:"llm_failed"`
	TopRisks   []AIRiskEvaluation `json:"top_risks"`
}

// aiRiskScorer 一次巡检内复用的信号缓存，避免每个用户都重复扫全表。
type aiRiskScorer struct {
	windowStart int64
	windowDays  int
	now         int64

	vguardByUser  map[int]*model.AIRiskVGuardStat
	ipByUser      map[int]*model.AIRiskIPStat
	usageToday    map[int]int64
	usageBaseline map[int]int64
	loginByUser   map[string]LoginGuardSnapshot
	whitelist     map[string]struct{}

	// token 详情缓存：只在需要判定「白名单外 IP」时按用户懒加载
	tokenRiskByUser map[int]*TokenRiskReport
}

// newAIRiskScorer 准备一轮巡检的信号源。
// 单个信号源失败只跳过该信号，不影响其他信号与整体巡检。
func newAIRiskScorer(windowDays int) *aiRiskScorer {
	windowDays = setting.AIRiskNormalizeWindowDays(windowDays)
	now := time.Now()
	start := now.Add(-time.Duration(windowDays) * 24 * time.Hour).Unix()

	s := &aiRiskScorer{
		windowStart:     start,
		windowDays:      windowDays,
		now:             now.Unix(),
		vguardByUser:    map[int]*model.AIRiskVGuardStat{},
		ipByUser:        map[int]*model.AIRiskIPStat{},
		usageToday:      map[int]int64{},
		usageBaseline:   map[int]int64{},
		loginByUser:     map[string]LoginGuardSnapshot{},
		whitelist:       map[string]struct{}{},
		tokenRiskByUser: map[int]*TokenRiskReport{},
	}

	if setting.AIRiskSignalVGuardEnabled {
		if stats, err := model.CountVGuardEventsByUserSince(start); err == nil {
			s.vguardByUser = stats
		} else {
			common.SysLog(common.LogText("ai risk: load vguard stats failed: %s", err.Error()))
		}
	}

	if setting.AIRiskSignalTokenEnabled {
		if stats, err := model.CountTokenIPsByUserSince(start); err == nil {
			s.ipByUser = stats
		} else {
			common.SysLog(common.LogText("ai risk: load token ip stats failed: %s", err.Error()))
		}
	}

	if setting.AIRiskSignalQuotaEnabled {
		dayStart := aiRiskDayStart(now, 0)
		if usage, err := model.SumQuotaByUserInWindow(dayStart, s.now); err == nil {
			s.usageToday = usage
		} else {
			common.SysLog(common.LogText("ai risk: load today usage failed: %s", err.Error()))
		}
		// 基线：窗口内除今天以外的日均
		baselineStart := aiRiskDayStart(now, windowDays)
		if usage, err := model.SumQuotaByUserInWindow(baselineStart, dayStart); err == nil {
			divisor := int64(windowDays)
			if divisor < 1 {
				divisor = 1
			}
			baseline := make(map[int]int64, len(usage))
			for uid, total := range usage {
				baseline[uid] = total / divisor
			}
			s.usageBaseline = baseline
		} else {
			common.SysLog(common.LogText("ai risk: load baseline usage failed: %s", err.Error()))
		}
	}

	if setting.AIRiskSignalLoginEnabled {
		minFailures := setting.AIRiskLoginFailureThreshold
		for _, snap := range ListLoginGuardSnapshots(minFailures) {
			s.loginByUser[snap.Username] = snap
		}
	}

	for _, name := range setting.AIRiskUserWhitelistList() {
		s.whitelist[name] = struct{}{}
	}

	return s
}

// aiRiskDayStart 返回以北京时间为准的第 daysAgo 天零点的 Unix 时间戳。
func aiRiskDayStart(now time.Time, daysAgo int) int64 {
	loc, err := time.LoadLocation(beijingLocation)
	if err != nil {
		loc = time.FixedZone("UTC+8", 8*3600)
	}
	local := now.In(loc)
	start := time.Date(local.Year(), local.Month(), local.Day(), 0, 0, 0, 0, loc).
		AddDate(0, 0, -daysAgo)
	return start.Unix()
}

// isWhitelisted 判断用户名是否在 AI 风控白名单内。
func (s *aiRiskScorer) isWhitelisted(username string) bool {
	if len(s.whitelist) == 0 {
		return false
	}
	_, ok := s.whitelist[strings.ToLower(strings.TrimSpace(username))]
	return ok
}

// evaluate 计算单个用户的风险评估。返回 nil 表示无需关注（零信号）。
func (s *aiRiskScorer) evaluate(userId int, username string) *AIRiskEvaluation {
	signals := make([]model.AIRiskSignal, 0, 4)

	if sig := s.tokenSignal(userId, username); sig != nil {
		signals = append(signals, *sig)
	}
	if sig := s.vguardSignal(userId); sig != nil {
		signals = append(signals, *sig)
	}
	if sig := s.loginSignal(username); sig != nil {
		signals = append(signals, *sig)
	}
	if sig := s.quotaSignal(userId); sig != nil {
		signals = append(signals, *sig)
	}

	if len(signals) == 0 {
		return nil
	}

	total := 0
	for _, sig := range signals {
		total += sig.Score
	}
	if total > 100 {
		total = 100
	}

	level := setting.AIRiskLevelFromScore(total)
	sort.SliceStable(signals, func(a, b int) bool {
		return signals[a].Score > signals[b].Score
	})

	return &AIRiskEvaluation{
		UserId:      userId,
		Username:    username,
		Score:       total,
		Level:       level,
		Signals:     signals,
		Suggestion:  aiRiskSuggestion(signals, level, nil),
		Summary:     aiRiskSummary(signals),
		WindowDays:  s.windowDays,
		EvaluatedAt: s.now,
	}
}

// enrichWithLLM 让模型复核一个账号，并把结论并入评估结果。
//
// 触发条件（都要满足）：
//   - 开关打开且配置了可用的 chat 模型；
//   - 规则初筛分数达到 AIRiskLLMRecheckMinScore（避免把明显无关的人送模型，
//     既省钱也省上游配额）；
//   - 本轮送审数未超过 AIRiskLLMRecheckMaxPerRun。
//
// 模型失败不影响规则结论：返回 false 表示「本次没复核成功」，评估保持原样。
func (s *aiRiskScorer) enrichWithLLM(ctx context.Context, eval *AIRiskEvaluation, used int) (bool, bool) {
	if eval == nil {
		return false, false
	}
	if !aiRiskLLMShouldReview(eval.Score, used) {
		return false, false
	}

	verdict, err := aiRiskLLMReview(ctx, eval.UserId, eval.Username, used+1, eval.Signals,
		eval.Level, eval.Score, eval.WindowDays)
	if err != nil {
		common.SysLog(common.LogText("ai risk: llm review for user %d failed: %s", eval.UserId, err.Error()))
		return true, false
	}

	sig := AIRiskLLMApplySignal(verdict)
	if sig == nil {
		return true, false
	}
	eval.Signals = append(eval.Signals, *sig)
	total := 0
	for _, item := range eval.Signals {
		total += item.Score
	}
	if total > 100 {
		total = 100
	}
	eval.Score = total
	eval.Level = setting.AIRiskLevelFromScore(total)
	sort.SliceStable(eval.Signals, func(a, b int) bool {
		return eval.Signals[a].Score > eval.Signals[b].Score
	})
	eval.Suggestion = aiRiskSuggestion(eval.Signals, eval.Level, verdict)
	eval.Summary = aiRiskSummary(eval.Signals)
	return true, true
}

// tokenSignal 密钥泄露信号：同一 token 多 IP 或出现白名单外 IP。
func (s *aiRiskScorer) tokenSignal(userId int, username string) *model.AIRiskSignal {
	stat := s.ipByUser[userId]
	multiThreshold := setting.AIRiskTokenMultiIPThreshold
	if multiThreshold < 2 {
		multiThreshold = 2
	}

	distinctIPs := 0
	if stat != nil {
		distinctIPs = int(stat.DistinctIPs)
	}

	// 达到多 IP 阈值，或虽然 IP 数不多但该用户已有 token 级风险结论，都要细看。
	needsDetail := distinctIPs >= multiThreshold
	var report *TokenRiskReport
	if s.tokenRiskByUser != nil {
		if cached, ok := s.tokenRiskByUser[userId]; ok {
			report = cached
			needsDetail = false
		}
	}
	if needsDetail {
		if built, err := BuildTokenRiskReport(userId, s.windowDays); err == nil {
			report = built
			s.tokenRiskByUser[userId] = built
		}
	}

	riskyTokens := 0
	outsideAllowlist := 0
	maxIPs := distinctIPs
	families := map[string]struct{}{}
	if report != nil {
		for _, item := range report.Items {
			if item.RiskLevel == "" || item.RiskLevel == TokenRiskLevelLow {
				continue
			}
			riskyTokens++
			if item.DistinctIPs > maxIPs {
				maxIPs = item.DistinctIPs
			}
			if itemAllowsOutside(item) {
				outsideAllowlist++
			}
		}
	}

	if riskyTokens == 0 && distinctIPs < multiThreshold {
		return nil
	}

	weight := setting.AIRiskSignalWeight(setting.AIRiskSignalTokenLeak)
	score := 0
	switch {
	case distinctIPs >= setting.AIRiskTokenHighIPThreshold || maxIPs >= setting.AIRiskTokenHighIPThreshold:
		score = weight
	case distinctIPs >= multiThreshold:
		score = weight * 2 / 3
	default:
		score = weight / 3
	}
	if outsideAllowlist > 0 {
		score += weight / 4
	}
	if score > weight {
		score = weight
	}

	detail := fmt.Sprintf("窗口内 %d 个独立 IP，%d 个 token 存在风险标记", maxIPs, riskyTokens)
	if outsideAllowlist > 0 {
		detail = fmt.Sprintf("%s，其中 %d 个 token 出现白名单外 IP", detail, outsideAllowlist)
	}

	families[setting.AIRiskSignalTokenLeak] = struct{}{}
	return &model.AIRiskSignal{
		Type:   setting.AIRiskSignalTokenLeak,
		Score:  score,
		Title:  "密钥疑似泄露",
		Detail: detail,
		Data: map[string]any{
			"distinct_ips":      maxIPs,
			"risky_tokens":      riskyTokens,
			"outside_allowlist": outsideAllowlist,
		},
	}
}

// itemAllowsOutside 判断该 token 在窗口内是否出现过白名单外 IP。
func itemAllowsOutside(item TokenRiskItem) bool {
	if len(item.AllowIps) == 0 {
		return false
	}
	for _, ip := range item.IPs {
		if !ip.Allowed {
			return true
		}
	}
	return false
}

// vguardSignal 违规内容信号：窗口内被拦截/命中强词/LLM 判定的次数。
func (s *aiRiskScorer) vguardSignal(userId int) *model.AIRiskSignal {
	stat := s.vguardByUser[userId]
	if stat == nil {
		return nil
	}
	weight := setting.AIRiskSignalWeight(setting.AIRiskSignalViolation)
	if weight <= 0 {
		return nil
	}

	strongThreshold := setting.AIRiskVGuardStrongEventThreshold
	if strongThreshold < 1 {
		strongThreshold = 1
	}
	eventThreshold := setting.AIRiskVGuardEventThreshold
	if eventThreshold < 1 {
		eventThreshold = 1
	}

	// 命中强词或封禁即视为明确违规，直接给高分。
	score := 0
	switch {
	case stat.Strong >= int64(strongThreshold) || stat.Blocked > 0:
		score = weight
	case stat.Total >= int64(eventThreshold):
		score = weight * 2 / 3
	case stat.Total > 0:
		score = weight / 3
	default:
		return nil
	}

	return &model.AIRiskSignal{
		Type:  setting.AIRiskSignalViolation,
		Score: score,
		Title: "违规内容命中",
		Detail: fmt.Sprintf("窗口内 %d 次事件（强词 %d / 拦截 %d / LLM %d）",
			stat.Total, stat.Strong, stat.Blocked, stat.LLM),
		Data: map[string]any{
			"total":   stat.Total,
			"strong":  stat.Strong,
			"blocked": stat.Blocked,
			"llm":     stat.LLM,
		},
	}
}

// loginSignal 登录撞库信号：该用户名当前处于锁定，或失败次数达到阈值。
func (s *aiRiskScorer) loginSignal(username string) *model.AIRiskSignal {
	if len(s.loginByUser) == 0 {
		return nil
	}
	snap, ok := s.loginByUser[strings.ToLower(strings.TrimSpace(username))]
	if !ok {
		return nil
	}
	weight := setting.AIRiskSignalWeight(setting.AIRiskSignalLoginBrute)
	if weight <= 0 {
		return nil
	}

	threshold := setting.AIRiskLoginFailureThreshold
	if threshold < 1 {
		threshold = 1
	}

	score := 0
	switch {
	case snap.Locked:
		score = weight
	case snap.Failures >= threshold:
		score = weight * 2 / 3
	case snap.Failures > 0:
		score = weight / 4
	default:
		return nil
	}

	detail := fmt.Sprintf("窗口内连续失败 %d 次", snap.Failures)
	if snap.Locked {
		detail = fmt.Sprintf("%s，账号当前锁定中（剩余 %d 秒）", detail, snap.RemainSeconds)
	}

	return &model.AIRiskSignal{
		Type:   setting.AIRiskSignalLoginBrute,
		Score:  score,
		Title:  "登录异常/疑似撞库",
		Detail: detail,
		Data: map[string]any{
			"failures":       snap.Failures,
			"locked":         snap.Locked,
			"remain_seconds": snap.RemainSeconds,
		},
	}
}

// quotaSignal 用量异常信号：当日消耗远超近 N 日均值。
func (s *aiRiskScorer) quotaSignal(userId int) *model.AIRiskSignal {
	today, ok := s.usageToday[userId]
	if !ok || today <= 0 {
		return nil
	}
	if today < setting.AIRiskQuotaMinQuota {
		return nil
	}
	baseline := s.usageBaseline[userId]
	weight := setting.AIRiskSignalWeight(setting.AIRiskSignalQuotaAnomaly)
	if weight <= 0 {
		return nil
	}

	multiplier := setting.AIRiskNormalizeQuotaMultiplier(setting.AIRiskQuotaMultiplier)

	// 没有历史基线：只在新用户当日用量本身很大时给低分提示，避免全员告警。
	if baseline <= 0 {
		if today < setting.AIRiskQuotaMinQuota*5 {
			return nil
		}
		return &model.AIRiskSignal{
			Type:   setting.AIRiskSignalQuotaAnomaly,
			Score:  weight / 4,
			Title:  "用量异常",
			Detail: fmt.Sprintf("当日消耗 %d，无历史基线可比对", today),
			Data: map[string]any{
				"today":    today,
				"baseline": 0,
				"ratio":    0,
			},
		}
	}

	ratio := float64(today) / float64(baseline)
	if ratio < multiplier {
		return nil
	}

	score := weight * 2 / 3
	if ratio >= multiplier*2 {
		score = weight
	}

	return &model.AIRiskSignal{
		Type:   setting.AIRiskSignalQuotaAnomaly,
		Score:  score,
		Title:  "用量异常",
		Detail: fmt.Sprintf("当日消耗 %d，是近 %d 日均值 %d 的 %.1f 倍", today, s.windowDays, baseline, ratio),
		Data: map[string]any{
			"today":    today,
			"baseline": baseline,
			"ratio":    ratio,
		},
	}
}

// aiRiskSuggestion 根据信号组合给出处置建议（中文，管理端直显）。
// verdict 非空且模型给出了 advice 时优先用模型的原话——它看过全部事实，
// 比模板拼接更贴合具体情境。
// aiRiskLLMShouldReview 判断一个账号的规则初筛结果是否值得送大模型。
//
// 三道门槛缺一不可，任何一道没过都直接返回 false（= 不动规则结论）：
//  1. 管理员把模型研判开关打开了，且真的解析出了可用的 chat 模型；
//  2. 规则分达到送审门槛（太低的分纯属浪费调用）；
//  3. 本轮送审数还没用满上限（防止一次扫描把额度烧光）。
func aiRiskLLMShouldReview(score int, used int) bool {
	if !setting.AIRiskLLMRecheck || !setting.AIRiskLLMReady() {
		return false
	}
	if score < setting.AIRiskLLMRecheckMinScore {
		return false
	}
	cap := setting.AIRiskLLMRecheckMaxPerRun
	if cap <= 0 || used >= cap {
		return false
	}
	return true
}

func aiRiskSuggestion(signals []model.AIRiskSignal, level string, verdict *AIRiskLLMVerdict) string {
	has := func(t string) bool {
		for _, sig := range signals {
			if sig.Type == t {
				return true
			}
		}
		return false
	}

	parts := make([]string, 0, 4)
	if has(setting.AIRiskSignalTokenLeak) {
		parts = append(parts, "核对 token 使用 IP，必要时禁用该 token 并要求用户轮换密钥")
	}
	if has(setting.AIRiskSignalViolation) {
		parts = append(parts, "复查 VGuard 事件原文，确认违规后按分级策略警告或封禁")
	}
	if has(setting.AIRiskSignalLoginBrute) {
		parts = append(parts, "确认是否本人操作，异常则保持锁定并提示用户改密")
	}
	if has(setting.AIRiskSignalQuotaAnomaly) {
		parts = append(parts, "联系用户确认是否为正常业务放量，排除盗用后调整额度")
	}
	if len(parts) == 0 {
		parts = append(parts, "继续观察")
	}

	if verdict != nil && strings.TrimSpace(verdict.Advice) != "" {
		return "模型研判建议：" + strings.TrimSpace(verdict.Advice)
	}

	prefix := "建议："
	switch level {
	case setting.AIRiskLevelCritical:
		prefix = "高危，建议立即处置："
	case setting.AIRiskLevelHigh:
		prefix = "高风险，建议尽快处置："
	}
	return prefix + strings.Join(parts, "；")
}

// aiRiskSummary 一行摘要，供列表展示。
func aiRiskSummary(signals []model.AIRiskSignal) string {
	titles := make([]string, 0, len(signals))
	for _, sig := range signals {
		titles = append(titles, sig.Title)
	}
	if len(titles) == 0 {
		return ""
	}
	out := strings.Join(titles, " / ")
	if len([]rune(out)) > 120 {
		out = string([]rune(out)[:120]) + "…"
	}
	return out
}

// RunAIRiskScan 执行一轮完整巡检：取候选用户 → 逐个打分 → 落库。
// 返回本轮汇总，调用方据此决定是否推送提示。
func RunAIRiskScan(maxUsers int) (*AIRiskScanResult, error) {
	started := time.Now()
	result := &AIRiskScanResult{
		ScannedAt:  started.Unix(),
		WindowDays: setting.AIRiskNormalizeWindowDays(setting.AIRiskWindowDays),
		TopRisks:   make([]AIRiskEvaluation, 0, 10),
	}

	limit := maxUsers
	if limit <= 0 {
		limit = setting.AIRiskMaxUsersPerRun
	}
	if limit <= 0 {
		limit = 300
	}

	scorer := newAIRiskScorer(result.WindowDays)
	result.LLMEnabled = setting.AIRiskLLMRecheck && setting.AIRiskLLMReady()
	scanCtx := context.Background()
	windowStart := time.Now().Add(-time.Duration(result.WindowDays) * 24 * time.Hour).Unix()

	candidates, err := model.ListAIRiskCandidates(windowStart, limit)
	if err != nil {
		return nil, err
	}
	result.Candidates = len(candidates)

	// 登录信号按用户名索引，候选集是 userId，这里先建 username -> userId 反查。
	usernameCache := make(map[int]string, len(candidates))

	for _, userId := range candidates {
		username, uerr := model.GetUsernameById(userId, false)
		if uerr != nil || username == "" {
			continue
		}
		usernameCache[userId] = username
		result.Evaluated++

		if scorer.isWhitelisted(username) {
			continue
		}

		eval := scorer.evaluate(userId, username)
		if eval == nil {
			// 零信号：把历史快照降级为已解决，避免旧账一直挂在高风险列表。
			if existing, gerr := model.GetAIRiskSnapshotByUser(userId); gerr == nil && existing != nil {
				if existing.Status != setting.AIRiskStatusResolved {
					_ = model.MarkAIRiskResolved(userId, 0)
				}
			}
			continue
		}

		if eval.Level == setting.AIRiskLevelLow {
			// 低风险不落库也不提示，避免噪声淹没列表。
			continue
		}

		// 规则初筛过了门槛的，再交给模型读一遍证据。
		if attempted, ok := scorer.enrichWithLLM(scanCtx, eval, result.LLMReviews); attempted {
			result.LLMReviews++
			if ok {
				result.LLMOK++
			} else {
				result.LLMFailed++
			}
			// 模型复核后可能改判成低风险（比如它判定为正常量放大）。
			if eval.Level == setting.AIRiskLevelLow {
				continue
			}
		}

		result.Risky++
		snap := &model.AIRiskSnapshot{
			UserId:      eval.UserId,
			Username:    eval.Username,
			Score:       eval.Score,
			Level:       eval.Level,
			Status:      setting.AIRiskStatusOpen,
			Suggestion:  eval.Suggestion,
			Summary:     eval.Summary,
			WindowDays:  eval.WindowDays,
			GeneratedAt: eval.EvaluatedAt,
		}
		if payload, merr := common.Marshal(eval.Signals); merr == nil {
			snap.Signals = string(payload)
		}
		if perr := model.UpsertAIRiskSnapshot(snap); perr == nil {
			result.Persisted++
		} else {
			common.SysLog(common.LogText("ai risk: persist snapshot for user %d failed: %s", userId, perr.Error()))
			continue
		}

		result.TopRisks = append(result.TopRisks, *eval)
	}

	sort.SliceStable(result.TopRisks, func(a, b int) bool {
		if result.TopRisks[a].Score != result.TopRisks[b].Score {
			return result.TopRisks[a].Score > result.TopRisks[b].Score
		}
		return result.TopRisks[a].UserId < result.TopRisks[b].UserId
	})
	if len(result.TopRisks) > 10 {
		result.TopRisks = result.TopRisks[:10]
	}

	result.DurationMs = time.Since(started).Milliseconds()
	return result, nil
}
