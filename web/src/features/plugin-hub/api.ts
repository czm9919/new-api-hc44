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
 * 插件管理（hc78 · 前端 plugin-hub）。
 *
 * 消费后端插件注册表：GET /api/plugin/registry 列出所有插件域，
 * PUT /api/plugin/registry/:domain/status 启停，PUT /api/plugin/registry/:domain/config
 * 保存配置。后端由另一条线实现（pkg/pluginhub + controller/plugin_registry.go），
 * 接口未就绪（404/失败）时页面回落为「注册表未就绪」空态，不崩。
 */
import { api } from '@/lib/api'
import { requireServerSuccess } from '@/lib/server-error-message'

/** 注册表条目。title/description 可能是中英本地化映射（BCP-47 → 文本）。 */
export interface PluginRegistryEntry {
  domain: string
  title: string | Record<string, string>
  description: string | Record<string, string>
  author: string
  version: string
  enabled: boolean
  config: Record<string, unknown> | null
  installed: boolean
}

/** 列出全部插件域（管理员）。 */
export async function getPluginRegistry(): Promise<PluginRegistryEntry[]> {
  const res = await api.get('/api/plugin/registry', {
    skipErrorHandler: true,
    skipBusinessError: true,
  })
  return requireServerSuccess(res.data)?.data
}

/** 启用/停用插件域（管理员）。 */
export async function setPluginStatus(
  domain: string,
  enabled: boolean
): Promise<void> {
  const res = await api.put(
    `/api/plugin/registry/${encodeURIComponent(domain)}/status`,
    { enabled },
    { skipErrorHandler: true, skipBusinessError: true }
  )
  requireServerSuccess(res.data)
}

/** 保存插件域配置（管理员）。 */
export async function setPluginConfig(
  domain: string,
  config: Record<string, unknown>
): Promise<void> {
  const res = await api.put(
    `/api/plugin/registry/${encodeURIComponent(domain)}/config`,
    { config },
    { skipErrorHandler: true, skipBusinessError: true }
  )
  requireServerSuccess(res.data)
}
