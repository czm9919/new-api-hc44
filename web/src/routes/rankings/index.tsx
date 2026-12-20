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
import z from 'zod'

import { lazy, Suspense } from 'react'

import { PluginNotInstalled } from '@/components/plugin-slot'

const PLUGIN_DOMAIN = 'rankings'
const TITLE_KEY = 'Rankings'

const Rankings = lazy(async () => {
  try {
    const mod = await import('@hc63-plugin/' + PLUGIN_DOMAIN)
    const C = mod as Record<string, unknown>
    const Comp =
      (C[PLUGIN_DOMAIN.replace(/-/g, '') + 'Page'] as React.ComponentType) ??
      (C.default as React.ComponentType) ??
      (C.DomainPage as React.ComponentType)
    return { default: Comp }
  } catch {
    return { default: () => <PluginNotInstalled titleKey={TITLE_KEY} /> }
  }
})
import { getModuleAccessForGuard } from '@/lib/nav-modules'
import { useAuthStore } from '@/stores/auth-store'

const rankingsSearchSchema = z.object({
  period: z
    .enum(['today', 'week', 'month', 'year'])
    .optional()
    .catch(undefined),
})

export const Route = createFileRoute('/rankings/')({
  validateSearch: rankingsSearchSchema,
  beforeLoad: async ({ context, location }) => {
    const access = await getModuleAccessForGuard(
      context.queryClient,
      'rankings'
    )
    if (!access.enabled) {
      throw redirect({ to: '/' })
    }
    if (access.requireAuth) {
      const { auth } = useAuthStore.getState()
      if (!auth.user) {
        throw redirect({
          to: '/sign-in',
          search: { redirect: location.href },
        })
      }
    }
  },
  component: () => (
    <Suspense fallback={null}>
      <Rankings />
    </Suspense>
  ),
})
