package controller

import (
	"context"
	"errors"
	"fmt"
	"sort"
	"strconv"
	"strings"
	"time"

	"github.com/gin-gonic/gin"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/model"
	"github.com/QuantumNous/new-api/service"
	"github.com/QuantumNous/new-api/setting"
)

// ---------------------------------------------------------------------------
// AI 管理员 · 风险巡检后台接口
//
// 设计原则：AI 只给「判定 + 建议」，处置动作必须由管理员显式触发。
// 所有写操作都留审计（category=security, action=ai_risk.*）。
// ---------------------------------------------------------------------------

// GetAIRiskStatus AI 管理员状态面板：配置摘要 + 存量统计。
func GetAIRiskStatus(c *gin.Context) {
	overview, err := model.BuildAIRiskOverview()
	if err != nil {
		common.ApiError(c, err)
		return
	}
	common.ApiSuccess(c, gin.H{
		"overview": overview,
		"config": gin.H{
			"enabled":                  setting.AIRiskEnabled,
			"scan_interval_minutes":    setting.AIRiskNormalizeInterval(setting.AIRiskScanIntervalMinutes),
			"window_days":              setting.AIRiskNormalizeWindowDays(setting.AIRiskWindowDays),
			"max_users_per_run":        setting.AIRiskMaxUsersPerRun,
			"signal_token_enabled":     setting.AIRiskSignalTokenEnabled,
			"signal_vguard_enabled":    setting.AIRiskSignalVGuardEnabled,
			"signal_login_enabled":     setting.AIRiskSignalLoginEnabled,
			"signal_quota_enabled":     setting.AIRiskSignalQuotaEnabled,
			"token_multi_ip_threshold": setting.AIRiskTokenMultiIPThreshold,
			"token_high_ip_threshold":  setting.AIRiskTokenHighIPThreshold,
			"quota_multiplier":         setting.AIRiskQuotaMultiplierString(),
			"level_medium_threshold":   setting.AIRiskLevelMediumThreshold,
			"level_high_threshold":     setting.AIRiskLevelHighThreshold,
			"level_critical_threshold": setting.AIRiskLevelCriticalThreshold,
			"notify_admins":            setting.AIRiskNotifyAdmins,
			"notify_user":              setting.AIRiskNotifyUser,
			"auto_disable_token":       setting.AIRiskAutoDisableToken,
			"snapshot_retention_days":  setting.AIRiskSnapshotRetentionDays,
			"llm_recheck":              setting.AIRiskLLMRecheck,
			// 模型研判（真正的 AI）现状：是否可用、走哪个上游、哪些模型。
			"llm_ready":          setting.AIRiskLLMReady(),
			"llm_base_url":       setting.AIRiskLLMResolvedBaseURL(),
			"llm_models":         service.AIRiskLLMModelList(),
			"llm_inherit_vguard": setting.AIRiskLLMInheritsVGuard(),
			"llm_min_score":      setting.AIRiskLLMRecheckMinScore,
			"llm_max_per_run":    setting.AIRiskLLMRecheckMaxPerRun,
			"llm_timeout_sec":    setting.AIRiskLLMTimeoutSec,
			"llm_health":         service.AIRiskLLMHealthSnapshot(),
			"user_whitelist":     setting.AIRiskUserWhitelist,
			"notify_max_per_run": setting.AIRiskNotifyMaxPerRun,
		},
	})
}

// GetAIRiskList 风险用户列表：分页 + 等级/状态/分数/关键词筛选。
func GetAIRiskList(c *gin.Context) {
	page, _ := strconv.Atoi(c.Query("p"))
	pageSize, _ := strconv.Atoi(c.Query("page_size"))
	if page < 1 {
		page = 1
	}
	if pageSize < 1 || pageSize > 100 {
		pageSize = 20
	}
	minScore, _ := strconv.Atoi(c.Query("min_score"))
	userId, _ := strconv.Atoi(c.Query("user_id"))

	items, total, err := model.ListAIRiskSnapshots(model.AIRiskFilter{
		Keyword:  strings.TrimSpace(c.Query("keyword")),
		Level:    strings.TrimSpace(c.Query("level")),
		Status:   strings.TrimSpace(c.Query("status")),
		MinScore: minScore,
		UserId:   userId,
	}, page, pageSize)
	if err != nil {
		common.ApiError(c, err)
		return
	}

	views := make([]*model.AIRiskSnapshotView, 0, len(items))
	for _, item := range items {
		views = append(views, item.ToView())
	}
	c.JSON(200, gin.H{
		"success": true,
		"data": gin.H{
			"items":     views,
			"total":     total,
			"page":      page,
			"page_size": pageSize,
		},
	})
}

