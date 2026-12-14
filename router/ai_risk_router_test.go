package router

import (
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/model"
	"github.com/QuantumNous/new-api/service"
	"github.com/QuantumNous/new-api/setting"
	"github.com/gin-gonic/gin"
	"github.com/glebarez/sqlite"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"gorm.io/gorm"
)

// =============================================================================
// AI 管理员 · 风控接口路由测试
//
// 这一组接口返回的是「全站用户的风险证据」：用户名、风险分、命中信号、
// 以及一键处置后的密钥状态。任何非 root 凭据能读到或改到，都是越权。
// 下面的测试把「谁能进来」和「进来能做对什么」分开钉住。
// =============================================================================

type aiRiskTestUser struct {
	userID      int
	username    string
	accessToken string
}

func newAIRiskTestEngine(t *testing.T) *gin.Engine {
	t.Helper()

	previousDB := model.DB
	previousLogDB := model.LOG_DB
	previousType := common.MainDatabaseType()
	previousRedis := common.RedisEnabled
	previousSecret := common.SessionSecret

	db, err := gorm.Open(sqlite.Open(":memory:"), &gorm.Config{})
	require.NoError(t, err)
	sqlDB, err := db.DB()
	require.NoError(t, err)
	sqlDB.SetMaxOpenConns(1)
	require.NoError(t, db.AutoMigrate(
		&model.User{}, &model.UserSession{}, &model.UserAccessToken{}, &model.Option{},
		&model.AuditLog{}, &model.Token{}, &model.Log{}, &model.VGuardEvent{},
		&model.AIRiskSnapshot{}, &model.AIRiskAction{},
	))
	model.DB = db
	model.LOG_DB = db
	common.SetMainDatabaseType(common.DatabaseTypeSQLite)
	common.RedisEnabled = false
	common.SessionSecret = "ai-risk-router-test-secret"
	t.Cleanup(func() {
		model.DB = previousDB
		model.LOG_DB = previousLogDB
		common.SetMainDatabaseType(previousType)
		common.RedisEnabled = previousRedis
		common.SessionSecret = previousSecret
		service.ResetLoginGuard()
	})

	gin.SetMode(gin.TestMode)
	engine := gin.New()
	SetApiRouter(engine)
	return engine
}

func createAIRiskTestUser(t *testing.T, username string, role int) aiRiskTestUser {
	t.Helper()
	user := &model.User{
		Username: username, Password: "password-placeholder", Role: role,
		Status: common.UserStatusEnabled, Group: "default", AuthVersion: 1,
		AffCode: "aff-" + username,
	}
	require.NoError(t, model.DB.Create(user).Error)
	bundle, err := service.CreateLoginSession(user.Id, "password", "127.0.0.1", "ai-risk-router-test")
	require.NoError(t, err)
	return aiRiskTestUser{userID: user.Id, username: username, accessToken: bundle.AccessToken}
}

// aiRiskSignalsJSON 一条可直接被 ParseSignals 解析的信号样本。
const aiRiskSignalsJSON = `[{"type":"token_leak","score":30,"title":"密钥多 IP 使用","detail":"近 7 天同一密钥出现在 5 个不同 IP"}]`

func seedAIRiskSnapshot(t *testing.T, userID int, username string, score int, level string, status string, summary string) {
	t.Helper()
	require.NoError(t, model.UpsertAIRiskSnapshot(&model.AIRiskSnapshot{
		UserId:      userID,
		Username:    username,
		Score:       score,
		Level:       level,
		Status:      status,
		Signals:     aiRiskSignalsJSON,
		Suggestion:  "建议：核对密钥使用方，必要时轮换。",
		Summary:     summary,
		WindowDays:  7,
		GeneratedAt: time.Now().Unix(),
	}))
}

