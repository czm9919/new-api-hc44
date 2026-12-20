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
import type * as React from 'react'

import { usePluginModule } from '@/hooks/use-plugin-module'

/**
 * hc77 插件化：task-plugins 域拆到独立插件仓库后的主站消费桥。
 *
 * channels / request-processing / usage-logs / pricing / system-settings
 * 深度依赖插件图标、请求插件配置表单与 API，这里把插件模块包成同步
 * 可用的 hook：插件未安装（mod 为 null）时给出「空实现」降级——
 * API 调用返回空数据、对话框与表单不渲染、标签常量为空表。
 */

export type PluginKind = 'task' | 'provider' | 'transform'

export type TaskPluginOptionLike = {
  key: string
  name: string
  name_i18n?: LocalizedTextValue | null
  models: string[]
  [k: string]: unknown
}

export type PluginIconInput = {
  icon?: string
  channelTypes?: number[] | null
  key: string
  name?: string
  hasIcon?: boolean
  iconSrc?: string
}

export type LocalizedTextValue = string | Record<string, string>

export type RequestPluginConfigField = {
  type: 'string' | 'number' | 'integer' | 'boolean' | 'array' | 'object'
  title: LocalizedTextValue
  description?: LocalizedTextValue
  default?: unknown
  examples?: unknown[]
  enum?: (string | number)[]
  enumTitles?: LocalizedTextValue[]
  minimum?: number
  maximum?: number
  unit?: 'byte' | 'pixel' | 'character' | 'second'
  visibleWhen?: Record<string, (string | number | boolean)[]>
  minLength?: number
  maxLength?: number
  pattern?: string
  format?: 'textarea' | 'keywords' | 'regex' | 'json' | 'url' | 'password'
  items?: RequestPluginConfigField
  minItems?: number
  maxItems?: number
  uniqueItems?: boolean
  properties?: Record<string, RequestPluginConfigField>
  required?: string[]
  additionalProperties?: RequestPluginConfigField
}

export type RequestPluginConfigSchema = {
  type: 'object'
  properties: Record<string, RequestPluginConfigField>
  required?: string[]
}

export type RequestPluginSample = {
  name: LocalizedTextValue
  lang?: string
  format: 'openai' | 'openai_responses' | 'claude' | 'gemini'
  body: Record<string, unknown>
  reply?: string
}

export type RequestPluginInstance = {
  id: string
  name: string
  plugin: string
  enabled: boolean
  global: boolean
  groups: string[]
  models: string[]
  config: Record<string, unknown>
}

export type RequestPluginConfigDraft = Record<string, unknown>

export type RequestPluginFieldError = {
  message: string
  kind?: string
}

export type TaskPluginsApi = {
  PluginIcon: (props: {
    plugin: PluginIconInput
    size?: number
  }) => React.ReactElement | null
  localizedPluginName: (
    plugin: { name: string; name_i18n?: unknown },
    language: string
  ) => string
  REQUEST_PLUGIN_STAGE_LABELS: Record<string, string>
  REQUEST_PLUGIN_EFFORT_LABELS: Record<string, string>
  REQUEST_PLUGIN_OPTIONS_QUERY_KEY: readonly unknown[]
  REQUEST_PLUGIN_INSTANCES_QUERY_KEY: readonly unknown[]
  listRequestPluginOptions: () => Promise<TaskPluginOptionLike[]>
  listRequestPluginInstances: () => Promise<RequestPluginInstance[]>
  saveRequestPluginInstances: (
    instances: RequestPluginInstance[]
  ) => Promise<RequestPluginInstance[]>
  RequestPluginConfigForm: (props: {
    pluginKey: string
    schema?: RequestPluginConfigSchema
    draft: RequestPluginConfigDraft
    errors: Record<string, RequestPluginFieldError>
    showAllErrors?: boolean
    disabled?: boolean
    models?: string[]
    onChange: (draft: RequestPluginConfigDraft) => void
  }) => React.ReactElement | null
  RequestPluginDryRunDialog: (props: Record<string, unknown>) => React.ReactElement | null
  RequestPluginInstanceEditor: (props: Record<string, unknown>) => React.ReactElement | null
  toRequestPluginConfigDraft: (
    schema:
      | { properties?: Record<string, RequestPluginConfigField>; required?: string[] }
      | undefined,
    config: Record<string, unknown>
  ) => RequestPluginConfigDraft
  fromRequestPluginConfigDraft: (
    schema:
      | { properties?: Record<string, RequestPluginConfigField>; required?: string[] }
      | undefined,
    draft: RequestPluginConfigDraft,
    prefix?: string
  ) => {
    config: Record<string, unknown>
    errors: Record<string, RequestPluginFieldError>
  }
}

