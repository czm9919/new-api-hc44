package model

// =============================================================================
// AI 管理员 · 风控快照与处置记录
//
// 每次巡检把「一个用户当前的风险评估」写成一条 AIRiskSnapshot（按 user_id
// 幂等 upsert，只保留最新一条），处置动作另存 AIRiskAction 做留痕。
// 评分与信号的具体计算在 service/ai_risk.go，本文件只管存取。
// =============================================================================

import (
	"errors"
	"sort"
	"strings"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/setting"
	"gorm.io/gorm"
)

// AIRiskSignal 单条风险信号（序列化后存入 Signals 字段）。
type AIRiskSignal struct {
	Type   string         `json:"type"`
	Score  int            `json:"score"`
	Title  string         `json:"title"`
	Detail string         `json:"detail"`
	Data   map[string]any `json:"data,omitempty"`
}

// AIRiskSnapshot 用户风险快照（每个用户仅一条最新记录）。
type AIRiskSnapshot struct {
	Id          int    `json:"id" gorm:"primaryKey"`
	UserId      int    `json:"user_id" gorm:"uniqueIndex:idx_ai_risk_user,priority:1"`
	Username    string `json:"username" gorm:"index"`
	Score       int    `json:"score" gorm:"index:idx_ai_risk_score,priority:1"`
	Level       string `json:"level" gorm:"type:varchar(16);index:idx_ai_risk_level,priority:1"`
	Status      string `json:"status" gorm:"type:varchar(16);index"`
	Signals     string `json:"signals" gorm:"type:text"`
	Suggestion  string `json:"suggestion" gorm:"type:text"`
	Summary     string `json:"summary" gorm:"type:varchar(255)"`
	AckedBy     int    `json:"acked_by"`
	AckedAt     int64  `json:"acked_at"`
	ResolvedBy  int    `json:"resolved_by"`
	ResolvedAt  int64  `json:"resolved_at"`
	WindowDays  int    `json:"window_days"`
	GeneratedAt int64  `json:"generated_at" gorm:"index"`
	UpdatedAt   int64  `json:"updated_at"`
}

// AIRiskAction 处置动作留痕。
type AIRiskAction struct {
	Id         int    `json:"id" gorm:"primaryKey"`
	UserId     int    `json:"user_id" gorm:"index:idx_ai_risk_action_user,priority:1"`
	Username   string `json:"username"`
	Action     string `json:"action" gorm:"type:varchar(32);index"`
	OperatorId int    `json:"operator_id"`
	Operator   string `json:"operator"`
	Score      int    `json:"score"`
	Level      string `json:"level" gorm:"type:varchar(16)"`
	Reason     string `json:"reason" gorm:"type:varchar(255)"`
	Detail     string `json:"detail" gorm:"type:text"`
	CreatedAt  int64  `json:"created_at" gorm:"index"`
}

// AIRiskSnapshotView 列表/详情返回体（信号已解析成结构）。
type AIRiskSnapshotView struct {
	AIRiskSnapshot
	SignalsParsed []AIRiskSignal `json:"signals_parsed"`
	ActionCount   int64          `json:"action_count"`
}

// AIRiskFilter 列表筛选。
type AIRiskFilter struct {
	Keyword  string
	Level    string
	Status   string
	MinScore int
	UserId   int
}

// AIRiskOverview 概览统计。
type AIRiskOverview struct {
	Total        int64            `json:"total"`
	Open         int64            `json:"open"`
	Acked        int64            `json:"acked"`
	Resolved     int64            `json:"resolved"`
	LevelCounts  map[string]int64 `json:"level_counts"`
	SignalCounts map[string]int64 `json:"signal_counts"`
	HighRisk     int64            `json:"high_risk"`
	GeneratedAt  int64            `json:"generated_at"`
}

// ParseSignals 把 Signals 字段解析成结构；解析失败返回空切片而不是报错，
// 保证一条坏数据不会让整页列表 500。
func (s *AIRiskSnapshot) ParseSignals() []AIRiskSignal {
	if s == nil || strings.TrimSpace(s.Signals) == "" {
		return []AIRiskSignal{}
	}
	out := make([]AIRiskSignal, 0, 4)
	if err := common.UnmarshalJsonStr(s.Signals, &out); err != nil {
		return []AIRiskSignal{}
	}
	return out
}