// seedAIRiskTokenFixture 造一条「多 IP 使用」的密钥证据：
// 同一密钥在 HighIPThreshold 个不同 IP 上发起消费，足够被判为 high 风险。
func seedAIRiskTokenFixture(t *testing.T, userID int, tokenName string, prefix string) int {
	t.Helper()
	token := &model.Token{
		UserId:      userID,
		Key:         fmt.Sprintf("sk-airisk-%d-%s", userID, prefix),
		Status:      common.TokenStatusEnabled,
		Name:        tokenName,
		CreatedTime: time.Now().Unix(),
		ExpiredTime: -1,
	}
	require.NoError(t, model.DB.Create(token).Error)
	now := time.Now().Unix()
	for i := 0; i < service.TokenRiskHighIPThreshold; i++ {
		require.NoError(t, model.LOG_DB.Create(&model.Log{
			UserId:    userID,
			CreatedAt: now - int64(i),
			Type:      model.LogTypeConsume,
			TokenId:   token.Id,
			TokenName: token.Name,
			Ip:        fmt.Sprintf("%s.%d", prefix, 10+i),
		}).Error)
	}
	return token.Id
}

func aiRiskDo(t *testing.T, engine *gin.Engine, method string, path string, token string, body string) *httptest.ResponseRecorder {
	t.Helper()
	var request *http.Request
	if body == "" {
		request = httptest.NewRequest(method, path, nil)
	} else {
		request = httptest.NewRequest(method, path, strings.NewReader(body))
		request.Header.Set("Content-Type", "application/json")
	}
	if token != "" {
		request.Header.Set("Authorization", "Bearer "+token)
	}
	recorder := httptest.NewRecorder()
	engine.ServeHTTP(recorder, request)
	return recorder
}

// 越权护栏：AI 风控组里全是他人数据与写操作，角色门槛必须是 root。
func TestAIRiskRoutesRequireRoot(t *testing.T) {
	engine := newAIRiskTestEngine(t)
	plain := createAIRiskTestUser(t, "airisk-plain", common.RoleCommonUser)
	admin := createAIRiskTestUser(t, "airisk-admin", common.RoleAdminUser)
	root := createAIRiskTestUser(t, "airisk-root", common.RoleRootUser)
	seedAIRiskSnapshot(t, plain.userID, plain.username, 88, setting.AIRiskLevelCritical, setting.AIRiskStatusOpen, "多 IP 密钥使用 + 违规命中")

	cases := []struct {
		name   string
		method string
		path   string
	}{
		{name: "status", method: http.MethodGet, path: "/api/ai-risk/status"},
		{name: "list", method: http.MethodGet, path: "/api/ai-risk/list"},
		{name: "actions", method: http.MethodGet, path: "/api/ai-risk/actions"},
		{name: "detail", method: http.MethodGet, path: fmt.Sprintf("/api/ai-risk/user/%d", plain.userID)},
		{name: "ack", method: http.MethodPost, path: fmt.Sprintf("/api/ai-risk/user/%d/ack", plain.userID)},
		{name: "disable-token", method: http.MethodPost, path: fmt.Sprintf("/api/ai-risk/user/%d/disable-token", plain.userID)},
		{name: "unlock-login", method: http.MethodPost, path: fmt.Sprintf("/api/ai-risk/user/%d/unlock-login", plain.userID)},
	}

	for _, current := range cases {
		t.Run(current.name, func(t *testing.T) {
			for _, identity := range []struct {
				label      string
				token      string
				wantStatus int
			}{
				{label: "anonymous", token: "", wantStatus: http.StatusUnauthorized},
				{label: "common user", token: plain.accessToken, wantStatus: http.StatusForbidden},
				{label: "admin user", token: admin.accessToken, wantStatus: http.StatusForbidden},
				{label: "root user", token: root.accessToken, wantStatus: http.StatusOK},
			} {
				recorder := aiRiskDo(t, engine, current.method, current.path, identity.token, "")
				assert.Equal(t, identity.wantStatus, recorder.Code,
					"%s / %s -> %s", current.name, identity.label, recorder.Body.String())
			}
		})
	}
}

