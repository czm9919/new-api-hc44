package controller

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/czm9919/delta-api/model"
	"github.com/czm9919/delta-api/pkg/pluginhub"
	"github.com/gin-gonic/gin"
	"github.com/glebarez/sqlite"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"gorm.io/gorm"
)

func setupPluginRegistryControllerTest(t *testing.T) *gin.Engine {
	t.Helper()
	gin.SetMode(gin.TestMode)
	previousDB := model.DB
	t.Cleanup(func() { model.DB = previousDB })
	db, err := gorm.Open(sqlite.Open(":memory:"), &gorm.Config{})
	require.NoError(t, err)
	require.NoError(t, db.AutoMigrate(&model.PluginRecord{}))
	model.DB = db
	require.NoError(t, pluginhub.SyncPluginRegistry())

	router := gin.New()
	group := router.Group("/api/plugin/registry")
	{
		group.GET("", GetPluginRegistry)
		group.PUT("/:domain/status", SetPluginRegistryStatus)
		group.PUT("/:domain/config", SetPluginRegistryConfig)
		group.POST("/hook", DispatchPluginHook)
	}
	return router
}

func pluginRegistryRequest(t *testing.T, router http.Handler, method, path, body string) map[string]any {
	t.Helper()
	request := httptest.NewRequest(method, path, strings.NewReader(body))
	request.Header.Set("Content-Type", "application/json")
	response := httptest.NewRecorder()
	router.ServeHTTP(response, request)
	var payload map[string]any
	require.NoError(t, json.Unmarshal(response.Body.Bytes(), &payload))
	return payload
}

func TestGetPluginRegistryListsCatalog(t *testing.T) {
	router := setupPluginRegistryControllerTest(t)
	payload := pluginRegistryRequest(t, router, http.MethodGet, "/api/plugin/registry", "")
	assert.Equal(t, true, payload["success"])
	items := payload["data"].([]any)
	assert.Len(t, items, 21)
	first := items[0].(map[string]any)
	assert.False(t, first["enabled"].(bool), "catalog domains install disabled")
	assert.Equal(t, true, first["installed"].(bool), "catalog domains are the installed surface")
	assert.Equal(t, "accel", first["domain"])
	title := first["title"].(map[string]any)
	assert.Equal(t, "加速专线", title["zh"])
	// config is absent until a console save: decoded null, not {}.
	assert.Nil(t, first["config"], "fresh config must be null")
}

func TestSetPluginRegistryStatusAndConfig(t *testing.T) {
	router := setupPluginRegistryControllerTest(t)

	payload := pluginRegistryRequest(t, router, http.MethodPut, "/api/plugin/registry/chat/status", `{"enabled":true}`)
	assert.Equal(t, true, payload["success"])
	assert.True(t, model.IsPluginDomainEnabled("chat"))

	payload = pluginRegistryRequest(t, router, http.MethodPut, "/api/plugin/registry/chat/config", `{"config":{"theme":"dark","limit":5}}`)
	assert.Equal(t, true, payload["success"])
	record, err := model.GetPluginRecord("chat")
	require.NoError(t, err)
	assert.JSONEq(t, `{"theme":"dark","limit":5}`, string(record.Config))

	payload = pluginRegistryRequest(t, router, http.MethodGet, "/api/plugin/registry", "")
	items := payload["data"].([]any)
	var chatEntry map[string]any
	for _, item := range items {
		entry := item.(map[string]any)
		if entry["domain"] == "chat" {
			chatEntry = entry
			break
		}
	}
	require.NotNil(t, chatEntry)
	assert.Equal(t, true, chatEntry["enabled"].(bool))
	config := chatEntry["config"].(map[string]any)
	assert.Equal(t, "dark", config["theme"])
	assert.Equal(t, float64(5), config["limit"])

	payload = pluginRegistryRequest(t, router, http.MethodPut, "/api/plugin/registry/chat/status", `{"enabled":false}`)
	assert.Equal(t, true, payload["success"])
	assert.False(t, model.IsPluginDomainEnabled("chat"))

	// Unknown domain is rejected.
	payload = pluginRegistryRequest(t, router, http.MethodPut, "/api/plugin/registry/no-such/status", `{"enabled":true}`)
	assert.Equal(t, false, payload["success"])
}

func TestDispatchPluginHookEndpoint(t *testing.T) {
	router := setupPluginRegistryControllerTest(t)
	payload := pluginRegistryRequest(t, router, http.MethodPost, "/api/plugin/registry/hook", `{"name":"after_order_create","params":{"order_id":"o-9"}}`)
	assert.Equal(t, true, payload["success"])
	data := payload["data"].(map[string]any)
	assert.Equal(t, "after_order_create", data["name"])
	// No Go listeners and no JS plugins export onHook yet: empty dispatch.
	assert.Empty(t, data["results"].([]any))
}
