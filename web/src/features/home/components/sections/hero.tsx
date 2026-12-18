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
import { ArrowRight, ArrowUpRight, BookOpen, ShieldCheck, Sparkles, Zap } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Logo } from '@/assets/logo'
import { Button } from '@/components/ui/button'
import { useStatus } from '@/hooks/use-status'

interface HeroProps {
  className?: string
  isAuthenticated?: boolean
}

export function Hero(props: HeroProps) {
  const { t } = useTranslation()
  const { status } = useStatus()
  const docsUrl = (status?.docs_link as string | undefined) || '/about/'

  const docsButton = docsUrl.startsWith('http') ? (
    <Button
      variant='ghost'
      className='text-muted-foreground hover:text-foreground h-11 rounded-xl px-4 text-sm'
      render={<a href={docsUrl} target='_blank' rel='noopener noreferrer' />}
    >
      <BookOpen className='mr-1.5 size-4' />
      {t('Docs')}
    </Button>
  ) : (
    <Button
      variant='ghost'
      className='text-muted-foreground hover:text-foreground h-11 rounded-xl px-4 text-sm'
      render={<Link to={docsUrl} />}
    >
      <BookOpen className='mr-1.5 size-4' />
      {t('Docs')}
    </Button>
  )

  return (
    <section className='relative overflow-hidden px-4 pt-12 pb-14 sm:px-6 md:pt-20 md:pb-20'>
      {/* Aurora backdrop */}
      <div aria-hidden className='pointer-events-none absolute inset-0 -z-10'>
        <div className='absolute -top-48 left-1/2 h-[38rem] w-[64rem] -translate-x-1/2 rounded-full bg-[radial-gradient(closest-side,color-mix(in_oklch,var(--primary)_38%,transparent),transparent)] opacity-70 blur-2xl' />
        <div className='absolute top-24 -right-24 h-[28rem] w-[28rem] rounded-full bg-[radial-gradient(closest-side,oklch(0.78_0.14_205/0.35),transparent)] blur-3xl' />
        <div className='absolute top-52 -left-28 h-[26rem] w-[26rem] rounded-full bg-[radial-gradient(closest-side,oklch(0.68_0.20_325/0.28),transparent)] blur-3xl' />
        <div className='absolute inset-0 bg-[linear-gradient(to_right,var(--border)_1px,transparent_1px),linear-gradient(to_bottom,var(--border)_1px,transparent_1px)] [mask-image:radial-gradient(ellipse_65%_45%_at_50%_20%,black_15%,transparent_100%)] bg-[size:3.5rem_3.5rem] opacity-40' />
      </div>

      <div className='mx-auto max-w-6xl'>
        <div className='mx-auto flex max-w-3xl flex-col items-center text-center'>
          <div className='landing-animate-fade-up border-border/70 bg-background/70 mb-6 inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-[12px] font-medium shadow-sm backdrop-blur'>
            <Logo className='size-4' />
            <span className='tracking-tight'>AetherGate</span>
            <span className='bg-border h-3 w-px' />
            <span className='text-muted-foreground'>{t('AI Relay Fabric')}</span>
            <Sparkles className='text-primary size-3.5' />
          </div>

          <h1 className='landing-animate-fade-up text-[clamp(2.1rem,6.4vw,4rem)] leading-[1.06] font-bold tracking-[-0.035em] text-balance'>
            {t('One endpoint for every model')}
            <br />
            <span className='from-primary via-fuchsia-500 to-cyan-500 bg-gradient-to-r bg-clip-text text-transparent'>
              {t('Built for the agent era')}
            </span>
          </h1>

          <p className='landing-animate-fade-up text-muted-foreground mt-6 max-w-2xl text-base leading-relaxed text-pretty md:text-lg'>
            {t(
              'AetherGate unifies model access behind one OpenAI-compatible endpoint. Route, govern, meter and observe every request without rewriting your stack.'
            )}
          </p>

          <div className='landing-animate-fade-up mt-9 flex flex-wrap items-center justify-center gap-3'>
            {props.isAuthenticated ? (
              <Button
                className='group h-12 rounded-xl px-6 text-sm font-semibold shadow-lg shadow-primary/20'
                render={<Link to='/dashboard' />}
              >
                {t('Open dashboard')}
                <ArrowRight className='ml-1.5 size-4 transition-transform group-hover:translate-x-0.5' />
              </Button>
            ) : (
              <Button
                className='group h-12 rounded-xl px-6 text-sm font-semibold shadow-lg shadow-primary/20'
                render={<Link to='/sign-up' />}
              >
                {t('Start building')}
                <ArrowRight className='ml-1.5 size-4 transition-transform group-hover:translate-x-0.5' />
              </Button>
            )}
            <Button
              variant='outline'
              className='bg-background/70 h-12 rounded-xl border-border/70 px-6 text-sm font-medium backdrop-blur'
              render={<Link to='/pricing' />}
            >
              {t('Explore models')}
              <ArrowUpRight className='ml-1 size-4' />
            </Button>
            {docsButton}
          </div>

          <div className='text-muted-foreground mt-7 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs'>
            <span className='inline-flex items-center gap-1.5'>
              <ShieldCheck className='text-primary size-3.5' />
              {t('OpenAI-compatible endpoint')}
            </span>
            <span className='inline-flex items-center gap-1.5'>
              <Zap className='text-primary size-3.5' />
              {t('One key, every provider')}
            </span>
          </div>
        </div>

        {/* Relay preview panel */}
        <div className='landing-animate-fade-up relative mx-auto mt-14 max-w-5xl'>
          <div className='from-primary/60 via-primary/10 to-cyan-400/50 absolute -inset-px -z-10 rounded-[1.4rem] bg-gradient-to-r blur-[2px]' />
          <div className='bg-card/95 overflow-hidden rounded-[1.35rem] border shadow-2xl backdrop-blur'>
            <div className='border-border/70 bg-muted/40 flex items-center justify-between gap-3 border-b px-4 py-3 sm:px-5'>
              <div className='flex items-center gap-2'>
                <span className='size-2.5 rounded-full bg-rose-400/80' />
                <span className='size-2.5 rounded-full bg-amber-400/80' />
                <span className='size-2.5 rounded-full bg-emerald-400/80' />
                <span className='text-muted-foreground ml-2 font-mono text-[11px] tracking-wide'>
                  aethergate · relay-console
                </span>
              </div>
              <span className='border-border/70 bg-background inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[10px] text-emerald-600 dark:text-emerald-400'>
                <span className='size-1.5 rounded-full bg-emerald-500' />
                {t('Live route preview')}
              </span>
            </div>

            <div className='grid gap-0 lg:grid-cols-[1.05fr_1fr]'>
              <div className='border-border/70 bg-muted/20 space-y-4 border-b p-5 font-mono text-[12px] leading-relaxed lg:border-r lg:border-b-0 sm:p-6'>
                <div className='text-muted-foreground flex items-center justify-between'>
                  <span>POST /v1/chat/completions</span>
                  <span className='text-primary'>200 OK · 412ms</span>
                </div>
                <pre className='text-foreground/85 overflow-x-auto whitespace-pre-wrap'>{`{
  "model": "auto",
  "messages": [
    { "role": "user", "content": "Ship it." }
  ],
  "stream": true
}`}</pre>
                <div className='border-border/70 bg-background/70 flex items-center justify-between rounded-xl border px-3 py-2'>
                  <span className='text-muted-foreground'>resolved upstream</span>
                  <span className='text-primary font-medium'>pool / premium-fast</span>
                </div>
                <div className='grid grid-cols-3 gap-2'>
                  {[
                    { k: 'tokens', v: '1,284' },
                    { k: 'cost', v: '$0.0031' },
                    { k: 'retries', v: '0' },
                  ].map((m) => (
                    <div key={m.k} className='border-border/70 bg-background/70 rounded-xl border px-3 py-2'>
                      <div className='text-muted-foreground text-[10px] uppercase tracking-wide'>{m.k}</div>
                      <div className='text-foreground mt-0.5 text-sm font-semibold'>{m.v}</div>
                    </div>
                  ))}
                </div>
              </div>

              <div className='relative p-5 sm:p-6'>
                <div className='text-muted-foreground mb-4 text-[11px] font-medium tracking-[0.16em] uppercase'>
                  {t('Routing pipeline')}
                </div>
                <div className='space-y-3'>
                  {[
                    { step: '01', title: t('Your app'), desc: 'OpenAI SDK · base_url = gateway', accent: 'from-cyan-400/80 to-sky-500/80' },
                    { step: '02', title: t('Unified ingress'), desc: t('Auth · quota · rate limit · policy'), accent: 'from-primary to-fuchsia-500' },
                    { step: '03', title: t('Model routes'), desc: t('Weighted pools · failover · cost-aware'), accent: 'from-amber-400/90 to-orange-500/90' },
                  ].map((node, i) => (
                    <div key={node.step} className='relative'>
                      <div className='border-border/70 bg-background/80 flex items-center gap-3 rounded-xl border px-3.5 py-3 shadow-sm'>
                        <div className={`flex size-9 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br ${node.accent} text-xs font-bold text-white`}>
                          {node.step}
                        </div>
                        <div className='min-w-0'>
                          <div className='truncate text-sm font-semibold'>{node.title}</div>
                          <div className='text-muted-foreground truncate font-mono text-[11px]'>{node.desc}</div>
                        </div>
                        <span className='ml-auto size-2 shrink-0 rounded-full bg-emerald-500' />
                      </div>
                      {i < 2 && (
                        <div aria-hidden className='from-border to-primary/50 mx-auto h-3 w-px bg-gradient-to-b' />
                      )}
                    </div>
                  ))}
                </div>
                <div className='border-primary/20 bg-primary/5 mt-4 flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs'>
                  <ShieldCheck className='text-primary size-4 shrink-0' />
                  <span className='text-muted-foreground'>
                    {t('Every request is signed, metered and replayable.')}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