// 列表按分数倒序，且分页字段回显的是实际生效值。
func TestAIRiskListOrdersByScoreDescending(t *testing.T) {
	engine := newAIRiskTestEngine(t)
	root := createAIRiskTestUser(t, "airisk-root-list", common.RoleRootUser)
	critOwner := createAIRiskTestUser(t, "airisk-crit", common.RoleCommonUser)
	highOwner := createAIRiskTestUser(t, "airisk-high", common.RoleCommonUser)
	medOwner := createAIRiskTestUser(t, "airisk-med", common.RoleCommonUser)
	resolvedOwner := createAIRiskTestUser(t, "airisk-done", common.RoleCommonUser)

	seedAIRiskSnapshot(t, medOwner.userID, medOwner.username, 34, setting.AIRiskLevelMedium, setting.AIRiskStatusOpen, "用量偏离基线")
	seedAIRiskSnapshot(t, critOwner.userID, critOwner.username, 88, setting.AIRiskLevelCritical, setting.AIRiskStatusOpen, "密钥泄露 + 违规内容")
	seedAIRiskSnapshot(t, resolvedOwner.userID, resolvedOwner.username, 45, setting.AIRiskLevelMedium, setting.AIRiskStatusResolved, "已处置的历史风险")
	seedAIRiskSnapshot(t, highOwner.userID, highOwner.username, 61, setting.AIRiskLevelHigh, setting.AIRiskStatusOpen, "登录撞库 + 多 IP")

	recorder := aiRiskDo(t, engine, http.MethodGet, "/api/ai-risk/list?p=1&page_size=10", root.accessToken, "")
	require.Equal(t, http.StatusOK, recorder.Code, recorder.Body.String())

	var body struct {
		Success bool `json:"success"`
		Data    struct {
			Items []struct {
				UserId        int    `json:"user_id"`
				Username      string `json:"username"`
				Score         int    `json:"score"`
				Level         string `json:"level"`
				Status        string `json:"status"`
				SignalsParsed []struct {
					Type string `json:"type"`
				} `json:"signals_parsed"`
			} `json:"items"`
			Total    int64 `json:"total"`
			Page     int   `json:"page"`
			PageSize int   `json:"page_size"`
		} `json:"data"`
	}
	require.NoError(t, common.Unmarshal(recorder.Body.Bytes(), &body))
	assert.True(t, body.Success)
	require.Equal(t, int64(4), body.Data.Total)
	assert.Equal(t, 1, body.Data.Page)
	assert.Equal(t, 10, body.Data.PageSize)
	require.Len(t, body.Data.Items, 4, recorder.Body.String())

	assert.Equal(t, []int{88, 61, 45, 34},
		[]int{body.Data.Items[0].Score, body.Data.Items[1].Score, body.Data.Items[2].Score, body.Data.Items[3].Score},
		"列表必须按 score 倒序")
	assert.Equal(t, critOwner.userID, body.Data.Items[0].UserId)
	assert.Equal(t, setting.AIRiskLevelCritical, body.Data.Items[0].Level)
	require.Len(t, body.Data.Items[0].SignalsParsed, 1)
	assert.Equal(t, setting.AIRiskSignalTokenLeak, body.Data.Items[0].SignalsParsed[0].Type)
}

