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

import { cn } from '@/lib/utils'

import type { RankingPeriod } from '../types'

const PERIODS: { id: RankingPeriod; labelKey: string }[] = [
  { id: 'today', labelKey: 'Today' },
  { id: 'week', labelKey: 'Week' },
  { id: 'month', labelKey: 'Month' },
  { id: 'year', labelKey: 'Year' },
]

type RankingsHeroProps = {
  period: RankingPeriod
  onPeriodChange: (period: RankingPeriod) => void
}

/**
 * Hero banner for the rankings page: brand gradient, title, period pill.
 */
export function RankingsHero(props: RankingsHeroProps) {
  const { t } = useTranslation()

  return (
    <section className='relative overflow-hidden rounded-[24px] bg-[linear-gradient(115deg,#0b2f8f_0%,#0a59f7_52%,#2f8cff_100%)] text-white shadow-[0_18px_48px_-24px_rgba(10,89,247,0.6)]'>
      <div
        aria-hidden
        className='pointer-events-none absolute -top-20 right-16 size-64 rounded-full bg-white/10 blur-3xl'
      />
      <div
        aria-hidden
        className='pointer-events-none absolute -bottom-24 left-1/3 size-64 rounded-full bg-cyan-300/15 blur-3xl'
      />
      <div className='relative flex flex-col gap-6 px-6 py-9 sm:flex-row sm:items-end sm:justify-between sm:px-8 sm:py-10'>
        <div className='max-w-2xl space-y-2.5'>
          <span className='inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-medium tracking-wide text-white/90'>
            {t('Live usage signals')}
          </span>
          <h1 className='text-[clamp(1.9rem,4vw,2.6rem)] leading-[1.15] font-bold tracking-tight'>
            {t('Rankings')}
          </h1>
          <p className='max-w-xl text-sm leading-relaxed text-white/75 sm:text-[15px]'>
            {t(
              'Discover the most-used models and rising vendors on the platform, updated from live usage data.'
            )}
          </p>
        </div>

        <div
          role='tablist'
          aria-label={t('Period')}
          className='inline-flex shrink-0 items-center gap-1 self-start rounded-full bg-white/12 p-1 ring-1 ring-white/20 backdrop-blur-sm sm:self-auto'
        >
          {PERIODS.map((p) => {
            const isActive = props.period === p.id
            return (
              <button
                key={p.id}
                role='tab'
                type='button'
                aria-selected={isActive}
                onClick={() => props.onPeriodChange(p.id)}
                className={cn(
                  'focus-visible:ring-white/60 rounded-full px-4 py-1.5 text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:outline-none',
                  isActive
                    ? 'bg-white text-[#0a46c4] shadow-sm'
                    : 'text-white/80 hover:bg-white/10 hover:text-white'
                )}
              >
                {t(p.labelKey)}
              </button>
            )
          })}
        </div>
      </div>
    </section>
  )
}
