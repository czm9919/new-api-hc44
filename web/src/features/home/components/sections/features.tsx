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
import {
  Activity,
  Layers,
  Puzzle,
  Route,
  ShieldCheck,
  Wallet,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'

interface FeaturesProps {
  className?: string
}

export function Features(_props: FeaturesProps) {
  const { t } = useTranslation()

  const items = [
    {
      icon: Layers,
      title: t('Unified API surface'),
      desc: t(
        'Keep OpenAI, Anthropic and Gemini client code as-is. Point the base URL at AetherGate and ship.'
      ),
    },
    {
      icon: Route,
      title: t('Smart routing'),
      desc: t(
        'Weighted, priority and failover policies across upstream pools.'
      ),
    },
    {
      icon: ShieldCheck,
      title: t('Access control'),
      desc: t(
        'Scoped keys, quota policies and risk checks guard every credential.'
      ),
    },
    {
      icon: Activity,
      title: t('Observability'),
      desc: t(
        'Request logs, latency metrics and cost insights in one console.'
      ),
    },
    {
      icon: Wallet,
      title: t('Billing & plans'),
      desc: t('Wallet, top-up codes and subscription plans built in.'),
    },
    {
      icon: Puzzle,
      title: t('Pluggable tasks'),
      desc: t(
        'Extend the gateway with task plugins for media and specialized workloads.'
      ),
    },
  ]

  return (
    <section className='px-5 py-20 sm:px-8 md:py-24'>
      <div className='mx-auto max-w-6xl'>
        <div className='mx-auto max-w-2xl text-center'>
          <span className='bg-primary/10 text-primary inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold'>
            {t('Capabilities')}
          </span>
          <h2 className='mt-4 text-3xl leading-tight font-bold tracking-tight text-balance sm:text-[2.1rem]'>
            {t('Everything you need in one console')}
          </h2>
          <p className='text-muted-foreground mt-4 text-[15px] leading-relaxed'>
            {t('From routing to billing and observability — ready out of the box.')}
          </p>
        </div>

        <div className='mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3'>
          {items.map((item) => {
            const Icon = item.icon
            return (
              <div
                key={item.title}
                className='border-border/70 bg-card group rounded-[20px] border p-6 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/25 hover:shadow-md'
              >
                <span className='bg-primary/10 text-primary group-hover:bg-primary group-hover:text-primary-foreground flex size-11 items-center justify-center rounded-[14px] transition-colors'>
                  <Icon className='size-5' aria-hidden='true' />
                </span>
                <h3 className='mt-5 text-base font-semibold tracking-tight'>
                  {item.title}
                </h3>
                <p className='text-muted-foreground mt-2 text-sm leading-relaxed'>
                  {item.desc}
                </p>
              </div>
            )
          })}
        </div>
      </div>
    </section>
  )
}
