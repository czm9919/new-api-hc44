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
    <section className='px-5 pb-20 sm:px-8 md:pb-24'>
      <div className='bg-primary relative mx-auto max-w-6xl overflow-hidden rounded-[28px] px-7 py-12 text-white shadow-[0_20px_50px_rgba(79,70,229,0.25)] sm:px-12 md:py-16'>
        <div
          aria-hidden='true'
          className='pointer-events-none absolute -top-24 -right-16 size-72 rounded-full bg-white/10'
        />
        <div
          aria-hidden='true'
          className='pointer-events-none absolute -bottom-28 -left-10 size-64 rounded-full bg-white/[0.07]'
        />

        <div className='relative flex flex-col items-start justify-between gap-8 md:flex-row md:items-center'>
          <div className='max-w-2xl'>
            <h2 className='text-3xl leading-tight font-bold tracking-tight sm:text-[2.5rem]'>
              {t('Start routing today')}
            </h2>
            <p className='mt-4 max-w-xl text-[15px] leading-relaxed text-white/80'>
              {t(
                'Deploy in your own environment, keep full control of keys, models and spend.'
              )}
            </p>
          </div>
          <div className='flex shrink-0 flex-wrap items-center gap-3'>
            <Button
              className='text-primary h-12 rounded-full bg-white px-7 text-[15px] font-semibold shadow-sm hover:bg-white/90'
              render={<Link to='/sign-up' />}
            >
              {t('Get Started')}
              <ArrowRight className='ml-2 size-4' />
            </Button>
            <Link
              to='/pricing'
              className='inline-flex h-12 items-center rounded-full border border-white/40 px-6 text-[15px] font-medium text-white transition-colors hover:bg-white/10'
            >
              {t('View Pricing')}
            </Link>
          </div>
        </div>
      </div>
    </section>
  )
}
