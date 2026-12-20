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

import { lazy, Suspense } from 'react'

import { PluginNotInstalled } from '@/components/plugin-slot'

const PLUGIN_DOMAIN = 'enhanced-settings'
const TITLE_KEY = 'Enhanced Settings'

const EnhancedSettings = lazy(async () => {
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
import { ROLE } from '@/lib/roles'
import { useAuthStore } from '@/stores/auth-store'

export const Route = createFileRoute('/_authenticated/enhanced-settings/')({
  beforeLoad: () => {
    const { auth } = useAuthStore.getState()

    if (!auth.user || auth.user.role < ROLE.ADMIN) {
      throw redirect({
        to: '/403',
      })
    }
  },
  component: () => (
    <Suspense fallback={null}>
      <EnhancedSettings />
    </Suspense>
  ),
})
