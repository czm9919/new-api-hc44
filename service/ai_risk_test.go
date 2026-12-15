package service

// AI 管理员 · 风控打分与快照存取测试。
//
// 覆盖两层：
//  1. 纯打分（aiRiskScorer 手工填信号源，不触库）：四类信号的阈值分档、总分封顶、
//     等级映射、摘要截断、处置建议前缀、白名单大小写。
//  2. 落库与聚合：Upsert 的状态保持/重开、列表筛选与排序、概览计数、清理只删低风险、
//     以及 CountTokenIPsByUserSince / CountVGuardEventsByUserSince 的聚合口径。
//
// 依赖 service/task_billing_test.go 的 TestMain（内存 SQLite + model.DB/LOG_DB 接线），
// 本文件不得再定义 TestMain。

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync/atomic"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/model"
	"github.com/QuantumNous/new-api/setting"
)

// ---------------------------------------------------------------------------
// helpers
// ---------------------------------------------------------------------------

// aiRiskPreserveSettings 备份并还原 AI 风控相关全局配置，避免测试之间串味。
func aiRiskPreserveSettings(t *testing.T) {
	t.Helper()
	orig := struct {
		multiIP        int
		highIP         int
		vguardEvent    int
		vguardStrong   int
		loginThreshold int
		quotaMult      float64
		quotaMin       int64
		whitelist      string
		medium         int
		high           int
		critical       int
	}{
		setting.AIRiskTokenMultiIPThreshold,
		setting.AIRiskTokenHighIPThreshold,
		setting.AIRiskVGuardEventThreshold,
		setting.AIRiskVGuardStrongEventThreshold,
		setting.AIRiskLoginFailureThreshold,
		setting.AIRiskQuotaMultiplier,
		setting.AIRiskQuotaMinQuota,
		setting.AIRiskUserWhitelist,
		setting.AIRiskLevelMediumThreshold,
		setting.AIRiskLevelHighThreshold,
		setting.AIRiskLevelCriticalThreshold,
	}
	t.Cleanup(func() {
		setting.AIRiskTokenMultiIPThreshold = orig.multiIP
		setting.AIRiskTokenHighIPThreshold = orig.highIP
		setting.AIRiskVGuardEventThreshold = orig.vguardEvent
		setting.AIRiskVGuardStrongEventThreshold = orig.vguardStrong
		setting.AIRiskLoginFailureThreshold = orig.loginThreshold
		setting.AIRiskQuotaMultiplier = orig.quotaMult
		setting.AIRiskQuotaMinQuota = orig.quotaMin
		setting.AIRiskUserWhitelist = orig.whitelist
		setting.AIRiskLevelMediumThreshold = orig.medium
		setting.AIRiskLevelHighThreshold = orig.high
		setting.AIRiskLevelCriticalThreshold = orig.critical
	})
}

// newBareScorer 构造一个信号源全为空、缓存可用的打分器，测试自行填空 map。
func newBareScorer() *aiRiskScorer {
	return &aiRiskScorer{
		windowStart:     0,
		windowDays:      7,
		now:             common.GetTimestamp(),
		vguardByUser:    map[int]*model.AIRiskVGuardStat{},
		ipByUser:        map[int]*model.AIRiskIPStat{},
		usageToday:      map[int]int64{},
		usageBaseline:   map[int]int64{},
		loginByUser:     map[string]LoginGuardSnapshot{},
		whitelist:       map[string]struct{}{},
		tokenRiskByUser: map[int]*TokenRiskReport{},
	}
}

// aiRiskCleanTables 建表并清空 AI 风控三张表。
func aiRiskCleanTables(t *testing.T) {
	t.Helper()
	require.NoError(t, model.DB.AutoMigrate(
		&model.AIRiskSnapshot{}, &model.AIRiskAction{}, &model.VGuardEvent{},
	))
	purge := func() {
		model.DB.Exec("DELETE FROM ai_risk_snapshots")
		model.DB.Exec("DELETE FROM ai_risk_actions")
		model.DB.Exec("DELETE FROM v_guard_events")
	}
	purge()
	t.Cleanup(purge)
}

// ---------------------------------------------------------------------------
// token 泄露信号
// ---------------------------------------------------------------------------

func TestAIRiskTokenSignalThresholds(t *testing.T) {
	aiRiskPreserveSettings(t)
	setting.AIRiskTokenMultiIPThreshold = 3
	setting.AIRiskTokenHighIPThreshold = 5

	cases := []struct {
		name        string
		distinctIPs int64
		report      *TokenRiskReport
		wantNil     bool
		wantScore   int
	}{
		{name: "1 个 IP 无风险标记不报警", distinctIPs: 1, wantNil: true},
		{name: "2 个 IP 未达多 IP 阈值不报警", distinctIPs: 2, wantNil: true},
		{name: "3 个 IP 命中多 IP 中档", distinctIPs: 3, wantScore: 20},
		{name: "4 个 IP 仍在中档", distinctIPs: 4, wantScore: 20},
		{name: "5 个 IP 命中高分档", distinctIPs: 5, wantScore: 30},
		{name: "9 个 IP 同样封顶权重", distinctIPs: 9, wantScore: 30},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			s := newBareScorer()
			s.ipByUser[7] = &model.AIRiskIPStat{UserId: 7, DistinctIPs: tc.distinctIPs, Requests: 100}
			if tc.report != nil {
				s.tokenRiskByUser[7] = tc.report
			}
			got := s.tokenSignal(7, "alice")
			if tc.wantNil {
				assert.Nil(t, got)
				return
			}
			require.NotNil(t, got)
			assert.Equal(t, setting.AIRiskSignalTokenLeak, got.Type)
			assert.Equal(t, tc.wantScore, got.Score)
			assert.Equal(t, "密钥疑似泄露", got.Title)
		})
	}
}

func TestAIRiskTokenSignalOutsideAllowlistBonus(t *testing.T) {
	aiRiskPreserveSettings(t)
	setting.AIRiskTokenMultiIPThreshold = 3
	setting.AIRiskTokenHighIPThreshold = 5

	// 1 个 IP 本身不达阈值，但存在白名单外 IP 的 token → 低档 + 加成。
	s := newBareScorer()
	s.ipByUser[3] = &model.AIRiskIPStat{UserId: 3, DistinctIPs: 1}
	s.tokenRiskByUser[3] = &TokenRiskReport{
		WindowDays: 7,
		Items: []TokenRiskItem{{
			TokenId:   11,
			RiskLevel: TokenRiskLevelHigh,
			AllowIps:  []string{"10.0.0.1"},
			IPs:       []TokenRiskIP{{Ip: "203.0.113.9", Allowed: false}},
		}},
	}

	got := s.tokenSignal(3, "bob")
	require.NotNil(t, got)
	// 低档 30/3=10，白名单外加成 30/4=7 → 17
	assert.Equal(t, 17, got.Score)
	assert.Contains(t, got.Detail, "白名单外 IP")
	assert.EqualValues(t, 1, got.Data["outside_allowlist"])
	assert.EqualValues(t, 1, got.Data["risky_tokens"])
}

