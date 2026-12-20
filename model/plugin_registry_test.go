package model

import (
	"testing"

	"github.com/glebarez/sqlite"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"gorm.io/gorm"
)

func setupPluginRegistryTest(t *testing.T) {
	t.Helper()
	originalDB := DB
	t.Cleanup(func() { DB = originalDB })
	var err error
	DB, err = gorm.Open(sqlite.Open(":memory:"), &gorm.Config{})
	require.NoError(t, err)
	require.NoError(t, DB.AutoMigrate(&PluginRecord{}))
}

func TestUpsertPluginRecordsInstallsDisabled(t *testing.T) {
	setupPluginRegistryTest(t)

	require.NoError(t, UpsertPluginRecords([]PluginRecord{
		{Domain: "chat", Title: "Chat", TitleZh: "聊天", Author: "hc63", Version: "1.0.0"},
		{Domain: "lab", Title: "Lab", TitleZh: "实验室", Author: "hc63", Version: "2.0.0"},
	}))

	first, err := GetPluginRecord("chat")
	require.NoError(t, err)
	assert.False(t, first.Enabled, "a fresh domain must install disabled")
	assert.Empty(t, first.Config)

	// Enable chat, set config, then re-run the catalog sync: user state must
	// survive while metadata refreshes.
	require.NoError(t, SetPluginRecordEnabled("chat", true))
	require.NoError(t, SetPluginRecordConfig("chat", `{"a":1}`))
	require.NoError(t, UpsertPluginRecords([]PluginRecord{
		{Domain: "chat", Title: "Chat v2", TitleZh: "聊天2", Author: "hc63", Version: "1.1.0"},
	}))

	refreshed, err := GetPluginRecord("chat")
	require.NoError(t, err)
	assert.True(t, refreshed.Enabled)
	assert.Equal(t, `{"a":1}`, string(refreshed.Config))
	assert.Equal(t, "1.1.0", refreshed.Version)
	assert.Equal(t, "Chat v2", refreshed.Title)

	assert.True(t, IsPluginDomainEnabled("chat"))
	assert.False(t, IsPluginDomainEnabled("lab"))
	assert.False(t, IsPluginDomainEnabled("no-such-domain"))

	records, err := ListPluginRecords()
	require.NoError(t, err)
	require.Len(t, records, 2)
	assert.Equal(t, "chat", records[0].Domain, "list is ordered by domain")
}

func TestSetPluginRecordEnabledUnknownDomain(t *testing.T) {
	setupPluginRegistryTest(t)
	require.Error(t, SetPluginRecordEnabled("missing", true))
	require.Error(t, SetPluginRecordConfig("missing", "{}"))
}
