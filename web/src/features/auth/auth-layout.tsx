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
    <div className='grid min-h-svh w-full lg:grid-cols-2'>
      {/* Brand plate (desktop): solid ink, hard rules, no gradients. */}
      <aside className='relative hidden flex-col justify-between overflow-hidden bg-[#14130f] p-10 text-[#f1ede4] lg:flex xl:p-14'>
        <div
          aria-hidden
          className='pointer-events-none absolute inset-0 opacity-[0.09]'
          style={{
            backgroundImage:
              'linear-gradient(to right, #f1ede4 1px, transparent 1px), linear-gradient(to bottom, #f1ede4 1px, transparent 1px)',
            backgroundSize: '72px 72px',
          }}
        />

        <Link
          to='/'
          className='relative inline-flex w-fit items-center gap-3 transition-opacity hover:opacity-80'
        >
          {loading ? (
            <Skeleton className='size-8 rounded-[3px]' />
          ) : (
            <img
              src={logo}
              alt={t('Logo')}
              className='size-8 rounded-[3px] object-cover'
            />
          )}
          <span className='font-display text-xl font-semibold tracking-tight'>
            {systemName}
          </span>
        </Link>

        <div className='relative max-w-lg'>
          <p className='font-code text-[11px] tracking-[0.2em] text-[#f1ede4]/50 uppercase'>
            {t('Console access')} / 001
          </p>
          <h1 className='font-display mt-6 text-[2.9rem] leading-[1.02] font-medium tracking-[-0.02em] text-balance xl:text-[3.4rem]'>
            {t('One gate.')}
            <br />
            <span className='text-[#ff5a36] italic'>
              {t('Every model.')}
            </span>
          </h1>
          <p className='mt-6 max-w-md text-sm leading-relaxed text-[#f1ede4]/65'>
            {t(
              'Route, govern and meter every model request from a single calm console.'
            )}
          </p>

          <ul className='mt-10 border-t border-[#f1ede4]/20 text-sm'>
            {[
              { no: '01', text: t('One endpoint across every provider') },
              { no: '02', text: t('Scoped keys, quotas and policy guardrails') },
              { no: '03', text: t('Live usage, latency and cost visibility') },
            ].map((row) => (
              <li
                key={row.no}
                className='flex items-baseline gap-4 border-b border-[#f1ede4]/15 py-3.5'
              >
                <span className='font-code text-[11px] text-[#ff5a36]'>
                  {row.no}
                </span>
                <span className='text-[#f1ede4]/85'>{row.text}</span>
              </li>
            ))}
          </ul>
        </div>

        <p className='font-code relative text-[10.5px] tracking-[0.14em] text-[#f1ede4]/35 uppercase'>
          {systemName} · {t('Self-hosted relay')} · AGPL-3.0
        </p>
      </aside>

      {/* Form column: paper, top rule, no card chrome. */}
      <div className='bg-background relative flex flex-col'>
        <div className='flex items-center justify-between px-5 pt-5 sm:px-8 lg:hidden'>
          <Link to='/' className='flex items-center gap-2.5'>
            {loading ? (
              <Skeleton className='size-8 rounded-[3px]' />
            ) : (
              <img
                src={logo}
                alt={t('Logo')}
                className='size-8 rounded-[3px]'
              />
            )}
            <span className='font-display text-lg font-semibold tracking-tight'>
              {systemName}
            </span>
          </Link>
        </div>

        <div className='flex flex-1 items-center justify-center px-5 py-10 sm:px-8'>
          <div className='border-foreground w-full max-w-[420px] border-t-2 pt-7'>
            {children}
          </div>
        </div>

        <p className='text-muted-foreground px-5 pb-5 text-center font-code text-[10.5px] tracking-[0.12em] uppercase lg:px-8'>
          {systemName} · {t('Secure console access')}
        </p>
      </div>
    </div>
  )
}
