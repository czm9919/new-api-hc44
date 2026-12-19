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

/**
 * 能力清单（hc75 · flat）：左侧标题栏 + 右侧 2×3 网格，
 * 每个格子只有编号、图标、标题、正文，靠 1px 分隔线成网，不做卡片。
 */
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
    <section className='border-border border-b'>
      <div className='mx-auto max-w-6xl px-4 sm:px-6 lg:px-8'>
        <div className='grid gap-10 py-14 lg:grid-cols-[0.72fr_1.28fr] lg:gap-16 lg:py-20'>
          <div className='lg:sticky lg:top-24 lg:self-start'>
            <div className='text-muted-foreground font-mono text-[11px] tracking-[0.14em] uppercase'>
              02 — {t('Capabilities')}
            </div>
            <h2 className='mt-4 text-[1.9rem] leading-[1.15] font-semibold tracking-[-0.025em] text-balance sm:text-[2.2rem]'>
              {t('Everything you need in one console')}
            </h2>
            <p className='text-muted-foreground mt-4 max-w-sm text-[14px] leading-relaxed'>
              {t('From routing to billing and observability — ready out of the box.')}
            </p>
          </div>

          <div className='border-border grid border-t sm:grid-cols-2'>
            {items.map((item, index) => {
              const Icon = item.icon
              return (
                <div
                  key={item.title}
                  className='border-border group flex gap-4 border-b px-1 py-6 sm:px-5 sm:even:border-l'
                >
                  <span className='text-muted-foreground pt-0.5 font-mono text-[10.5px] tabular-nums'>
                    {String(index + 1).padStart(2, '0')}
                  </span>
                  <div className='min-w-0'>
                    <div className='flex items-center gap-2'>
                      <Icon
                        className='text-foreground size-3.5 shrink-0'
                        aria-hidden='true'
                      />
                      <h3 className='text-[13.5px] font-semibold tracking-tight'>
                        {item.title}
                      </h3>
                    </div>
                    <p className='text-muted-foreground mt-1.5 text-[12.5px] leading-relaxed'>
                      {item.desc}
                    </p>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      </div>
    </section>
  )
}
