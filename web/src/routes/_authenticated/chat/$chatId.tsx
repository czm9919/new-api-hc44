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

import { createFileRoute, redirect } from '@tanstack/react-router'
import { Loader2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

import { PluginNotInstalled } from '@/components/plugin-slot'

type ChatPluginModule = {
  ChatRouteComponent: (props: { chatId: string }) => ReactElement
}

export const Route = createFileRoute('/_authenticated/chat/$chatId')({
  loader: async ({ params }) => {
    if (!Number.isInteger(Number(params.chatId))) {
      throw redirect({ to: '/dashboard' })
    }
  },
  component: ChatRoute,
})

/**
 * hc77 插件化：chat 域拆到独立插件仓库。
 * 运行时条件加载插件入口；未安装时渲染占位页。
 */
function ChatRoute() {
  const { t } = useTranslation()
  const { chatId } = Route.useParams()
  const [mod, setMod] = useState<ChatPluginModule | null>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'missing'>('loading')

  useEffect(() => {
    let cancelled = false
    import('@hc63-plugin/chat')
      .then((m) => {
        if (cancelled) return
        setMod(m as unknown as ChatPluginModule)
        setState('ready')
      })
      .catch(() => {
        if (cancelled) return
        setState('missing')
      })
    return () => {
      cancelled = true
    }
  }, [])

  if (state === 'loading') {
    return (
      <div className='flex h-full flex-col items-center justify-center gap-4'>
        <Loader2 className='text-muted-foreground h-8 w-8 animate-spin' />
        <p className='text-muted-foreground text-sm'>{t('Loading chat...')}</p>
      </div>
    )
  }

  if (state === 'missing' || !mod) {
    return <PluginNotInstalled titleKey='Chat' />
  }

  const Component = mod.ChatRouteComponent
  return <Component chatId={chatId} />
}
