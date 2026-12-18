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
import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

import { Skeleton } from '@/components/ui/skeleton'
import { useSystemConfig } from '@/hooks/use-system-config'

type AuthLayoutProps = {
  children: React.ReactNode
}

export function AuthLayout({ children }: AuthLayoutProps) {
  const { t } = useTranslation()
  const { systemName, logo, loading } = useSystemConfig()

  return (
    <div className='hw-auth relative flex min-h-svh w-full flex-col items-center justify-center px-4 py-10'>
      <div className='relative flex w-full max-w-[440px] flex-col items-center'>
        <Link
          to='/'
          className='mb-6 inline-flex items-center gap-2.5 transition-opacity hover:opacity-85'
        >
          {loading ? (
            <Skeleton className='size-10 rounded-[12px]' />
          ) : (
            <img
              src={logo}
              alt={t('Logo')}
              className='size-10 rounded-[12px] object-cover shadow-sm'
            />
          )}
          <span className='text-[22px] font-semibold tracking-tight'>
            {systemName}
          </span>
        </Link>

        <div className='border-border/70 bg-card w-full rounded-[24px] border p-6 shadow-[0_16px_40px_rgba(16,24,40,0.08)] sm:p-8'>
          {children}
        </div>

        <p className='text-muted-foreground mt-6 text-center text-xs'>
          {systemName} · {t('Secure console access')}
        </p>
      </div>
    </div>
  )
}
