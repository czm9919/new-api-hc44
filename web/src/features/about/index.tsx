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
import { Activity, Layers, ShieldCheck, Sparkles } from 'lucide-react'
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
      icon: Layers,
      title: t('Routing fabric'),
      desc: t('One endpoint, pooled upstreams and policy-aware dispatch.'),
    },
    {
      icon: ShieldCheck,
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
    <div className='relative overflow-hidden'>
      <div
        aria-hidden
        className='pointer-events-none absolute inset-0 -z-10'
      >
        <div className='bg-primary/15 absolute -top-40 left-1/2 h-[30rem] w-[52rem] -translate-x-1/2 rounded-full blur-3xl' />
        <div className='absolute top-24 -right-24 h-[22rem] w-[22rem] rounded-full bg-cyan-400/15 blur-3xl' />
      </div>

      <div className='mx-auto max-w-4xl px-4 py-16 text-center sm:px-6 md:py-24'>
        <div className='border-border/70 bg-background/80 mx-auto inline-flex size-16 items-center justify-center rounded-2xl border shadow-lg backdrop-blur'>
          <Logo className='size-10' />
        </div>
        <div className='text-primary mt-5 font-mono text-[11px] font-semibold tracking-[0.24em] uppercase'>
          {t('About')}
        </div>
        <h1 className='mt-3 text-3xl font-bold tracking-[-0.03em] md:text-5xl'>
          {DEFAULT_SYSTEM_NAME}
        </h1>
        <p className='text-muted-foreground mx-auto mt-4 max-w-2xl text-base leading-relaxed md:text-lg'>
          {t('The unified relay layer for modern AI applications.')}
        </p>
        <p className='text-muted-foreground/80 mx-auto mt-3 max-w-2xl text-sm leading-relaxed'>
          {t(
            'AetherGate routes, governs and meters model traffic across your upstream providers behind a single compatible endpoint.'
          )}
        </p>
        {version && (
          <div className='mt-5 inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-mono text-[11px] text-muted-foreground'>
            <Sparkles className='text-primary size-3' />
            {version}
          </div>
        )}

        <div className='mt-14 grid gap-4 text-left sm:grid-cols-3'>
          {pillars.map((p) => {
            const Icon = p.icon
            return (
              <div
                key={p.title}
                className='border-border/70 bg-card rounded-2xl border p-5 shadow-sm'
              >
                <div className='bg-primary/10 text-primary inline-flex size-9 items-center justify-center rounded-xl'>
                  <Icon className='size-4.5' />
                </div>
                <h2 className='mt-4 text-sm font-semibold'>{p.title}</h2>
                <p className='text-muted-foreground mt-1.5 text-xs leading-relaxed'>
                  {p.desc}
                </p>
              </div>
            )
          })}
        </div>

        <div className='text-muted-foreground/70 mt-14 space-y-1.5 text-xs leading-relaxed'>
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