const FALLBACK: TaskPluginsApi = {
  PluginIcon: () => null,
  localizedPluginName: (plugin) => plugin?.name ?? '',
  REQUEST_PLUGIN_STAGE_LABELS: {},
  REQUEST_PLUGIN_EFFORT_LABELS: {},
  REQUEST_PLUGIN_OPTIONS_QUERY_KEY: ['request-plugin-options'],
  REQUEST_PLUGIN_INSTANCES_QUERY_KEY: ['request-plugin-instances'],
  async listRequestPluginOptions() {
    return []
  },
  async listRequestPluginInstances() {
    return []
  },
  async saveRequestPluginInstances() {
    return []
  },
  RequestPluginConfigForm: () => null,
  RequestPluginDryRunDialog: () => null,
  RequestPluginInstanceEditor: () => null,
  toRequestPluginConfigDraft: (_schema, config) => config ?? {},
  fromRequestPluginConfigDraft: () => ({ config: {}, errors: {} }),
}

function pickApi(mod: Record<string, unknown> | null): TaskPluginsApi {
  if (!mod) return FALLBACK
  return {
    PluginIcon: mod.PluginIcon as TaskPluginsApi['PluginIcon'],
    localizedPluginName:
      mod.localizedPluginName as TaskPluginsApi['localizedPluginName'],
    REQUEST_PLUGIN_STAGE_LABELS:
      (mod.REQUEST_PLUGIN_STAGE_LABELS as Record<string, string>) ??
      FALLBACK.REQUEST_PLUGIN_STAGE_LABELS,
    REQUEST_PLUGIN_EFFORT_LABELS:
      (mod.REQUEST_PLUGIN_EFFORT_LABELS as Record<string, string>) ??
      FALLBACK.REQUEST_PLUGIN_EFFORT_LABELS,
    REQUEST_PLUGIN_OPTIONS_QUERY_KEY:
      (mod.REQUEST_PLUGIN_OPTIONS_QUERY_KEY as readonly unknown[]) ??
      FALLBACK.REQUEST_PLUGIN_OPTIONS_QUERY_KEY,
    REQUEST_PLUGIN_INSTANCES_QUERY_KEY:
      (mod.REQUEST_PLUGIN_INSTANCES_QUERY_KEY as readonly unknown[]) ??
      FALLBACK.REQUEST_PLUGIN_INSTANCES_QUERY_KEY,
    listRequestPluginOptions:
      mod.listRequestPluginOptions as TaskPluginsApi['listRequestPluginOptions'],
    listRequestPluginInstances:
      mod.listRequestPluginInstances as TaskPluginsApi['listRequestPluginInstances'],
    saveRequestPluginInstances:
      mod.saveRequestPluginInstances as TaskPluginsApi['saveRequestPluginInstances'],
    RequestPluginConfigForm:
      mod.RequestPluginConfigForm as TaskPluginsApi['RequestPluginConfigForm'],
    RequestPluginDryRunDialog:
      mod.RequestPluginDryRunDialog as TaskPluginsApi['RequestPluginDryRunDialog'],
    RequestPluginInstanceEditor:
      mod.RequestPluginInstanceEditor as TaskPluginsApi['RequestPluginInstanceEditor'],
    toRequestPluginConfigDraft:
      mod.toRequestPluginConfigDraft as TaskPluginsApi['toRequestPluginConfigDraft'],
    fromRequestPluginConfigDraft:
      mod.fromRequestPluginConfigDraft as TaskPluginsApi['fromRequestPluginConfigDraft'],
  }
}

/** Load the task-plugins plugin module once and expose its host-facing API. */
export function useTaskPluginsApi(): TaskPluginsApi {
  const mod = usePluginModule('task-plugins')
  return pickApi(mod)
}
