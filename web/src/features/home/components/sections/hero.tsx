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
import { useStatus } from '@/hooks/use-status'

interface HeroProps {
  className?: string
  isAuthenticated?: boolean
}

const ROUTE_ROWS = [
  {
    model: 'gpt-4o',
    provider: 'openai',
    pool: 'premium-fast',
    weight: '60',
    ms: '412',
  },
  {
    model: 'claude-sonnet-4',
    provider: 'anthropic',
    pool: 'balanced',
    weight: '30',
    ms: '538',
  },
  {
    model: 'gemini-2.5-pro',
    provider: 'google',
    pool: 'economy',
    weight: '10',
    ms: '1,140',
  },
]

/**
 * 首屏（hc75 · flat）。
 *
 * 左侧是排版：等宽小标、超大标题、两行正文、一条底线列出的三个承诺。
 * 右侧不是"插画卡片"，而是一张技术要求表：表头 + 三行 + 汇总行，
 * 全部用 1px 线分隔，没有任何圆角容器、阴影或渐变。
 */
export function Hero(props: HeroProps) {
  const { t } = useTranslation()
  const { status } = useStatus()
  const externalDocs = (status?.docs_link as string | undefined)?.trim() || ''
  const docsUrl = externalDocs || '/about/'
  const docsLabel = externalDocs ? t('Docs') : t('Learn more')
  const docsIsExternal = docsUrl.startsWith('http')

  return (
    <section className='border-border border-b'>
      <div className='mx-auto max-w-6xl px-4 sm:px-6 lg:px-8'>
        <div className='grid gap-12 py-14 lg:grid-cols-[1.1fr_0.9fr] lg:gap-16 lg:py-20'>
          {/* Copy column */}
          <div className='flex flex-col justify-center'>
            <div className='text-muted-foreground flex items-center gap-2 font-mono text-[11px] tracking-[0.14em] uppercase'>
              <span className='bg-foreground inline-block size-1.5' />
              {t('Unified AI gateway')}
            </div>

            <h1 className='mt-6 text-[2.6rem] leading-[1.02] font-semibold tracking-[-0.035em] text-balance sm:text-[3.4rem]'>
              {t('One gateway,')}
              <br />
              {t('every model.')}
            </h1>

            <p className='text-muted-foreground mt-6 max-w-md text-[15px] leading-7 text-pretty'>
              {t(
                'Connect OpenAI, Anthropic, Gemini and more behind one compatible endpoint. Routing, keys, quotas and usage live in one place.'
              )}
            </p>

            <div className='mt-8 flex flex-wrap items-center gap-2'>
              <Button
                className='h-10 rounded-sm px-5 text-[13px] font-medium'
                render={
                  <Link to={props.isAuthenticated ? '/dashboard' : '/sign-up'} />
                }
              >
                {t('Open console')}
                <ArrowRight className='ml-1.5 size-3.5' />
              </Button>
              <Button
                variant='outline'
                className='h-10 rounded-sm px-5 text-[13px] font-medium'
                render={<Link to='/pricing' />}
              >
                {t('View Pricing')}
              </Button>
              {docsIsExternal ? (
                <a
                  href={docsUrl}
                  target='_blank'
                  rel='noopener noreferrer'
                  className='text-muted-foreground hover:text-foreground ms-1 text-[13px] underline decoration-border underline-offset-4 transition-colors'
                >
                  {docsLabel}
                </a>
              ) : (
                <Link
                  to={docsUrl}
                  className='text-muted-foreground hover:text-foreground ms-1 text-[13px] underline decoration-border underline-offset-4 transition-colors'
                >
                  {docsLabel}
                </Link>
              )}
            </div>

            <dl className='border-border mt-10 grid grid-cols-3 gap-px border-t'>
              {[
                { k: t('OpenAI-compatible API'), v: 'v1' },
                { k: t('Smart routing & failover'), v: 'pool' },
                { k: t('Self-hosted'), v: 'local' },
              ].map((item) => (
                <div key={item.k} className='py-4 pr-4'>
                  <dt className='text-muted-foreground text-[11px] leading-snug'>
                    {item.k}
                  </dt>
                  <dd className='mt-1.5 font-mono text-[12px] tracking-tight'>
                    {item.v}
                  </dd>
                </div>
              ))}
            </dl>
          </div>

          {/* Spec table column */}
          <div className='border-border bg-card self-center border'>
            <div className='border-border flex items-center justify-between border-b px-4 py-2.5'>
              <span className='font-mono text-[11px] tracking-[0.1em] uppercase'>
                {t('Live routing')}
              </span>
              <span className='text-muted-foreground inline-flex items-center gap-1.5 font-mono text-[10.5px]'>
                <span className='bg-success size-1.5' />
                412 ms
              </span>
            </div>

            <div className='border-border text-muted-foreground grid grid-cols-[1.6fr_0.7fr_0.55fr] gap-2 border-b px-4 py-2 font-mono text-[10px] tracking-[0.08em] uppercase'>
              <span>{t('Model')}</span>
              <span>{t('Weight')}</span>
              <span className='text-right'>{t('Cost')}</span>
            </div>

            {ROUTE_ROWS.map((row) => (
              <div
                key={row.model}
                className='border-border/60 grid grid-cols-[1.6fr_0.7fr_0.55fr] items-baseline gap-2 border-b px-4 py-3 last:border-b-0'
              >
                <div className='min-w-0'>
                  <div className='truncate font-mono text-[12.5px] font-medium'>
                    {row.model}
                  </div>
                  <div className='text-muted-foreground mt-0.5 truncate text-[10.5px]'>
                    {row.provider} · {row.pool}
                  </div>
                </div>
                <div className='font-mono text-[12px] tabular-nums'>
                  {row.weight}
                </div>
                <div className='text-muted-foreground text-right font-mono text-[11px] tabular-nums'>
                  {row.ms}ms
                </div>
              </div>
            ))}

            <div className='bg-muted/60 grid grid-cols-3 divide-x divide-border'>
              {[
                { k: t('Latency'), v: '412ms' },
                { k: t('Success'), v: '99.98%' },
                { k: t('Cost'), v: '$0.0031' },
              ].map((item) => (
                <div key={item.k} className='px-4 py-3'>
                  <div className='text-muted-foreground text-[10.5px]'>
                    {item.k}
                  </div>
                  <div className='mt-1 font-mono text-[13px] tabular-nums'>
                    {item.v}
                  </div>
                </div>
              ))}
            </div>

            <div className='border-border text-muted-foreground flex items-center gap-2 border-t px-4 py-2.5 font-mono text-[10.5px]'>
              <span className='bg-success size-1.5' />
              POST /v1/chat/completions — 200 OK
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
