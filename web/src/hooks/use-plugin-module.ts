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
import { useEffect, useState } from 'react'

/**
 * hc77 插件化：同步消费插件域导出的 React hook。
 *
 * 附加功能域拆到独立插件仓库后，主站通过动态 import('@hc63-plugin/<域>')
 * 条件加载。格式化函数这类「随时要用」的导出没法每处都写 async，统一
 * 在这里加载一次并缓存；插件未安装时模块为 null，调用方自行降级。
 */
const moduleCache = new Map<string, Promise<Record<string, unknown> | null>>()

// hc78 插件注册表：应用启动时 fetch /api/plugin/registry 后把被禁用的域
// 注入这里。被禁用的域即使插件包存在也不加载，loadPluginModule 直接
// resolve(null)，调用方走 PluginNotInstalled 占位页。
const disabledDomains = new Set<string>()

export function setDisabledDomains(list: string[]): void {
  disabledDomains.clear()
  for (const domain of list) disabledDomains.add(domain)
}

export function isDomainDisabled(domain: string): boolean {
  return disabledDomains.has(domain)
}

function loadPluginModule(domain: string): Promise<Record<string, unknown> | null> {
  if (disabledDomains.has(domain)) {
    return Promise.resolve(null)
  }
  let cached = moduleCache.get(domain)
  if (!cached) {
    cached = import(`@hc63-plugin/${domain}`)
      .then((mod) => mod as Record<string, unknown>)
      .catch(() => null)
    moduleCache.set(domain, cached)
  }
  return cached
}

export function usePluginModule(domain: string): Record<string, unknown> | null {
  const [mod, setMod] = useState<Record<string, unknown> | null>(null)
  useEffect(() => {
    let cancelled = false
    void loadPluginModule(domain).then((m) => {
      if (!cancelled) setMod(m)
    })
    return () => {
      cancelled = true
    }
  }, [domain])
  return mod
}
