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
import { createContext, useContext } from 'react'

import { NAV_CATALOG } from '@/lib/nav-catalog'

/**
 * 控制台顶栏的「场景形态」。
 *
 * 所有后台页面共用一条一模一样的工具栏，是模板化最明显的特征之一。
 * 这里按路由把顶栏拆成几种真正不同的结构（而不是只换文案）：
 *
 * - `overview`  总览：透明画布 + 右侧悬浮胶囊工具组
 * - `workspace` AI 工坊：深靛蓝顶栏 + 工坊内页签
 * - `finance`   资金：白色 + 顶部翠绿强调线 + 资金入口
 * - `insight`   数据洞察：淡蓝底 + 页面标题上下文
 * - `admin`     平台运营：深海军蓝管理后台顶栏 + 徽标 + 面包屑
 * - `default`   账户中心 / 其他：白色品牌栏
 */
export type HeaderSection =
  | 'overview'
  | 'workspace'
  | 'finance'
  | 'insight'
  | 'admin'
  | 'default'

export type HeaderContext = {
  section: HeaderSection
  /** 当前页面标题的 i18n key */
  titleKey: string
}

type SectionRule = {
  section: HeaderSection
  prefixes: readonly string[]
  exact?: readonly string[]
}

/**
 * 顺序即优先级：越具体的分组放前面（例如 /redemption-codes 归运营后台，
 * 不归资金）。
 */
const SECTION_RULES: readonly SectionRule[] = [
  {
    section: 'admin',
    prefixes: [
      '/channels',
      '/channel-health',
      '/security-overview',
      '/ai-risk',
      '/models',
      '/users',
      '/consumption-rank',
      '/redemption-codes',
      '/system-settings',
      '/system-info',
      '/task-plugins',
      '/request-processing',
      '/enhanced-settings',
    ],
  },
  {
    section: 'workspace',
    prefixes: ['/playground', '/chat'],
  },
  {
    section: 'overview',
    prefixes: [],
    exact: ['/dashboard/overview', '/dashboard'],
  },
  {
    section: 'finance',
    prefixes: ['/wallet', '/subscriptions', '/accel', '/contribute-key'],
  },
  {
    section: 'insight',
    prefixes: ['/usage-logs', '/cost-insight', '/dashboard'],
  },
]

const SECTION_FALLBACK_TITLE: Record<HeaderSection, string> = {
  overview: 'Overview',
  workspace: 'AI Workspace',
  finance: 'Wallet',
  insight: 'Usage Logs',
  admin: 'Admin',
  default: 'Console',
}

function matchesPrefix(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(`${prefix}/`)
}

function resolveSection(pathname: string): HeaderSection {
  for (const rule of SECTION_RULES) {
    if (rule.exact?.includes(pathname)) return rule.section
    if (rule.prefixes.some((prefix) => matchesPrefix(pathname, prefix))) {
      return rule.section
    }
  }
  return 'default'
}

const URL_TITLE_ENTRIES = NAV_CATALOG.flatMap((group) =>
  group.items.flatMap((item) => {
    const urls = [
      ...(item.url ? [item.url] : []),
      ...(item.activeUrls ?? []),
    ]
    return urls.map((url) => ({ url, titleKey: item.titleKey }))
  })
).sort((a, b) => b.url.length - a.url.length)

function resolveTitleKey(pathname: string, section: HeaderSection): string {
  // /system-settings/* 下有多级子页，统一归到「系统管理」
  if (matchesPrefix(pathname, '/system-settings')) return 'System Settings'
  // 动态会话页没有固定菜单项
  if (matchesPrefix(pathname, '/chat/')) return 'Chat'

  const matched = URL_TITLE_ENTRIES.find(
    (entry) =>
      pathname === entry.url || pathname.startsWith(`${entry.url}/`)
  )
  if (matched) return matched.titleKey

  return SECTION_FALLBACK_TITLE[section]
}

export function resolveHeaderContext(pathname: string): HeaderContext {
  const section = resolveSection(pathname)
  return {
    section,
    titleKey: resolveTitleKey(pathname, section),
  }
}

/** 公共站点的顶栏形态，同样按页面区分结构。 */
export type PublicChrome =
  | 'home'
  | 'catalog'
  | 'rankings'
  | 'about'
  | 'legal'
  | 'default'

export function resolvePublicChrome(pathname: string): PublicChrome {
  if (pathname === '/' || pathname === '') return 'home'
  if (matchesPrefix(pathname, '/pricing')) return 'catalog'
  if (matchesPrefix(pathname, '/rankings')) return 'rankings'
  if (matchesPrefix(pathname, '/about')) return 'about'
  if (
    matchesPrefix(pathname, '/privacy-policy') ||
    matchesPrefix(pathname, '/user-agreement')
  ) {
    return 'legal'
  }
  return 'default'
}


/**
 * 控制台场景上下文（hc73）。
 *
 * 侧栏配色与页面页头骨架需要按当前场景切换，但 SectionPageLayout / AppSidebar
 * 被 27 个页面共用，很多页面测试并不挂载 Router。这里用一个轻量 Context 广播
 * 当前 section，默认 `default`，保证脱离 Router 的渲染也能安全降级。
 * 由 AuthenticatedLayout 依据 pathname 注入。
 */
export const ConsoleSectionContext = createContext<HeaderSection>('default')

export function useConsoleSection(): HeaderSection {
  return useContext(ConsoleSectionContext)
}