// GetAIRiskDetail 单用户风险详情：快照 + 信号明细 + 处置历史。
func GetAIRiskDetail(c *gin.Context) {
	userId, err := strconv.Atoi(c.Param("user_id"))
	if err != nil || userId <= 0 {
		common.ApiError(c, errors.New("无效的用户ID"))
		return
	}
	snap, err := model.GetAIRiskSnapshotByUser(userId)
	if err != nil {
		common.ApiError(c, err)
		return
	}
	if snap == nil {
		common.ApiError(c, errors.New("该用户暂无风险记录"))
		return
	}
	actions, actionTotal, err := model.ListAIRiskActions(userId, 1, 50)
	if err != nil {
		common.ApiError(c, err)
		return
	}
	common.ApiSuccess(c, gin.H{
		"snapshot":     snap.ToView(),
		"actions":      actions,
		"action_total": actionTotal,
	})
}

// PostAIRiskScan 手动触发一轮巡检（不受启用开关限制）。
func PostAIRiskScan(c *gin.Context) {
	result, err := service.AIRiskRunNow(c.GetInt("id"), c.GetString("username"))
	if err != nil {
		common.ApiError(c, err)
		return
	}
	common.ApiSuccess(c, result)
}

// PostAIRiskAck 管理员确认已知悉（不改变风险分，只标记状态）。
func PostAIRiskAck(c *gin.Context) {
	userId, err := strconv.Atoi(c.Param("user_id"))
	if err != nil || userId <= 0 {
		common.ApiError(c, errors.New("无效的用户ID"))
		return
	}
	operatorId := c.GetInt("id")
	if err := model.MarkAIRiskAcked(userId, operatorId); err != nil {
		common.ApiError(c, err)
		return
	}
	recordAIRiskAction(c, userId, setting.AIRiskActionAck, "", "")
	common.ApiSuccess(c, gin.H{"user_id": userId, "status": setting.AIRiskStatusAcked})
}

// PostAIRiskResolve 管理员标记已处置完成（从待处理列表移除）。
func PostAIRiskResolve(c *gin.Context) {
	userId, err := strconv.Atoi(c.Param("user_id"))
	if err != nil || userId <= 0 {
		common.ApiError(c, errors.New("无效的用户ID"))
		return
	}
	operatorId := c.GetInt("id")
	if err := model.MarkAIRiskResolved(userId, operatorId); err != nil {
		common.ApiError(c, err)
		return
	}
	recordAIRiskAction(c, userId, setting.AIRiskActionResolve, "", "")
	common.ApiSuccess(c, gin.H{"user_id": userId, "status": setting.AIRiskStatusResolved})
}

