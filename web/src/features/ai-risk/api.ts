/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
GNU Affero General Public License for more details.

You should have received a copy of the GNU Affero General Public License
along with this program. If not, see <https://www.gnu.org/licenses/>.

For commercial licensing, please contact support@quantumnous.com
*/
/*
 * AI 管理员风控（/ai-risk）前端类型与接口。
 *
 * 后端口径：规则聚合打分（token 泄露 30 / 违规内容 30 / 用量异常 25 /
 * 登录撞库 20，封顶 100），按阈值映射成 low/medium/high/critical 四档，
 * 只产出「风险提示 + 处置建议」。真正的封禁动作（禁用风险密钥、解除登录锁定）
 * 全部由管理员在后台手动点按钮触发，`auto_disable_token` 恒为 false。
 *
 * 前端只负责读结果、发扫描、发处置请求；不做任何打分判断。
 */
import { api } from '@/lib/api'
import { requireServerSuccess } from '@/lib/server-error-message'

/** 单个风险信号。`type` 见 AIRiskSignal* 常量。 */
export interface AIRiskSignal {
  /** token_leak / violation / login_brute / quota_anomaly / llm_recheck */
  type: string
  /** 该信号的满分权重（30/30/20/25/25）。 */
  score: number
  title: string
  detail: string
  data?: Record<string, unknown>
}

/** 风险快照：每个用户最多一条，扫描时 upsert。 */
export interface AIRiskSnapshot {
  id: number
  user_id: number
  username: string
  /** 0-100 累计风险分。 */
  score: number
  /** low / medium / high / critical */
  level: string
  /** open / acked / resolved */
  status: string
  /** 后端存的 JSON 字符串，前端用 signals_parsed 即可。 */
  signals: string
  suggestion: string
  summary: string
  acked_by: number
  acked_at: number
  resolved_by: number
  resolved_at: number
  window_days: number
  generated_at: number
  updated_at: number
}

/** 列表/详情返回的视图：快照 + 解析后的信号 + 处置次数。 */
export interface AIRiskSnapshotView extends AIRiskSnapshot {
  signals_parsed: AIRiskSignal[]
  action_count: number
}

/** 处置历史单条记录。 */
export interface AIRiskAction {
  id: number
  user_id: number
  username: string
  /** ack / resolve / disable_token / unlock_login */
  action: string
  operator_id: number
  operator: string
  score: number
  level: string
  reason: string
  detail: string
  created_at: number
}

/** 状态面板的聚合统计。 */
export interface AIRiskOverview {
  total: number
  open: number
  acked: number
  resolved: number
  level_counts: Record<string, number>
  signal_counts: Record<string, number>
  high_risk: number
  generated_at: number
}

/** 后端生效配置（只读回显，页面用它把「不自动封禁」讲清楚）。 */
export interface AIRiskConfig {
  enabled: boolean
  scan_interval_minutes: number
  window_days: number
  max_users_per_run: number
  signal_token_enabled: boolean
  signal_vguard_enabled: boolean
  signal_login_enabled: boolean
  signal_quota_enabled: boolean
  token_multi_ip_threshold: number
  token_high_ip_threshold: number
  /** 字符串形式回显，后端用 float 存储。 */
  quota_multiplier: string
  level_medium_threshold: number
  level_high_threshold: number
  level_critical_threshold: number
  notify_admins: boolean
  notify_user: boolean
  auto_disable_token: boolean
  snapshot_retention_days: number
  llm_recheck: boolean
}

/** 一轮巡检的结果。 */
export interface AIRiskScanResult {
  scanned_at: number
  window_days: number
  candidates: number
  evaluated: number
  risky: number
  persisted: number
  notify_admin: number
  notify_user: number
  duration_ms: number
  top_risks: AIRiskEvaluation[]
}

/** 单个用户的评估结果（扫描结果里的 top_risks 项）。 */
export interface AIRiskEvaluation {
  user_id: number
  username: string
  score: number
  level: string
  signals: AIRiskSignal[]
  suggestion: string
  summary: string
  window_days: number
  evaluated_at: number
}

/** 列表查询参数：后端把分页参数叫 `p` / `page_size`。 */
export interface AIRiskListParams {
  page?: number
  pageSize?: number
  /** 模糊匹配 username 或 summary。 */
  keyword?: string
  level?: string
  status?: string
  minScore?: number
  userId?: number
}

export interface AIRiskListResult {
  items: AIRiskSnapshotView[]
  total: number
  page: number
  page_size: number
}

export interface AIRiskDetailResult {
  snapshot: AIRiskSnapshotView
  actions: AIRiskAction[]
  action_total: number
}

