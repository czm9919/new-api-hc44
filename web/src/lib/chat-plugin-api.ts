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

import { usePluginModule } from '@/hooks/use-plugin-module'

/**
 * hc77 插件化：chat 域拆到独立插件仓库后的同步消费层。
 *
 * 聊天预设这类「随时要用」的能力没法每处都写 async import，统一通过
 * usePluginModule 一次性加载插件模块并缓存；插件未安装（mod 为 null）
 * 时给出可用的降级实现——纯 URL 逻辑本身没有服务端依赖，与插件内实现
 * 保持一致，只少了服务端地址/预设列表来源。
 */

export type ChatLinkType = 'web' | 'custom-protocol' | 'fluent'

export type ChatPreset = {
  id: string
  name: string
  url: string
  type: ChatLinkType
}

export type RawChatConfig =
  | string
  | Record<string, unknown>
  | Array<Record<string, unknown>>
  | null
  | undefined

export type ChatApi = {
  parseChatConfig: (raw: RawChatConfig) => ChatPreset[]
  chatLinkRequiresApiKey: (url: string) => boolean
  resolveChatUrl: (params: {
    template: string
    apiKey?: string
    serverAddress: string
  }) => string
  fetchActiveChatKey: () => Promise<string>
  sendToFluent: (apiKey: string, serverAddress?: string) => boolean
}

const HTTP_REGEX = /^https?:\/\//i

function fallbackDetectType(url: string): ChatLinkType {
  if (HTTP_REGEX.test(url)) return 'web'
  if (url.toLowerCase().startsWith('fluent')) return 'fluent'
  return 'custom-protocol'
}

function fallbackParseChatConfig(raw: RawChatConfig): ChatPreset[] {
  let parsed: unknown = raw
  if (typeof raw === 'string') {
    try {
      parsed = JSON.parse(raw)
    } catch {
      return []
    }
  }
  if (!Array.isArray(parsed)) return []
  return parsed
    .map((entry, index) => {
      if (
        !entry ||
        typeof entry !== 'object' ||
        Array.isArray(entry) ||
        Object.keys(entry).length !== 1
      ) {
        return null
      }
      const [name, value] = Object.entries(entry)[0]
      if (typeof value !== 'string' || typeof name !== 'string') return null
      const url = value.trim()
      if (!url) return null
      return {
        id: String(index),
        name,
        url,
        type: fallbackDetectType(url),
      } satisfies ChatPreset
    })
    .filter((item): item is ChatPreset => item !== null)
}

function fallbackChatLinkRequiresApiKey(url: string): boolean {
  return (
    url.includes('{key}') ||
    url.includes('{cherryConfig}') ||
    url.includes('{aionuiConfig}') ||
    url.includes('{deepchatConfig}') ||
    url.includes('{aqbotConfig}')
  )
}

function fallbackResolveChatUrl({
  template,
  apiKey,
  serverAddress,
}: {
  template: string
  apiKey?: string
  serverAddress: string
}): string {
  let url = template
  const safeServerAddress = serverAddress || ''
  const trimmedKey = (apiKey || '').trim()
  const safeApiKey = trimmedKey
    ? trimmedKey.startsWith('sk-')
      ? trimmedKey
      : `sk-${trimmedKey}`
    : ''

  if (safeServerAddress) {
    url = url.split('{address}').join(encodeURIComponent(safeServerAddress))
  }
  if (safeApiKey) {
    url = url.split('{key}').join(safeApiKey)
  }
  return url
}

async function fallbackFetchActiveChatKey(): Promise<string> {
  throw new Error('Chat plugin is not installed')
}

function fallbackSendToFluent(): boolean {
  return false
}

const FALLBACK: ChatApi = {
  parseChatConfig: fallbackParseChatConfig,
  chatLinkRequiresApiKey: fallbackChatLinkRequiresApiKey,
  resolveChatUrl: fallbackResolveChatUrl,
  fetchActiveChatKey: fallbackFetchActiveChatKey,
  sendToFluent: fallbackSendToFluent,
}

function pickChatApi(mod: Record<string, unknown> | null): ChatApi {
  if (!mod) return FALLBACK
  return {
    parseChatConfig:
      (mod.parseChatConfig as ChatApi['parseChatConfig']) ??
      FALLBACK.parseChatConfig,
    chatLinkRequiresApiKey:
      (mod.chatLinkRequiresApiKey as ChatApi['chatLinkRequiresApiKey']) ??
      FALLBACK.chatLinkRequiresApiKey,
    resolveChatUrl:
      (mod.resolveChatUrl as ChatApi['resolveChatUrl']) ??
      FALLBACK.resolveChatUrl,
    fetchActiveChatKey:
      (mod.fetchActiveChatKey as ChatApi['fetchActiveChatKey']) ??
      FALLBACK.fetchActiveChatKey,
    sendToFluent:
      (mod.sendToFluent as ChatApi['sendToFluent']) ?? FALLBACK.sendToFluent,
  }
}

/** Load the chat plugin module once and expose its chat API surface. */
export function useChatApi(): ChatApi {
  const mod = usePluginModule('chat')
  const [api, setApi] = useState<ChatApi>(() => pickChatApi(mod))
  useEffect(() => {
    setApi(pickChatApi(mod))
  }, [mod])
  return api
}