// ToView 转成返回体。
func (s *AIRiskSnapshot) ToView() *AIRiskSnapshotView {
	if s == nil {
		return nil
	}
	return &AIRiskSnapshotView{
		AIRiskSnapshot: *s,
		SignalsParsed:  s.ParseSignals(),
	}
}

// UpsertAIRiskSnapshot 按 user_id 幂等写入最新快照。
// 已确认/已处理的记录在本轮分数未下降时维持原状态；分数下降则重新打开。
func UpsertAIRiskSnapshot(snap *AIRiskSnapshot) error {
	if snap == nil || snap.UserId <= 0 {
		return errors.New("invalid ai risk snapshot")
	}
	now := common.GetTimestamp()
	if snap.GeneratedAt == 0 {
		snap.GeneratedAt = now
	}
	snap.UpdatedAt = now
	if snap.Status == "" {
		snap.Status = setting.AIRiskStatusOpen
	}

	var existing AIRiskSnapshot
	err := DB.Where("user_id = ?", snap.UserId).First(&existing).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return DB.Create(snap).Error
	}
	if err != nil {
		return err
	}

	status := snap.Status
	if existing.Status == setting.AIRiskStatusResolved || existing.Status == setting.AIRiskStatusAcked {
		if snap.Score >= existing.Score {
			status = existing.Status
		} else {
			status = setting.AIRiskStatusOpen
		}
	}

	updates := map[string]any{
		"username":     snap.Username,
		"score":        snap.Score,
		"level":        snap.Level,
		"status":       status,
		"signals":      snap.Signals,
		"suggestion":   snap.Suggestion,
		"summary":      snap.Summary,
		"window_days":  snap.WindowDays,
		"generated_at": snap.GeneratedAt,
		"updated_at":   snap.UpdatedAt,
	}
	if status == setting.AIRiskStatusOpen {
		updates["acked_by"] = 0
		updates["acked_at"] = 0
		updates["resolved_by"] = 0
		updates["resolved_at"] = 0
	}
	return DB.Model(&AIRiskSnapshot{}).Where("user_id = ?", snap.UserId).Updates(updates).Error
}

// GetAIRiskSnapshotByUser 取指定用户最新快照。
func GetAIRiskSnapshotByUser(userId int) (*AIRiskSnapshot, error) {
	var snap AIRiskSnapshot
	err := DB.Where("user_id = ?", userId).First(&snap).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &snap, nil
}

// ListAIRiskSnapshots 分页列表，按分数倒序（同分按生成时间倒序）。
func ListAIRiskSnapshots(filter AIRiskFilter, page, pageSize int) ([]*AIRiskSnapshot, int64, error) {
	if page < 1 {
		page = 1
	}
	if pageSize < 1 || pageSize > 200 {
		pageSize = 20
	}

	query := DB.Model(&AIRiskSnapshot{})
	if filter.UserId > 0 {
		query = query.Where("user_id = ?", filter.UserId)
	}
	if kw := strings.TrimSpace(filter.Keyword); kw != "" {
		like := "%" + kw + "%"
		query = query.Where("username LIKE ? OR summary LIKE ?", like, like)
	}
	if filter.Level != "" && filter.Level != "all" {
		query = query.Where("level = ?", filter.Level)
	}
	if filter.Status != "" && filter.Status != "all" {
		query = query.Where("status = ?", filter.Status)
	}
	if filter.MinScore > 0 {
		query = query.Where("score >= ?", filter.MinScore)
	}

	var total int64
	if err := query.Count(&total).Error; err != nil {
		return nil, 0, err
	}

	items := make([]*AIRiskSnapshot, 0, pageSize)
	err := query.Order("score DESC, generated_at DESC, id DESC").
		Offset((page - 1) * pageSize).
		Limit(pageSize).
		Find(&items).Error
	if err != nil {
		return nil, 0, err
	}
	return items, total, nil
}