func TestAIRiskTokenSignalIgnoresLowRiskItems(t *testing.T) {
	aiRiskPreserveSettings(t)
	setting.AIRiskTokenMultiIPThreshold = 3

	s := newBareScorer()
	s.ipByUser[4] = &model.AIRiskIPStat{UserId: 4, DistinctIPs: 1}
	s.tokenRiskByUser[4] = &TokenRiskReport{
		Items: []TokenRiskItem{
			{TokenId: 1, RiskLevel: ""},
			{TokenId: 2, RiskLevel: TokenRiskLevelLow},
		},
	}

	// 全是无标记/低风险，且 IP 数不达阈值 → 不出信号。
	assert.Nil(t, s.tokenSignal(4, "carol"))
}

func TestAIRiskItemAllowsOutside(t *testing.T) {
	// 未设白名单时，任何 IP 都不算「白名单外」（Allowed 恒为 true）。
	assert.False(t, itemAllowsOutside(TokenRiskItem{
		IPs: []TokenRiskIP{{Ip: "1.1.1.1", Allowed: true}},
	}))
	// 设了白名单且存在未放行 IP → true。
	assert.True(t, itemAllowsOutside(TokenRiskItem{
		AllowIps: []string{"10.0.0.1"},
		IPs:      []TokenRiskIP{{Ip: "10.0.0.1", Allowed: true}, {Ip: "8.8.8.8", Allowed: false}},
	}))
	// 设了白名单但全部放行 → false。
	assert.False(t, itemAllowsOutside(TokenRiskItem{
		AllowIps: []string{"10.0.0.1"},
		IPs:      []TokenRiskIP{{Ip: "10.0.0.1", Allowed: true}},
	}))
}

// ---------------------------------------------------------------------------
// 违规内容 / 登录 / 用量信号
// ---------------------------------------------------------------------------

func TestAIRiskVGuardSignalThresholds(t *testing.T) {
	aiRiskPreserveSettings(t)
	setting.AIRiskVGuardEventThreshold = 3
	setting.AIRiskVGuardStrongEventThreshold = 1

	cases := []struct {
		name      string
		stat      *model.AIRiskVGuardStat
		wantNil   bool
		wantScore int
	}{
		{name: "无事件", stat: nil, wantNil: true},
		{name: "1 次事件低档", stat: &model.AIRiskVGuardStat{Total: 1}, wantScore: 10},
		{name: "2 次事件仍低档", stat: &model.AIRiskVGuardStat{Total: 2}, wantScore: 10},
		{name: "3 次事件中档", stat: &model.AIRiskVGuardStat{Total: 3}, wantScore: 20},
		{name: "强词命中直接满分", stat: &model.AIRiskVGuardStat{Total: 1, Strong: 1}, wantScore: 30},
		{name: "封禁直接满分", stat: &model.AIRiskVGuardStat{Total: 1, Blocked: 1}, wantScore: 30},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			s := newBareScorer()
			if tc.stat != nil {
				tc.stat.UserId = 9
				s.vguardByUser[9] = tc.stat
			}
			got := s.vguardSignal(9)
			if tc.wantNil {
				assert.Nil(t, got)
				return
			}
			require.NotNil(t, got)
			assert.Equal(t, setting.AIRiskSignalViolation, got.Type)
			assert.Equal(t, tc.wantScore, got.Score)
		})
	}
}

func TestAIRiskLoginSignalThresholds(t *testing.T) {
	aiRiskPreserveSettings(t)
	setting.AIRiskLoginFailureThreshold = 5

	cases := []struct {
		name      string
		snap      LoginGuardSnapshot
		wantNil   bool
		wantScore int
	}{
		{name: "无记录", snap: LoginGuardSnapshot{}, wantNil: true},
		{name: "1 次失败给观察分", snap: LoginGuardSnapshot{Failures: 1}, wantScore: 5},
		{name: "4 次失败仍是观察分", snap: LoginGuardSnapshot{Failures: 4}, wantScore: 5},
		{name: "5 次失败中档", snap: LoginGuardSnapshot{Failures: 5}, wantScore: 13},
		{name: "锁定直接满分", snap: LoginGuardSnapshot{Failures: 5, Locked: true, RemainSeconds: 600}, wantScore: 20},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			s := newBareScorer()
			if !tc.wantNil || tc.snap.Failures > 0 || tc.snap.Locked {
				tc.snap.Username = "alice"
				s.loginByUser["alice"] = tc.snap
			}
			got := s.loginSignal("alice")
			if tc.wantNil {
				assert.Nil(t, got)
				return
			}
			require.NotNil(t, got)
			assert.Equal(t, setting.AIRiskSignalLoginBrute, got.Type)
			assert.Equal(t, tc.wantScore, got.Score)
		})
	}
}

func TestAIRiskLoginSignalKeyIsCaseInsensitive(t *testing.T) {
	aiRiskPreserveSettings(t)
	setting.AIRiskLoginFailureThreshold = 5

	s := newBareScorer()
	// 登录守卫按小写键存储；查询侧带空格与大写也必须命中。
	s.loginByUser["alice"] = LoginGuardSnapshot{Username: "alice", Failures: 5}

	got := s.loginSignal("  ALICE  ")
	require.NotNil(t, got)
	assert.Equal(t, 13, got.Score)
}

func TestAIRiskQuotaSignalThresholds(t *testing.T) {
	aiRiskPreserveSettings(t)
	setting.AIRiskQuotaMultiplier = 3.0
	setting.AIRiskQuotaMinQuota = 100000

	cases := []struct {
		name     string
		today    int64
		baseline int64
		wantNil  bool
		want     int
	}{
		{name: "无当日用量", today: 0, baseline: 100000, wantNil: true},
		{name: "低于最小 quota 门槛", today: 99999, baseline: 1000, wantNil: true},
		{name: "无基线且未达 5 倍门槛", today: 400000, baseline: 0, wantNil: true},
		{name: "无基线但用量巨大给低分", today: 500000, baseline: 0, want: 6},
		{name: "倍数不足不报警", today: 299999, baseline: 100000, wantNil: true},
		{name: "恰好 3 倍中档", today: 300000, baseline: 100000, want: 16},
		{name: "5 倍仍中档", today: 599999, baseline: 100000, want: 16},
		{name: "6 倍满分", today: 600000, baseline: 100000, want: 25},
		{name: "20 倍封顶权重", today: 2000000, baseline: 100000, want: 25},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			s := newBareScorer()
			if tc.today > 0 {
				s.usageToday[11] = tc.today
			}
			if tc.baseline > 0 {
				s.usageBaseline[11] = tc.baseline
			}
			got := s.quotaSignal(11)
			if tc.wantNil {
				assert.Nil(t, got)
				return
			}
			require.NotNil(t, got)
			assert.Equal(t, setting.AIRiskSignalQuotaAnomaly, got.Type)
			assert.Equal(t, tc.want, got.Score)
		})
	}
}

