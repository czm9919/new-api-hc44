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
import {
  ArrowRight,
  CheckCircle2,
  CircleCheck,
  Sparkles,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { useStatus } from '@/hooks/use-status'

interface HeroProps {
  className?: string
  isAuthenticated?: boolean
}

const ROUTE_ROWS = [
  {
    name: 'OpenAI · GPT-4o',
    sub: 'pool / premium-fast',
    weight: '60',
    ms: '412 ms',
    tile: 'bg-primary/10 text-primary',
    active: true,
  },
  {
    name: 'Anthropic · Claude',
    sub: 'pool / balanced',
    weight: '30',
    ms: '538 ms',
    tile: 'bg-[#ff9f0a]/12 text-[#e07f00]',
    active: false,
  },
  {
    name: 'Gemini · Pro',
    sub: 'pool / economy',
    weight: '10',
    ms: '1,140 ms',
    tile: 'bg-success/12 text-success',
    active: false,
  },
]

export function Hero(props: HeroProps) {
  const { t } = useTranslation()
  const { status } = useStatus()
  const externalDocs = (status?.docs_link as string | undefined)?.trim() || ''
  const docsUrl = externalDocs || '/about/'
  const docsLabel = externalDocs ? t('Docs') : t('Learn more')
  const docsIsExternal = docsUrl.startsWith('http')

  return (
    <section className='hw-hero relative overflow-hidden'>
      <div className='mx-auto max-w-6xl px-5 pt-10 pb-16 sm:px-8 md:pt-16 md:pb-24'>
        <div className='grid items-center gap-14 lg:grid-cols-[1.05fr_0.95fr] lg:gap-12'>
          {/* Copy */}
          <div className='flex flex-col'>
            <span className='border-primary/15 bg-card/80 text-primary inline-flex w-fit items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-medium shadow-xs'>
              <Sparkles className='size-3.5' aria-hidden='true' />
              {t('Unified AI gateway')}
            </span>

            <h1 className='mt-6 text-[2.5rem] leading-[1.14] font-bold tracking-[-0.025em] text-balance sm:text-5xl lg:text-[3.5rem]'>
              {t('One gateway,')}
              <br />
              <span className='text-primary'>{t('every model.')}</span>
            </h1>

            <p className='text-muted-foreground mt-6 max-w-xl text-base leading-7 text-pretty sm:text-[17px]'>
              {t(
                'Connect OpenAI, Anthropic, Gemini and more behind one compatible endpoint. Routing, keys, quotas and usage live in one place.'
              )}
            </p>

            <div className='mt-8 flex flex-wrap items-center gap-3'>
              <Button
                className='h-12 rounded-full px-7 text-[15px] font-semibold shadow-[0_8px_20px_rgba(10,89,247,0.24)] transition-all hover:-translate-y-0.5 hover:bg-[#0a46c4] hover:shadow-[0_10px_24px_rgba(10,89,247,0.3)]'
                render={
                  <Link to={props.isAuthenticated ? '/dashboard' : '/sign-up'} />
                }
              >
                {t('Open console')}
                <ArrowRight className='ml-2 size-4' />
              </Button>
              <Button
                variant='outline'
                className='border-border bg-card h-12 rounded-full px-6 text-[15px] font-medium shadow-xs hover:border-primary/40 hover:text-primary'
                render={<Link to='/pricing' />}
              >
                {t('View Pricing')}
              </Button>
              {docsIsExternal ? (
                <a
                  href={docsUrl}
                  target='_blank'
                  rel='noopener noreferrer'
                  className='text-muted-foreground hover:text-primary px-2 text-sm font-medium transition-colors'
                >
                  {docsLabel}
                </a>
              ) : (
                <Link
                  to={docsUrl}
                  className='text-muted-foreground hover:text-primary px-2 text-sm font-medium transition-colors'
                >
                  {docsLabel}
                </Link>
              )}
            </div>

            <ul className='text-muted-foreground mt-9 flex flex-wrap gap-x-6 gap-y-2.5 text-sm'>
              {[
                t('OpenAI-compatible API'),
                t('Smart routing & failover'),
                t('Self-hosted'),
              ].map((item) => (
                <li key={item} className='flex items-center gap-1.5'>
                  <CheckCircle2
                    className='text-primary size-4 shrink-0'
                    aria-hidden='true'
                  />
                  {item}
                </li>
              ))}
            </ul>
          </div>

          {/* Product preview */}
          <div className='relative mx-auto w-full max-w-[520px] lg:mx-0'>
            <div
              aria-hidden='true'
              className='bg-primary/10 absolute inset-x-8 top-8 bottom-8 rounded-[36px]'
            />
            <div className='bg-card relative rounded-[24px] border border-white/70 p-4 shadow-[0_24px_60px_rgba(16,24,40,0.12)] sm:p-5 dark:border-border'>
              <div className='flex items-center justify-between gap-3 px-1 pb-4'>
                <div className='flex items-center gap-2.5'>
                  <span className='bg-primary text-primary-foreground flex size-8 items-center justify-center rounded-[10px]'>
                    <svg
                      viewBox='0 0 24 24'
                      className='size-4'
                      fill='none'
                      aria-hidden='true'
                    >
                      <path
                        d='M5 6.5h4.5v11H5M19 6.5h-4.5v11H19'
                        stroke='currentColor'
                        strokeWidth='2'
                        strokeLinecap='round'
                      />
                      <path
                        d='M10.5 12h4m0 0-1.8-1.8M14.5 12l-1.8 1.8'
                        stroke='currentColor'
                        strokeWidth='2'
                        strokeLinecap='round'
                        strokeLinejoin='round'
                      />
                    </svg>
                  </span>
                  <div className='leading-tight'>
                    <div className='text-sm font-semibold'>
                      {t('Live routing')}
                    </div>
                    <div className='text-muted-foreground text-[11px]'>
                      AetherGate Router
                    </div>
                  </div>
                </div>
                <span className='bg-success/10 text-success inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold'>
                  <span
                    className='bg-success size-1.5 rounded-full'
                    aria-hidden='true'
                  />
                  {t('Healthy')}
                </span>
              </div>

              <div className='bg-muted/60 flex items-center justify-between gap-2 rounded-xl px-3.5 py-2.5'>
                <span className='text-muted-foreground truncate font-code text-[11px]'>
                  POST /v1/chat/completions
                </span>
                <span className='text-success shrink-0 rounded-full bg-success/10 px-2 py-0.5 font-code text-[10.5px] font-semibold'>
                  200 OK · 412 ms
                </span>
              </div>

              <div className='mt-3 space-y-2'>
                {ROUTE_ROWS.map((row) => (
                  <div
                    key={row.name}
                    className={
                      row.active
                        ? 'border-primary/25 bg-primary/[0.04] flex items-center gap-3 rounded-xl border px-3 py-2.5'
                        : 'border-border/70 flex items-center gap-3 rounded-xl border px-3 py-2.5'
                    }
                  >
                    <span
                      className={`flex size-8 shrink-0 items-center justify-center rounded-[10px] text-[11px] font-bold ${row.tile}`}
                    >
                      {row.name.slice(0, 1)}
                    </span>
                    <div className='min-w-0 flex-1 leading-tight'>
                      <div className='truncate text-[13px] font-semibold'>
                        {row.name}
                      </div>
                      <div className='text-muted-foreground truncate font-code text-[10.5px]'>
                        {row.sub}
                      </div>
                    </div>
                    <div className='shrink-0 text-right leading-tight'>
                      <div className='text-muted-foreground text-[10px]'>
                        {t('Weight')} {row.weight}
                      </div>
                      <div className='font-code text-[11px] font-medium tabular-nums'>
                        {row.ms}
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div className='mt-4 grid grid-cols-2 gap-3'>
                <div className='bg-primary/[0.07] rounded-xl px-3.5 py-3'>
                  <div className='text-muted-foreground text-[11px] font-medium'>
                    {t('Latency')}
                  </div>
                  <div className='mt-1 text-lg leading-none font-bold tracking-tight'>
                    412<span className='text-muted-foreground ml-0.5 text-xs font-medium'>ms</span>
                  </div>
                </div>
                <div className='bg-success/[0.09] rounded-xl px-3.5 py-3'>
                  <div className='text-muted-foreground text-[11px] font-medium'>
                    {t('Cost')}
                  </div>
                  <div className='mt-1 text-lg leading-none font-bold tracking-tight'>
                    $0.0031
                  </div>
                </div>
              </div>
            </div>

            <div className='bg-card border-border/70 absolute -bottom-10 -left-2 hidden items-center gap-2.5 rounded-2xl border px-4 py-3 shadow-lg sm:flex'>
              <span className='bg-success/12 text-success flex size-8 shrink-0 items-center justify-center rounded-full'>
                <CircleCheck className='size-4' aria-hidden='true' />
              </span>
              <span className='leading-tight'>
                <span className='block text-xs font-semibold'>
                  {t('Automatic failover')}
                </span>
                <span className='text-muted-foreground block text-[11px]'>
                  {t('Zero downtime')}
                </span>
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
