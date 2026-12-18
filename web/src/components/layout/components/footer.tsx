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
import { useMemo, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { useStatus } from '@/hooks/use-status'
import { useSystemConfig } from '@/hooks/use-system-config'
import { DEFAULT_LOGO, DEFAULT_SYSTEM_NAME } from '@/lib/constants'
import { cn } from '@/lib/utils'

interface FooterLink {
  text: string
  href: string
}

interface FooterColumnProps {
  title: string
  links: FooterLink[]
}

interface FooterProps {
  logo?: string
  name?: string
  columns?: FooterColumnProps[]
  copyright?: string
  className?: string
}

function FooterLinkList(props: { links: FooterLink[] }) {
  const { t } = useTranslation()
  return (
    <ul className='space-y-2.5'>
      {props.links.map((link) => (
        <li key={`${link.text}:${link.href}`}>
          {link.href.startsWith('http') ? (
            <a
              href={link.href}
              target='_blank'
              rel='noopener noreferrer'
              className='text-muted-foreground hover:text-primary text-sm transition-colors'
            >
              {t(link.text)}
            </a>
          ) : (
            <Link
              to={link.href}
              className='text-muted-foreground hover:text-primary text-sm transition-colors'
            >
              {t(link.text)}
            </Link>
          )}
        </li>
      ))}
    </ul>
  )
}

function LegalLinks(props: { leadingSeparator?: boolean }) {
  const { t } = useTranslation()
  const { status } = useStatus()
  const items: { key: string; label: string; href: string }[] = []
  if (status?.user_agreement_enabled) {
    items.push({
      key: 'user-agreement',
      label: t('User Agreement'),
      href: '/user-agreement',
    })
  }
  if (status?.privacy_policy_enabled) {
    items.push({
      key: 'privacy-policy',
      label: t('Privacy Policy'),
      href: '/privacy-policy',
    })
  }
  if (items.length === 0) return null
  return (
    <>
      {items.map((item, index) => (
        <span key={item.key} className='inline-flex items-center gap-2'>
          {(props.leadingSeparator || index > 0) && (
            <span aria-hidden='true' className='text-border'>
              ·
            </span>
          )}
          <Link
            to={item.href}
            className='hover:text-foreground transition-colors'
          >
            {item.label}
          </Link>
        </span>
      ))}
    </>
  )
}

export function Footer(props: FooterProps) {
  const { t } = useTranslation()
  const { systemName, logo: systemLogo, footerHtml } = useSystemConfig()

  const displayLogo = systemLogo || props.logo || DEFAULT_LOGO
  const displayName = systemName || props.name || DEFAULT_SYSTEM_NAME
  const currentYear = new Date().getFullYear()

  const columns = useMemo<FooterColumnProps[]>(() => {
    if (props.columns) return props.columns
    return [
      {
        title: t('Product'),
        links: [
          { text: t('Explore models'), href: '/pricing' },
          { text: t('Sign in'), href: '/sign-in' },
          { text: t('Sign up'), href: '/sign-up' },
          { text: t('About'), href: '/about' },
        ],
      },
      {
        title: t('Workspace'),
        links: [
          { text: t('Open dashboard'), href: '/dashboard' },
          { text: t('API Keys'), href: '/keys' },
          { text: t('Usage Logs'), href: '/usage-logs/common' },
        ],
      },
      {
        title: t('Account'),
        links: [
          { text: t('Profile'), href: '/profile' },
          { text: t('Wallet'), href: '/wallet' },
          { text: t('Security & Access'), href: '/security' },
        ],
      },
    ]
  }, [props.columns, t])

  const brandBlock = (
    <div className='max-w-xs'>
      <Link to='/' className='inline-flex items-center gap-2.5'>
        <img
          src={displayLogo}
          alt={displayName}
          className='size-9 rounded-[10px] object-cover'
        />
        <span className='text-[19px] font-semibold tracking-tight'>
          {displayName}
        </span>
      </Link>
      <p className='text-muted-foreground mt-4 max-w-[16rem] text-sm leading-relaxed'>
        {t('One gate for every model.')}
      </p>
    </div>
  )

  const bottomRow = (extra?: ReactNode) => (
    <div className='text-muted-foreground border-border/70 mt-10 flex flex-col items-center justify-between gap-3 border-t pt-6 text-xs sm:flex-row'>
      <div className='flex flex-wrap items-center justify-center gap-x-2 gap-y-1 sm:justify-start'>
        <span>
          &copy; {currentYear} {displayName}
        </span>
        {props.copyright && <span>{props.copyright}</span>}
        <LegalLinks leadingSeparator />
      </div>
      {extra ?? (
        <span className='text-muted-foreground/80'>
          {t('Unified · Governed · Observable')}
        </span>
      )}
    </div>
  )

  if (footerHtml) {
    return (
      <footer
        className={cn(
          'border-border bg-card relative z-10 border-t',
          props.className
        )}
      >
        <div className='mx-auto w-full max-w-6xl px-5 py-10 sm:px-8'>
          <div
            className='custom-footer text-muted-foreground text-sm'
            dangerouslySetInnerHTML={{ __html: footerHtml }}
          />
          {bottomRow()}
        </div>
      </footer>
    )
  }

  return (
    <footer
      className={cn(
        'border-border bg-card relative z-10 border-t',
        props.className
      )}
    >
      <div className='mx-auto max-w-6xl px-5 py-12 sm:px-8 md:py-14'>
        <div className='flex flex-col justify-between gap-10 md:flex-row md:gap-16'>
          {brandBlock}
          <div className='grid grid-cols-2 gap-8 sm:grid-cols-3 md:gap-14'>
            {columns.map((column) => (
              <div key={column.title}>
                <p className='mb-4 text-sm font-semibold'>{t(column.title)}</p>
                <FooterLinkList links={column.links} />
              </div>
            ))}
          </div>
        </div>
        {bottomRow()}
      </div>
    </footer>
  )
}
