package service

// AI 管理员风控 · token 风险等级补全。
//
// service/token_risk.go 只声明了 High / Medium 两档等级（low 等级在该模块里
// 用空字符串表示），AI 巡检的打分器需要显式判断「非高风险」这一档，
// 这里以同包常量补齐，避免改动既有文件。
const TokenRiskLevelLow = "low"
