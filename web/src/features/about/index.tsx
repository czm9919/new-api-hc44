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
import { useQuery } from '@tanstack/react-query'
import { Activity, Layers, Settings2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { PublicLayout } from '@/components/layout'
import { RichContent } from '@/components/rich-content'
import { Skeleton } from '@/components/ui/skeleton'
import { useStatus } from '@/hooks/use-status'
import { isHttpUrl, isLikelyHtml } from '@/lib/content-format'
import { DEFAULT_LOGO, DEFAULT_SYSTEM_NAME } from '@/lib/constants'
import { cn } from '@/lib/utils'
import { requireServerSuccess } from '@/lib/server-error-message'

import { getAboutContent } from './api'

function EmptyAboutState() {
  const { t } = useTranslation()
  const { status } = useStatus()
  const currentYear = new Date().getFullYear()
  const version = status?.version as string | undefined

  const pillars = [
    {
      icon: Layers,
      title: t('Routing fabric'),
      desc: t('One endpoint, pooled upstreams and policy-aware dispatch.'),
    },
    {
      icon: Settings2,
      title: t('Control plane'),
      desc: t('Keys, quotas, billing and audit in one console.'),
    },
    {
      icon: Activity,
      title: t('Observability'),
      desc: t('Every request metered, logged and traceable end to end.'),
    },
  ]

  const stages = [
    {
      step: '01',
      title: t('Your app'),
      desc: t('One OpenAI-compatible endpoint'),
    },
    {
      step: '02',
      title: DEFAULT_SYSTEM_NAME,
      desc: t('Policy routing, quotas and metering'),
    },
    {
      step: '03',
      title: t('AI providers'),
      desc: t('OpenAI · Anthropic · Gemini · more'),
    },
  ]

  return (
    <div className='relative'>
      {/* Brand hero ---------------------------------------------------- */}
      <div className='relative overflow-hidden bg-[linear-gradient(118deg,#312e81_0%,#4f46e5_50%,#818cf8_100%)] text-white'>
        <div
          aria-hidden
          className='pointer-events-none absolute -top-28 right-8 size-80 rounded-full bg-white/10 blur-3xl'
        />
        <div
          aria-hidden
          className='pointer-events-none absolute -bottom-32 left-1/4 size-72 rounded-full bg-cyan-300/15 blur-3xl'
        />
        <div className='relative mx-auto max-w-6xl px-4 pt-14 pb-16 sm:px-6 lg:px-8'>
          <div className='max-w-3xl'>
            <div className='flex items-center gap-3'>
              <img
                src={DEFAULT_LOGO}
                alt={DEFAULT_SYSTEM_NAME}
                className='size-12 rounded-[14px] object-cover shadow-[0_10px_24px_rgba(3,20,60,0.35)] ring-1 ring-white/30'
              />
              <span className='inline-flex items-center rounded-full bg-white/15 px-3 py-1 text-[11px] font-medium tracking-wide text-white/90'>
                {t('About')}
              </span>
            </div>
            <h1 className='mt-6 text-4xl font-bold tracking-tight sm:text-5xl'>
              {DEFAULT_SYSTEM_NAME}
            </h1>
            <p className='font-display mt-4 max-w-2xl text-xl leading-snug text-white/90 text-balance sm:text-[1.6rem]'>
              {t('The unified relay layer for modern AI applications.')}
            </p>
            <p className='mt-4 max-w-2xl text-[15px] leading-relaxed text-white/75'>
              {t(
                'AetherGate routes, governs and meters model traffic across your upstream providers behind a single compatible endpoint.'
              )}
            </p>
            <div className='mt-6 flex flex-wrap items-center gap-2.5'>
              {[
                t('OpenAI-compatible API'),
                t('Policy routing & failover'),
                t('Metering & audit'),
              ].map((item) => (
                <span
                  key={item}
                  className='inline-flex items-center gap-1.5 rounded-full bg-white/12 px-3 py-1.5 text-xs font-medium text-white/90 ring-1 ring-white/15'
                >
                  <span className='size-1.5 rounded-full bg-cyan-300' />
                  {item}
                </span>
              ))}
              {version && (
                <span className='font-code rounded-full bg-black/20 px-3 py-1.5 text-[11px] text-white/80'>
                  {version}
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Relay line ---------------------------------------------------- */}
      <div className='mx-auto max-w-6xl px-4 sm:px-6 lg:px-8'>
        <div className='border-border/70 bg-card relative -mt-8 grid gap-4 rounded-[24px] border p-4 shadow-[0_18px_40px_-24px_rgba(16,24,40,0.25)] sm:grid-cols-3 sm:p-5'>
          {stages.map((stage, index) => (
            <div
              key={stage.step}
              className='bg-muted/40 relative flex items-start gap-3 rounded-2xl px-4 py-4'
            >
              <span
                className={cn(
                  'font-code flex size-9 shrink-0 items-center justify-center rounded-xl text-xs font-semibold',
                  index === 1
                    ? 'bg-primary text-white shadow-[0_6px_16px_-6px_rgba(79,70,229,0.7)]'
                    : 'bg-primary/10 text-primary'
                )}
              >
                {stage.step}
              </span>
              <div className='min-w-0'>
                <div className='text-foreground text-sm font-semibold'>
                  {stage.title}
                </div>
                <div className='text-muted-foreground mt-1 text-xs leading-relaxed'>
                  {stage.desc}
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Pillars ----------------------------------------------------- */}
        <div className='mt-10 grid gap-4 sm:grid-cols-3'>
          {pillars.map((p) => {
            const Icon = p.icon
            return (
              <div
                key={p.title}
                className='border-border/70 bg-card rounded-[20px] border p-6 shadow-[0_1px_2px_rgba(16,24,40,0.04)]'
              >
                <span className='bg-primary/10 text-primary flex size-11 items-center justify-center rounded-xl'>
                  <Icon className='size-5' aria-hidden='true' />
                </span>
                <h2 className='mt-4 text-base font-semibold tracking-tight'>
                  {p.title}
                </h2>
                <p className='text-muted-foreground mt-2 text-sm leading-relaxed'>
                  {p.desc}
                </p>
              </div>
            )
          })}
        </div>

        <div className='border-border/70 text-muted-foreground mt-10 border-t pt-6 text-center text-xs leading-relaxed'>
          &copy; {currentYear} {DEFAULT_SYSTEM_NAME} · {t('One gate for every model.')}
        </div>
      </div>
    </div>
  )
}

export function About() {
  const { t } = useTranslation()
  const { data, isLoading } = useQuery({
    queryKey: ['about-content'],
    queryFn: async () => requireServerSuccess(await getAboutContent()),
  })

  const rawContent = data?.data?.trim() ?? ''
  const hasContent = rawContent.length > 0
  const isUrl = hasContent && isHttpUrl(rawContent)
  const contentIsHtml = hasContent && isLikelyHtml(rawContent)

  if (isLoading) {
    return (
      <PublicLayout>
        <div className='mx-auto flex max-w-4xl flex-col gap-4 py-12'>
          <Skeleton className='h-8 w-[45%]' />
          <Skeleton className='h-4 w-full' />
          <Skeleton className='h-4 w-[90%]' />
          <Skeleton className='h-4 w-[80%]' />
        </div>
      </PublicLayout>
    )
  }

  if (!hasContent) {
    return (
      <PublicLayout>
        <EmptyAboutState />
      </PublicLayout>
    )
  }

  if (isUrl) {
    return (
      <PublicLayout showMainContainer={false}>
        <iframe
          src={rawContent}
          className='h-[calc(100svh-3.5rem-env(safe-area-inset-top,0px))] w-full border-0'
          title={t('About')}
          sandbox='allow-forms allow-popups allow-popups-to-escape-sandbox allow-scripts'
        />
      </PublicLayout>
    )
  }

  if (contentIsHtml) {
    return (
      <PublicLayout showMainContainer={false}>
        <RichContent
          mode='html'
          htmlVariant='isolated'
          content={rawContent}
          className='prose-neutral dark:prose-invert max-w-none'
        />
      </PublicLayout>
    )
  }

  return (
    <PublicLayout>
      <div className='mx-auto max-w-6xl px-4 py-8'>
        <RichContent
          mode='markdown'
          content={rawContent}
          className='prose-neutral dark:prose-invert max-w-none'
        />
      </div>
    </PublicLayout>
  )
}