// PostAIRiskDisableToken 一键禁用该用户名下的风险密钥。
// 请求体可选 token_ids；不传则禁用窗口内带风险标记的全部启用中密钥。
func PostAIRiskDisableToken(c *gin.Context) {
	userId, err := strconv.Atoi(c.Param("user_id"))
	if err != nil || userId <= 0 {
		common.ApiError(c, errors.New("无效的用户ID"))
		return
	}
	var req struct {
		TokenIds []int  `json:"token_ids"`
		Reason   string `json:"reason"`
	}
	_ = common.DecodeJson(c.Request.Body, &req)

	targets := req.TokenIds
	if len(targets) == 0 {
		report, rerr := service.BuildTokenRiskReport(userId, setting.AIRiskNormalizeWindowDays(setting.AIRiskWindowDays))
		if rerr != nil {
			common.ApiError(c, rerr)
			return
		}
		for _, item := range report.Items {
			// RiskLevel 是风险等级（low/medium/high/critical），不是快照状态（open/acked/resolved）。
			// 无标记与低风险不进一键禁用集合，其余风险等级且仍启用的密钥才纳入。
			if item.RiskLevel == "" || item.RiskLevel == service.TokenRiskLevelLow {
				continue
			}
			if item.Status == common.TokenStatusEnabled {
				targets = append(targets, item.TokenId)
			}
		}
	}
	if len(targets) == 0 {
		common.ApiError(c, errors.New("未找到可禁用的风险密钥"))
		return
	}

	disabled := make([]int, 0, len(targets))
	for _, tokenId := range targets {
		tk, gerr := model.GetTokenById(tokenId)
		if gerr != nil || tk == nil || tk.UserId != userId {
			continue
		}
		if tk.Status == common.TokenStatusDisabled {
			continue
		}
		if uerr := model.DB.Model(tk).Update("status", common.TokenStatusDisabled).Error; uerr != nil {
			common.SysLog(common.LogText("ai risk: disable token %d failed: %s", tokenId, uerr.Error()))
			continue
		}
		disabled = append(disabled, tokenId)
	}
	if len(disabled) > 0 {
		_ = model.InvalidateUserTokensCache(userId)
	}
	if len(disabled) == 0 {
		common.ApiError(c, errors.New("没有实际禁用的密钥，请确认密钥归属与当前状态"))
		return
	}
	recordAIRiskAction(c, userId, setting.AIRiskActionDisableToken, req.Reason, fmt.Sprintf("token_ids=%v", disabled))
	common.ApiSuccess(c, gin.H{"user_id": userId, "disabled_token_ids": disabled, "count": len(disabled)})
}

// PostAIRiskUnlockLogin 解除该用户的登录失败锁定。
func PostAIRiskUnlockLogin(c *gin.Context) {
	userId, err := strconv.Atoi(c.Param("user_id"))
	if err != nil || userId <= 0 {
		common.ApiError(c, errors.New("无效的用户ID"))
		return
	}
	username, uerr := model.GetUsernameById(userId, false)
	if uerr != nil || username == "" {
		common.ApiError(c, errors.New("该用户不存在"))
		return
	}
	remaining := service.LoginLockRemainingSeconds(username)
	service.ResetLoginFailures(username)
	recordAIRiskAction(c, userId, setting.AIRiskActionUnlockLogin, "", fmt.Sprintf("was_locked_seconds=%d", remaining))
	common.ApiSuccess(c, gin.H{"user_id": userId, "username": username, "was_locked_seconds": remaining})
}

// recordAIRiskAction 写处置历史 + 审计，失败只记日志不阻断响应。
func recordAIRiskAction(c *gin.Context, userId int, action string, reason string, detail string) {
	operatorId := c.GetInt("id")
	operator := c.GetString("username")
	snap, _ := model.GetAIRiskSnapshotByUser(userId)
	level := ""
	score := 0
	username := operator
	if snap != nil {
		level = snap.Level
		score = snap.Score
		username = snap.Username
	}
	if u, uerr := model.GetUsernameById(userId, false); uerr == nil && u != "" {
		username = u
	}
	if err := model.RecordAIRiskAction(&model.AIRiskAction{
		UserId:     userId,
		Username:   username,
		Action:     action,
		Operator:   operator,
		OperatorId: operatorId,
		Level:      level,
		Score:      score,
		Reason:     reason,
		Detail:     detail,
		CreatedAt:  common.GetTimestamp(),
	}); err != nil {
		common.SysLog(common.LogText("ai risk: record action %s for user %d failed: %s", action, userId, err.Error()))
	}
	model.RecordAuditLog(c, model.AuditLog{
		UserId:    operatorId,
		Username:  operator,
		ActorRole: c.GetInt("role"),
		CreatedAt: common.GetTimestamp(),
		Category:  model.AuditCategorySecurity,
		Action:    "ai_risk." + action,
		Success:   true,
		Content:   fmt.Sprintf("target_user=%d target_username=%s reason=%s detail=%s", userId, username, reason, detail),
	})
}