// ---------------------------------------------------------------------------
// 汇总：总分封顶 / 等级 / 排序 / 建议 / 摘要
// ---------------------------------------------------------------------------

func TestAIRiskEvaluateCapsAtHundredAndSortsSignals(t *testing.T) {
	aiRiskPreserveSettings(t)
	setting.AIRiskLevelMediumThreshold = 30
	setting.AIRiskLevelHighThreshold = 55
	setting.AIRiskLevelCriticalThreshold = 80
	setting.AIRiskTokenMultiIPThreshold = 3
	setting.AIRiskTokenHighIPThreshold = 5

	s := newBareScorer()
	s.ipByUser[21] = &model.AIRiskIPStat{UserId: 21, DistinctIPs: 6}
	s.tokenRiskByUser[21] = &TokenRiskReport{}
	s.vguardByUser[21] = &model.AIRiskVGuardStat{UserId: 21, Total: 1, Strong: 1}
	s.loginByUser["dave"] = LoginGuardSnapshot{Username: "dave", Locked: true, RemainSeconds: 900}
	s.usageToday[21] = 600000
	s.usageBaseline[21] = 100000

	eval := s.evaluate(21, "dave")
	require.NotNil(t, eval)
	// 30 + 30 + 20 + 25 = 105 → 封顶 100
	assert.Equal(t, 100, eval.Score)
	assert.Equal(t, setting.AIRiskLevelCritical, eval.Level)
	assert.Len(t, eval.Signals, 4)
	for i := 1; i < len(eval.Signals); i++ {
		assert.GreaterOrEqual(t, eval.Signals[i-1].Score, eval.Signals[i].Score, "信号必须按分值降序")
	}
	assert.True(t, strings.HasPrefix(eval.Suggestion, "高危，建议立即处置："))
	// 摘要按信号分值降序拼接：token_leak(30) > violation(30) > quota_anomaly(25) > login_brute(20)。
	// 同分保持信号生成顺序（token_leak 先于 violation）。
	assert.Equal(t, "密钥疑似泄露 / 违规内容命中 / 用量异常 / 登录异常/疑似撞库", eval.Summary)
	assert.Equal(t, 7, eval.WindowDays)
}

func TestAIRiskEvaluateReturnsNilWithoutSignals(t *testing.T) {
	s := newBareScorer()
	assert.Nil(t, s.evaluate(404, "nobody"))
}

func TestAIRiskLevelFromScoreBoundaries(t *testing.T) {
	aiRiskPreserveSettings(t)
	setting.AIRiskLevelMediumThreshold = 30
	setting.AIRiskLevelHighThreshold = 55
	setting.AIRiskLevelCriticalThreshold = 80

	cases := map[int]string{
		0:   setting.AIRiskLevelLow,
		29:  setting.AIRiskLevelLow,
		30:  setting.AIRiskLevelMedium,
		54:  setting.AIRiskLevelMedium,
		55:  setting.AIRiskLevelHigh,
		79:  setting.AIRiskLevelHigh,
		80:  setting.AIRiskLevelCritical,
		100: setting.AIRiskLevelCritical,
	}
	for score, want := range cases {
		assert.Equal(t, want, setting.AIRiskLevelFromScore(score), "score=%d", score)
	}
}

func TestAIRiskLevelRankOrdering(t *testing.T) {
	assert.Equal(t, 4, setting.AIRiskLevelRank(setting.AIRiskLevelCritical))
	assert.Equal(t, 3, setting.AIRiskLevelRank(setting.AIRiskLevelHigh))
	assert.Equal(t, 2, setting.AIRiskLevelRank(setting.AIRiskLevelMedium))
	assert.Equal(t, 1, setting.AIRiskLevelRank(setting.AIRiskLevelLow))
	assert.Equal(t, 0, setting.AIRiskLevelRank("unknown"))
}

func TestAIRiskSuggestionPrefixByLevel(t *testing.T) {
	signals := []model.AIRiskSignal{{Type: setting.AIRiskSignalTokenLeak}}

	assert.True(t, strings.HasPrefix(aiRiskSuggestion(signals, setting.AIRiskLevelCritical, nil), "高危，建议立即处置："))
	assert.True(t, strings.HasPrefix(aiRiskSuggestion(signals, setting.AIRiskLevelHigh, nil), "高风险，建议尽快处置："))
	assert.True(t, strings.HasPrefix(aiRiskSuggestion(signals, setting.AIRiskLevelMedium, nil), "建议："))
	assert.True(t, strings.HasPrefix(aiRiskSuggestion(signals, setting.AIRiskLevelLow, nil), "建议："))

	// 无信号时兜底文案
	assert.Equal(t, "建议：继续观察", aiRiskSuggestion(nil, setting.AIRiskLevelLow, nil))
}

func TestAIRiskSummaryTruncatesLongText(t *testing.T) {
	long := strings.Repeat("异", 130)
	out := aiRiskSummary([]model.AIRiskSignal{{Title: long}})
	assert.Equal(t, 121, len([]rune(out)), "120 个字符 + 省略号")
	assert.True(t, strings.HasSuffix(out, "…"))

	// 未超长时原样拼接
	short := aiRiskSummary([]model.AIRiskSignal{{Title: "A"}, {Title: "B"}})
	assert.Equal(t, "A / B", short)
	assert.Equal(t, "", aiRiskSummary(nil))
}

func TestAIRiskWhitelistNormalization(t *testing.T) {
	aiRiskPreserveSettings(t)
	setting.AIRiskUserWhitelist = " Alice ,BOB\ncarol;dave\teve  alice "

	got := setting.AIRiskUserWhitelistList()
	assert.Equal(t, []string{"alice", "bob", "carol", "dave", "eve"}, got)

	s := newBareScorer()
	for _, name := range got {
		s.whitelist[name] = struct{}{}
	}
	assert.True(t, s.isWhitelisted("  ALICE "))
	assert.True(t, s.isWhitelisted("bob"))
	assert.False(t, s.isWhitelisted("frank"))

	s.whitelist = map[string]struct{}{}
	assert.False(t, s.isWhitelisted("alice"))
}

// ---------------------------------------------------------------------------
// 快照落库：Upsert 状态保持与重开
// ---------------------------------------------------------------------------