// ListAIRiskCandidates 取参与巡检的用户集合：窗口内有消费的用户 + 已有快照的用户，
// 这样「曾经高风险的沉默用户」不会因当期无消费而消失。
func ListAIRiskCandidates(windowStart int64, limit int) ([]int, error) {
	if limit <= 0 || limit > 5000 {
		limit = 1000
	}
	ids := make([]int, 0, limit)
	seen := make(map[int]struct{}, limit)

	usage, err := SumQuotaByUserInWindow(windowStart, common.GetTimestamp())
	if err != nil {
		return nil, err
	}
	for uid := range usage {
		if uid <= 0 {
			continue
		}
		if _, ok := seen[uid]; ok {
			continue
		}
		seen[uid] = struct{}{}
		ids = append(ids, uid)
	}

	var existing []int
	if err := DB.Model(&AIRiskSnapshot{}).Order("updated_at DESC").Limit(limit).Pluck("user_id", &existing).Error; err == nil {
		for _, uid := range existing {
			if uid <= 0 {
				continue
			}
			if _, ok := seen[uid]; ok {
				continue
			}
			seen[uid] = struct{}{}
			ids = append(ids, uid)
		}
	}

	sort.Ints(ids)
	if len(ids) > limit {
		ids = ids[:limit]
	}
	return ids, nil
}

// RecordAIRiskAction 写一条处置留痕。
func RecordAIRiskAction(action *AIRiskAction) error {
	if action == nil || action.UserId <= 0 || action.Action == "" {
		return errors.New("invalid ai risk action")
	}
	if action.CreatedAt == 0 {
		action.CreatedAt = common.GetTimestamp()
	}
	return DB.Create(action).Error
}

// ListAIRiskActions 处置历史（可按用户过滤）。
func ListAIRiskActions(userId int, page, pageSize int) ([]*AIRiskAction, int64, error) {
	if page < 1 {
		page = 1
	}
	if pageSize < 1 || pageSize > 200 {
		pageSize = 20
	}
	query := DB.Model(&AIRiskAction{})
	if userId > 0 {
		query = query.Where("user_id = ?", userId)
	}
	var total int64
	if err := query.Count(&total).Error; err != nil {
		return nil, 0, err
	}
	items := make([]*AIRiskAction, 0, pageSize)
	err := query.Order("created_at DESC, id DESC").
		Offset((page - 1) * pageSize).
		Limit(pageSize).
		Find(&items).Error
	if err != nil {
		return nil, 0, err
	}
	return items, total, nil
}

// MarkAIRiskAcked 标记已确认（管理员已知悉，风险未消除）。
func MarkAIRiskAcked(userId int, operatorId int) error {
	now := common.GetTimestamp()
	return DB.Model(&AIRiskSnapshot{}).Where("user_id = ?", userId).
		Updates(map[string]any{
			"status":     setting.AIRiskStatusAcked,
			"acked_by":   operatorId,
			"acked_at":   now,
			"updated_at": now,
		}).Error
}

// MarkAIRiskResolved 标记已处理（风险已消除/已处置完毕）。
func MarkAIRiskResolved(userId int, operatorId int) error {
	now := common.GetTimestamp()
	return DB.Model(&AIRiskSnapshot{}).Where("user_id = ?", userId).
		Updates(map[string]any{
			"status":      setting.AIRiskStatusResolved,
			"resolved_by": operatorId,
			"resolved_at": now,
			"updated_at":  now,
		}).Error
}

// PruneAIRiskSnapshots 清理长期未刷新的低风险快照，控制表体积。
func PruneAIRiskSnapshots(before int64) error {
	return DB.Where("generated_at < ? AND level = ?", before, setting.AIRiskLevelLow).
		Delete(&AIRiskSnapshot{}).Error
}

// BuildAIRiskOverview 概览统计（快照表规模有限，一次查询后内存聚合）。
func BuildAIRiskOverview() (*AIRiskOverview, error) {
	overview := &AIRiskOverview{
		LevelCounts:  map[string]int64{},
		SignalCounts: map[string]int64{},
		GeneratedAt:  common.GetTimestamp(),
	}
	items := make([]*AIRiskSnapshot, 0, 512)
	if err := DB.Model(&AIRiskSnapshot{}).Find(&items).Error; err != nil {
		return nil, err
	}
	overview.Total = int64(len(items))
	for _, item := range items {
		switch item.Status {
		case setting.AIRiskStatusAcked:
			overview.Acked++
		case setting.AIRiskStatusResolved:
			overview.Resolved++
		default:
			overview.Open++
		}
		overview.LevelCounts[item.Level]++
		if item.Level == setting.AIRiskLevelHigh || item.Level == setting.AIRiskLevelCritical {
			overview.HighRisk++
		}
		for _, sig := range item.ParseSignals() {
			overview.SignalCounts[sig.Type]++
		}
	}
	return overview, nil
}