/** 风险等级选项（与后端 setting 常量一致）。 */
export const AI_RISK_LEVEL_OPTIONS = [
  { value: 'all', labelKey: 'All levels' },
  { value: 'critical', labelKey: 'Critical' },
  { value: 'high', labelKey: 'High' },
  { value: 'medium', labelKey: 'Medium' },
  { value: 'low', labelKey: 'Low' },
] as const

/** 处理状态选项。 */
export const AI_RISK_STATUS_OPTIONS = [
  { value: 'all', labelKey: 'All statuses' },
  { value: 'open', labelKey: 'Open' },
  { value: 'acked', labelKey: 'Acknowledged' },
  { value: 'resolved', labelKey: 'Resolved' },
] as const

/** 每页条数（后端上限 100）。 */
export const AI_RISK_PAGE_SIZE = 20

function toQuery(params: AIRiskListParams): Record<string, string | number> {
  const query: Record<string, string | number> = {
    p: params.page && params.page > 0 ? params.page : 1,
    page_size: params.pageSize && params.pageSize > 0 ? params.pageSize : AI_RISK_PAGE_SIZE,
  }
  if (params.keyword) query.keyword = params.keyword
  if (params.level && params.level !== 'all') query.level = params.level
  if (params.status && params.status !== 'all') query.status = params.status
  if (params.minScore && params.minScore > 0) query.min_score = params.minScore
  if (params.userId && params.userId > 0) query.user_id = params.userId
  return query
}

/** 状态面板：概览 + 生效配置。 */
export async function getAIRiskStatus(): Promise<{
  overview: AIRiskOverview
  config: AIRiskConfig
}> {
  const res = await api.get('/api/ai-risk/status')
  return requireServerSuccess(res.data)?.data
}

/** 风险用户列表：分数降序，支持等级/状态/分数/关键词筛选。 */
export async function getAIRiskList(
  params: AIRiskListParams = {}
): Promise<AIRiskListResult> {
  const res = await api.get('/api/ai-risk/list', { params: toQuery(params) })
  return requireServerSuccess(res.data)?.data
}

/** 单用户详情：快照 + 信号明细 + 处置历史（后端取最近 50 条）。 */
export async function getAIRiskDetail(
  userId: number
): Promise<AIRiskDetailResult> {
  const res = await api.get(`/api/ai-risk/user/${userId}`)
  return requireServerSuccess(res.data)?.data
}

/** 跨用户处置历史（可按 user_id 过滤）。 */
export async function getAIRiskActions(
  params: { userId?: number; page?: number; pageSize?: number } = {}
): Promise<AIRiskListResult & { items: AIRiskAction[] }> {
  const query: Record<string, string | number> = {
    p: params.page && params.page > 0 ? params.page : 1,
    page_size: params.pageSize && params.pageSize > 0 ? params.pageSize : 50,
  }
  if (params.userId && params.userId > 0) query.user_id = params.userId
  const res = await api.get('/api/ai-risk/actions', { params: query })
  return requireServerSuccess(res.data)?.data
}

/** 手动触发一轮巡检（不受 AIScanEnabled 开关限制）。 */
export async function postAIRiskScan(): Promise<AIRiskScanResult> {
  const res = await api.post('/api/ai-risk/scan', {})
  return requireServerSuccess(res.data)?.data
}

/** 标记已知悉：只改状态，不改风险分。 */
export async function postAIRiskAck(
  userId: number
): Promise<{ user_id: number; status: string }> {
  const res = await api.post(`/api/ai-risk/user/${userId}/ack`, {})
  return requireServerSuccess(res.data)?.data
}

/** 标记已处置：从待处理列表移除。 */
export async function postAIRiskResolve(
  userId: number
): Promise<{ user_id: number; status: string }> {
  const res = await api.post(`/api/ai-risk/user/${userId}/resolve`, {})
  return requireServerSuccess(res.data)?.data
}

/**
 * 一键禁用该用户的启用中风险密钥。
 * token_ids 省略时由后端按窗口内风险报告挑选（跳过无标记与 low）。
 */
export async function postAIRiskDisableToken(
  userId: number,
  payload: { tokenIds?: number[]; reason?: string } = {}
): Promise<{ user_id: number; disabled_token_ids: number[]; count: number }> {
  const body: { token_ids?: number[]; reason?: string } = {}
  if (payload.tokenIds && payload.tokenIds.length > 0) {
    body.token_ids = payload.tokenIds
  }
  if (payload.reason) body.reason = payload.reason
  const res = await api.post(`/api/ai-risk/user/${userId}/disable-token`, body)
  return requireServerSuccess(res.data)?.data
}

/** 解除该用户的登录失败锁定。 */
export async function postAIRiskUnlockLogin(
  userId: number
): Promise<{ user_id: number; username: string; was_locked_seconds: number }> {
  const res = await api.post(`/api/ai-risk/user/${userId}/unlock-login`, {})
  return requireServerSuccess(res.data)?.data
}