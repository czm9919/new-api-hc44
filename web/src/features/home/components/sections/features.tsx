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
import { Activity, Layers, Puzzle, Route, ShieldCheck, Wallet, type LucideIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'

interface FeaturesProps {
  className?: string
}

type Feature = {
  icon: LucideIcon
  title: string
  desc: string
  wide?: boolean
  tint: string
}

export function Features(_props: FeaturesProps) {
  const { t } = useTranslation()

  const items: Feature[] = [
    {
      icon: Layers,
      title: t('Unified API surface'),
      desc: t('Keep OpenAI, Anthropic and Gemini client code as-is. Point the base URL at AetherGate and ship.'),
      wide: true,
      tint: 'from-primary/25 via-fuchsia-500/15 to-transparent',
    },
    {
      icon: Route,
      title: t('Smart routing'),
      desc: t('Weighted, priority and failover policies across upstream pools.'),
      tint: 'from-cyan-400/25 via-sky-500/10 to-transparent',
    },
    {
      icon: ShieldCheck,
      title: t('Access control'),
      desc: t('Scoped keys, quota policies and risk checks guard every credential.'),
      tint: 'from-emerald-400/25 via-teal-500/10 to-transparent',
    },
    {
      icon: Activity,
      title: t('Observability'),
      desc: t('Request logs, latency metrics and cost insights in one console.'),
      tint: 'from-amber-400/25 via-orange-500/10 to-transparent',
    },
    {
      icon: Wallet,
      title: t('Billing & plans'),
      desc: t('Wallet, redemption codes and subscription plans built in.'),
      tint: 'from-rose-400/25 via-pink-500/10 to-transparent',
    },
    {
      icon: Puzzle,
      title: t('Pluggable tasks'),
      desc: t('Extend the gateway with task plugins for media and specialized workloads.'),
      wide: true,
      tint: 'from-violet-400/25 via-indigo-500/10 to-transparent',
    },
  ]

  return (
    <section className='relative z-10 px-4 py-20 sm:px-6 md:py-28'>
      <div className='mx-auto max-w-6xl'>
        <div className='mx-auto max-w-2xl text-center'>
          <span className='text-primary font-mono text-[11px] font-semibold tracking-[0.22em] uppercase'>
            {t('Capabilities')}
          </span>
          <h2 className='mt-3 text-3xl font-bold tracking-[-0.03em] text-balance md:text-[2.6rem] md:leading-[1.1]'>
            {t('Everything a serious gateway needs')}
          </h2>
          <p className='text-muted-foreground mt-4 text-base'>
            {t('One control plane for traffic, keys, spend and reliability.')}
          </p>
        </div>

        <div className='mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3'>
          {items.map((item) => {
            const Icon = item.icon
            return (
              <div
                key={item.title}
                className={`group border-border/70 bg-card relative overflow-hidden rounded-2xl border p-6 shadow-sm transition-all duration-300 hover:-translate-y-0.5 hover:shadow-lg ${item.wide ? 'sm:col-span-2 lg:col-span-2' : ''}`}
              >
                <div className={`pointer-events-none absolute inset-0 bg-gradient-to-br ${item.tint} opacity-0 transition-opacity duration-300 group-hover:opacity-100`} />
                <div className='relative'>
                  <div className='border-border/70 bg-background inline-flex size-11 items-center justify-center rounded-xl border shadow-sm'>
                    <Icon className='text-primary size-5' />
                  </div>
                  <h3 className='mt-5 text-lg font-semibold tracking-tight'>{item.title}</h3>
                  <p className='text-muted-foreground mt-2 max-w-xl text-sm leading-relaxed'>
                    {item.desc}
                  </p>
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </section>
  )
}
