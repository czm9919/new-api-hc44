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

export function CTA(props: CTAProps) {
  const { t } = useTranslation()

  if (props.isAuthenticated) return null

  return (
    <section className='px-5 sm:px-8'>
      <div className='mx-auto max-w-6xl py-16 md:py-24'>
        <p className='ag-label text-primary'>{t('Ready')}</p>
        <div className='border-foreground/80 mt-4 flex flex-col gap-8 border-y py-10 md:flex-row md:items-end md:justify-between'>
          <h2 className='font-display max-w-3xl text-4xl leading-[1.02] font-medium tracking-[-0.02em] md:text-6xl'>
            {t('Start routing today')}
            <span className='text-primary'>.</span>
          </h2>
          <div className='flex shrink-0 flex-wrap items-center gap-x-6 gap-y-3'>
            <Button
              className='bg-foreground text-background hover:bg-foreground/88 h-11 rounded-sm px-5 text-sm font-medium'
              render={<Link to='/sign-up' />}
            >
              {t('Get Started')}
              <ArrowRight className='ml-2 size-4' />
            </Button>
            <Link
              to='/pricing'
              className='text-foreground hover:text-primary border-b border-current pb-0.5 text-sm font-medium transition-colors'
            >
              {t('View Pricing')}
            </Link>
          </div>
        </div>
        <p className='text-muted-foreground mt-5 max-w-xl text-sm leading-relaxed'>
          {t(
            'Deploy in your own environment, keep full control of keys, models and spend.'
          )}
        </p>
      </div>
    </section>
  )
}
