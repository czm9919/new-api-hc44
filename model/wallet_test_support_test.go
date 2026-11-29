package model

import (
	"testing"

	"github.com/QuantumNous/new-api/common"
	"github.com/stretchr/testify/require"
	"gorm.io/gorm"

	"github.com/glebarez/sqlite"
)

// setupFreeQuotaTestDB 为钱包相关用例准备独立的内存库。
// 名称沿用历史（早先只服务免费额度用例），现在给所有需要 User 表的用例共用。
func setupFreeQuotaTestDB(t *testing.T) {
	t.Helper()
	db, err := gorm.Open(sqlite.Open(":memory:"), &gorm.Config{})
	require.NoError(t, err)
	require.NoError(t, db.AutoMigrate(&User{}))
	previous := DB
	DB = db
	t.Cleanup(func() { DB = previous })
	common.BatchUpdateEnabled = false
}