// GetAIRiskActions 处置历史（可按用户过滤）。
func GetAIRiskActions(c *gin.Context) {
	userId, _ := strconv.Atoi(c.Query("user_id"))
	page, _ := strconv.Atoi(c.Query("p"))
	pageSize, _ := strconv.Atoi(c.Query("page_size"))
	if page < 1 {
		page = 1
	}
	if pageSize < 1 || pageSize > 100 {
		pageSize = 20
	}
	items, total, err := model.ListAIRiskActions(userId, page, pageSize)
	if err != nil {
		common.ApiError(c, err)
		return
	}
	c.JSON(200, gin.H{
		"success": true,
		"data": gin.H{
			"items":     items,
			"total":     total,
			"page":      page,
			"page_size": pageSize,
		},
	})
}

// ---------------------------------------------------------------------------
// 总开关与配置写入
//
// 之前 27 个 AIRisk* 配置项只能靠 PUT /api/option/ 单条改，页面上既没有
// 开关也没有表单，管理员实际上没法「打开这个功能」。这里补两个接口：
//   - PUT  /api/ai-risk/config  批量写配置（开关、节奏、信号阈值、模型参数）
//   - POST /api/ai-risk/llm-test 探一次模型，确认配置真的通
// 写入走 model.UpdateOption，与 /api/option/ 同一条链路，改完立刻生效。
// ---------------------------------------------------------------------------

// AIRiskConfigUpdate 只声明可被这个接口修改的键，避免变成任意配置的后门。
type AIRiskConfigUpdate struct {
	Enabled *bool `json:"enabled"`
	// 巡检节奏
	ScanIntervalMinutes *int `json:"scan_interval_minutes"`
	WindowDays          *int `json:"window_days"`
	MaxUsersPerRun      *int `json:"max_users_per_run"`
	// 信号开关
	SignalTokenEnabled  *bool `json:"signal_token_enabled"`
	SignalVGuardEnabled *bool `json:"signal_vguard_enabled"`
	SignalLoginEnabled  *bool `json:"signal_login_enabled"`
	SignalQuotaEnabled  *bool `json:"signal_quota_enabled"`
	// 阈值
	TokenMultiIPThreshold  *int     `json:"token_multi_ip_threshold"`
	TokenHighIPThreshold   *int     `json:"token_high_ip_threshold"`
	QuotaMultiplier        *float64 `json:"quota_multiplier"`
	LoginFailureThreshold  *int     `json:"login_failure_threshold"`
	LevelMediumThreshold   *int     `json:"level_medium_threshold"`
	LevelHighThreshold     *int     `json:"level_high_threshold"`
	LevelCriticalThreshold *int     `json:"level_critical_threshold"`
	// 通知
	NotifyAdmins    *bool `json:"notify_admins"`
	NotifyUser      *bool `json:"notify_user"`
	NotifyMaxPerRun *int  `json:"notify_max_per_run"`
	// 白名单与保留
	UserWhitelist         *string `json:"user_whitelist"`
	SnapshotRetentionDays *int    `json:"snapshot_retention_days"`
	// 模型研判
	LLMRecheck          *bool   `json:"llm_recheck"`
	LLMRecheckMinScore  *int    `json:"llm_recheck_min_score"`
	LLMRecheckMaxPerRun *int    `json:"llm_recheck_max_per_run"`
	// 别名：GET /ai-risk/status 回显用的是 llm_min_score / llm_max_per_run。
	// 前端把整份回显原样回传时会落到这两个字段上，语义完全相同；两边都给值时
	// 以 llm_recheck_* 为准，避免回传把用户刚改的值覆盖掉。
	LLMMinScore  *int `json:"llm_min_score"`
	LLMMaxPerRun *int `json:"llm_max_per_run"`
	LLMBaseURL          *string `json:"llm_base_url"`
	LLMKey              *string `json:"llm_key"`
	LLMModel            *string `json:"llm_model"`
	LLMTimeoutSec       *int    `json:"llm_timeout_sec"`
	LLMMaxConcurrent    *int    `json:"llm_max_concurrent"`
}

