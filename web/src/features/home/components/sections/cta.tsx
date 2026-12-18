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

import { Logo } from '@/assets/logo'
import { Button } from '@/components/ui/button'

interface CTAProps {
  className?: string
  isAuthenticated?: boolean
}

export function CTA(props: CTAProps) {
  const { t } = useTranslation()

  if (props.isAuthenticated) return null

  return (
    <section className='relative z-10 px-4 py-20 sm:px-6 md:py-24'>
      <div className='relative mx-auto max-w-6xl overflow-hidden rounded-3xl px-6 py-14 text-center shadow-2xl sm:px-12 md:py-20'>
        <div aria-hidden className='absolute inset-0 -z-10 bg-[linear-gradient(120deg,oklch(0.32_0.16_278),oklch(0.44_0.22_295)_48%,oklch(0.55_0.15_225))]' />
        <div aria-hidden className='absolute inset-0 -z-10 bg-[radial-gradient(ellipse_60%_80%_at_50%_0%,oklch(1_0_0/0.18),transparent_70%)]' />
        <div aria-hidden className='absolute inset-0 -z-10 bg-[linear-gradient(to_right,oklch(1_0_0/0.06)_1px,transparent_1px),linear-gradient(to_bottom,oklch(1_0_0/0.06)_1px,transparent_1px)] bg-[size:3rem_3rem] [mask-image:radial-gradient(ellipse_70%_70%_at_50%_50%,black,transparent_100%)]' />

        <div className='mx-auto flex max-w-2xl flex-col items-center'>
          <div className='mb-5 inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-medium text-white/90 backdrop-blur'>
            <Logo className='size-4' />
            AetherGate
          </div>
          <h2 className='text-3xl leading-tight font-bold tracking-[-0.03em] text-white text-balance md:text-5xl'>
            {t('Start routing today')}
          </h2>
          <p className='mt-4 max-w-xl text-sm leading-relaxed text-white/80 md:text-base'>
            {t('Deploy in your own environment, keep full control of keys, models and spend.')}
          </p>
          <div className='mt-8 flex flex-wrap items-center justify-center gap-3'>
            <Button
              className='group bg-white text-slate-900 hover:bg-white/90 h-12 rounded-xl px-6 text-sm font-semibold shadow-lg'
              render={<Link to='/sign-up' />}
            >
              {t('Get Started')}
              <ArrowRight className='ml-1.5 size-4 transition-transform group-hover:translate-x-0.5' />
            </Button>
            <Button
              variant='outline'
              className='h-12 rounded-xl border-white/30 bg-white/5 px-6 text-sm font-medium text-white hover:bg-white/15 hover:text-white'
              render={<Link to='/pricing' />}
            >
              {t('View Pricing')}
            </Button>
          </div>
        </div>
      </div>
    </section>
  )
}
