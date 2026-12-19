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
import { useRouterState } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

import { ConfigDrawer } from '@/components/config-drawer'
import { LanguageSwitcher } from '@/components/language-switcher'
import { NotificationPopover } from '@/components/notification-popover'
import { ProfileDropdown } from '@/components/profile-dropdown'
import { Search } from '@/components/search'
import { useNotifications } from '@/hooks/use-notifications'
import { cn } from '@/lib/utils'

import { resolveHeaderContext } from '../lib/header-context'
import { Header } from './header'

/**
 * 控制台顶栏（hc74 · Aether Studio）。
 *
 * 统一为一条克制的浅色工作台顶栏：左侧面包屑上下文，右侧工具组。
 * 彻底移除 hc72/73 的六套场景渐变栏、OPS 徽标与场景图标——那些花哨
 * 装饰正是"一眼看出是模板改的"来源。现代 SaaS 工作台靠留白与排版取胜。
 */
type AppHeaderProps = {
  leftContent?: React.ReactNode
  showSearch?: boolean
  rightContent?: React.ReactNode
  showNotifications?: boolean
  showConfigDrawer?: boolean
  showProfileDropdown?: boolean
}

/** 面包屑父级：把 section 映射到已有的 i18n 词条。 */
const SECTION_PARENT: Record<string, string> = {
  overview: 'AI gateway console',
  workspace: 'AI Workspace',
  finance: 'Billing',
  insight: 'Platform',
  admin: 'Admin',
  default: 'AI gateway console',
}

export function AppHeader({
  leftContent,
  showSearch = true,
  rightContent,
  showNotifications = true,
  showConfigDrawer = true,
  showProfileDropdown = true,
}: AppHeaderProps) {
  const { t } = useTranslation()
  const notifications = useNotifications()
  const routerState = useRouterState()
  const pathname = routerState.location.pathname
  const { section, titleKey } = resolveHeaderContext(pathname)

  const tools = (
    <>
      {showSearch && (
        <Search className='w-8 flex-none [&>span]:hidden sm:[&>span]:inline' />
      )}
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
      <LanguageSwitcher />
      {showConfigDrawer && <ConfigDrawer />}
      {showProfileDropdown && <ProfileDropdown />}
    </>
  )

  return (
    <Header className='border-border/70 bg-card/80 supports-[backdrop-filter]:bg-card/70 border-b backdrop-blur-xl'>
      <div className='flex min-w-0 items-center gap-2'>
        <span className='bg-primary/12 text-primary flex size-6 shrink-0 items-center justify-center rounded-md'>
          <span className='bg-primary size-2 rounded-sm' />
        </span>
        <nav
          aria-label='breadcrumb'
          className='text-muted-foreground flex min-w-0 items-center gap-1.5 text-xs'
        >
          <span className='hidden truncate sm:inline'>
            {t(SECTION_PARENT[section] ?? 'AI gateway console')}
          </span>
          <span className='hidden opacity-50 sm:inline'>/</span>
          <span className='text-foreground truncate text-[13px] font-semibold'>
            {t(titleKey)}
          </span>
        </nav>
        {leftContent ? (
          <div className='ms-2 flex items-center'>{leftContent}</div>
        ) : null}
      </div>
      <div
        className={cn(
          'ms-auto flex shrink-0 items-center gap-1 sm:gap-1.5'
        )}
      >
        {rightContent ?? tools}
      </div>
    </Header>
  )
}