// PutAIRiskConfig 批量更新 AI 风控配置，逐条走 model.UpdateOption（带校验与
// 内存回写），有一条不合法就整体返回错误并列出失败项，避免半套配置生效。
func PutAIRiskConfig(c *gin.Context) {
	var req AIRiskConfigUpdate
	if err := common.DecodeJson(c.Request.Body, &req); err != nil {
		common.ApiError(c, errors.New("参数格式错误"))
		return
	}

	changes := make(map[string]string, 24)
	putBool := func(key string, v *bool) {
		if v != nil {
			changes[key] = strconv.FormatBool(*v)
		}
	}
	putInt := func(key string, v *int) {
		if v != nil {
			changes[key] = strconv.Itoa(*v)
		}
	}
	putStr := func(key string, v *string) {
		if v != nil {
			changes[key] = *v
		}
	}

	putBool("AIRiskEnabled", req.Enabled)
	putInt("AIRiskScanIntervalMinutes", req.ScanIntervalMinutes)
	putInt("AIRiskWindowDays", req.WindowDays)
	putInt("AIRiskMaxUsersPerRun", req.MaxUsersPerRun)
	putBool("AIRiskSignalTokenEnabled", req.SignalTokenEnabled)
	putBool("AIRiskSignalVGuardEnabled", req.SignalVGuardEnabled)
	putBool("AIRiskSignalLoginEnabled", req.SignalLoginEnabled)
	putBool("AIRiskSignalQuotaEnabled", req.SignalQuotaEnabled)
	putInt("AIRiskTokenMultiIPThreshold", req.TokenMultiIPThreshold)
	putInt("AIRiskTokenHighIPThreshold", req.TokenHighIPThreshold)
	if req.QuotaMultiplier != nil {
		changes["AIRiskQuotaMultiplier"] = strconv.FormatFloat(*req.QuotaMultiplier, 'f', -1, 64)
	}
	putInt("AIRiskLoginFailureThreshold", req.LoginFailureThreshold)
	putInt("AIRiskLevelMediumThreshold", req.LevelMediumThreshold)
	putInt("AIRiskLevelHighThreshold", req.LevelHighThreshold)
	putInt("AIRiskLevelCriticalThreshold", req.LevelCriticalThreshold)
	putBool("AIRiskNotifyAdmins", req.NotifyAdmins)
	putBool("AIRiskNotifyUser", req.NotifyUser)
	putInt("AIRiskNotifyMaxPerRun", req.NotifyMaxPerRun)
	putStr("AIRiskUserWhitelist", req.UserWhitelist)
	putInt("AIRiskSnapshotRetentionDays", req.SnapshotRetentionDays)
	putBool("AIRiskLLMRecheck", req.LLMRecheck)
	// llm_recheck_min_score 与别名 llm_min_score 等价，正式键优先。
	switch {
	case req.LLMRecheckMinScore != nil:
		putInt("AIRiskLLMRecheckMinScore", req.LLMRecheckMinScore)
	case req.LLMMinScore != nil:
		putInt("AIRiskLLMRecheckMinScore", req.LLMMinScore)
	}
	switch {
	case req.LLMRecheckMaxPerRun != nil:
		putInt("AIRiskLLMRecheckMaxPerRun", req.LLMRecheckMaxPerRun)
	case req.LLMMaxPerRun != nil:
		putInt("AIRiskLLMRecheckMaxPerRun", req.LLMMaxPerRun)
	}
	putStr("AIRiskLLMBaseURL", req.LLMBaseURL)
	putStr("AIRiskLLMKey", req.LLMKey)
	putStr("AIRiskLLMModel", req.LLMModel)
	putInt("AIRiskLLMTimeoutSec", req.LLMTimeoutSec)
	putInt("AIRiskLLMMaxConcurrent", req.LLMMaxConcurrent)

	if len(changes) == 0 {
		common.ApiError(c, errors.New("没有需要更新的配置项"))
		return
	}

	// 打开总开关前先确认没有把「启用」和「全信号关闭」同时设上，
	// 那种配置扫一轮也不会产生任何记录，属于无效开启。
	if v, ok := changes["AIRiskEnabled"]; ok && v == "true" {
		anySignal := false
		for _, key := range []string{"AIRiskSignalTokenEnabled", "AIRiskSignalVGuardEnabled",
			"AIRiskSignalLoginEnabled", "AIRiskSignalQuotaEnabled"} {
			// 本次请求显式改过的，以此为准；没改过的，看库里现值。
			if val, exists := changes[key]; exists {
				if val == "true" {
					anySignal = true
					break
				}
				continue
			}
			if currentOptionBool(key) {
				anySignal = true
				break
			}
		}
		if !anySignal {
			common.ApiError(c, errors.New("至少要保留一个检测信号，否则扫描不会产生任何风险记录"))
			return
		}
	}

	failed := make([]string, 0, 4)
	for key, value := range changes {
		if err := model.UpdateOption(key, value); err != nil {
			failed = append(failed, key+": "+err.Error())
		}
	}
	if len(failed) > 0 {
		common.ApiError(c, errors.New("部分配置未生效："+strings.Join(failed, "; ")))
		return
	}

	recordAIRiskConfigChange(c, changes)
	common.ApiSuccess(c, gin.H{
		"applied": len(changes),
		"keys":    sortedKeys(changes),
		"enabled": setting.AIRiskEnabled,
	})
}

