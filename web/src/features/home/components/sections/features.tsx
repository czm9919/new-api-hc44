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
import { useTranslation } from 'react-i18next'

interface FeaturesProps {
  className?: string
}

export function Features(_props: FeaturesProps) {
  const { t } = useTranslation()

  const items = [
    {
      title: t('Unified API surface'),
      desc: t(
        'Keep OpenAI, Anthropic and Gemini client code as-is. Point the base URL at AetherGate and ship.'
      ),
    },
    {
      title: t('Smart routing'),
      desc: t(
        'Weighted, priority and failover policies across upstream pools.'
      ),
    },
    {
      title: t('Access control'),
      desc: t(
        'Scoped keys, quota policies and risk checks guard every credential.'
      ),
    },
    {
      title: t('Observability'),
      desc: t(
        'Request logs, latency metrics and cost insights in one console.'
      ),
    },
    {
      title: t('Billing & plans'),
      desc: t('Wallet, top-up codes and subscription plans built in.'),
    },
    {
      title: t('Pluggable tasks'),
      desc: t(
        'Extend the gateway with task plugins for media and specialized workloads.'
      ),
    },
  ]

  return (
    <section className='border-border border-b px-5 py-16 sm:px-8 md:py-24'>
      <div className='mx-auto grid max-w-6xl gap-10 md:grid-cols-12 md:gap-8'>
        <div className='md:col-span-4'>
          <p className='ag-label text-primary'>{t('Capabilities')}</p>
          <h2 className='font-display mt-4 max-w-[22rem] text-[1.75rem] leading-[1.14] font-medium tracking-[-0.015em] md:text-[1.95rem]'>
            {t('Everything a serious gateway needs')}
          </h2>
          <p className='text-muted-foreground mt-5 max-w-xs text-sm leading-relaxed'>
            {t('One control plane for traffic, keys, spend and reliability.')}
          </p>
        </div>

        <ol className='border-foreground/80 border-t md:col-span-8'>
          {items.map((item, index) => (
            <li
              key={item.title}
              className='border-foreground/15 hover:bg-accent/40 grid grid-cols-[2.5rem_1fr] gap-x-4 gap-y-1 border-b py-5 transition-colors sm:grid-cols-[3.5rem_13rem_1fr] sm:items-baseline sm:gap-x-6'
            >
              <span className='text-primary font-code text-[11px] tabular-nums'>
                {String(index + 1).padStart(2, '0')}
              </span>
              <h3 className='text-[15px] font-semibold tracking-tight'>
                {item.title}
              </h3>
              <p className='text-muted-foreground col-start-2 text-sm leading-relaxed sm:col-start-3'>
                {item.desc}
              </p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}