// 等级 / 状态 / 最低分 / 关键词四个筛选各自生效。
func TestAIRiskListFilters(t *testing.T) {
	engine := newAIRiskTestEngine(t)
	root := createAIRiskTestUser(t, "airisk-root-filter", common.RoleRootUser)
	critOwner := createAIRiskTestUser(t, "airisk-filter-crit", common.RoleCommonUser)
	highOwner := createAIRiskTestUser(t, "airisk-filter-high", common.RoleCommonUser)
	medOwner := createAIRiskTestUser(t, "airisk-filter-med", common.RoleCommonUser)
	resolvedOwner := createAIRiskTestUser(t, "airisk-filter-resolved", common.RoleCommonUser)

	seedAIRiskSnapshot(t, critOwner.userID, critOwner.username, 88, setting.AIRiskLevelCritical, setting.AIRiskStatusOpen, "密钥泄露")
	seedAIRiskSnapshot(t, highOwner.userID, highOwner.username, 61, setting.AIRiskLevelHigh, setting.AIRiskStatusAcked, "登录撞库")
	seedAIRiskSnapshot(t, medOwner.userID, medOwner.username, 34, setting.AIRiskLevelMedium, setting.AIRiskStatusOpen, "用量偏离基线")
	seedAIRiskSnapshot(t, resolvedOwner.userID, resolvedOwner.username, 45, setting.AIRiskLevelMedium, setting.AIRiskStatusResolved, "历史风险")

	type listBody struct {
		Success bool `json:"success"`
		Data    struct {
			Items []struct {
				Username string `json:"username"`
				Score    int    `json:"score"`
				Level    string `json:"level"`
				Status   string `json:"status"`
			} `json:"items"`
			Total int64 `json:"total"`
		} `json:"data"`
	}

	runList := func(t *testing.T, query string) listBody {
		t.Helper()
		recorder := aiRiskDo(t, engine, http.MethodGet, "/api/ai-risk/list"+query, root.accessToken, "")
		require.Equal(t, http.StatusOK, recorder.Code, recorder.Body.String())
		var parsed listBody
		require.NoError(t, common.Unmarshal(recorder.Body.Bytes(), &parsed))
		require.True(t, parsed.Success, recorder.Body.String())
		return parsed
	}

	t.Run("level", func(t *testing.T) {
		body := runList(t, "?level="+setting.AIRiskLevelHigh)
		require.Equal(t, int64(1), body.Data.Total)
		require.Len(t, body.Data.Items, 1)
		assert.Equal(t, highOwner.username, body.Data.Items[0].Username)
	})

	t.Run("status", func(t *testing.T) {
		body := runList(t, "?status="+setting.AIRiskStatusResolved)
		require.Equal(t, int64(1), body.Data.Total)
		require.Len(t, body.Data.Items, 1)
		assert.Equal(t, resolvedOwner.username, body.Data.Items[0].Username)
	})

	t.Run("level all is ignored", func(t *testing.T) {
		body := runList(t, "?level=all&status=all")
		assert.Equal(t, int64(4), body.Data.Total)
	})

	t.Run("min_score", func(t *testing.T) {
		body := runList(t, "?min_score=60")
		require.Equal(t, int64(2), body.Data.Total)
		for _, item := range body.Data.Items {
			assert.GreaterOrEqual(t, item.Score, 60)
		}
	})

	t.Run("keyword matches username", func(t *testing.T) {
		body := runList(t, "?keyword=filter-crit")
		require.Equal(t, int64(1), body.Data.Total)
		assert.Equal(t, critOwner.username, body.Data.Items[0].Username)
	})

	t.Run("keyword matches summary", func(t *testing.T) {
		body := runList(t, "?keyword=%E7%94%A8%E9%87%8F") // 用量
		require.Equal(t, int64(1), body.Data.Total)
		assert.Equal(t, medOwner.username, body.Data.Items[0].Username)
	})
}

