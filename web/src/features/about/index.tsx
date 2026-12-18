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
import { useTranslation } from 'react-i18next'

import { Logo } from '@/assets/logo'
import { PublicLayout } from '@/components/layout'
import { RichContent } from '@/components/rich-content'
import { Skeleton } from '@/components/ui/skeleton'
import { useStatus } from '@/hooks/use-status'
import { isHttpUrl, isLikelyHtml } from '@/lib/content-format'
import { DEFAULT_SYSTEM_NAME } from '@/lib/constants'
import { requireServerSuccess } from '@/lib/server-error-message'

import { getAboutContent } from './api'

function EmptyAboutState() {
  const { t } = useTranslation()
  const { status } = useStatus()
  const currentYear = new Date().getFullYear()
  const version = status?.version as string | undefined

  const pillars = [
    {
      title: t('Routing fabric'),
      desc: t('One endpoint, pooled upstreams and policy-aware dispatch.'),
    },
    {
      title: t('Control plane'),
      desc: t('Keys, quotas, billing and audit in one console.'),
    },
    {
      title: t('Observability'),
      desc: t('Every request metered, logged and traceable end to end.'),
    },
  ]

  return (
    <div className='border-foreground/80 -mt-6 border-b'>
      <div className='mx-auto max-w-4xl'>
        <div className='px-1 py-12 md:py-16'>
          <p className='ag-label text-primary'>{t('About')} / Colophon</p>

          <div className='mt-7 flex items-center gap-4'>
            <Logo className='size-11 shrink-0' />
            <h1 className='font-display text-[2.75rem] leading-none font-medium tracking-[-0.02em] md:text-5xl'>
              {DEFAULT_SYSTEM_NAME}
            </h1>
          </div>

          <p className='font-display mt-9 max-w-2xl text-2xl leading-[1.22] text-balance md:text-[1.9rem]'>
            {t('The unified relay layer for modern AI applications.')}
          </p>
          <p className='text-muted-foreground mt-6 max-w-2xl text-sm leading-relaxed md:text-[15px]'>
            {t(
              'AetherGate routes, governs and meters model traffic across your upstream providers behind a single compatible endpoint.'
            )}
          </p>
          {version && (
            <p className='border-foreground/30 text-muted-foreground mt-7 inline-block border px-2.5 py-1 font-code text-[11px]'>
              {version}
            </p>
          )}
        </div>

        <div className='border-foreground/15 grid border-t sm:grid-cols-3'>
          {pillars.map((p, index) => (
            <div
              key={p.title}
              className={`border-foreground/15 py-7 sm:px-6 ${
                index > 0 ? 'border-t sm:border-t-0 sm:border-l' : 'sm:pl-0'
              } ${index === pillars.length - 1 ? 'sm:pr-0' : ''}`}
            >
              <span className='font-code text-[11px] text-primary'>
                {String(index + 1).padStart(2, '0')}
              </span>
              <h2 className='mt-4 text-base font-semibold tracking-tight'>
                {p.title}
              </h2>
              <p className='text-muted-foreground mt-2 text-sm leading-relaxed'>
                {p.desc}
              </p>
            </div>
          ))}
        </div>

        <div className='border-foreground/15 text-muted-foreground space-y-1.5 border-t py-6 font-code text-[10.5px] leading-relaxed'>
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
