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

import { createFileRoute } from '@tanstack/react-router'
import { Loader2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { ReactElement } from 'react'

import { PluginNotInstalled } from '@/components/plugin-slot'

type SubscriptionsPluginModule = {
  SubscriptionsPage: () => ReactElement
}

export const Route = createFileRoute('/_authenticated/subscriptions/')({
  component: SubscriptionsRoute,
})

/**
 * hc77 插件化：subscriptions 域拆到独立插件仓库。
 * 运行时条件加载插件入口；未安装时渲染占位页。
 */
function SubscriptionsRoute() {
  const [mod, setMod] = useState<SubscriptionsPluginModule | null>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'missing'>('loading')

  useEffect(() => {
    let cancelled = false
    import('@hc63-plugin/subscriptions')
      .then((m) => {
        if (cancelled) return
        setMod(m as unknown as SubscriptionsPluginModule)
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
      <div className='flex h-full items-center justify-center'>
        <Loader2 className='text-muted-foreground h-8 w-8 animate-spin' />
      </div>
    )
  }

  if (state === 'missing' || !mod) {
    return <PluginNotInstalled titleKey='Subscriptions' />
  }

  const Component = mod.SubscriptionsPage
  return <Component />
}