// 详情：有快照返回快照 + 信号 + 处置历史；无快照返回 success=false。
func TestAIRiskDetail(t *testing.T) {
	engine := newAIRiskTestEngine(t)
	root := createAIRiskTestUser(t, "airisk-root-detail", common.RoleRootUser)
	owner := createAIRiskTestUser(t, "airisk-detail-owner", common.RoleCommonUser)
	seedAIRiskSnapshot(t, owner.userID, owner.username, 88, setting.AIRiskLevelCritical, setting.AIRiskStatusOpen, "密钥泄露 + 违规内容")

	recorder := aiRiskDo(t, engine, http.MethodGet, fmt.Sprintf("/api/ai-risk/user/%d", owner.userID), root.accessToken, "")
	require.Equal(t, http.StatusOK, recorder.Code, recorder.Body.String())

	var body struct {
		Success bool `json:"success"`
		Data    struct {
			Snapshot struct {
				UserId        int    `json:"user_id"`
				Username      string `json:"username"`
				Score         int    `json:"score"`
				Level         string `json:"level"`
				Status        string `json:"status"`
				SignalsParsed []struct {
					Type string `json:"type"`
				} `json:"signals_parsed"`
			} `json:"snapshot"`
			Actions     []any `json:"actions"`
			ActionTotal int64 `json:"action_total"`
		} `json:"data"`
	}
	require.NoError(t, common.Unmarshal(recorder.Body.Bytes(), &body))
	require.True(t, body.Success, recorder.Body.String())
	assert.Equal(t, owner.userID, body.Data.Snapshot.UserId)
	assert.Equal(t, owner.username, body.Data.Snapshot.Username)
	assert.Equal(t, 88, body.Data.Snapshot.Score)
	assert.Equal(t, setting.AIRiskLevelCritical, body.Data.Snapshot.Level)
	require.Len(t, body.Data.Snapshot.SignalsParsed, 1)
	assert.Equal(t, int64(0), body.Data.ActionTotal)

	// 无快照：ApiError 走的是 200 + success:false，不是 404。
	stranger := createAIRiskTestUser(t, "airisk-detail-none", common.RoleCommonUser)
	missing := aiRiskDo(t, engine, http.MethodGet, fmt.Sprintf("/api/ai-risk/user/%d", stranger.userID), root.accessToken, "")
	require.Equal(t, http.StatusOK, missing.Code, missing.Body.String())
	var missingBody struct {
		Success bool   `json:"success"`
		Message string `json:"message"`
	}
	require.NoError(t, common.Unmarshal(missing.Body.Bytes(), &missingBody))
	assert.False(t, missingBody.Success)
	assert.Equal(t, "该用户暂无风险记录", missingBody.Message)

	// 非法 user_id 同样落到 success:false。
	invalid := aiRiskDo(t, engine, http.MethodGet, "/api/ai-risk/user/0", root.accessToken, "")
	require.Equal(t, http.StatusOK, invalid.Code, invalid.Body.String())
	var invalidBody struct {
		Success bool   `json:"success"`
		Message string `json:"message"`
	}
	require.NoError(t, common.Unmarshal(invalid.Body.Bytes(), &invalidBody))
	assert.False(t, invalidBody.Success)
	assert.Equal(t, "无效的用户ID", invalidBody.Message)
}

