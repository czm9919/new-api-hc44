package model

// =============================================================================
// AI 管理员 · 风控信号聚合查询
//
// 这些查询把「窗口内某类风险信号」按 user_id 聚合成一行，供 service/ai_risk.go
// 打分使用。拆成独立文件是为了让聚合 SQL 与快照存取职责分开。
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

// AIRiskIPStat 窗口内单个用户使用过的独立 IP 数。
type AIRiskIPStat struct {
	UserId      int   `gorm:"column:user_id"`
	DistinctIPs int64 `gorm:"column:distinct_ips"`
	Requests    int64 `gorm:"column:requests"`
}

// CountTokenIPsByUserSince 按 user_id 聚合 token 使用过的独立 IP 数与请求量。
// 依赖 token_ip_usages 表（TokenIPUsage），日志库不可用时返回空 map。
func CountTokenIPsByUserSince(since int64) (map[int]*AIRiskIPStat, error) {
	out := make(map[int]*AIRiskIPStat, 64)
	if LOG_DB == nil {
		return out, nil
	}
	rows := make([]*AIRiskIPStat, 0, 64)
	err := LOG_DB.Model(&TokenIPUsage{}).
		Select("t.user_id AS user_id, COUNT(DISTINCT u.ip) AS distinct_ips, SUM(u.request_count) AS requests").
		Table("token_ip_usages AS u").
		Joins("JOIN tokens AS t ON t.id = u.token_id").
		Where("u.last_seen_at >= ?", since).
		Group("t.user_id").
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
