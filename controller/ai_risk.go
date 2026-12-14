package controller

import (
	"errors"
	"fmt"
	"strconv"
	"strings"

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
