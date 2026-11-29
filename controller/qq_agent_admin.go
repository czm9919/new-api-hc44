package controller

import (
	"errors"
	"net/http"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/service"

	"github.com/gin-gonic/gin"
)

// QQ 机器人接入配置（管理端）
//
// 机器人用自己的服务令牌调用 /api/qq/agent/*，令牌只写不读，接口永远不回显明文。

// QQAgentSettingsRequest 机器人接入配置的写入体。
type QQAgentSettingsRequest struct {
	// AgentToken 新令牌；留空表示不修改。
	AgentToken string `json:"agent_token"`
	// ClearToken 显式撤销令牌（与 AgentToken 互斥）。
	ClearToken bool `json:"clear_token"`
}

// AdminGetQQAgentSettings 管理端读取机器人接入配置 + 运营概览。
func AdminGetQQAgentSettings(c *gin.Context) {
	common.ApiSuccess(c, service.GetQQAgentConfig())
}

// AdminUpdateQQAgentSettings 管理端保存机器人接入配置（令牌只写不读）。
func AdminUpdateQQAgentSettings(c *gin.Context) {
	var req QQAgentSettingsRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		common.ApiErrorStatus(c, http.StatusBadRequest,
			common.NewMessage("invalid request body"), gin.H{"code": "INVALID_REQUEST"})
		return
	}
	config, err := service.SaveQQAgentSettings(req.AgentToken, req.ClearToken)
	if err != nil {
		var invalid *service.QQAgentTokenError
		if errors.As(err, &invalid) {
			common.ApiErrorStatus(c, http.StatusBadRequest,
				common.NewMessage(invalid.Reason),
				gin.H{"code": "QQ_AGENT_TOKEN_INVALID",
					"fields": []gin.H{{"field": "agent_token", "message": invalid.Reason}}})
			return
		}
		common.ApiErrorStatus(c, http.StatusInternalServerError, err,
			gin.H{"code": "QQ_AGENT_SETTINGS_SAVE_FAILED"})
		return
	}
	common.ApiSuccess(c, config)
}

// AdminRotateQQAgentToken 一键生成并启用新令牌，明文只在这次响应里出现。
func AdminRotateQQAgentToken(c *gin.Context) {
	token, config, err := service.RotateQQAgentToken()
	if err != nil {
		common.ApiErrorStatus(c, http.StatusInternalServerError, err,
			gin.H{"code": "QQ_AGENT_TOKEN_ROTATE_FAILED"})
		return
	}
	common.ApiSuccess(c, gin.H{
		"agent_token": token,
		"config":      config,
	})
}

// AdminClearQQAgentToken 撤销令牌（绑定码接口立刻回到 503）。
func AdminClearQQAgentToken(c *gin.Context) {
	config, err := service.ClearQQAgentToken()
	if err != nil {
		common.ApiErrorStatus(c, http.StatusInternalServerError, err,
			gin.H{"code": "QQ_AGENT_SETTINGS_SAVE_FAILED"})
		return
	}
	common.ApiSuccess(c, config)
}
