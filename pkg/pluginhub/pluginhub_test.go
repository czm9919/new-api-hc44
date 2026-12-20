package pluginhub

import (
	"testing"

	"github.com/czm9919/delta-api/model"
	"github.com/glebarez/sqlite"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"gorm.io/gorm"
)

func setupHubTestDB(t *testing.T) {
	t.Helper()
	originalDB := model.DB
	t.Cleanup(func() { model.DB = originalDB })
	db, err := gorm.Open(sqlite.Open(":memory:"), &gorm.Config{})
	require.NoError(t, err)
	require.NoError(t, db.AutoMigrate(&model.PluginRecord{}))
	model.DB = db
}

func TestDomainCatalogMatchesFrontendDomains(t *testing.T) {
	entries := DomainCatalogEntries()
	require.Len(t, entries, 21)
	domains := make(map[string]bool, len(entries))
	for _, entry := range entries {
		assert.NotEmpty(t, entry.Domain)
		assert.Equal(t, "@hc63-plugin/"+entry.Domain, entry.Package)
		assert.NotEmpty(t, entry.Title)
		assert.NotEmpty(t, entry.TitleZh)
		assert.NotEmpty(t, entry.Version)
		domains[entry.Domain] = true
	}
	for _, domain := range []string{"chat", "playground", "subscriptions", "task-plugins", "token-risk", "accel"} {
		assert.True(t, domains[domain], "domain %s must be in the catalog", domain)
		assert.True(t, IsKnownDomain(domain))
	}
	assert.False(t, IsKnownDomain("no-such-domain"))
}

func TestSyncPluginRegistryUpsertsDisabledDefaults(t *testing.T) {
	setupHubTestDB(t)

	require.NoError(t, SyncPluginRegistry())
	records, err := model.ListPluginRecords()
	require.NoError(t, err)
	require.Len(t, records, 21)
	for _, record := range records {
		assert.False(t, record.Enabled, "fresh domains install disabled")
		assert.NotEmpty(t, record.Version)
	}

	// User state survives a re-sync; metadata refreshes.
	require.NoError(t, model.SetPluginRecordEnabled("chat", true))
	require.NoError(t, model.SetPluginRecordConfig("chat", `{"a":1}`))
	require.NoError(t, SyncPluginRegistry())
	chat, err := model.GetPluginRecord("chat")
	require.NoError(t, err)
	assert.True(t, chat.Enabled)
	assert.Equal(t, `{"a":1}`, string(chat.Config))
	assert.True(t, model.IsPluginDomainEnabled("chat"))
}

func TestHookBusEmptyDispatchAndListeners(t *testing.T) {
	hub := NewHub()

	// No listeners, no JS plugins: empty dispatch, still recorded.
	results := hub.Hook("after_order_create", map[string]any{"order_id": "o-1"})
	assert.Empty(t, results)
	history := hub.HookHistory()
	require.Len(t, history, 1)
	assert.Equal(t, "after_order_create", history[0].Name)
	assert.Equal(t, "o-1", history[0].Params["order_id"])

	// Listeners receive the hook in registration order.
	var order []string
	hub.Register("after_order_create", func(name HookName, params map[string]any) any {
		order = append(order, "a")
		return "from-a"
	})
	hub.Register("after_order_create", func(name HookName, params map[string]any) any {
		order = append(order, "b")
		panic("listener panic must not break dispatch")
	})
	results = hub.Hook("after_order_create", map[string]any{"order_id": "o-2"})
	require.Len(t, results, 2)
	assert.Equal(t, "from-a", results[0])
	assert.Nil(t, results[1])
	assert.Equal(t, []string{"a", "b"}, order)

	// Other hook names stay isolated.
	assert.Empty(t, hub.Hook("after_user_create", nil))
}

func TestHookBusIgnoresPluginsWithoutOnHook(t *testing.T) {
	hub := NewHub()
	// jsplugin.DefaultRegistry is empty in tests: the JS leg is a no-op scan.
	results := hub.Hook("before_channel_save", nil)
	assert.Empty(t, results)
	history := hub.HookHistory()
	require.Len(t, history, 1)
	assert.Equal(t, "before_channel_save", history[0].Name)
}
