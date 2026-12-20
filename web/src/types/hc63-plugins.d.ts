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

/**
 * hc77 插件化：附加功能域类型声明。
 *
 * 插件实体（React 组件、API 函数）在独立仓库 delta-api-plugins 中实现；
 * 这里的声明只描述主站消费插件时的契约面。运行时插件包可能不存在
 * （主站纯净安装），动态 import 的调用方需自行 catch——因此所有声明
 * 都必须是「类型上永远存在」的，缺失校验推迟到运行时。
 */
declare module '@hc63-plugin/performance-metrics' {
  export type PerformanceSummary = {
    avg_latency_ms: number
    success_rate: number
    avg_tps: number
  }
  export type PerformanceSeriesPoint = {
    ts: number
    avg_ttft_ms: number
    avg_latency_ms: number
    success_rate: number
    avg_tps: number
  }
  export type PerformanceGroup = {
    group: string
    avg_ttft_ms: number
    avg_latency_ms: number
    success_rate: number
    avg_tps: number
    series: PerformanceSeriesPoint[]
  }
  export type SuccessRatePoint = { ts: number; success_rate: number }
  export type PerfModelSummary = {
    model_name: string
    avg_latency_ms: number
    success_rate: number
    avg_tps: number
    recent_success_series?: SuccessRatePoint[]
    request_count?: number
  }
  export type PerformanceMetricsData = {
    success: boolean
    message?: string
    data: {
      summary?: PerformanceSummary | null
      series?: PerformanceSeriesPoint[]
      window_start?: number
      window_end?: number
      model_name: string
      series_schema?: string
      groups: PerformanceGroup[]
    }
  }
  export type PerfSummaryAllData = {
    success: boolean
    message?: string
    data: {
      summary?: PerformanceSummary | null
      window_start?: number
      window_end?: number
      models: PerfModelSummary[]
      recent_success_series?: Record<string, SuccessRatePoint[]>
    }
  }
  export function getPerfMetricsSummary(
    hours?: number,
    recentModels?: string[]
  ): Promise<PerfSummaryAllData>
  export function getPerfMetrics(
    modelName: string,
    hours?: number
  ): Promise<PerformanceMetricsData>
  export function formatThroughput(tps: number): string
  export function formatLatency(ms: number): string
  export function formatUptimePct(pct: number): string
  export function getSuccessRateLevel(rate: number): string
  export function getSuccessRateTextClass(rate: number): string
  export function getSuccessRateDotClass(rate: number): string
  export function getSuccessRateColor(rate: number): string
}
declare module '@hc63-plugin/chat' {
  import type { ComponentType } from 'react'
  export const ChatRouteComponent: ComponentType<{ chatId: string }>
  export const Chat2LinkPage: ComponentType
  export type ChatLinkType = 'web' | 'custom-protocol' | 'fluent'
  export type ChatPreset = {
    id: string
    name: string
    url: string
    type: ChatLinkType
  }
  export function parseChatConfig(raw: unknown): ChatPreset[]
  export function chatLinkRequiresApiKey(url: string): boolean
  export function resolveChatUrl(params: {
    template: string
    apiKey?: string
    serverAddress: string
  }): string
  export function fetchActiveChatKey(): Promise<string>
  export function sendToFluent(apiKey: string, serverAddress?: string): boolean
}
declare module '@hc63-plugin/playground' {
  import type { ComponentType } from 'react'
  export const PlaygroundPage: ComponentType
}
declare module '@hc63-plugin/subscriptions' {
  import type { ComponentType } from 'react'
  export const SubscriptionsPage: ComponentType
}
declare module '@hc63-plugin/task-plugins' {
  import type { ComponentType } from 'react'
  export type PluginKind = 'task' | 'provider' | 'transform'
  export const TaskPluginsPage: ComponentType<{
    kind?: PluginKind
    onKindChange: (kind: PluginKind) => void
  }>
}
