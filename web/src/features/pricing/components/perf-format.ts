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
 * hc77 插件化：性能指标格式化的降级实现。
 *
 * 真正的实现拆到插件仓库（@hc63-plugin/performance-metrics）；主站在
 * 插件加载完成前、或插件未安装时用这里的兜底版本，保证 UI 不因缺
 * 格式函数而崩溃。加载成功后 usePerfFormat 会切回插件版本。
 */
export function formatThroughput(tps: number): string {
  if (!Number.isFinite(tps) || tps <= 0) return '—'
  if (tps >= 1_000) return `${(tps / 1_000).toFixed(1)}K t/s`
  return `${tps.toFixed(tps < 10 ? 2 : 1)} t/s`
}

export function formatLatency(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return '—'
  if (ms >= 1_000) return `${(ms / 1_000).toFixed(2)}s`
  return `${Math.round(ms)}ms`
}

export function formatUptimePct(pct: number): string {
  if (!Number.isFinite(pct)) return '—'
  return `${pct.toFixed(2)}%`
}

export type PerfRateLevel =
  | 'excellent'
  | 'good'
  | 'warning'
  | 'critical'
  | 'unknown'

export function getSuccessRateLevel(rate: number): PerfRateLevel {
  if (!Number.isFinite(rate)) return 'unknown'
  if (rate >= 100) return 'excellent'
  if (rate >= 90) return 'good'
  if (rate >= 70) return 'warning'
  return 'critical'
}

const TEXT_CLASS: Record<PerfRateLevel, string> = {
  excellent: 'text-emerald-600 dark:text-emerald-400',
  good: 'text-emerald-500 dark:text-emerald-300',
  warning: 'text-amber-600 dark:text-amber-400',
  critical: 'text-red-600 dark:text-red-400',
  unknown: 'text-muted-foreground',
}

const DOT_CLASS: Record<PerfRateLevel, string> = {
  excellent: 'bg-emerald-500',
  good: 'bg-emerald-400',
  warning: 'bg-amber-500',
  critical: 'bg-red-500',
  unknown: 'bg-muted-foreground',
}

const HEX_COLOR: Record<PerfRateLevel, string> = {
  excellent: '#10b981',
  good: '#34d399',
  warning: '#f59e0b',
  critical: '#ef4444',
  unknown: '#9ca3af',
}

export function getSuccessRateTextClass(rate: number): string {
  return TEXT_CLASS[getSuccessRateLevel(rate)]
}

export function getSuccessRateDotClass(rate: number): string {
  return DOT_CLASS[getSuccessRateLevel(rate)]
}

export function getSuccessRateColor(rate: number): string {
  return HEX_COLOR[getSuccessRateLevel(rate)]
}

export type SuccessRatePoint = { ts: number; success_rate: number }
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


export type PerfSummaryShape = {
  success: boolean
  message?: string
  data: {
    summary?: {
      avg_latency_ms: number
      success_rate: number
      avg_tps: number
    } | null
    window_start?: number
    window_end?: number
    models: {
      model_name: string
      avg_latency_ms: number
      success_rate: number
      avg_tps: number
      recent_success_series?: SuccessRatePoint[]
      request_count?: number
    }[]
    recent_success_series?: Record<string, SuccessRatePoint[]>
  }
}

export type PerfMetricsShape = {
  success: boolean
  message?: string
  data: {
    summary?: {
      avg_latency_ms: number
      success_rate: number
      avg_tps: number
    } | null
    series?: {
      ts: number
      avg_ttft_ms: number
      avg_latency_ms: number
      success_rate: number
      avg_tps: number
    }[]
    window_start?: number
    window_end?: number
    model_name: string
    series_schema?: string
    groups: {
      group: string
      avg_ttft_ms: number
      avg_latency_ms: number
      success_rate: number
      avg_tps: number
      series: {
        ts: number
        avg_ttft_ms: number
        avg_latency_ms: number
        success_rate: number
        avg_tps: number
      }[]
    }[]
  }
}

export interface PerfFormat {
  formatThroughput: (tps: number) => string
  formatLatency: (ms: number) => string
  formatUptimePct: (pct: number) => string
  getSuccessRateLevel: (rate: number) => string
  getSuccessRateTextClass: (rate: number) => string
  getSuccessRateDotClass: (rate: number) => string
  getSuccessRateColor: (rate: number) => string
}
