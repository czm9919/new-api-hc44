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
import { Link, useNavigate, useRouterState } from '@tanstack/react-router'
import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { Dialog } from '@/components/dialog'
import { LanguageSwitcher } from '@/components/language-switcher'
import { NotificationPopover } from '@/components/notification-popover'
import { ProfileDropdown } from '@/components/profile-dropdown'
import { ThemeSwitch } from '@/components/theme-switch'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useNotifications } from '@/hooks/use-notifications'
import { useSystemConfig } from '@/hooks/use-system-config'
import { useTopNavLinks } from '@/hooks/use-top-nav-links'
import { cn } from '@/lib/utils'
import { useAuthStore } from '@/stores/auth-store'

import { defaultTopNavLinks } from '../config/top-nav.config'
import type { TopNavLink } from '../types'
import { HeaderLogo } from './header-logo'

const AUTH_PROMPT_SECONDS = 5

type AuthPromptTarget = {
  title: string
  href: string
}

export interface PublicHeaderProps {
  navLinks?: TopNavLink[]
  mobileLinks?: TopNavLink[]
  navContent?: React.ReactNode
  showThemeSwitch?: boolean
  showLanguageSwitcher?: boolean
  logo?: React.ReactNode
  siteName?: string
  homeUrl?: string
  leftContent?: React.ReactNode
  rightContent?: React.ReactNode
  showNavigation?: boolean
  showAuthButtons?: boolean
  showNotifications?: boolean
  className?: string
}

/**
 * 每个公共页面形态的导航骨架（结构不同，不只是换色）：
 *
 * - home     悬浮胶囊导航，透明叠在首页天空渐变上，滚动后加实投影
 * - catalog  目录工具条：品牌 + 当前栏目 + 下划线页签 + 描边登录
 * - rankings 蓝色渐变顶栏，居中分段导航 + 白色主按钮
 * - about    居中刊头：左链接、中品牌、右操作，暖纸底色
 * - legal    文档极简栏：返回链接 + 品牌，右侧仅语言/主题
 * - default  其余通用页面保留白色通栏
 */
