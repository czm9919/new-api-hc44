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
import { ArrowRight, ArrowUpRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Logo } from '@/assets/logo'
import { Button } from '@/components/ui/button'
import { useStatus } from '@/hooks/use-status'

interface HeroProps {
  className?: string
  isAuthenticated?: boolean
}

const ROUTES = [
  { id: '01', upstream: 'pool/premium-fast', rule: 'weight 60', ms: '412' },
  { id: '02', upstream: 'pool/balanced', rule: 'weight 30', ms: '538' },
  { id: '03', upstream: 'pool/economy', rule: 'failover', ms: '1,140' },
  { id: '04', upstream: 'direct/backup', rule: 'standby', ms: '—' },
]

export function Hero(props: HeroProps) {
  const { t } = useTranslation()
  const { status } = useStatus()
  const docsUrl = (status?.docs_link as string | undefined) || '/about/'
  const docsIsExternal = docsUrl.startsWith('http')

  return (
    <section className='border-foreground/80 relative border-b'>
      <div className='mx-auto max-w-6xl px-5 sm:px-8'>
        <div className='grid gap-12 py-12 md:grid-cols-12 md:gap-8 md:py-16 lg:py-20'>
          <div className='flex flex-col justify-center md:col-span-7'>
            <div className='ag-label text-muted-foreground flex flex-wrap items-center gap-x-3 gap-y-2'>
              <Logo className='size-5' />
              <span className='text-foreground'>AetherGate</span>
              <span className='bg-foreground/30 h-px w-6' aria-hidden='true' />
              <span>{t('Model relay')}</span>
              <span aria-hidden='true'>/</span>
              <span>No. 001</span>
            </div>

            <h1 className='font-display mt-8 text-[clamp(2.7rem,6.8vw,5.2rem)] leading-[0.98] font-medium tracking-[-0.02em] text-balance'>
              {t('Every model,')}
              <br />
              <span className='text-primary italic'>{t('one gate.')}</span>
            </h1>

            <p className='text-muted-foreground mt-7 max-w-xl text-[15px] leading-relaxed text-pretty md:text-base'>
              {t(
                'AetherGate puts every model provider behind a single OpenAI-compatible endpoint. Routing, keys, quotas and metering stay in one place — your client code stays untouched.'
              )}
            </p>

            <div className='mt-8 flex flex-wrap items-center gap-x-6 gap-y-4'>
              {props.isAuthenticated ? (
                <Button
                  className='bg-foreground text-background hover:bg-foreground/88 h-11 rounded-sm px-5 text-sm font-medium'
                  render={<Link to='/dashboard' />}
                >
                  {t('Open console')}
                  <ArrowRight className='ml-2 size-4' />
                </Button>
              ) : (
                <Button
                  className='bg-foreground text-background hover:bg-foreground/88 h-11 rounded-sm px-5 text-sm font-medium'
                  render={<Link to='/sign-up' />}
                >
                  {t('Open console')}
                  <ArrowRight className='ml-2 size-4' />
                </Button>
              )}
              <Link
                to='/pricing'
                className='text-foreground hover:text-primary inline-flex items-center gap-1 border-b border-current pb-0.5 text-sm font-medium transition-colors'
              >
                {t('Explore models')}
                <ArrowUpRight className='size-4' />
              </Link>
              {docsIsExternal ? (
                <a
                  href={docsUrl}
                  target='_blank'
                  rel='noopener noreferrer'
                  className='text-muted-foreground hover:text-foreground text-sm underline-offset-4 hover:underline'
                >
                  {t('Docs')}
                </a>
              ) : (
                <Link
                  to={docsUrl}
                  className='text-muted-foreground hover:text-foreground text-sm underline-offset-4 hover:underline'
                >
                  {t('Docs')}
                </Link>
              )}
            </div>

            <div className='text-muted-foreground border-foreground/15 mt-10 flex flex-wrap gap-x-8 gap-y-2 border-t pt-4 font-code text-[11px] tracking-[0.12em]'>
              <span>POST /v1/chat/completions</span>
              <span>OpenAI · Anthropic · Gemini</span>
              <span>{t('Self-hosted')}</span>
            </div>
          </div>

          <div className='flex items-center md:col-span-5'>
            <figure className='w-full'>
              <div className='border-foreground/80 bg-card border'>
                <figcaption className='border-foreground/80 flex items-center justify-between border-b px-4 py-2.5'>
                  <span className='ag-label'>{t('Route sheet')}</span>
                  <span className='ag-label text-primary inline-flex items-center gap-2'>
                    <span className='bg-primary size-1.5' aria-hidden='true' />
                    {t('Live')}
                  </span>
                </figcaption>

                <div className='text-muted-foreground flex items-center justify-between px-4 pt-4 pb-3 font-code text-[11px]'>
                  <span>POST /v1/chat/completions</span>
                  <span className='text-foreground'>200 OK · 412 ms</span>
                </div>

                <table className='w-full border-collapse text-left font-code text-[11px]'>
                  <thead>
                    <tr className='border-foreground/20 ag-label text-muted-foreground border-y'>
                      <th className='px-4 py-2 font-normal'>#</th>
                      <th className='py-2 font-normal'>{t('Upstream')}</th>
                      <th className='hidden py-2 font-normal sm:table-cell'>
                        {t('Rule')}
                      </th>
                      <th className='px-4 py-2 text-right font-normal'>
                        {t('ms')}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {ROUTES.map((row, index) => (
                      <tr
                        key={row.id}
                        className={
                          index === 0
                            ? 'bg-primary/10 border-primary border-l-2'
                            : 'border-foreground/10 border-b last:border-b-0'
                        }
                      >
                        <td className='text-muted-foreground px-4 py-2.5'>
                          {row.id}
                        </td>
                        <td className='py-2.5'>{row.upstream}</td>
                        <td className='text-muted-foreground hidden py-2.5 sm:table-cell'>
                          {row.rule}
                        </td>
                        <td className='px-4 py-2.5 text-right tabular-nums'>
                          {row.ms}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                <div className='border-foreground/20 flex items-center justify-between border-t px-4 py-3 font-code text-[11px]'>
                  <span className='text-muted-foreground'>
                    1,284 tok · $0.0031
                  </span>
                  <span className='text-primary'>routed 01 / 04</span>
                </div>

                <div className='border-foreground/15 bg-muted/50 text-muted-foreground overflow-x-auto border-t px-4 py-3 font-code text-[10.5px] whitespace-pre'>
                  {`curl $ORIGIN/v1/chat/completions \\\n  -H "Authorization: Bearer sk-..." \\\n  -d '{"model":"auto","stream":true}'`}
                </div>
              </div>
              <figcaption className='text-muted-foreground mt-3 font-code text-[10.5px]'>
                {t('Fig. 1 — three upstreams, one key, automatic failover.')}
              </figcaption>
            </figure>
          </div>
        </div>
      </div>
    </section>
  )
}
