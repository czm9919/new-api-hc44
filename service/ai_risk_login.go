package service

// =============================================================================
// AI 管理员 · 登录风控信号快照
//
// login_guard.go 的锁状态是包内私有 map，且只有「按用户名查剩余秒数」的
// 单点接口。AI 巡检需要一次拿到「当前哪些账号正在被锁 / 刚刚大量失败」，
// 所以在这里以同包身份读 map 做快照，login_guard.go 保持原样不动。
// =============================================================================

import (
	"sort"
	"time"

	"github.com/QuantumNous/new-api/common"
)

// LoginGuardSnapshot 单个账号的登录失败状态快照。
type LoginGuardSnapshot struct {
	Username        string `json:"username"`
	Failures        int    `json:"failures"`
	Locked          bool   `json:"locked"`
	RemainSeconds   int    `json:"remain_seconds"`
	LastFailureUnix int64  `json:"last_failure_unix"`
}

// ListLoginGuardSnapshots 返回当前仍有余温的登录失败状态：
// 正在锁定中的账号 + 失败次数达到 minFailures 的账号。
// 已解锁且失败次数归零的条目会被跳过，超过 30 分钟无新失败的也跳过。
func ListLoginGuardSnapshots(minFailures int) []LoginGuardSnapshot {
	if minFailures <= 0 {
		minFailures = 1
	}
	now := time.Now()

	loginGuardMu.Lock()
	defer loginGuardMu.Unlock()

	out := make([]LoginGuardSnapshot, 0, len(loginGuardStates))
	for key, state := range loginGuardStates {
		if state == nil {
			continue
		}
		// 长时间无活动的条目直接忽略，避免把早已冷却的历史当成当前风险。
		if !state.lockUntil.IsZero() && now.After(state.lockUntil) {
			continue
		}
		if state.lockUntil.IsZero() && now.Sub(state.lastFail) > 30*time.Minute {
			continue
		}
		locked := !state.lockUntil.IsZero() && now.Before(state.lockUntil)
		if !locked && state.failures < minFailures {
			continue
		}
		remain := 0
		if locked {
			remain = int(state.lockUntil.Sub(now).Seconds()) + 1
		}
		out = append(out, LoginGuardSnapshot{
			Username:        key,
			Failures:        state.failures,
			Locked:          locked,
			RemainSeconds:   remain,
			LastFailureUnix: state.lastFail.Unix(),
		})
	}
	sort.Slice(out, func(a, b int) bool {
		if out[a].Locked != out[b].Locked {
			return out[a].Locked
		}
		return out[a].Failures > out[b].Failures
	})
	return out
}

// LoginFailureThreshold 返回当前配置的登录失败锁定阈值（<=0 表示功能关闭）。
func LoginFailureThreshold() int {
	return common.LoginFailureLockThreshold
}
