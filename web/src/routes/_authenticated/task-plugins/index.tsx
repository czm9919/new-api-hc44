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
import { useCallback, useEffect, useState } from 'react'
import type { ReactElement } from 'react'
import { z } from 'zod'

import { PluginNotInstalled } from '@/components/plugin-slot'
import { ROLE } from '@/lib/roles'
import { useAuthStore } from '@/stores/auth-store'

const taskPluginsSearchSchema = z.object({
  kind: z.enum(['task', 'provider', 'transform']).optional().catch(undefined),
})

type TaskPluginsPluginModule = {
  TaskPluginsPage: (props: {
    kind?: 'task' | 'provider' | 'transform'
    onKindChange: (kind: 'task' | 'provider' | 'transform') => void
  }) => ReactElement
}

export const Route = createFileRoute('/_authenticated/task-plugins/')({
  validateSearch: taskPluginsSearchSchema,
  beforeLoad: () => {
    const { auth } = useAuthStore.getState()
    if (auth.user?.role !== ROLE.SUPER_ADMIN) throw redirect({ to: '/403' })
  },
  component: TaskPluginsRoute,
})

/**
 * hc77 插件化：task-plugins 域拆到独立插件仓库。
 * 运行时条件加载插件入口；未安装时渲染占位页。
 * URL 的 kind 查询参数由路由持有，通过 props 传给插件页。
 */
function TaskPluginsRoute() {
  const search = Route.useSearch()
  const navigate = Route.useNavigate()
  const [mod, setMod] = useState<TaskPluginsPluginModule | null>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'missing'>('loading')

  useEffect(() => {
    let cancelled = false
    import('@hc63-plugin/task-plugins')
      .then((m) => {
        if (cancelled) return
        setMod(m as unknown as TaskPluginsPluginModule)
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

  const setKind = useCallback(
    (kind: 'task' | 'provider' | 'transform') => {
      void navigate({ search: (prev) => ({ ...prev, kind }) })
    },
    [navigate]
  )

  if (state === 'loading') {
    return (
      <div className='flex h-full items-center justify-center'>
        <Loader2 className='text-muted-foreground h-8 w-8 animate-spin' />
      </div>
    )
  }

  if (state === 'missing' || !mod) {
    return <PluginNotInstalled titleKey='Task Plugins' />
  }

  const Component = mod.TaskPluginsPage
  return <Component kind={search.kind} onKindChange={setKind} />
}
