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
import { ArrowRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'

interface CTAProps {
  className?: string
  isAuthenticated?: boolean
}

/** 收尾区（hc75 · flat）：反色条带，左边一句话，右边两个按钮。无圆角、无装饰。 */
export function CTA(props: CTAProps) {
  const { t } = useTranslation()

  if (props.isAuthenticated) return null

  return (
    <section className='border-border bg-foreground text-background border-b'>
      <div className='mx-auto flex max-w-6xl flex-col gap-6 px-4 py-12 sm:px-6 md:flex-row md:items-end md:justify-between lg:px-8 lg:py-14'>
        <div>
          <h2 className='max-w-lg text-[1.7rem] leading-[1.15] font-semibold tracking-[-0.025em] text-balance sm:text-[2rem]'>
            {t('Start routing today')}
          </h2>
          <p className='mt-3 max-w-md text-[13px] leading-relaxed opacity-70'>
            {t(
              'Deploy in your own environment, keep full control of keys, models and spend.'
            )}
          </p>
        </div>
        <div className='flex shrink-0 flex-wrap items-center gap-2'>
          <Button
            className='bg-background text-foreground hover:bg-background/85 h-10 rounded-sm px-5 text-[13px] font-medium'
            render={<Link to='/sign-up' />}
          >
            {t('Get Started')}
            <ArrowRight className='ml-1.5 size-3.5' />
          </Button>
          <Link
            to='/pricing'
            className='border-background/35 hover:border-background inline-flex h-10 items-center rounded-sm border px-5 text-[13px] font-medium transition-colors'
          >
            {t('View Pricing')}
          </Link>
        </div>
      </div>
    </section>
  )
}
