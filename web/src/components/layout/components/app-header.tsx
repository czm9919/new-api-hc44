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
 * 控制台顶栏（hc75 · flat）。
 *
 * 一条 1px 分隔线，没有任何毛玻璃、渐变或悬浮徽标。左侧是小号等宽字体
 * 的路径（workspace / keys），右侧是纯图标工具组。层级只靠字重与留白。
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
  overview: 'Console',
  workspace: 'Workspace',
  finance: 'Billing',
  insight: 'Platform',
  admin: 'Admin',
  default: 'Console',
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
    <Header className='border-border bg-background border-b'>
      <div className='flex min-w-0 items-center gap-3'>
        <nav
          aria-label='breadcrumb'
          className='flex min-w-0 items-center gap-2 text-[11px] tracking-[0.08em] uppercase'
        >
          <span className='text-muted-foreground/70 hidden truncate font-medium sm:inline'>
            {t(SECTION_PARENT[section] ?? 'Console')}
          </span>
          <span className='text-border hidden sm:inline'>/</span>
          <span className='text-foreground truncate text-[13px] font-semibold tracking-normal normal-case'>
            {t(titleKey)}
          </span>
        </nav>
        {leftContent ? (
          <div className='flex items-center'>{leftContent}</div>
        ) : null}
      </div>
      <div className={cn('ms-auto flex shrink-0 items-center gap-0.5')}>
        {rightContent ?? tools}
      </div>
    </Header>
  )
}