// ack / resolve 改状态并留痕，动作值是不带前缀的 "ack" / "resolve"。
func TestAIRiskAckAndResolve(t *testing.T) {
	engine := newAIRiskTestEngine(t)
	root := createAIRiskTestUser(t, "airisk-root-ack", common.RoleRootUser)
	owner := createAIRiskTestUser(t, "airisk-ack-owner", common.RoleCommonUser)
	seedAIRiskSnapshot(t, owner.userID, owner.username, 61, setting.AIRiskLevelHigh, setting.AIRiskStatusOpen, "登录撞库")

	ack := aiRiskDo(t, engine, http.MethodPost, fmt.Sprintf("/api/ai-risk/user/%d/ack", owner.userID), root.accessToken, "")
	require.Equal(t, http.StatusOK, ack.Code, ack.Body.String())
	var ackBody struct {
		Success bool `json:"success"`
		Data    struct {
			UserId int    `json:"user_id"`
			Status string `json:"status"`
		} `json:"data"`
	}
	require.NoError(t, common.Unmarshal(ack.Body.Bytes(), &ackBody))
	require.True(t, ackBody.Success, ack.Body.String())
	assert.Equal(t, owner.userID, ackBody.Data.UserId)
	assert.Equal(t, setting.AIRiskStatusAcked, ackBody.Data.Status)

	snap, err := model.GetAIRiskSnapshotByUser(owner.userID)
	require.NoError(t, err)
	require.NotNil(t, snap)
	assert.Equal(t, setting.AIRiskStatusAcked, snap.Status)
	assert.Equal(t, root.userID, snap.AckedBy)
	assert.Greater(t, snap.AckedAt, int64(0))

	resolve := aiRiskDo(t, engine, http.MethodPost, fmt.Sprintf("/api/ai-risk/user/%d/resolve", owner.userID), root.accessToken, "")
	require.Equal(t, http.StatusOK, resolve.Code, resolve.Body.String())
	var resolveBody struct {
		Success bool `json:"success"`
		Data    struct {
			Status string `json:"status"`
		} `json:"data"`
	}
	require.NoError(t, common.Unmarshal(resolve.Body.Bytes(), &resolveBody))
	require.True(t, resolveBody.Success, resolve.Body.String())
	assert.Equal(t, setting.AIRiskStatusResolved, resolveBody.Data.Status)

	snap, err = model.GetAIRiskSnapshotByUser(owner.userID)
	require.NoError(t, err)
	require.NotNil(t, snap)
	assert.Equal(t, setting.AIRiskStatusResolved, snap.Status)
	assert.Equal(t, root.userID, snap.ResolvedBy)

	// 处置历史：action 字段是裸动作名，审计表里才是 "ai_risk.ack"。
	history := aiRiskDo(t, engine, http.MethodGet, fmt.Sprintf("/api/ai-risk/actions?user_id=%d", owner.userID), root.accessToken, "")
	require.Equal(t, http.StatusOK, history.Code, history.Body.String())
	var historyBody struct {
		Success bool `json:"success"`
		Data    struct {
			Items []struct {
				UserId   int    `json:"user_id"`
				Username string `json:"username"`
				Action   string `json:"action"`
				Operator string `json:"operator"`
				Level    string `json:"level"`
				Score    int    `json:"score"`
			} `json:"items"`
			Total int64 `json:"total"`
		} `json:"data"`
	}
	require.NoError(t, common.Unmarshal(history.Body.Bytes(), &historyBody))
	require.True(t, historyBody.Success, history.Body.String())
	require.Equal(t, int64(2), historyBody.Data.Total)
	require.Len(t, historyBody.Data.Items, 2)

	actions := []string{historyBody.Data.Items[0].Action, historyBody.Data.Items[1].Action}
	assert.ElementsMatch(t, []string{setting.AIRiskActionAck, setting.AIRiskActionResolve}, actions)
	assert.Equal(t, owner.username, historyBody.Data.Items[0].Username)
	assert.Equal(t, root.username, historyBody.Data.Items[0].Operator)
	assert.Equal(t, setting.AIRiskLevelHigh, historyBody.Data.Items[0].Level)
	assert.Equal(t, 61, historyBody.Data.Items[0].Score)
}

// 一键处置只动「本人 + 有风险标记 + 仍启用」的密钥，别人的密钥不受影响。
func TestAIRiskDisableToken(t *testing.T) {
	engine := newAIRiskTestEngine(t)
	root := createAIRiskTestUser(t, "airisk-root-disable", common.RoleRootUser)
	owner := createAIRiskTestUser(t, "airisk-disable-owner", common.RoleCommonUser)
	bystander := createAIRiskTestUser(t, "airisk-disable-bystander", common.RoleCommonUser)

	ownerTokenID := seedAIRiskTokenFixture(t, owner.userID, "owner-rotating-token", "203.0.113")
	foreignTokenID := seedAIRiskTokenFixture(t, bystander.userID, "bystander-rotating-token", "198.51.100")

	recorder := aiRiskDo(t, engine, http.MethodPost,
		fmt.Sprintf("/api/ai-risk/user/%d/disable-token", owner.userID), root.accessToken, "")
	require.Equal(t, http.StatusOK, recorder.Code, recorder.Body.String())

	var body struct {
		Success bool `json:"success"`
		Data    struct {
			UserId           int   `json:"user_id"`
			DisabledTokenIds []int `json:"disabled_token_ids"`
			Count            int   `json:"count"`
		} `json:"data"`
	}
	require.NoError(t, common.Unmarshal(recorder.Body.Bytes(), &body))
	require.True(t, body.Success, recorder.Body.String())
	assert.Equal(t, owner.userID, body.Data.UserId)
	assert.Equal(t, 1, body.Data.Count)
	assert.Equal(t, []int{ownerTokenID}, body.Data.DisabledTokenIds)

	ownerToken, err := model.GetTokenById(ownerTokenID)
	require.NoError(t, err)
	assert.Equal(t, common.TokenStatusDisabled, ownerToken.Status)

	foreignToken, err := model.GetTokenById(foreignTokenID)
	require.NoError(t, err)
	assert.Equal(t, common.TokenStatusEnabled, foreignToken.Status, "他人密钥不得被一并禁用")

	// 没有风险密钥的用户：success=false + 明确文案。
	cleanUser := createAIRiskTestUser(t, "airisk-disable-clean", common.RoleCommonUser)
	empty := aiRiskDo(t, engine, http.MethodPost,
		fmt.Sprintf("/api/ai-risk/user/%d/disable-token", cleanUser.userID), root.accessToken, "")
	require.Equal(t, http.StatusOK, empty.Code, empty.Body.String())
	var emptyBody struct {
		Success bool   `json:"success"`
		Message string `json:"message"`
	}
	require.NoError(t, common.Unmarshal(empty.Body.Bytes(), &emptyBody))
	assert.False(t, emptyBody.Success)
	assert.Equal(t, "未找到可禁用的风险密钥", emptyBody.Message)
}

