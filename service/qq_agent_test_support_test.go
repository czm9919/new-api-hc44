package service

import (
	"path/filepath"
	"testing"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/model"
	"github.com/stretchr/testify/require"
	"gorm.io/gorm"

	"github.com/glebarez/sqlite"
)

// setupAgentTestDB 为 QQ 机器人配置用例准备独立临时库。
// 用临时文件而不是 :memory:：内存库按连接隔离，并发用例会拿到不同的库。
func setupAgentTestDB(t *testing.T) {
	t.Helper()
	dsn := filepath.Join(t.TempDir(), "qq-agent-test.db") +
		"?_pragma=busy_timeout(5000)&_pragma=journal_mode(WAL)"
	db, err := gorm.Open(sqlite.Open(dsn), &gorm.Config{})
	require.NoError(t, err)
	require.NoError(t, db.AutoMigrate(&model.User{}, &model.Option{}, &model.QQBindCode{}, &model.SystemTask{}, &model.SystemTaskLock{}))
	previous := model.DB
	model.DB = db
	previousMap := common.OptionMap
	common.OptionMap = make(map[string]string)
	if sqlDB, dbErr := db.DB(); dbErr == nil {
		t.Cleanup(func() { _ = sqlDB.Close() })
	}
	t.Cleanup(func() {
		model.DB = previous
		common.OptionMap = previousMap
	})
	common.BatchUpdateEnabled = false
}

// createAgentTestUser 建一个可绑定的普通用户，供机器人配置用例使用。
func createAgentTestUser(t *testing.T, username string) *model.User {
	t.Helper()
	user := &model.User{
		Username: username,
		Password: "hashed-password",
		Status:   common.UserStatusEnabled,
		Role:     common.RoleCommonUser,
		AffCode:  "aff-" + username,
	}
	require.NoError(t, model.DB.Create(user).Error)
	return user
}
