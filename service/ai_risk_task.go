package service

import (
	"context"
	"fmt"
	"strconv"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/i18n"
	"github.com/QuantumNous/new-api/logger"
	"github.com/QuantumNous/new-api/model"
	"github.com/QuantumNous/new-api/relaykit/dto"
	"github.com/QuantumNous/new-api/setting"

	"github.com/bytedance/gopkg/util/gopool"
)

// ---------------------------------------------------------------------------
// AI 管理员 · 风险巡检定时任务
//
// 职责边界：只做「巡检 + 提示 + 留痕」，不做自动封禁。
// 处置动作一律由管理员在后台一键触发（见 controller/ai_risk.go），
// 避免误判直接把正常用户挡在门外。
// ---------------------------------------------------------------------------

var (
	aiRiskTaskOnce    sync.Once
	aiRiskTaskRunning atomic.Bool
	// aiRiskNotified 提示去重表：key 为 "yyyy-mm-dd|userId|level"。
	// 同一天同一等级只提示一次；等级升高（medium -> high）会重新提示。
	aiRiskNotified = sync.Map{}
)

// StartAIRiskTask 启动 AI 管理员风险巡检任务。
// 仅主节点执行，按配置间隔巡检；未启用时任务空转，不做任何查询。
func StartAIRiskTask() {
	aiRiskTaskOnce.Do(func() {
		if !common.IsMasterNode {
			return
		}
		gopool.Go(func() {
			ctx := context.Background()
			logger.LogInfo(ctx, common.LogText("ai risk task started: interval=%dmin enabled=%v",
				setting.AIRiskScanIntervalMinutes, setting.AIRiskEnabled))
			// 启动后先等一个间隔，避免和进程启动期的其他初始化抢数据库。
			ticker := time.NewTicker(time.Duration(setting.AIRiskNormalizeInterval(setting.AIRiskScanIntervalMinutes)) * time.Minute)
			defer ticker.Stop()
			for range ticker.C {
				runAIRiskOnce()
			}
		})
	})
}

// AIRiskRunNow 供后台「立即巡检」按钮调用，忽略启用开关与间隔限制。
// 返回本轮汇总，调用方直接用于接口响应。
func AIRiskRunNow(operatorId int, operator string) (*AIRiskScanResult, error) {
	if !aiRiskTaskRunning.CompareAndSwap(false, true) {
		return nil, fmt.Errorf("AI 风险巡检正在执行中，请稍后再试")
	}
	defer aiRiskTaskRunning.Store(false)

	result, err := RunAIRiskScan(0)
	if err != nil {
		return nil, err
	}
	deliverAIRiskNotices(result)

	model.RecordAuditLog(nil, model.AuditLog{
		UserId:    operatorId,
		Username:  operator,
		ActorRole: common.RoleRootUser,
		CreatedAt: common.GetTimestamp(),
		Category:  model.AuditCategorySecurity,
		Action:    "ai_risk.scan_manual",
		Success:   true,
		Content: fmt.Sprintf("candidates=%d risky=%d persisted=%d duration=%dms",
			result.Candidates, result.Risky, result.Persisted, result.DurationMs),
	})
	return result, nil
}

// runAIRiskOnce 是定时器入口：开关、防重入、异常兜底都在这里。
func runAIRiskOnce() {
	if !setting.AIRiskEnabled {
		return
	}
	if !aiRiskTaskRunning.CompareAndSwap(false, true) {
		return
	}
	defer aiRiskTaskRunning.Store(false)

	ctx := context.Background()
	result, err := RunAIRiskScan(0)
	if err != nil {
		logger.LogWarn(ctx, common.LogText("ai risk scan failed: %v", err))
		return
	}

	// 去重表按天清理，长期运行不留无界内存。
	dateKey := time.Now().In(aiRiskLocation()).Format("2006-01-02")
	aiRiskNotified.Range(func(key, _ any) bool {
		if k, ok := key.(string); ok && !strings.HasPrefix(k, dateKey+"|") {
			aiRiskNotified.Delete(key)
		}
		return true
	})

	deliverAIRiskNotices(result)

	// 历史快照按保留天数清理，只删已解决的旧账，高风险记录不在此列。
	if days := setting.AIRiskSnapshotRetentionDays; days > 0 {
		cutoff := time.Now().AddDate(0, 0, -days).Unix()
		if perr := model.PruneAIRiskSnapshots(cutoff); perr != nil {
			logger.LogWarn(ctx, common.LogText("ai risk prune failed: %v", perr))
		}
	}

	if result.Risky > 0 {
		logger.LogInfo(ctx, common.LogText("ai risk scan done: candidates=%d risky=%d persisted=%d in %dms",
			result.Candidates, result.Risky, result.Persisted, result.DurationMs))
	}
}

// aiRiskLocation 与用量任务保持同一套北京时区口径。
func aiRiskLocation() *time.Location {
	loc, err := time.LoadLocation(beijingLocation)
	if err != nil {
		loc = time.FixedZone("CST", 8*3600)
	}
	return loc
}