func TestUpsertAIRiskSnapshotCreateThenKeepAcked(t *testing.T) {
	aiRiskCleanTables(t)

	require.NoError(t, model.UpsertAIRiskSnapshot(&model.AIRiskSnapshot{
		UserId: 101, Username: "u101", Score: 60, Level: setting.AIRiskLevelHigh,
		Signals: `[{"type":"token_leak","score":30,"title":"密钥疑似泄露"}]`,
		Summary: "密钥疑似泄露",
	}))
	snap, err := model.GetAIRiskSnapshotByUser(101)
	require.NoError(t, err)
	require.NotNil(t, snap)
	assert.Equal(t, setting.AIRiskStatusOpen, snap.Status)
	assert.Equal(t, 1, len(snap.ParseSignals()))

	// 管理员确认
	require.NoError(t, model.MarkAIRiskAcked(101, 999))
	snap, err = model.GetAIRiskSnapshotByUser(101)
	require.NoError(t, err)
	assert.Equal(t, setting.AIRiskStatusAcked, snap.Status)
	assert.Equal(t, 999, snap.AckedBy)
	assert.NotZero(t, snap.AckedAt)

	// 分数未下降：保持 acked
	require.NoError(t, model.UpsertAIRiskSnapshot(&model.AIRiskSnapshot{
		UserId: 101, Username: "u101", Score: 70, Level: setting.AIRiskLevelHigh,
	}))
	snap, _ = model.GetAIRiskSnapshotByUser(101)
	assert.Equal(t, setting.AIRiskStatusAcked, snap.Status)
	assert.Equal(t, 999, snap.AckedBy, "分数不降时确认状态与确认人保留")

	// 分数下降：重新打开并清空确认痕迹
	require.NoError(t, model.UpsertAIRiskSnapshot(&model.AIRiskSnapshot{
		UserId: 101, Username: "u101", Score: 40, Level: setting.AIRiskLevelMedium,
	}))
	snap, _ = model.GetAIRiskSnapshotByUser(101)
	assert.Equal(t, setting.AIRiskStatusOpen, snap.Status)
	assert.Zero(t, snap.AckedBy)
	assert.Zero(t, snap.AckedAt)
	assert.Zero(t, snap.ResolvedBy)
	assert.Zero(t, snap.ResolvedAt)
	assert.Equal(t, 40, snap.Score)
}

func TestUpsertAIRiskSnapshotKeepsResolvedOnHigherScore(t *testing.T) {
	aiRiskCleanTables(t)

	require.NoError(t, model.UpsertAIRiskSnapshot(&model.AIRiskSnapshot{
		UserId: 102, Username: "u102", Score: 65, Level: setting.AIRiskLevelHigh,
	}))
	require.NoError(t, model.MarkAIRiskResolved(102, 7))

	snap, _ := model.GetAIRiskSnapshotByUser(102)
	assert.Equal(t, setting.AIRiskStatusResolved, snap.Status)
	assert.Equal(t, 7, snap.ResolvedBy)

	require.NoError(t, model.UpsertAIRiskSnapshot(&model.AIRiskSnapshot{
		UserId: 102, Username: "u102", Score: 90, Level: setting.AIRiskLevelCritical,
	}))
	snap, _ = model.GetAIRiskSnapshotByUser(102)
	assert.Equal(t, setting.AIRiskStatusResolved, snap.Status)
	assert.Equal(t, 90, snap.Score)
}

func TestUpsertAIRiskSnapshotRejectsInvalid(t *testing.T) {
	aiRiskCleanTables(t)
	assert.Error(t, model.UpsertAIRiskSnapshot(nil))
	assert.Error(t, model.UpsertAIRiskSnapshot(&model.AIRiskSnapshot{UserId: 0}))
}

func TestMarkAIRiskStatusOnMissingUserIsNoop(t *testing.T) {
	aiRiskCleanTables(t)
	// 没有快照时标记不报错，也不应凭空建行。
	assert.NoError(t, model.MarkAIRiskAcked(987654, 1))
	assert.NoError(t, model.MarkAIRiskResolved(987654, 1))
	snap, err := model.GetAIRiskSnapshotByUser(987654)
	assert.NoError(t, err)
	assert.Nil(t, snap)
}

// ---------------------------------------------------------------------------
// 列表 / 概览 / 清理
// ---------------------------------------------------------------------------

func TestListAIRiskSnapshotsFilterAndOrder(t *testing.T) {
	aiRiskCleanTables(t)

	seed := []*model.AIRiskSnapshot{
		{UserId: 201, Username: "alpha", Score: 40, Level: setting.AIRiskLevelMedium, Status: setting.AIRiskStatusOpen, Summary: "密钥疑似泄露"},
		{UserId: 202, Username: "beta", Score: 85, Level: setting.AIRiskLevelCritical, Status: setting.AIRiskStatusOpen, Summary: "违规内容命中"},
		{UserId: 203, Username: "gamma", Score: 60, Level: setting.AIRiskLevelHigh, Status: setting.AIRiskStatusResolved, Summary: "用量异常"},
		{UserId: 204, Username: "delta", Score: 85, Level: setting.AIRiskLevelCritical, Status: setting.AIRiskStatusAcked, Summary: "登录异常"},
	}
	for _, s := range seed {
		require.NoError(t, model.UpsertAIRiskSnapshot(s))
	}

	// 默认：分数降序
	items, total, err := model.ListAIRiskSnapshots(model.AIRiskFilter{}, 1, 20)
	require.NoError(t, err)
	assert.EqualValues(t, 4, total)
	require.Len(t, items, 4)
	assert.Equal(t, 85, items[0].Score)
	assert.Equal(t, 85, items[1].Score)
	assert.Equal(t, 60, items[2].Score)
	assert.Equal(t, 40, items[3].Score)

	// 等级过滤
	items, total, err = model.ListAIRiskSnapshots(model.AIRiskFilter{Level: setting.AIRiskLevelCritical}, 1, 20)
	require.NoError(t, err)
	assert.EqualValues(t, 2, total)
	assert.Len(t, items, 2)

	// level=all 等同于不过滤
	_, total, err = model.ListAIRiskSnapshots(model.AIRiskFilter{Level: "all"}, 1, 20)
	require.NoError(t, err)
	assert.EqualValues(t, 4, total)

	// 状态过滤
	items, total, err = model.ListAIRiskSnapshots(model.AIRiskFilter{Status: setting.AIRiskStatusOpen}, 1, 20)
	require.NoError(t, err)
	assert.EqualValues(t, 2, total)
	for _, it := range items {
		assert.Equal(t, setting.AIRiskStatusOpen, it.Status)
	}

	// 最低分过滤
	_, total, err = model.ListAIRiskSnapshots(model.AIRiskFilter{MinScore: 80}, 1, 20)
	require.NoError(t, err)
	assert.EqualValues(t, 2, total)

	// 关键词命中 username 或 summary
	_, total, err = model.ListAIRiskSnapshots(model.AIRiskFilter{Keyword: "用量"}, 1, 20)
	require.NoError(t, err)
	assert.EqualValues(t, 1, total)
	_, total, err = model.ListAIRiskSnapshots(model.AIRiskFilter{Keyword: "delta"}, 1, 20)
	require.NoError(t, err)
	assert.EqualValues(t, 1, total)

	// 分页：page=2 size=3 只剩 1 条
	items, total, err = model.ListAIRiskSnapshots(model.AIRiskFilter{}, 2, 3)
	require.NoError(t, err)
	assert.EqualValues(t, 4, total)
	assert.Len(t, items, 1)

	// 非法 pageSize 回落默认 20
	items, _, err = model.ListAIRiskSnapshots(model.AIRiskFilter{}, 1, 0)
	require.NoError(t, err)
	assert.Len(t, items, 4)
}

