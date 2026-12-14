package model

// =============================================================================
// AI 管理员 · 风控信号聚合查询
//
// 这些查询把「窗口内某类风险信号」按 user_id 聚合成一行，供 service/ai_risk.go
// 打分使用。拆成独立文件是为了让聚合 SQL 与快照存取职责分开。
//
// 数据来源说明：token 的多 IP 使用不来自独立统计表，而是直接聚合 logs 里的
// 消费流水（type = LogTypeConsume），与 model.GetTokenIPUsageSince 同一口径。
// =============================================================================

// AIRiskVGuardStat 窗口内单个用户的违规事件统计。
type AIRiskVGuardStat struct {
	UserId  int   `gorm:"column:user_id"`
	Total   int64 `gorm:"column:total"`
	Strong  int64 `gorm:"column:strong"`
	Blocked int64 `gorm:"column:blocked"`
	LLM     int64 `gorm:"column:llm"`
	Latest  int64 `gorm:"column:latest"`
}

// CountVGuardEventsByUserSince 按 user_id 聚合 [since, now] 内的 VGuard 事件。
// strong 合并 strong / upstream_strong；blocked 单列；llm 合并 llm / llm_error。
// DB 未初始化时返回空 map 而不是错误，让巡检在无日志库的部署里也能跑完。
func CountVGuardEventsByUserSince(since int64) (map[int]*AIRiskVGuardStat, error) {
	out := make(map[int]*AIRiskVGuardStat, 64)
	if DB == nil {
		return out, nil
	}
	rows := make([]*AIRiskVGuardStat, 0, 64)
	err := DB.Model(&VGuardEvent{}).
		Select("user_id, COUNT(*) AS total, "+
			"SUM(CASE WHEN kind IN ('strong','upstream_strong') THEN 1 ELSE 0 END) AS strong, "+
			"SUM(CASE WHEN kind = 'blocked' THEN 1 ELSE 0 END) AS blocked, "+
			"SUM(CASE WHEN kind IN ('llm','llm_error') THEN 1 ELSE 0 END) AS llm, "+
			"MAX(created_at) AS latest").
		Where("created_at >= ?", since).
		Group("user_id").
		Scan(&rows).Error
	if err != nil {
		return nil, err
	}
	for _, row := range rows {
		if row == nil || row.UserId <= 0 {
			continue
		}
		out[row.UserId] = row
	}
	return out, nil
}

// AIRiskIPStat 窗口内单个用户消费请求涉及过的独立 IP 数与请求总量。
type AIRiskIPStat struct {
	UserId      int   `gorm:"column:user_id"`
	DistinctIPs int64 `gorm:"column:distinct_ips"`
	Requests    int64 `gorm:"column:requests"`
}

// CountTokenIPsByUserSince 按 user_id 聚合 [since, now] 内消费请求的独立 IP 数与请求量。
//
// 口径与 model.GetTokenIPUsageSince 一致：只统计 type = LogTypeConsume 且带 token_id
// 的流水。logs 表本身就带 user_id，因此按 user_id 直接分组，不去 join tokens 表——
// 少一次 join、少一个对表名的假设。空 ip 不计入，避免初始化阶段的脏行抬高信号。
func CountTokenIPsByUserSince(since int64) (map[int]*AIRiskIPStat, error) {
	out := make(map[int]*AIRiskIPStat, 64)
	if LOG_DB == nil {
		return out, nil
	}
	rows := make([]*AIRiskIPStat, 0, 64)
	err := LOG_DB.Table("logs").
		Select("user_id, COUNT(DISTINCT ip) AS distinct_ips, COUNT(*) AS requests").
		Where("type = ? AND created_at >= ? AND token_id > ? AND ip <> ?", LogTypeConsume, since, 0, "").
		Group("user_id").
		Scan(&rows).Error
	if err != nil {
		return nil, err
	}
	for _, row := range rows {
		if row == nil || row.UserId <= 0 {
			continue
		}
		out[row.UserId] = row
	}
	return out, nil
}