// 解锁登录：把撞库锁住的账号放开，并回报原本还要等多少秒。
func TestAIRiskUnlockLogin(t *testing.T) {
	engine := newAIRiskTestEngine(t)
	root := createAIRiskTestUser(t, "airisk-root-unlock", common.RoleRootUser)
	target := createAIRiskTestUser(t, "airisk-unlock-target", common.RoleCommonUser)
	seedAIRiskSnapshot(t, target.userID, target.username, 55, setting.AIRiskLevelHigh, setting.AIRiskStatusOpen, "登录失败次数超阈值")

	for i := 0; i < common.LoginFailureLockThreshold+1; i++ {
		service.RecordLoginFailure(target.username)
	}
	require.Greater(t, service.LoginLockRemainingSeconds(target.username), 0, "前置条件：账号应处于锁定状态")

	recorder := aiRiskDo(t, engine, http.MethodPost,
		fmt.Sprintf("/api/ai-risk/user/%d/unlock-login", target.userID), root.accessToken, "")
	require.Equal(t, http.StatusOK, recorder.Code, recorder.Body.String())

	var body struct {
		Success bool `json:"success"`
		Data    struct {
			UserId           int    `json:"user_id"`
			Username         string `json:"username"`
			WasLockedSeconds int    `json:"was_locked_seconds"`
		} `json:"data"`
	}
	require.NoError(t, common.Unmarshal(recorder.Body.Bytes(), &body))
	require.True(t, body.Success, recorder.Body.String())
	assert.Equal(t, target.userID, body.Data.UserId)
	assert.Equal(t, target.username, body.Data.Username)
	assert.Greater(t, body.Data.WasLockedSeconds, 0)
	assert.Equal(t, 0, service.LoginLockRemainingSeconds(target.username), "解锁后剩余锁定秒数必须归零")

	// 不存在的用户：success=false。
	missing := aiRiskDo(t, engine, http.MethodPost, "/api/ai-risk/user/999999/unlock-login", root.accessToken, "")
	require.Equal(t, http.StatusOK, missing.Code, missing.Body.String())
	var missingBody struct {
		Success bool   `json:"success"`
		Message string `json:"message"`
	}
	require.NoError(t, common.Unmarshal(missing.Body.Bytes(), &missingBody))
	assert.False(t, missingBody.Success)
	assert.Equal(t, "该用户不存在", missingBody.Message)
}

// 手动巡检：成功返回汇总结构；空库下不该报错。
func TestAIRiskScanEndpoint(t *testing.T) {
	engine := newAIRiskTestEngine(t)
	root := createAIRiskTestUser(t, "airisk-root-scan", common.RoleRootUser)

	recorder := aiRiskDo(t, engine, http.MethodPost, "/api/ai-risk/scan", root.accessToken, "")
	require.Equal(t, http.StatusOK, recorder.Code, recorder.Body.String())

	var body struct {
		Success bool `json:"success"`
		Data    struct {
			ScannedAt  int64 `json:"scanned_at"`
			WindowDays int   `json:"window_days"`
			Candidates int   `json:"candidates"`
			Evaluated  int   `json:"evaluated"`
			Risky      int   `json:"risky"`
			Persisted  int   `json:"persisted"`
			DurationMs int64 `json:"duration_ms"`
			TopRisks   []any `json:"top_risks"`
		} `json:"data"`
	}
	require.NoError(t, common.Unmarshal(recorder.Body.Bytes(), &body))
	require.True(t, body.Success, recorder.Body.String())
	assert.Greater(t, body.Data.ScannedAt, int64(0))
	assert.Equal(t, 7, body.Data.WindowDays)
	assert.GreaterOrEqual(t, body.Data.Candidates, 0)
	assert.GreaterOrEqual(t, body.Data.Evaluated, 0)
	assert.GreaterOrEqual(t, body.Data.Persisted, 0)
}