func TestBuildAIRiskOverviewCounts(t *testing.T) {
	aiRiskCleanTables(t)

	require.NoError(t, model.UpsertAIRiskSnapshot(&model.AIRiskSnapshot{
		UserId: 301, Username: "o1", Score: 85, Level: setting.AIRiskLevelCritical,
		Status:  setting.AIRiskStatusOpen,
		Signals: `[{"type":"token_leak","score":30},{"type":"violation","score":30}]`,
	}))
	require.NoError(t, model.UpsertAIRiskSnapshot(&model.AIRiskSnapshot{
		UserId: 302, Username: "o2", Score: 60, Level: setting.AIRiskLevelHigh,
		Status:  setting.AIRiskStatusAcked,
		Signals: `[{"type":"login_brute","score":20}]`,
	}))
	require.NoError(t, model.UpsertAIRiskSnapshot(&model.AIRiskSnapshot{
		UserId: 303, Username: "o3", Score: 40, Level: setting.AIRiskLevelMedium,
		Status: setting.AIRiskStatusResolved,
	}))
	// 坏 JSON 不能让概览报错
	require.NoError(t, model.UpsertAIRiskSnapshot(&model.AIRiskSnapshot{
		UserId: 304, Username: "o4", Score: 35, Level: setting.AIRiskLevelMedium,
		Status: setting.AIRiskStatusOpen, Signals: "not-json",
	}))

	ov, err := model.BuildAIRiskOverview()
	require.NoError(t, err)
	assert.EqualValues(t, 4, ov.Total)
	assert.EqualValues(t, 2, ov.Open)
	assert.EqualValues(t, 1, ov.Acked)
	assert.EqualValues(t, 1, ov.Resolved)
	assert.EqualValues(t, 1, ov.LevelCounts[setting.AIRiskLevelCritical])
	assert.EqualValues(t, 1, ov.LevelCounts[setting.AIRiskLevelHigh])
	assert.EqualValues(t, 2, ov.LevelCounts[setting.AIRiskLevelMedium])
	assert.EqualValues(t, 2, ov.HighRisk, "high + critical 计入高危")
	assert.EqualValues(t, 1, ov.SignalCounts[setting.AIRiskSignalTokenLeak])
	assert.EqualValues(t, 1, ov.SignalCounts[setting.AIRiskSignalViolation])
	assert.EqualValues(t, 1, ov.SignalCounts[setting.AIRiskSignalLoginBrute])
	assert.NotZero(t, ov.GeneratedAt)
}

func TestPruneAIRiskSnapshotsOnlyRemovesOldLow(t *testing.T) {
	aiRiskCleanTables(t)

	old := common.GetTimestamp() - 100*24*3600
	fresh := common.GetTimestamp()

	seed := []*model.AIRiskSnapshot{
		{UserId: 401, Username: "p1", Score: 40, Level: setting.AIRiskLevelMedium, GeneratedAt: old},
		{UserId: 402, Username: "p2", Score: 85, Level: setting.AIRiskLevelCritical, GeneratedAt: old},
		{UserId: 403, Username: "p3", Score: 60, Level: setting.AIRiskLevelHigh, GeneratedAt: old},
		{UserId: 404, Username: "p4", Score: 40, Level: setting.AIRiskLevelMedium, GeneratedAt: fresh},
	}
	for _, s := range seed {
		require.NoError(t, model.UpsertAIRiskSnapshot(s))
	}

	// 已存在的 low 快照在 upsert 里会被保留，这里额外插一条 low 验证清理逻辑。
	require.NoError(t, model.UpsertAIRiskSnapshot(&model.AIRiskSnapshot{
		UserId: 405, Username: "p5", Score: 10, Level: setting.AIRiskLevelLow, GeneratedAt: old,
	}))

	require.NoError(t, model.PruneAIRiskSnapshots(fresh-24*3600))

	for _, uid := range []int{401, 402, 403, 404} {
		snap, err := model.GetAIRiskSnapshotByUser(uid)
		require.NoError(t, err)
		assert.NotNil(t, snap, "user %d 不应被清理", uid)
	}
	snap, err := model.GetAIRiskSnapshotByUser(405)
	require.NoError(t, err)
	assert.Nil(t, snap, "过期的低风险快照应被清理")
}

// ---------------------------------------------------------------------------
// 处置留痕
// ---------------------------------------------------------------------------

func TestRecordAndListAIRiskActions(t *testing.T) {
	aiRiskCleanTables(t)

	require.NoError(t, model.RecordAIRiskAction(&model.AIRiskAction{
		UserId: 501, Username: "a1", Action: setting.AIRiskActionAck, OperatorId: 1, Operator: "root",
	}))
	require.NoError(t, model.RecordAIRiskAction(&model.AIRiskAction{
		UserId: 501, Username: "a1", Action: setting.AIRiskActionDisableToken, OperatorId: 1, Operator: "root",
		Detail: "token_ids=[1 2]",
	}))
	require.NoError(t, model.RecordAIRiskAction(&model.AIRiskAction{
		UserId: 502, Username: "a2", Action: setting.AIRiskActionResolve, OperatorId: 2, Operator: "ops",
	}))

	assert.Error(t, model.RecordAIRiskAction(nil))
	assert.Error(t, model.RecordAIRiskAction(&model.AIRiskAction{UserId: 0, Action: "ack"}))
	assert.Error(t, model.RecordAIRiskAction(&model.AIRiskAction{UserId: 1}))

	items, total, err := model.ListAIRiskActions(501, 1, 20)
	require.NoError(t, err)
	assert.EqualValues(t, 2, total)
	assert.Len(t, items, 2)
	for _, it := range items {
		assert.NotZero(t, it.CreatedAt)
	}

	_, total, err = model.ListAIRiskActions(0, 1, 20)
	require.NoError(t, err)
	assert.EqualValues(t, 3, total)
}

