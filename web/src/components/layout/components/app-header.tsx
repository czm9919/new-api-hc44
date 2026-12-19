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
import {
  ChartNoAxesCombined,
  ChevronRight,
  ShieldCheck,
  Sparkles,
  Wallet,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { ConfigDrawer } from '@/components/config-drawer'
import { LanguageSwitcher } from '@/components/language-switcher'
import { NotificationPopover } from '@/components/notification-popover'
import { ProfileDropdown } from '@/components/profile-dropdown'
import { Search } from '@/components/search'
import { useNotifications } from '@/hooks/use-notifications'
import { cn } from '@/lib/utils'

import {
  resolveHeaderContext,
  type HeaderSection,
} from '../lib/header-context'
import { Header } from './header'
import { SystemBrand } from './system-brand'

/**
 * 控制台顶栏（hc72）。
 *
 * 改造前所有后台页面共用同一条 `SystemBrand + 搜索 + 通知 + 语言 + 配置 + 头像`
 * 工具栏，是模板化最显眼的特征。这里按路由把顶栏拆成六种真正不同的骨架：
 *
 * - overview  总览：透明画布 + 标题描述 + 右侧悬浮胶囊工具组
 * - workspace AI 工坊：深靛蓝顶栏 + 工坊标识 + 子页签
 * - finance   资金：白底 + 顶部翠绿强调线 + 资金入口
 * - insight   数据洞察：淡蓝底 + 面包屑上下文
 * - admin     平台运营：深海军蓝后台栏 + OPS 徽标 + 面包屑
 * - default   账户中心 / 其他：白色品牌栏
 *
 * 六种形态共用同一批工具按钮与 `--app-header-height`，因此布局高度、
 * 侧栏定位与交互保持不变，只是外观结构随场景切换。
 */
type AppHeaderProps = {
  /** 放在标题区之后的内容 */
  leftContent?: React.ReactNode
  /** 是否显示搜索框 @default true */
  showSearch?: boolean
  /** 自定义右侧内容，覆盖默认工具组 */
  rightContent?: React.ReactNode
  /** 是否显示通知 @default true */
  showNotifications?: boolean
  /** 是否显示配置抽屉 @default true */
  showConfigDrawer?: boolean
  /** 是否显示头像下拉 @default true */
  showProfileDropdown?: boolean
}

/** 每种形态的背景 / 前景样式，集中声明便于对比与维护。 */
const SECTION_SHELL: Record<HeaderSection, string> = {
  overview: 'border-transparent bg-transparent',
  workspace:
    'hc-header-dark border-transparent bg-[linear-gradient(100deg,#1e3a8a_0%,#312e81_100%)] text-white',
  finance: 'border-border/70 bg-card',
  insight:
    'border-border/60 bg-[linear-gradient(90deg,#f5f8ff_0%,#eef4ff_100%)] dark:bg-[#0f1830]',
  admin:
    'hc-header-dark border-transparent bg-[linear-gradient(100deg,#102a57_0%,#0a1f45_55%,#071733_100%)] text-white',
  default:
    'border-border/70 bg-background/90 supports-[backdrop-filter]:bg-background/75 backdrop-blur-xl',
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

  const right = rightContent ?? tools
  const extraLeft = leftContent ? (
    <div className='ms-2 flex items-center'>{leftContent}</div>
  ) : null

  /** 标题徽标：不同场景用不同图标与文案，避免所有页面顶栏一模一样。 */
  const identity = (() => {
    switch (section) {
      case 'overview':
        return (
          <div className='flex min-w-0 flex-1 items-baseline gap-3'>
            <span className='truncate text-[15px] font-semibold tracking-tight'>
              {t(titleKey)}
            </span>
            <span className='text-muted-foreground hidden truncate text-xs sm:inline'>
              {t('AI gateway console')}
            </span>
          </div>
        )
      case 'workspace':
        return (
          <div className='flex min-w-0 items-center gap-2'>
            <Sparkles className='size-4 shrink-0 opacity-80' aria-hidden='true' />
            <span className='text-sm font-semibold'>{t('AI Workspace')}</span>
            <span className='hidden h-4 w-px bg-white/25 sm:block' />
            <span className='hidden truncate text-xs text-white/70 sm:inline'>
              {t(titleKey)}
            </span>
          </div>
        )
      case 'finance':
        return (
          <div className='flex min-w-0 items-center gap-2'>
            <span className='flex size-6 shrink-0 items-center justify-center rounded-md bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'>
              <Wallet className='size-3.5' aria-hidden='true' />
            </span>
            <span className='truncate text-sm font-semibold'>{t(titleKey)}</span>
            <span className='text-muted-foreground hidden text-xs sm:inline'>
              {t('Billing')}
            </span>
          </div>
        )
      case 'insight':
        return (
          <div className='flex min-w-0 items-center gap-2 text-sm'>
            <ChartNoAxesCombined
              className='text-primary size-4 shrink-0'
              aria-hidden='true'
            />
            <span className='text-muted-foreground'>{t('Platform')}</span>
            <ChevronRight
              className='text-muted-foreground size-3.5 shrink-0'
              aria-hidden='true'
            />
            <span className='truncate font-semibold'>{t(titleKey)}</span>
          </div>
        )
      case 'admin':
        return (
          <div className='flex min-w-0 items-center gap-2'>
            <ShieldCheck
              className='size-4 shrink-0 opacity-80'
              aria-hidden='true'
            />
            <span className='rounded bg-white/15 px-2 py-0.5 text-[10px] font-bold tracking-[0.14em]'>
              OPS
            </span>
            <span className='hidden text-xs text-white/60 sm:inline'>
              {t('Admin')}
            </span>
            <ChevronRight
              className='size-3.5 shrink-0 text-white/40'
              aria-hidden='true'
            />
            <span className='truncate text-sm font-semibold'>{t(titleKey)}</span>
          </div>
        )
      default:
        return (
          <div className='@container/system-brand flex min-w-0 flex-1 items-center gap-1'>
            <SystemBrand variant='inline' />
          </div>
        )
    }
  })()

  return (
    <Header className={cn('border-b', SECTION_SHELL[section])}>
      {section === 'finance' && (
        <span className='pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-[linear-gradient(90deg,#059669_0%,#10b981_55%,#34d399_100%)]' />
      )}
      {identity}
      {extraLeft}
      <div
        className={cn(
          'ms-auto flex shrink-0 items-center gap-1 sm:gap-2',
          section === 'overview' &&
            'rounded-full border border-border/70 bg-card/90 px-1 py-1 shadow-sm backdrop-blur-xl'
        )}
      >
        {right}
      </div>
    </Header>
  )
}
