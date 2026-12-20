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
import { useMemo } from 'react'

import { usePluginModule } from '@/hooks/use-plugin-module'

import {
  formatLatency,
  formatThroughput,
  formatUptimePct,
  getSuccessRateColor,
  getSuccessRateDotClass,
  getSuccessRateLevel,
  getSuccessRateTextClass,
  type PerfFormat,
} from './perf-format'

const FALLBACK: PerfFormat = {
  formatThroughput,
  formatLatency,
  formatUptimePct,
  getSuccessRateLevel: (rate) => getSuccessRateLevel(rate) as string,
  getSuccessRateTextClass,
  getSuccessRateDotClass,
  getSuccessRateColor,
}

/**
 * hc77 插件化：性能格式化函数的条件加载。
 *
 * 插件（@hc63-plugin/performance-metrics）加载成功后用插件版本，
 * 未加载/未安装时用上面的降级实现（逻辑一致），UI 行为不变。
 */
export function usePerfFormat(): PerfFormat {
  const mod = usePluginModule('performance-metrics')
  return useMemo<PerfFormat>(() => {
    if (!mod) return FALLBACK
    const pick = (name: string, fallback: unknown) =>
      typeof mod[name] === 'function' ? mod[name] : fallback
    return {
      formatThroughput: pick('formatThroughput', FALLBACK.formatThroughput) as PerfFormat['formatThroughput'],
      formatLatency: pick('formatLatency', FALLBACK.formatLatency) as PerfFormat['formatLatency'],
      formatUptimePct: pick('formatUptimePct', FALLBACK.formatUptimePct) as PerfFormat['formatUptimePct'],
      getSuccessRateLevel: pick('getSuccessRateLevel', FALLBACK.getSuccessRateLevel) as PerfFormat['getSuccessRateLevel'],
      getSuccessRateTextClass: pick('getSuccessRateTextClass', FALLBACK.getSuccessRateTextClass) as PerfFormat['getSuccessRateTextClass'],
      getSuccessRateDotClass: pick('getSuccessRateDotClass', FALLBACK.getSuccessRateDotClass) as PerfFormat['getSuccessRateDotClass'],
      getSuccessRateColor: pick('getSuccessRateColor', FALLBACK.getSuccessRateColor) as PerfFormat['getSuccessRateColor'],
    }
  }, [mod])
}
