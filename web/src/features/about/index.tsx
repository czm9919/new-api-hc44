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
      <div className='border-border border-b'>
        <div className='mx-auto max-w-6xl px-4 pt-12 pb-12 sm:px-6 lg:px-8 lg:pt-16'>
          <div className='max-w-3xl'>
            <div className='text-muted-foreground flex items-center gap-3 font-mono text-[11px] tracking-[0.14em] uppercase'>
              <img
                src={DEFAULT_LOGO}
                alt={DEFAULT_SYSTEM_NAME}
                className='border-border size-8 rounded-sm border object-cover'
              />
              {t('About')}
            </div>
            <h1 className='mt-5 text-[2.2rem] leading-[1.06] font-semibold tracking-[-0.035em] sm:text-[3rem]'>
              {DEFAULT_SYSTEM_NAME}
            </h1>
            <p className='font-display mt-4 max-w-2xl text-[1.15rem] leading-[1.45] tracking-[-0.01em] text-balance sm:text-[1.35rem]'>
              {t('The unified relay layer for modern AI applications.')}
            </p>
            <p className='text-muted-foreground mt-3 max-w-2xl text-[13.5px] leading-relaxed'>
              {t(
                'AetherGate routes, governs and meters model traffic across your upstream providers behind a single compatible endpoint.'
              )}
            </p>
            <dl className='border-border mt-8 grid grid-cols-2 gap-px border-t sm:grid-cols-4'>
              {[
                { k: t('Compatible API'), v: 'v1' },
                { k: t('Policy routing'), v: 'pool' },
                { k: t('Metering & audit'), v: 'ledger' },
                { k: t('Version'), v: version || '—' },
              ].map((item) => (
                <div key={item.k} className='py-3.5 pr-4'>
                  <dt className='text-muted-foreground text-[10.5px] tracking-[0.06em] uppercase'>
                    {item.k}
                  </dt>
                  <dd className='mt-1 font-mono text-[12px] tracking-tight'>
                    {item.v}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </div>

      {/* Relay line ---------------------------------------------------- */}
      <div className='mx-auto max-w-6xl px-4 sm:px-6 lg:px-8'>
        <div className='border-border grid border-b sm:grid-cols-3'>
          {stages.map((stage) => (
            <div
              key={stage.step}
              className='border-border flex items-start gap-3 py-5 sm:pr-6 sm:[&:not(:last-child)]:border-r sm:[&:not(:first-child)]:pl-6'
            >
              <span className='text-muted-foreground font-mono text-[11px] tabular-nums'>
                {stage.step}
              </span>
              <div className='min-w-0'>
                <div className='text-[13px] font-semibold tracking-tight'>
                  {stage.title}
                </div>
                <div className='text-muted-foreground mt-1 text-[11.5px] leading-relaxed'>
                  {stage.desc}
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Pillars ----------------------------------------------------- */}
        <div className='border-border grid border-b sm:grid-cols-3'>
          {pillars.map((p) => {
            const Icon = p.icon
            return (
              <div
                key={p.title}
                className='border-border py-6 sm:pr-6 sm:[&:not(:last-child)]:border-r sm:[&:not(:first-child)]:pl-6'
              >
                <Icon
                  className='text-muted-foreground size-4'
                  aria-hidden='true'
                />
                <h2 className='mt-3 text-[13.5px] font-semibold tracking-tight'>
                  {p.title}
                </h2>
                <p className='text-muted-foreground mt-1.5 text-[12.5px] leading-relaxed'>
                  {p.desc}
                </p>
              </div>
            )
          })}
        </div>

        <div className='text-muted-foreground py-6 font-mono text-[10.5px] leading-relaxed tracking-[0.04em]'>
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