// currentOptionBool 读当前配置项的布尔值（缺失按 false）。
func currentOptionBool(key string) bool {
	common.OptionMapRWMutex.RLock()
	raw, ok := common.OptionMap[key]
	common.OptionMapRWMutex.RUnlock()
	if !ok {
		return false
	}
	v, _ := strconv.ParseBool(raw)
	return v
}

func sortedKeys(m map[string]string) []string {
	out := make([]string, 0, len(m))
	for k := range m {
		out = append(out, k)
	}
	sort.Strings(out)
	return out
}

// recordAIRiskConfigChange 配置变更也留审计，尤其「开关打开/关闭」要能查。
func recordAIRiskConfigChange(c *gin.Context, changes map[string]string) {
	parts := make([]string, 0, len(changes))
	for _, key := range sortedKeys(changes) {
		value := changes[key]
		// 密钥类只记「已设置」，不落明文。
		if strings.Contains(strings.ToLower(key), "key") && value != "" {
			value = "***"
		}
		parts = append(parts, key+"="+value)
	}
	model.RecordAuditLog(c, model.AuditLog{
		UserId:    c.GetInt("id"),
		Username:  c.GetString("username"),
		ActorRole: c.GetInt("role"),
		CreatedAt: common.GetTimestamp(),
		Category:  model.AuditCategorySecurity,
		Action:    "ai_risk.config_update",
		Success:   true,
		Content:   strings.Join(parts, " "),
	})
}

// PostAIRiskLLMTest 让管理员在打开模型研判前先试一下配置通不通。
// 用固定样例证据走完整链路（选模型/超时/解析），返回模型原话。
func PostAIRiskLLMTest(c *gin.Context) {
	if strings.TrimSpace(setting.AIRiskLLMResolvedBaseURL()) == "" {
		common.ApiError(c, errors.New("还没有配置模型地址：可直接填 VGuard 使用的那套地址，或先去内容审核里配好"))
		return
	}
	ctx, cancel := context.WithTimeout(c.Request.Context(), time.Duration(setting.AIRiskLLMTimeoutSec)*time.Second)
	defer cancel()

	verdict, err := service.AIRiskLLMSelfTest(ctx)
	if err != nil {
		common.ApiError(c, fmt.Errorf("模型研判测试失败：%w", err))
		return
	}
	common.ApiSuccess(c, gin.H{
		"verdict": verdict,
		"models":  service.AIRiskLLMModelList(),
		"health":  service.AIRiskLLMHealthSnapshot(),
	})
}