// deliverAIRiskNotices 把本轮落库的风险快照转成三类提示：
//  1. 风险用户站内通知（可关）
//  2. 管理端汇总告警（可关）
//  3. critical 级别额外走 notifyAdminAlert（受全局限频保护）
func deliverAIRiskNotices(result *AIRiskScanResult) {
	if result == nil || result.Risky == 0 {
		return
	}

	ctx := context.Background()
	dateKey := time.Now().In(aiRiskLocation()).Format("2006-01-02")
	maxNotify := setting.AIRiskNotifyMaxPerRun
	if maxNotify <= 0 {
		maxNotify = 50
	}

	snapshots, _, err := model.ListAIRiskSnapshots(model.AIRiskFilter{
		Status:   setting.AIRiskStatusOpen,
		MinScore: setting.AIRiskLevelMediumThreshold,
	}, 1, maxNotify)
	if err != nil {
		logger.LogWarn(ctx, common.LogText("ai risk: list open snapshots failed: %v", err))
		return
	}

	notifiedUser := 0
	notifiedAdmin := 0
	escalated := make([]*model.AIRiskSnapshot, 0, 4)

	for _, snap := range snapshots {
		if snap == nil {
			continue
		}
		dedupeKey := dateKey + "|" + strconv.Itoa(snap.UserId) + "|" + snap.Level
		if _, sent := aiRiskNotified.Load(dedupeKey); sent {
			continue
		}

		if setting.AIRiskNotifyUser {
			if err := notifyAIRiskUser(snap); err != nil {
				logger.LogWarn(ctx, common.LogText("ai risk: notify user %d failed: %v", snap.UserId, err))
			} else {
				notifiedUser++
			}
		}

		aiRiskNotified.Store(dedupeKey, struct{}{})
		notifiedAdmin++

		if snap.Level == setting.AIRiskLevelCritical {
			escalated = append(escalated, snap)
		}
	}

	if notifiedAdmin > 0 && setting.AIRiskNotifyAdmins {
		pushAIRiskAdminDigest(snapshots)
	}

	result.NotifyUser = notifiedUser
	result.NotifyAdmin = notifiedAdmin

	// critical 走独立告警通道，kind 按用户分桶，避免同一用户反复占用限频额度。
	for _, snap := range escalated {
		notifyAdminAlert(ctx, "ai_risk:user:"+strconv.Itoa(snap.UserId),
			fmt.Sprintf("[AI 风控·严重] %s（%d 分）", snap.Username, snap.Score),
			buildAIRiskAdminBody(snap)+"\n处置建议："+snap.Suggestion)
	}
}

// notifyAIRiskUser 给风险用户本人发站内通知。
// 措辞只说「检测到异常，请自查」，不暴露具体判定规则，避免被反向试探。
func notifyAIRiskUser(snap *model.AIRiskSnapshot) error {
	user, err := model.GetUserById(snap.UserId, true)
	if err != nil {
		return err
	}
	userSetting := user.GetSetting()
	title := i18n.TranslateCN(userSetting.Language, i18n.MsgNotifyAIRiskTitle)
	content := i18n.TranslateCN(userSetting.Language, i18n.MsgNotifyAIRiskContent, map[string]any{
		"Level":   aiRiskLevelLabel(snap.Level),
		"Summary": snap.Summary,
	})
	return NotifyUser(snap.UserId, user.Email, userSetting,
		dto.NewNotify(dto.NotifyTypeAIRisk, title, content, nil))
}

// pushAIRiskAdminDigest 给管理员发一条汇总，而不是每个用户一条，
// 否则一次巡检能把收件箱刷满。
func pushAIRiskAdminDigest(snapshots []*model.AIRiskSnapshot) {
	lines := make([]string, 0, len(snapshots))
	for i, snap := range snapshots {
		if i >= 5 {
			break
		}
		lines = append(lines, fmt.Sprintf("%s（%d 分 · %s）", snap.Username, snap.Score, snap.Level))
	}
	extra := ""
	if len(snapshots) > 5 {
		extra = fmt.Sprintf(" 等 %d 人", len(snapshots))
	}
	body := strings.Join(lines, "、") + extra

	NotifyChannelWatchers(dto.NotifyTypeAIRisk, func(lang string) (string, string) {
		title := i18n.TranslateCN(lang, i18n.MsgNotifyAIRiskAdminTitle)
		content := i18n.TranslateCN(lang, i18n.MsgNotifyAIRiskAdminContent, map[string]any{
			"Count": len(snapshots),
			"List":  body,
		})
		return title, content
	})
}

func buildAIRiskAdminBody(snap *model.AIRiskSnapshot) string {
	signals := snap.ParseSignals()
	parts := make([]string, 0, len(signals))
	for _, s := range signals {
		parts = append(parts, fmt.Sprintf("%s(+%d)：%s", s.Title, s.Score, s.Detail))
	}
	return fmt.Sprintf("用户 %s（ID %d）风险分 %d，等级 %s。\n命中信号：%s",
		snap.Username, snap.UserId, snap.Score, snap.Level, strings.Join(parts, "；"))
}

func aiRiskLevelLabel(level string) string {
	switch level {
	case setting.AIRiskLevelCritical:
		return "严重"
	case setting.AIRiskLevelHigh:
		return "高"
	case setting.AIRiskLevelMedium:
		return "中"
	default:
		return "低"
	}
}