// ---------------------------------------------------------------------------
// 聚合查询口径（回归：曾误查不存在的 token_ip_usages 表）
// ---------------------------------------------------------------------------

func TestCountTokenIPsByUserSinceAggregatesLogs(t *testing.T) {
	aiRiskCleanTables(t)

	now := common.GetTimestamp()
	since := now - 3600

	logs := []*model.Log{
		{UserId: 601, TokenId: 51, Ip: "203.0.113.1", Type: model.LogTypeConsume, CreatedAt: now},
		{UserId: 601, TokenId: 52, Ip: "203.0.113.2", Type: model.LogTypeConsume, CreatedAt: now},
		{UserId: 601, TokenId: 52, Ip: "203.0.113.2", Type: model.LogTypeConsume, CreatedAt: now},
		{UserId: 602, TokenId: 53, Ip: "203.0.113.1", Type: model.LogTypeConsume, CreatedAt: now},
		// 窗口外
		{UserId: 601, TokenId: 51, Ip: "198.51.100.7", Type: model.LogTypeConsume, CreatedAt: since - 100},
		// 非消费类型
		{UserId: 601, TokenId: 51, Ip: "192.0.2.9", Type: model.LogTypeTopup, CreatedAt: now},
		// 空 IP 与无 token
		{UserId: 601, TokenId: 0, Ip: "192.0.2.10", Type: model.LogTypeConsume, CreatedAt: now},
		{UserId: 601, TokenId: 51, Ip: "", Type: model.LogTypeConsume, CreatedAt: now},
	}
	for _, l := range logs {
		require.NoError(t, model.LOG_DB.Create(l).Error)
	}

	stats, err := model.CountTokenIPsByUserSince(since)
	require.NoError(t, err, "聚合必须走 logs 表，不得再引用 token_ip_usages")

	require.Contains(t, stats, 601)
	assert.EqualValues(t, 2, stats[601].DistinctIPs, "601 只有 2 个有效 IP")
	assert.EqualValues(t, 3, stats[601].Requests)

	require.Contains(t, stats, 602)
	assert.EqualValues(t, 1, stats[602].DistinctIPs)
	assert.EqualValues(t, 1, stats[602].Requests)
}

func TestCountVGuardEventsByUserSinceAggregatesKinds(t *testing.T) {
	aiRiskCleanTables(t)

	now := common.GetTimestamp()
	since := now - 3600
	events := []*model.VGuardEvent{
		{UserId: 701, Username: "v1", Kind: "strong", CreatedAt: now},
		{UserId: 701, Username: "v1", Kind: "upstream_strong", CreatedAt: now},
		{UserId: 701, Username: "v1", Kind: "blocked", CreatedAt: now},
		{UserId: 701, Username: "v1", Kind: "llm", CreatedAt: now},
		{UserId: 701, Username: "v1", Kind: "llm_error", CreatedAt: now},
		// 窗口外
		{UserId: 701, Username: "v1", Kind: "strong", CreatedAt: since - 100},
		{UserId: 702, Username: "v2", Kind: "blocked", CreatedAt: now},
	}
	for _, e := range events {
		require.NoError(t, model.DB.Create(e).Error)
	}

	stats, err := model.CountVGuardEventsByUserSince(since)
	require.NoError(t, err)

	require.Contains(t, stats, 701)
	assert.EqualValues(t, 5, stats[701].Total)
	assert.EqualValues(t, 2, stats[701].Strong, "strong + upstream_strong 合并")
	assert.EqualValues(t, 1, stats[701].Blocked)
	assert.EqualValues(t, 2, stats[701].LLM, "llm + llm_error 合并")
	assert.NotZero(t, stats[701].Latest)

	require.Contains(t, stats, 702)
	assert.EqualValues(t, 1, stats[702].Total)
	assert.EqualValues(t, 1, stats[702].Blocked)
}

// ---------------------------------------------------------------------------
// 模型研判（真正的 AI）
// ---------------------------------------------------------------------------

// 模型回包格式很杂：纯 JSON、Markdown 代码块包一层、甚至直接一句
// 「unsafe」。解析必须都吃得住，且「模型没说」和「模型说 0」要区分开。
func TestAIRiskParseVerdict(t *testing.T) {
	// 标准 JSON
	v, err := aiRiskParseVerdict(`{"suspicious": true, "confidence": 88, "verdict": "多 IP 共用同一密钥", "advice": "立即禁用该密钥并联系用户"}`)
	require.NoError(t, err)
	assert.True(t, v.Suspicious)
	assert.Equal(t, 88, v.Confidence)
	assert.Equal(t, "多 IP 共用同一密钥", v.Verdict)
	assert.Contains(t, v.Advice, "立即禁用")

	// ```json 代码块包一层
	v, err = aiRiskParseVerdict("```json\n{\"suspicious\": false, \"confidence\": 40, \"verdict\": \"正常扩容\", \"advice\": \"继续观察\"}\n```")
	require.NoError(t, err)
	assert.False(t, v.Suspicious)
	assert.Equal(t, 40, v.Confidence)
	assert.Equal(t, "正常扩容", v.Verdict)

	// 纯文本判定，没有 JSON：按关键词兜底，置信度给保守中值
	v, err = aiRiskParseVerdict("unsafe")
	require.NoError(t, err)
	assert.True(t, v.Suspicious)

	v, err = aiRiskParseVerdict("safe")
	require.NoError(t, err)
	assert.False(t, v.Suspicious)

	// 完全读不出结论必须报错，让调用方保持规则结论、不要瞎猜
	_, err = aiRiskParseVerdict("我无法判断")
	assert.Error(t, err)
}

// 置信度越界要夹紧，模型漏给 suspicious 时不能当成 false 处理成「正常」。
func TestAIRiskParseVerdictClampsConfidence(t *testing.T) {
	v, err := aiRiskParseVerdict(`{"suspicious": true, "confidence": 250, "verdict": "x"}`)
	require.NoError(t, err)
	assert.Equal(t, 100, v.Confidence)

	v, err = aiRiskParseVerdict(`{"suspicious": true, "confidence": -30, "verdict": "x"}`)
	require.NoError(t, err)
	assert.Equal(t, 0, v.Confidence)
}