// 状态面板：配置摘要与概览统计一并返回。
func TestAIRiskStatusPanel(t *testing.T) {
	engine := newAIRiskTestEngine(t)
	root := createAIRiskTestUser(t, "airisk-root-status", common.RoleRootUser)
	critOwner := createAIRiskTestUser(t, "airisk-status-crit", common.RoleCommonUser)
	ackedOwner := createAIRiskTestUser(t, "airisk-status-acked", common.RoleCommonUser)

	seedAIRiskSnapshot(t, critOwner.userID, critOwner.username, 88, setting.AIRiskLevelCritical, setting.AIRiskStatusOpen, "密钥泄露")
	seedAIRiskSnapshot(t, ackedOwner.userID, ackedOwner.username, 40, setting.AIRiskLevelMedium, setting.AIRiskStatusAcked, "用量偏离")

	recorder := aiRiskDo(t, engine, http.MethodGet, "/api/ai-risk/status", root.accessToken, "")
	require.Equal(t, http.StatusOK, recorder.Code, recorder.Body.String())

	var body struct {
		Success bool `json:"success"`
		Data    struct {
			Overview struct {
				Total       int64            `json:"total"`
				Open        int64            `json:"open"`
				Acked       int64            `json:"acked"`
				Resolved    int64            `json:"resolved"`
				HighRisk    int64            `json:"high_risk"`
				LevelCounts map[string]int64 `json:"level_counts"`
			} `json:"overview"`
			Config struct {
				Enabled            bool `json:"enabled"`
				AutoDisableToken   bool `json:"auto_disable_token"`
				LevelMediumThresh  int  `json:"level_medium_threshold"`
				LevelHighThresh    int  `json:"level_high_threshold"`
				NotifyAdmins       bool `json:"notify_admins"`
				TokenHighIPThresh  int  `json:"token_high_ip_threshold"`
				ScanIntervalMinute int  `json:"scan_interval_minutes"`
			} `json:"config"`
		} `json:"data"`
	}
	require.NoError(t, common.Unmarshal(recorder.Body.Bytes(), &body))
	require.True(t, body.Success, recorder.Body.String())
	assert.Equal(t, int64(2), body.Data.Overview.Total)
	assert.Equal(t, int64(1), body.Data.Overview.Open)
	assert.Equal(t, int64(1), body.Data.Overview.Acked)
	assert.Equal(t, int64(0), body.Data.Overview.Resolved)
	assert.Equal(t, int64(1), body.Data.Overview.HighRisk)
	assert.Equal(t, int64(1), body.Data.Overview.LevelCounts[setting.AIRiskLevelCritical])
	assert.Equal(t, int64(1), body.Data.Overview.LevelCounts[setting.AIRiskLevelMedium])

	// 默认口径：只提示、不自动封禁。
	assert.False(t, body.Data.Config.AutoDisableToken, "AI 管理员绝不自动禁用密钥")
	assert.Equal(t, setting.AIRiskLevelMediumThreshold, body.Data.Config.LevelMediumThresh)
	assert.Equal(t, setting.AIRiskLevelHighThreshold, body.Data.Config.LevelHighThresh)
	assert.Equal(t, setting.AIRiskTokenHighIPThreshold, body.Data.Config.TokenHighIPThresh)
	assert.Equal(t, setting.AIRiskNormalizeInterval(setting.AIRiskScanIntervalMinutes), body.Data.Config.ScanIntervalMinute)
}
