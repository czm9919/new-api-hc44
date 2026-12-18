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
import { Activity, ShieldCheck, Waypoints } from 'lucide-react'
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
    <div className='relative grid min-h-svh w-full lg:grid-cols-[1.02fr_1fr]'>
      {/* Brand panel (desktop) */}
      <aside className='relative hidden overflow-hidden lg:flex lg:flex-col lg:justify-between lg:p-10 xl:p-14'>
        <div
          aria-hidden
          className='absolute inset-0 -z-10 bg-[linear-gradient(145deg,oklch(0.19_0.05_280),oklch(0.30_0.16_285)_52%,oklch(0.42_0.16_235))]'
        />
        <div
          aria-hidden
          className='absolute inset-0 -z-10 bg-[radial-gradient(ellipse_70%_50%_at_20%_0%,oklch(1_0_0/0.16),transparent_65%)]'
        />
        <div
          aria-hidden
          className='absolute inset-0 -z-10 bg-[linear-gradient(to_right,oklch(1_0_0/0.05)_1px,transparent_1px),linear-gradient(to_bottom,oklch(1_0_0/0.05)_1px,transparent_1px)] bg-[size:3rem_3rem] [mask-image:radial-gradient(ellipse_75%_70%_at_40%_30%,black,transparent_100%)]'
        />

        <Link
          to='/'
          className='inline-flex w-fit items-center gap-2.5 rounded-xl p-1 text-white transition-opacity hover:opacity-85'
        >
          <img src={logo} alt={t('Logo')} className='size-9 rounded-xl shadow-lg' />
          <span className='text-base font-bold tracking-tight'>{systemName}</span>
          {loading && <Skeleton className='h-4 w-20' />}
        </Link>

        <div className='max-w-lg'>
          <div className='inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[11px] font-medium tracking-wide text-white/85 backdrop-blur'>
            <span className='size-1.5 rounded-full bg-cyan-300' />
            AI Relay Fabric
          </div>
          <h1 className='mt-5 text-4xl leading-[1.1] font-bold tracking-[-0.03em] text-balance text-white xl:text-5xl'>
            {t('Your control plane for model traffic')}
          </h1>
          <p className='mt-4 max-w-md text-sm leading-relaxed text-white/75 md:text-base'>
            {t('Route, govern and observe every AI request from one calm, unified console.')}
          </p>

          <ul className='mt-8 space-y-3 text-sm text-white/80'>
            {[
              { icon: Waypoints, text: t('One endpoint across every provider') },
              { icon: ShieldCheck, text: t('Scoped keys, quotas and policy guardrails') },
              { icon: Activity, text: t('Live usage, latency and cost visibility') },
            ].map((row) => {
              const Icon = row.icon
              return (
                <li key={row.text} className='flex items-center gap-2.5'>
                  <span className='flex size-7 items-center justify-center rounded-lg border border-white/15 bg-white/10'>
                    <Icon className='size-3.5 text-cyan-200' />
                  </span>
                  <span>{row.text}</span>
                </li>
              )
            })}
          </ul>
        </div>

        <p className='font-mono text-[11px] tracking-wide text-white/40'>
          AetherGate · unified AI gateway
        </p>
      </aside>

      {/* Form column */}
      <div className='relative flex flex-col'>
        <div className='flex items-center justify-between px-4 pt-5 sm:px-8 lg:hidden'>
          <Link to='/' className='flex items-center gap-2.5'>
            {loading ? (
              <Skeleton className='size-8 rounded-xl' />
            ) : (
              <img src={logo} alt={t('Logo')} className='size-8 rounded-xl' />
            )}
            <span className='text-base font-bold tracking-tight'>{systemName}</span>
          </Link>
        </div>

        <div className='flex flex-1 items-center justify-center px-4 py-8 sm:px-8'>
          <div className='border-border/70 bg-card/85 w-full max-w-[460px] rounded-2xl border p-6 shadow-xl backdrop-blur sm:p-8'>
            {children}
          </div>
        </div>

        <p className='text-muted-foreground/60 px-4 pb-5 text-center font-mono text-[11px] lg:px-8'>
          AetherGate · secure console access
        </p>
      </div>
    </div>
  )
}