// 折算成信号：可疑就按置信度给分（权重 25），判正常则 0 分但结论仍写进
// 信号——这条很重要，管理员要能看到「规则说可疑、模型看完觉得正常」。
func TestAIRiskLLMApplySignal(t *testing.T) {
	sig := AIRiskLLMApplySignal(&AIRiskLLMVerdict{
		Suspicious: true, Confidence: 80, Verdict: "疑似盗刷", Advice: "禁用密钥", Model: "gpt-4o-mini",
	})
	require.NotNil(t, sig)
	assert.Equal(t, setting.AIRiskSignalLLMRecheck, sig.Type)
	assert.Equal(t, 20, sig.Score, "25 * 80% = 20")
	assert.Contains(t, sig.Title, "确认可疑")
	assert.Contains(t, sig.Detail, "80%")
	assert.Contains(t, sig.Detail, "禁用密钥")
	assert.EqualValues(t, 80, sig.Data["confidence"])

	normal := AIRiskLLMApplySignal(&AIRiskLLMVerdict{
		Suspicious: false, Confidence: 70, Verdict: "正常放量",
	})
	require.NotNil(t, normal)
	assert.Equal(t, 0, normal.Score, "判定正常不加分")
	assert.Contains(t, normal.Title, "疑似正常")

	// 置信度很低时可疑也至少给 5 分，避免完全被四舍五入抹掉
	weak := AIRiskLLMApplySignal(&AIRiskLLMVerdict{Suspicious: true, Confidence: 5})
	require.NotNil(t, weak)
	assert.Equal(t, 5, weak.Score)
}

// 送审证据必须是「事实」而不是对话原文，且要带回账号与规则初筛结论。
func TestAIRiskBuildEvidence(t *testing.T) {
	signals := []model.AIRiskSignal{
		{
			Type: setting.AIRiskSignalTokenLeak, Score: 30,
			Title: "密钥在多个 IP 上使用", Detail: "t-abc 命中 6 个 IP",
			Data: map[string]any{"distinct_ips": 6, "risky_tokens": 2, "outside_allowlist": 1},
		},
	}
	out := aiRiskBuildEvidence(42, "alice", 3, signals, setting.AIRiskLevelMedium, 62, 7)
	assert.Contains(t, out, "alice")
	assert.Contains(t, out, "42")
	assert.Contains(t, out, "medium")
	assert.Contains(t, out, "62")
	assert.Contains(t, out, "7")
	assert.Contains(t, out, "密钥在多个 IP 上使用")
	assert.Contains(t, out, "distinct_ips")
	assert.Contains(t, out, "6")
}

// 模型池只认 chat 协议；systemone 是内容审核私有协议，不能拿来研判。
func TestAIRiskLLMPoolSkipsNonChat(t *testing.T) {
	orig := setting.AIRiskLLMModel
	origVGuard := setting.VGuardLLMModels
	t.Cleanup(func() {
		setting.AIRiskLLMModel = orig
		setting.VGuardLLMModels = origVGuard
	})
	setting.VGuardLLMModels = ""

	setting.AIRiskLLMModel = "gpt-4o-mini,chat\nsystemone,systemone\nqwen-plus,chat"
	pool := aiRiskLLMPool()
	require.Len(t, pool, 2)
	assert.Equal(t, "gpt-4o-mini", pool[0].Model)
	assert.Equal(t, "qwen-plus", pool[1].Model)

	// 一个 chat 都没解析出来时，兜底把第一行当 chat 用，别让功能静默失效
	setting.AIRiskLLMModel = "only-model"
	pool = aiRiskLLMPool()
	require.Len(t, pool, 1)
	assert.Equal(t, "only-model", pool[0].Model)
}

// 门槛：规则分不到线就不送模型，省调用。
func TestAIRiskLLMShouldReviewThreshold(t *testing.T) {
	origMin, origMax, origOn := setting.AIRiskLLMRecheckMinScore, setting.AIRiskLLMRecheckMaxPerRun, setting.AIRiskLLMRecheck
	origBase, origModel := setting.AIRiskLLMBaseURL, setting.AIRiskLLMModel
	t.Cleanup(func() {
		setting.AIRiskLLMRecheckMinScore = origMin
		setting.AIRiskLLMRecheckMaxPerRun = origMax
		setting.AIRiskLLMRecheck = origOn
		setting.AIRiskLLMBaseURL = origBase
		setting.AIRiskLLMModel = origModel
	})
	// 门槛判断里含 AIRiskLLMReady()，所以要先给一套能「就绪」的配置。
	setting.AIRiskLLMRecheck = true
	setting.AIRiskLLMBaseURL = "http://127.0.0.1:1"
	setting.AIRiskLLMModel = "mock-model,chat"
	setting.AIRiskLLMRecheckMinScore = 40
	setting.AIRiskLLMRecheckMaxPerRun = 3

	assert.False(t, aiRiskLLMShouldReview(39, 0))
	assert.True(t, aiRiskLLMShouldReview(40, 0))
	assert.True(t, aiRiskLLMShouldReview(90, 2))
	assert.False(t, aiRiskLLMShouldReview(90, 3), "每轮上限用满就不再送")
	setting.AIRiskLLMRecheck = false
	assert.False(t, aiRiskLLMShouldReview(90, 0), "总开关关掉一律不送")
}

// ============================================================
// 模型研判真实链路：起一个 OpenAI 兼容的 httptest 桩，
// 让 aiRiskLLMReview 真的走一遍 HTTP 请求 → 解析 → 健康度记录。
// 这组测试的价值在于：它不依赖任何外部 API key，也不需要网络，
// 但确实覆盖了「拼 prompt、发请求、读 choices、解析 JSON」全链路。
// ============================================================

// aiRiskLLMTestSetup 统一收口这组测试需要的配置与还原动作。
func aiRiskLLMTestSetup(t *testing.T, base string, models string) {
	t.Helper()
	origOn, origBase, origKey := setting.AIRiskLLMRecheck, setting.AIRiskLLMBaseURL, setting.AIRiskLLMKey
	origModel, origTimeout := setting.AIRiskLLMModel, setting.AIRiskLLMTimeoutSec
	origVGuardBase, origVGuardKey, origVGuardModel := setting.VGuardLLMBaseURL, setting.VGuardLLMKey, setting.VGuardLLMModels
	t.Cleanup(func() {
		setting.AIRiskLLMRecheck = origOn
		setting.AIRiskLLMBaseURL = origBase
		setting.AIRiskLLMKey = origKey
		setting.AIRiskLLMModel = origModel
		setting.AIRiskLLMTimeoutSec = origTimeout
		setting.VGuardLLMBaseURL = origVGuardBase
		setting.VGuardLLMKey = origVGuardKey
		setting.VGuardLLMModels = origVGuardModel
		aiRiskResetHealthForTest()
	})
	setting.AIRiskLLMRecheck = true
	setting.AIRiskLLMBaseURL = base
	setting.AIRiskLLMKey = "test-key"
	setting.AIRiskLLMModel = models
	setting.AIRiskLLMTimeoutSec = 5
	// 断掉 VGuard 继承，避免本机恰好配了真上游时测试偷偷打到外网。
	setting.VGuardLLMBaseURL = ""
	setting.VGuardLLMKey = ""
	setting.VGuardLLMModels = ""
	aiRiskResetHealthForTest()
}

