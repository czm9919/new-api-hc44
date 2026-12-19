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
import { ArrowLeft, ArrowRight, LayoutGrid } from 'lucide-react'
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
import { resolvePublicChrome, type PublicChrome } from '../lib/header-context'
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
  const [scrolled, setScrolled] = useState(false)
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
  const chrome: PublicChrome = resolvePublicChrome(pathname)

  const user = auth.user
  const isAuthenticated = !!user
  const displaySiteName = customSiteName || systemName
  const links = dynamicLinks.length > 0 ? dynamicLinks : navLinks

  let logoContent: ReactNode = (
    <HeaderLogo
      src={systemLogo}
      loading={loading}
      logoLoaded={logoLoaded}
      className='size-full rounded-[9px] object-cover'
    />
  )
  if (customLogo) logoContent = customLogo
  if (loading) logoContent = <Skeleton className='size-full rounded-[9px]' />

  useEffect(() => {
    document.body.style.overflow = mobileOpen ? 'hidden' : ''
    return () => {
      document.body.style.overflow = ''
    }
  }, [mobileOpen])

  useEffect(() => {
    if (chrome !== 'home') {
      setScrolled(false)
      return
    }
    const onScroll = () => setScrolled(window.scrollY > 12)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [chrome])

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
        className={cn(
          'max-w-48 truncate text-[17px] font-semibold tracking-tight',
          chrome === 'rankings' && 'text-white'
        )}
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
    <Skeleton className='h-9 w-20 rounded-full' />
  ) : (
    <Button
      size='sm'
      className={cn(
        'h-9 rounded-full px-5 text-sm font-medium',
        chrome === 'about'
          ? 'text-primary hover:text-[#4338ca] bg-transparent px-1 shadow-none hover:bg-transparent'
          : chrome === 'catalog'
            ? 'border-border text-foreground hover:border-primary/40 hover:text-primary bg-transparent shadow-none'
            : chrome === 'legal'
              ? 'text-muted-foreground hover:text-foreground bg-transparent px-2 shadow-none hover:bg-transparent'
              : 'shadow-[0_4px_12px_rgba(79,70,229,0.22)] hover:bg-[#4338ca]'
      )}
      render={<Link to='/sign-in' />}
    >
      {chrome === 'about' ? (
        <span className='inline-flex items-center gap-1'>
          {t('Sign in')}
          <ArrowRight className='size-3.5' />
        </span>
      ) : (
        t('Sign in')
      )}
    </Button>
  )

  const hamburger = (
    <Button
      type='button'
      variant='ghost'
      size='icon'
      className={cn(
        'size-9',
        chrome === 'rankings' &&
          'text-white hover:bg-white/15 hover:text-white'
      )}
      onClick={() => setMobileOpen((v) => !v)}
      aria-label={t('Toggle navigation menu')}
    >
      <div className='relative size-4'>
        <span
          className={cn(
            'absolute inset-x-0 block h-[1.5px] origin-center rounded-full bg-current transition-all duration-300',
            mobileOpen ? 'top-[7px] rotate-45' : 'top-[3px]'
          )}
        />
        <span
          className={cn(
            'absolute inset-x-0 top-[7px] block h-[1.5px] rounded-full bg-current transition-all duration-300',
            mobileOpen ? 'scale-x-0 opacity-0' : 'opacity-100'
          )}
        />
        <span
          className={cn(
            'absolute inset-x-0 block h-[1.5px] origin-center rounded-full bg-current transition-all duration-300',
            mobileOpen ? 'top-[7px] -rotate-45' : 'top-[11px]'
          )}
        />
      </div>
    </Button>
  )

  return (
    <>
      {chrome === 'home' && (
        <header className='fixed inset-x-0 top-0 z-50 pt-[env(safe-area-inset-top,0px)]'>
          <div className='mx-auto max-w-6xl px-4 sm:px-6 lg:px-8'>
            <nav
              className={cn(
                'mt-2 flex h-14 items-center justify-between gap-3 rounded-full border px-3 pl-4 backdrop-blur-xl transition-all duration-300 sm:px-4',
                scrolled
                  ? 'border-border/70 bg-background/92 shadow-[0_16px_40px_-16px_rgba(15,23,42,0.28)]'
                  : 'border-white/70 bg-white/72 shadow-[0_10px_30px_-14px_rgba(79,70,229,0.28)]'
              )}
            >
              {brandBlock}

              <div className='hidden items-center gap-0.5 lg:flex'>
                {links.map((link) =>
                  renderLink(
                    link,
                    'text-foreground/70 hover:text-foreground inline-flex items-center rounded-full px-3.5 py-2 text-sm font-medium transition-colors hover:bg-white',
                    'bg-primary text-primary-foreground hover:bg-primary hover:text-primary-foreground shadow-[0_4px_12px_rgba(79,70,229,0.28)]'
                  )
                )}
              </div>

              <div className='hidden shrink-0 items-center gap-1 lg:flex'>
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
                {showAuthButtons && <div className='ms-1'>{authContent}</div>}
              </div>

              <div className='flex shrink-0 items-center gap-1.5 lg:hidden'>
                {showAuthButtons && !loading && isAuthenticated && (
                  <ProfileDropdown />
                )}
                {hamburger}
              </div>
            </nav>
          </div>
        </header>
      )}

      {chrome === 'catalog' && (
        <header className='border-border/70 bg-card fixed inset-x-0 top-0 z-50 border-b pt-[env(safe-area-inset-top,0px)]'>
          <div className='mx-auto flex h-16 max-w-6xl items-center gap-4 px-5 sm:px-8'>
            <div className='flex min-w-0 shrink-0 items-center gap-3'>
              {brandBlock}
              <span className='bg-border hidden h-5 w-px sm:block' />
              <span className='text-foreground hidden items-center gap-1.5 text-sm font-semibold sm:inline-flex'>
                <LayoutGrid className='text-primary size-4' aria-hidden='true' />
                {t('Model Catalog')}
              </span>
            </div>

            <div className='ms-auto hidden items-center gap-6 lg:flex'>
              {links.map((link) =>
                renderLink(
                  link,
                  'text-muted-foreground hover:text-foreground relative inline-flex items-center py-1.5 text-sm font-medium transition-colors after:absolute after:inset-x-0 after:-bottom-0.5 after:h-0.5 after:rounded-full after:bg-transparent after:transition-colors',
                  'text-foreground after:bg-primary font-semibold'
                )
              )}
            </div>

            <div className='ms-auto flex shrink-0 items-center gap-1.5 lg:ms-0'>
              <div className='hidden items-center gap-1 lg:flex'>
                {iconControls}
              </div>
              {showAuthButtons && (
                <div className='hidden lg:block'>{authContent}</div>
              )}
              {showThemeSwitch && (
                <div className='lg:hidden'>
                  <ThemeSwitch />
                </div>
              )}
              {showAuthButtons && !loading && isAuthenticated && (
                <div className='lg:hidden'>
                  <ProfileDropdown />
                </div>
              )}
              <div className='lg:hidden'>{hamburger}</div>
            </div>
          </div>
        </header>
      )}

      {chrome === 'rankings' && (
        <header className='hc-header-dark fixed inset-x-0 top-0 z-50 bg-[linear-gradient(100deg,#0a2f8f_0%,#0a52e8_55%,#1e6fff_100%)] pt-[env(safe-area-inset-top,0px)] text-white shadow-[0_10px_28px_-16px_rgba(10,60,180,0.7)]'>
          <div className='mx-auto grid h-16 max-w-6xl grid-cols-[1fr_auto_1fr] items-center gap-4 px-5 sm:px-8'>
            <div className='flex min-w-0 items-center gap-2'>{brandBlock}</div>

            <nav className='hidden items-center gap-0.5 rounded-full bg-white/10 p-1 ring-1 ring-white/15 backdrop-blur-sm lg:flex'>
              {links.map((link) =>
                renderLink(
                  link,
                  'inline-flex items-center rounded-full px-4 py-1.5 text-sm font-medium text-white/80 transition-colors hover:bg-white/10 hover:text-white',
                  'bg-white text-[#4338ca] shadow-sm hover:bg-white hover:text-[#4338ca]'
                )
              )}
            </nav>

            <div className='flex shrink-0 items-center justify-end gap-1.5'>
              <div className='hidden items-center gap-1 lg:flex'>
                {iconControls}
                {showAuthButtons && !isAuthenticated && (
                  <div className='ms-1 [&_button]:bg-white [&_button]:text-[#4338ca] [&_button]:shadow-none [&_button]:hover:bg-white/90 [&_button]:hover:text-[#4338ca]'>
                    {authContent}
                  </div>
                )}
                {showAuthButtons && isAuthenticated && (
                  <div className='ms-1'>{authContent}</div>
                )}
              </div>
              {showThemeSwitch && (
                <div className='lg:hidden'>
                  <ThemeSwitch />
                </div>
              )}
              {showAuthButtons && !loading && isAuthenticated && (
                <div className='lg:hidden'>
                  <ProfileDropdown />
                </div>
              )}
              <div className='lg:hidden'>{hamburger}</div>
            </div>
          </div>
        </header>
      )}

      {chrome === 'about' && (
        <header className='border-border/60 dark:bg-[#141312] fixed inset-x-0 top-0 z-50 border-b bg-[#fbfaf7] pt-[env(safe-area-inset-top,0px)]'>
          <div className='mx-auto grid h-16 max-w-6xl grid-cols-[1fr_auto_1fr] items-center gap-3 px-5 sm:px-8'>
            <nav className='hidden items-center gap-7 lg:flex'>
              {links.map((link) =>
                renderLink(
                  link,
                  'text-muted-foreground hover:text-foreground text-[13px] font-medium underline-offset-[7px] decoration-2 transition-colors',
                  'text-foreground decoration-primary underline'
                )
              )}
            </nav>

            <div className='flex min-w-0 items-center justify-center'>
              {brandBlock}
            </div>

            <div className='flex shrink-0 items-center justify-end gap-1'>
              <div className='hidden items-center gap-1 lg:flex'>
                {iconControls}
                {showAuthButtons && <div className='ms-1'>{authContent}</div>}
              </div>
              {showThemeSwitch && (
                <div className='lg:hidden'>
                  <ThemeSwitch />
                </div>
              )}
              {showAuthButtons && !loading && isAuthenticated && (
                <div className='lg:hidden'>
                  <ProfileDropdown />
                </div>
              )}
              <div className='lg:hidden'>{hamburger}</div>
            </div>
          </div>
        </header>
      )}

      {chrome === 'legal' && (
        <header className='border-border/70 bg-background/95 fixed inset-x-0 top-0 z-50 border-b pt-[env(safe-area-inset-top,0px)] backdrop-blur-xl'>
          <div className='mx-auto flex h-14 max-w-5xl items-center justify-between gap-3 px-5 sm:px-8'>
            <div className='flex min-w-0 items-center gap-3'>
              <Link
                to='/'
                className='text-muted-foreground hover:text-foreground inline-flex shrink-0 items-center gap-1.5 text-sm font-medium transition-colors'
              >
                <ArrowLeft className='size-4' aria-hidden='true' />
                {t('Back to Home')}
              </Link>
              <span className='bg-border hidden h-4 w-px sm:block' />
              <Link
                to={homeUrl}
                className='hidden min-w-0 items-center gap-2 sm:inline-flex'
              >
                <span className='flex size-6 shrink-0 items-center justify-center'>
                  {logoContent}
                </span>
                <span className='text-foreground max-w-40 truncate text-sm font-semibold'>
                  {displaySiteName}
                </span>
              </Link>
            </div>
            <div className='flex shrink-0 items-center gap-1'>
              <div className='hidden items-center gap-1 sm:flex'>
                {iconControls}
              </div>
              {showAuthButtons && <div>{authContent}</div>}
            </div>
          </div>
        </header>
      )}

      {chrome === 'default' && (
        <header className='border-border/70 bg-card fixed inset-x-0 top-0 z-50 border-b pt-[env(safe-area-inset-top,0px)]'>
          <div className='pointer-events-auto mx-auto max-w-6xl px-5 sm:px-8'>
            <nav className='flex h-[64px] items-center justify-between gap-2'>
              {/* Logo */}
              <div className='@container/system-brand flex min-w-0 flex-1 items-center gap-2 lg:min-w-36'>
                {brandBlock}
              </div>

              {/* Desktop nav */}
              <div className='hidden min-w-0 items-center gap-1 lg:flex'>
                {links.map((link) =>
                  renderLink(
                    link,
                    'text-muted-foreground hover:bg-muted/70 hover:text-foreground min-w-0 truncate rounded-full px-4 py-2 text-sm font-medium transition-colors',
                    'bg-primary/10 text-primary hover:bg-primary/10 hover:text-primary'
                  )
                )}

                <div className='bg-border mx-2 hidden h-4 w-px xl:block' />

                {iconControls}

                {showAuthButtons && (
                  <>
                    <div className='bg-border mx-1 h-4 w-px' />
                    {authContent}
                  </>
                )}
              </div>

              {/* Mobile: compact actions + hamburger */}
              <div className='flex shrink-0 items-center gap-2 lg:hidden'>
                {showThemeSwitch && <ThemeSwitch />}
                {showAuthButtons && !loading && isAuthenticated && (
                  <ProfileDropdown />
                )}
                {hamburger}
              </div>
            </nav>
          </div>
        </header>
      )}

      {/* Mobile full-screen overlay */}
      <div
        className={cn(
          'bg-background fixed inset-0 z-40 transition-opacity duration-300 ease-out lg:pointer-events-none lg:hidden',
          mobileOpen
            ? 'pointer-events-auto opacity-100'
            : 'pointer-events-none opacity-0'
        )}
      >
        <div className='flex h-full flex-col justify-between px-8 pt-20 pb-10'>
          <nav className='flex flex-col gap-1'>
            {links.map((link, i) => {
              const isActive = isLinkActive(link)
              const linkClassName = cn(
                'flex items-center gap-3 py-3 text-base font-medium tracking-tight transition-all duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]',
                mobileOpen
                  ? 'translate-y-0 opacity-100'
                  : 'translate-y-4 opacity-0',
                isActive ? 'text-primary' : 'text-foreground',
                link.disabled && 'pointer-events-none opacity-50'
              )
              const transitionStyle = {
                transitionDelay: mobileOpen ? `${100 + i * 50}ms` : '0ms',
              }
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
                    style={transitionStyle}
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
                  style={transitionStyle}
                >
                  {t(link.title)}
                </Link>
              )
            })}
          </nav>

          <div
            className={cn(
              'flex flex-col gap-3 transition-all duration-500',
              mobileOpen
                ? 'translate-y-0 opacity-100'
                : 'translate-y-4 opacity-0'
            )}
            style={{ transitionDelay: mobileOpen ? '250ms' : '0ms' }}
          >
            {showAuthButtons && (
              <Link
                to={isAuthenticated ? '/dashboard' : '/sign-in'}
                onClick={() => setMobileOpen(false)}
                className='bg-primary text-primary-foreground inline-flex h-12 items-center justify-center rounded-full text-[15px] font-semibold shadow-[0_8px_20px_rgba(79,70,229,0.24)] transition-opacity hover:opacity-90 active:opacity-80'
              >
                {isAuthenticated ? t('Go to Dashboard') : t('Sign in')}
              </Link>
            )}
          </div>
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
        <div className='bg-muted/60 text-muted-foreground rounded-xl px-3 py-2 text-sm'>
          {t('Redirecting to sign in in {{seconds}} seconds.', {
            seconds: authPromptSecondsLeft,
          })}
        </div>
      </Dialog>
    </>
  )
}