export function PublicHeader(props: PublicHeaderProps) {
  const {
    navLinks = defaultTopNavLinks,
    showThemeSwitch = true,
    showLanguageSwitcher = true,
    logo: customLogo,
    siteName: customSiteName,
    homeUrl = '/',
    showAuthButtons = true,
    showNotifications = true,
  } = props

  const { t } = useTranslation()
  const navigate = useNavigate()
  const [mobileOpen, setMobileOpen] = useState(false)
  const [authPromptTarget, setAuthPromptTarget] =
    useState<AuthPromptTarget | null>(null)
  const [authPromptSecondsLeft, setAuthPromptSecondsLeft] =
    useState(AUTH_PROMPT_SECONDS)
  const { auth } = useAuthStore()
  const {
    systemName,
    logo: systemLogo,
    loading,
    logoLoaded,
  } = useSystemConfig()
  const dynamicLinks = useTopNavLinks()
  const notifications = useNotifications()
  const routerState = useRouterState()
  const pathname = routerState.location.pathname

  const user = auth.user
  const isAuthenticated = !!user
  const displaySiteName = customSiteName || systemName
  const links = dynamicLinks.length > 0 ? dynamicLinks : navLinks

  let logoContent: ReactNode = (
    <HeaderLogo
      src={systemLogo}
      loading={loading}
      logoLoaded={logoLoaded}
      className='size-full rounded-[2px] object-cover'
    />
  )
  if (customLogo) logoContent = customLogo
  if (loading) logoContent = <Skeleton className='size-full rounded-[2px]' />

  useEffect(() => {
    document.body.style.overflow = mobileOpen ? 'hidden' : ''
    return () => {
      document.body.style.overflow = ''
    }
  }, [mobileOpen])

  useEffect(() => {
    if (!authPromptTarget) return

    const intervalId = window.setInterval(() => {
      setAuthPromptSecondsLeft((seconds) => Math.max(seconds - 1, 0))
    }, 1000)

    const timeoutId = window.setTimeout(() => {
      const redirect = authPromptTarget.href
      setAuthPromptTarget(null)
      navigate({ to: '/sign-in', search: { redirect } })
    }, AUTH_PROMPT_SECONDS * 1000)

    return () => {
      window.clearInterval(intervalId)
      window.clearTimeout(timeoutId)
    }
  }, [authPromptTarget, navigate])

  const closeAuthPrompt = useCallback(() => {
    setAuthPromptTarget(null)
    setAuthPromptSecondsLeft(AUTH_PROMPT_SECONDS)
  }, [])

  const navigateToSignIn = useCallback(() => {
    const redirect = authPromptTarget?.href || '/'
    setAuthPromptTarget(null)
    navigate({ to: '/sign-in', search: { redirect } })
  }, [authPromptTarget?.href, navigate])

  const handleNavLinkClick = useCallback(
    (
      event: React.MouseEvent<HTMLAnchorElement>,
      link: TopNavLink,
      closeMobile = false
    ) => {
      if (link.disabled) {
        event.preventDefault()
        return
      }

      if (link.requiresAuth) {
        event.preventDefault()
        if (closeMobile) {
          setMobileOpen(false)
        }
        setAuthPromptSecondsLeft(AUTH_PROMPT_SECONDS)
        setAuthPromptTarget({
          title: t(link.title),
          href: link.href,
        })
        return
      }

      if (closeMobile) {
        setMobileOpen(false)
      }
    },
    [t]
  )

  const isLinkActive = (link: TopNavLink) =>
    pathname === link.href ||
    (link.href !== '/' && pathname.startsWith(`${link.href}/`))

  /** 按形态渲染单个导航链接，保证 auth 拦截逻辑一致。 */
  const renderLink = (
    link: TopNavLink,
    className: string,
    activeClassName?: string
  ) => {
    const isActive = isLinkActive(link)
    const classes = cn(
      className,
      isActive && activeClassName,
      link.disabled && 'pointer-events-none opacity-50'
    )
    const key = `${link.title}:${link.href}`
    if (link.external) {
      return (
        <a
          key={key}
          href={link.href}
          title={t(link.title)}
          target='_blank'
          rel='noopener noreferrer'
          aria-disabled={link.disabled}
          tabIndex={link.disabled ? -1 : undefined}
          onClick={(event) => handleNavLinkClick(event, link)}
          className={classes}
        >
          {t(link.title)}
        </a>
      )
    }
    return (
      <Link
        key={key}
        to={link.href}
        title={t(link.title)}
        disabled={link.disabled}
        onClick={(event) => handleNavLinkClick(event, link)}
        className={classes}
      >
        {t(link.title)}
      </Link>
    )
  }

  const brandBlock = (
    <Link
      to={homeUrl}
      className='group flex min-w-0 items-center gap-2.5'
      aria-label={t('Go to home')}
    >
      <div className='flex size-8 shrink-0 items-center justify-center'>
        {logoContent}
      </div>
      <span
        className='max-w-48 truncate text-[15px] font-semibold tracking-[-0.01em]'
        title={displaySiteName}
      >
        {loading ? <Skeleton className='h-4 w-16' /> : displaySiteName}
      </span>
    </Link>
  )

  const iconControls = (
    <>
      {showLanguageSwitcher && <LanguageSwitcher />}
      {showThemeSwitch && <ThemeSwitch />}
      {showNotifications && (
        <NotificationPopover
          open={notifications.popoverOpen}
          onOpenChange={notifications.setPopoverOpen}
          unreadCount={notifications.unreadCount}
          activeTab={notifications.activeTab}
          onTabChange={notifications.setActiveTab}
          notice={notifications.notice}
          announcements={notifications.announcements}
          loading={notifications.loading}
        />
      )}
    </>
  )

  const authContent = isAuthenticated ? (
    <ProfileDropdown />
  ) : loading ? (
    <Skeleton className='h-8 w-16 rounded-sm' />
  ) : (
    <Button
      size='sm'
      className='h-8 rounded-sm px-3.5 text-[13px] font-medium'
      render={<Link to='/sign-in' />}
    >
      {t('Sign in')}
    </Button>
  )

  const hamburger = (
    <Button
      type='button'
      variant='ghost'
      size='icon'
      className='size-8 rounded-sm'
      onClick={() => setMobileOpen((v) => !v)}
      aria-label={t('Toggle navigation menu')}
    >
      <div className='relative size-4'>
        <span
          className={cn(
            'absolute inset-x-0 block h-[1.5px] origin-center bg-current transition-all duration-300',
            mobileOpen ? 'top-[7px] rotate-45' : 'top-[3px]'
          )}
        />
        <span
          className={cn(
            'absolute inset-x-0 top-[7px] block h-[1.5px] bg-current transition-all duration-300',
            mobileOpen ? 'scale-x-0 opacity-0' : 'opacity-100'
          )}
        />
        <span
          className={cn(
            'absolute inset-x-0 block h-[1.5px] origin-center bg-current transition-all duration-300',
            mobileOpen ? 'top-[7px] -rotate-45' : 'top-[11px]'
          )}
        />
      </div>
    </Button>
  )

  return (
    <>
      {/* 公共站顶栏：全站同一条扁平细线。品牌在左，导航居中偏右，工具在右。
       * 没有悬浮胶囊、没有渐变栏、没有毛玻璃——只有一 1px 底线与字距。 */}
      <header className='border-border bg-background sticky top-0 z-50 border-b pt-[env(safe-area-inset-top,0px)]'>
        <div className='mx-auto flex h-14 max-w-6xl items-center gap-6 px-4 sm:px-6 lg:px-8'>
          <div className='flex min-w-0 shrink-0 items-center'>{brandBlock}</div>

          <nav className='hidden min-w-0 flex-1 items-center gap-0.5 lg:flex'>
            {links.map((link) =>
              renderLink(
                link,
                'text-muted-foreground hover:text-foreground rounded-sm px-2.5 py-1.5 text-[13px] font-medium transition-colors',
                'text-foreground font-semibold'
              )
            )}
          </nav>

          <div className='ms-auto flex shrink-0 items-center gap-0.5'>
            <div className='hidden lg:flex lg:items-center lg:gap-0.5'>
              {iconControls}
            </div>
            {showAuthButtons && (
              <div className='ms-2 hidden lg:block'>{authContent}</div>
            )}
            <div className='flex items-center gap-1 lg:hidden'>
              {showThemeSwitch && <ThemeSwitch />}
              {showAuthButtons && !loading && isAuthenticated && (
                <ProfileDropdown />
              )}
              {hamburger}
            </div>
          </div>
        </div>
      </header>

      {/* Mobile full-screen overlay */}
      <div
        className={cn(
          'bg-background fixed inset-0 z-40 transition-opacity duration-200 lg:pointer-events-none lg:hidden',
          mobileOpen
            ? 'pointer-events-auto opacity-100'
            : 'pointer-events-none opacity-0'
        )}
      >
        <div className='flex h-full flex-col justify-between px-6 pt-20 pb-10'>
          <nav className='flex flex-col'>
            {links.map((link) => {
              const isActive = isLinkActive(link)
              const linkClassName = cn(
                'border-border flex items-center border-b py-3.5 text-[15px] font-medium tracking-tight transition-colors',
                isActive ? 'text-foreground' : 'text-muted-foreground',
                link.disabled && 'pointer-events-none opacity-50'
              )
              if (link.external) {
                return (
                  <a
                    key={`${link.title}:${link.href}`}
                    href={link.href}
                    target='_blank'
                    rel='noopener noreferrer'
                    aria-disabled={link.disabled}
                    tabIndex={link.disabled ? -1 : undefined}
                    onClick={(event) => handleNavLinkClick(event, link, true)}
                    className={linkClassName}
                  >
                    {t(link.title)}
                  </a>
                )
              }
              return (
                <Link
                  key={`${link.title}:${link.href}`}
                  to={link.href}
                  disabled={link.disabled}
                  onClick={(event) => handleNavLinkClick(event, link, true)}
                  className={linkClassName}
                >
                  {t(link.title)}
                </Link>
              )
            })}
          </nav>

          {showAuthButtons && (
            <Link
              to={isAuthenticated ? '/dashboard' : '/sign-in'}
              onClick={() => setMobileOpen(false)}
              className='bg-primary text-primary-foreground inline-flex h-11 items-center justify-center rounded-sm text-[14px] font-medium transition-opacity hover:opacity-90'
            >
              {isAuthenticated ? t('Go to Dashboard') : t('Sign in')}
            </Link>
          )}
        </div>
      </div>

      <Dialog
        open={!!authPromptTarget}
        onOpenChange={(open) => {
          if (!open) {
            closeAuthPrompt()
          }
        }}
        title={t('Sign in required')}
        description={t('Please sign in to view {{module}}.', {
          module: authPromptTarget?.title || '',
        })}
        contentClassName='sm:max-w-md'
        contentHeight='auto'
        footer={
          <>
            <Button variant='outline' onClick={closeAuthPrompt}>
              {t('Cancel')}
            </Button>
            <Button onClick={navigateToSignIn}>{t('Sign in now')}</Button>
          </>
        }
      >
        <div className='bg-muted/60 text-muted-foreground rounded-md px-3 py-2 text-sm'>
          {t('Redirecting to sign in in {{seconds}} seconds.', {
            seconds: authPromptSecondsLeft,
          })}
        </div>
      </Dialog>
    </>
  )
}