// 模型正常返回时，研判结论要原样落到 verdict 上，并记一次成功健康度。
func TestAIRiskLLMReviewEndToEnd(t *testing.T) {
	var gotAuth string
	var gotModel string
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		assert.Equal(t, "/v1/chat/completions", r.URL.Path)
		gotAuth = r.Header.Get("Authorization")
		var req struct {
			Model    string `json:"model"`
			Messages []struct {
				Role    string `json:"role"`
				Content string `json:"content"`
			} `json:"messages"`
		}
		require.NoError(t, json.NewDecoder(r.Body).Decode(&req))
		gotModel = req.Model
		// 提示词里必须带账号与结构化事实，但不该出现任何对话原文占位符。
		full := req.Messages[len(req.Messages)-1].Content
		assert.Contains(t, full, "alice")
		assert.Contains(t, full, "distinct_ips")
		assert.NotContains(t, full, "conversation")

		content := `{"suspicious": true, "confidence": 82, "verdict": "疑似密钥泄露后集中试用", "advice": "冻结密钥并通知用户改密"}`
		_ = json.NewEncoder(w).Encode(map[string]any{
			"choices": []map[string]any{{"message": map[string]string{"role": "assistant", "content": content}}},
		})
	}))
	defer srv.Close()
	aiRiskLLMTestSetup(t, srv.URL, "stub-chat,chat")

	signals := []model.AIRiskSignal{{
		Type:   setting.AIRiskSignalTokenLeak,
		Score:  24,
		Title:  "密钥疑似泄露",
		Detail: "窗口内 6 个独立 IP，1 个出现在白名单外",
		Data:   map[string]any{"distinct_ips": 6, "outside_allowlist": 1},
	}}
	verdict, err := aiRiskLLMReview(context.Background(), 42, "alice", 1, signals, setting.AIRiskLevelHigh, 70, 7)
	require.NoError(t, err)
	require.NotNil(t, verdict)
	assert.True(t, verdict.Suspicious)
	assert.Equal(t, 82, verdict.Confidence)
	assert.Equal(t, "疑似密钥泄露后集中试用", verdict.Verdict)
	assert.Equal(t, "stub-chat", verdict.Model)
	assert.GreaterOrEqual(t, verdict.LatencyMs, int64(0))
	assert.Equal(t, "Bearer test-key", gotAuth)
	assert.Equal(t, "stub-chat", gotModel)

	snap := AIRiskLLMHealthSnapshot()
	require.Len(t, snap, 1)
	assert.Equal(t, int64(1), snap[0]["ok_count"])
	assert.Equal(t, int64(0), snap[0]["fail_count"])
	assert.Equal(t, int(0), snap[0]["consec_fail"], "consec_fail 是 int 字段")
}

// 第一个模型 500、第二个正常：必须自动故障转移，并把失败记到第一个头上。
func TestAIRiskLLMReviewFailover(t *testing.T) {
	var hits int32
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var req struct {
			Model string `json:"model"`
		}
		_ = json.NewDecoder(r.Body).Decode(&req)
		atomic.AddInt32(&hits, 1)
		if req.Model == "bad-model" {
			w.WriteHeader(http.StatusInternalServerError)
			_, _ = w.Write([]byte(`{"error":"upstream boom"}`))
			return
		}
		_ = json.NewEncoder(w).Encode(map[string]any{
			"choices": []map[string]any{{"message": map[string]string{"content": `{"suspicious":false,"confidence":20,"verdict":"证据不足","advice":"继续观察"}`}}},
		})
	}))
	defer srv.Close()
	aiRiskLLMTestSetup(t, srv.URL, "bad-model,chat\ngood-model,chat")

	verdict, err := aiRiskLLMReview(context.Background(), 7, "bob", 2, nil, setting.AIRiskLevelMedium, 55, 7)
	require.NoError(t, err)
	assert.Equal(t, "good-model", verdict.Model, "要落到没报错的那个模型上")
	assert.False(t, verdict.Suspicious)
	assert.Equal(t, 2, int(atomic.LoadInt32(&hits)), "两个模型各打一次")

	byModel := map[string]int{}
	for _, h := range AIRiskLLMHealthSnapshot() {
		name, _ := h["model"].(string)
		fails, _ := h["fail_count"].(int64)
		if fails > 0 {
			byModel[name] = int(fails)
		}
	}
	assert.Equal(t, 1, byModel["bad-model"])
	assert.NotContains(t, byModel, "good-model")
}

// 全部模型都挂：应返回错误，且每个模型都记一次失败。
func TestAIRiskLLMReviewAllFailed(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusBadGateway)
	}))
	defer srv.Close()
	aiRiskLLMTestSetup(t, srv.URL, "m1,chat\nm2,chat")

	verdict, err := aiRiskLLMReview(context.Background(), 9, "carol", 1, nil, setting.AIRiskLevelHigh, 80, 7)
	assert.Error(t, err)
	assert.Nil(t, verdict)
	assert.Contains(t, err.Error(), "502")

	snap := AIRiskLLMHealthSnapshot()
	require.Len(t, snap, 2)
	for _, h := range snap {
		assert.Equal(t, int64(1), h["fail_count"], h["model"])
		// 冷却要连续两次失败才启动，一次失败只是记账。
		assert.Equal(t, int64(0), h["cooldown_sec"], h["model"])
		assert.NotEmpty(t, h["last_error"], h["model"])
	}
}

// 模型回一段读不出结论的胡话：要报错而不是静默当成「不可疑」——
// 静默降级会让人误以为模型看过了并且放行。
func TestAIRiskLLMReviewGarbageResponse(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_ = json.NewEncoder(w).Encode(map[string]any{
			"choices": []map[string]any{{"message": map[string]string{"content": "今天天气不错"}}},
		})
	}))
	defer srv.Close()
	aiRiskLLMTestSetup(t, srv.URL, "m1,chat")

	verdict, err := aiRiskLLMReview(context.Background(), 9, "dave", 1, nil, setting.AIRiskLevelHigh, 80, 7)
	assert.Error(t, err)
	assert.Nil(t, verdict)
	assert.Contains(t, err.Error(), "结论")
}

// 没开开关时不允许发请求：即使上游可用也不该被打。
func TestAIRiskLLMReviewRespectsSwitch(t *testing.T) {
	var hits int32
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		atomic.AddInt32(&hits, 1)
	}))
	defer srv.Close()
	aiRiskLLMTestSetup(t, srv.URL, "m1,chat")
	setting.AIRiskLLMRecheck = false

	verdict, err := aiRiskLLMReview(context.Background(), 9, "eve", 1, nil, setting.AIRiskLevelHigh, 80, 7)
	assert.Error(t, err)
	assert.Nil(t, verdict)
	assert.Equal(t, int32(0), atomic.LoadInt32(&hits), "开关关着就不该发出任何请求")
}
