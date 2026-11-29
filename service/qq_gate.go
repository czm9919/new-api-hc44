package service

import (
	"crypto/subtle"
	"strings"

	"github.com/QuantumNous/new-api/model"
)

// QQ 机器人接入（v1.1.0 M2）
//
// 绑定动作在配套 AstrBot 机器人侧完成，面板只负责生成一次性绑定码。
// 机器人与站点之间用服务令牌鉴权：令牌未配置时 /api/qq/agent/* 全部拒绝，
// 默认关闭，避免接口裸奔。

const (
	// QQAgentTokenOptionKey AstrBot 机器人调用绑定接口的服务令牌。
	QQAgentTokenOptionKey = "qq_agent_token"
)

// GetQQAgentToken 读取机器人服务令牌。
func GetQQAgentToken() string {
	v, err := model.GetOptionValue(QQAgentTokenOptionKey)
	if err != nil {
		return ""
	}
	return strings.TrimSpace(v)
}

// QQAgentEnabled 机器人接入是否已配置（未配置=关闭）。
func QQAgentEnabled() bool {
	return GetQQAgentToken() != ""
}

// CheckQQAgentToken 校验机器人服务令牌（常数时间比较，避免时序侧信道）。
func CheckQQAgentToken(provided string) bool {
	expected := GetQQAgentToken()
	if expected == "" {
		return false
	}
	got := strings.TrimSpace(provided)
	if len(got) != len(expected) {
		return false
	}
	return subtle.ConstantTimeCompare([]byte(got), []byte(expected)) == 1
}

// MaskQQ 打码展示 QQ 号：保留前 3 位与后 2 位，中间用 * 填充。
func MaskQQ(qq string) string {
	runes := []rune(qq)
	if len(runes) <= 5 {
		return strings.Repeat("*", len(runes))
	}
	return string(runes[:3]) + strings.Repeat("*", len(runes)-5) + string(runes[len(runes)-2:])
}
