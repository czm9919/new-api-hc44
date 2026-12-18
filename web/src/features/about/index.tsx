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

  return (
    <div className='mx-auto max-w-4xl py-12 md:py-16'>
      <div className='flex flex-col items-center text-center'>
        <img
          src={DEFAULT_LOGO}
          alt={DEFAULT_SYSTEM_NAME}
          className='size-16 rounded-[18px] object-cover shadow-[0_10px_24px_rgba(10,89,247,0.22)]'
        />
        <p className='text-primary mt-5 text-xs font-semibold tracking-wide uppercase'>
          {t('About')}
        </p>
        <h1 className='mt-2 text-3xl font-bold tracking-tight sm:text-4xl'>
          {DEFAULT_SYSTEM_NAME}
        </h1>
        <p className='font-display text-foreground/85 mt-4 max-w-2xl text-xl leading-snug text-balance sm:text-2xl'>
          {t('The unified relay layer for modern AI applications.')}
        </p>
        <p className='text-muted-foreground mt-4 max-w-2xl text-[15px] leading-relaxed'>
          {t(
            'AetherGate routes, governs and meters model traffic across your upstream providers behind a single compatible endpoint.'
          )}
        </p>
        {version && (
          <span className='border-border bg-card text-muted-foreground mt-6 inline-flex items-center rounded-full border px-3 py-1 font-code text-[11px] shadow-xs'>
            {version}
          </span>
        )}
      </div>

      <div className='mt-12 grid gap-4 sm:grid-cols-3'>
        {pillars.map((p) => {
          const Icon = p.icon
          return (
            <div
              key={p.title}
              className='border-border/70 bg-card rounded-[20px] border p-6 shadow-xs'
            >
              <span className='bg-primary/10 text-primary flex size-11 items-center justify-center rounded-[14px]'>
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

      <div className='border-border/70 text-muted-foreground mt-10 space-y-1.5 border-t pt-6 text-center text-xs leading-relaxed'>
        <p>
          &copy; {currentYear} {DEFAULT_SYSTEM_NAME}
        </p>
        <p>
          {t(
            'Built on open-source components under the AGPL-3.0 license. Copyright and license notices are retained in the source repository.'
          )}
        </p>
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
