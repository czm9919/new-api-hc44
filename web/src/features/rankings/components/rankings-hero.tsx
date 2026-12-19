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

interface RankingsHeroProps {
  period: RankingPeriod
  onPeriodChange: (period: RankingPeriod) => void
}

const PERIODS: { id: RankingPeriod; labelKey: string }[] = [
  { id: 'today', labelKey: 'Today' },
  { id: 'week', labelKey: 'This week' },
  { id: 'month', labelKey: 'This month' },
  { id: 'year', labelKey: 'This year' },
]

/**
 * 榜单页头（hc75 · flat）：标题、说明、分段切换全部落在一张纸上，
 * 分段器是描边方角按钮组，不是胶囊 + backdrop-blur 的玻璃条。
 */
export function RankingsHero(props: RankingsHeroProps) {
  const { t } = useTranslation()

  return (
    <section className='border-border border-b'>
      <div className='flex flex-col gap-6 py-9 sm:flex-row sm:items-end sm:justify-between sm:py-10'>
        <div className='max-w-2xl'>
          <div className='text-muted-foreground font-mono text-[11px] tracking-[0.14em] uppercase'>
            {t('Live usage signals')}
          </div>
          <h1 className='mt-3 text-[clamp(1.8rem,3.4vw,2.4rem)] leading-[1.1] font-semibold tracking-[-0.03em]'>
            {t('Rankings')}
          </h1>
          <p className='text-muted-foreground mt-3 max-w-xl text-[13.5px] leading-relaxed'>
            {t(
              'Discover the most-used models and rising vendors on the platform, updated from live usage data.'
            )}
          </p>
        </div>

        <div
          role='tablist'
          aria-label={t('Period')}
          className='border-border inline-flex shrink-0 items-center self-start rounded-sm border sm:self-auto'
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
                  'focus-visible:ring-foreground/20 px-3 py-1.5 text-[12.5px] font-medium transition-colors focus-visible:ring-2 focus-visible:outline-none [&:not(:first-child)]:border-l [&:not(:first-child)]:border-border',
                  isActive
                    ? 'bg-foreground text-background'
                    : 'text-muted-foreground hover:bg-muted hover:text-foreground'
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
