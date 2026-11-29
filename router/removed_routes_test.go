package router

import (
	"testing"

	"github.com/gin-gonic/gin"
	"github.com/stretchr/testify/assert"
)

// hc61 起免费余额体系整体下线：签到与大转盘路由必须不再注册，
// 否则前端删了入口、后端还留着接口，等于藏起来的后门。
func TestFreeQuotaRoutesAreGone(t *testing.T) {
	gin.SetMode(gin.TestMode)
	engine := gin.New()
	SetApiRouter(engine)

	registered := make(map[string]bool)
	for _, r := range engine.Routes() {
		registered[r.Method+" "+r.Path] = true
	}
	for _, gone := range []string{
		"GET /api/user/checkin",
		"POST /api/user/checkin",
		"GET /api/user/lottery",
		"POST /api/user/lottery/spin",
		"GET /api/user/lottery/records",
		"GET /api/user/lottery/settings",
		"POST /api/qq/agent/checkin",
	} {
		assert.False(t, registered[gone], "%s should no longer be registered", gone)
	}
	assert.True(t, registered["GET /api/user/qq/agent/settings"], "QQ agent settings must stay registered")
}
