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
import type * as React from 'react'

import { usePluginModule } from '@/hooks/use-plugin-module'

/**
 * hc77 插件化：subscriptions 域拆到独立插件仓库后的主站消费桥。
 *
 * wallet 页面深度依赖套餐/订阅数据与购买对话框，这里把插件模块包成
 * 同步可用的 hook：插件未安装（mod 为 null）时给出「空实现」降级——
 * API 调用返回空数据、对话框不渲染、格式化函数原样透传。
 */

export type SubscriptionPlan = {
  id: number
  title: string
  subtitle?: string
  price_amount: number
  currency: string
  duration_unit: 'year' | 'month' | 'day' | 'hour' | 'custom'
  duration_value: number
  custom_seconds?: number
  quota_reset_period: 'never' | 'daily' | 'weekly' | 'monthly' | 'custom'
  quota_reset_custom_seconds?: number
  enabled: boolean
  sort_order: number
  allow_balance_pay?: boolean
  allow_wallet_overflow?: boolean
  max_purchase_per_user: number
  total_amount: number
  upgrade_group?: string
  downgrade_group?: string
  stripe_price_id?: string
  creem_product_id?: string
  waffo_pancake_product_id?: string
}

export type PlanRecord = {
  plan: SubscriptionPlan
}

export type UserSubscription = {
  id: number
  user_id: number
  plan_id: number
  status: string
  source?: string
  start_time: number
  end_time: number
  amount_total: number
  amount_used: number
  next_reset_time?: number
}

export type UserSubscriptionRecord = {
  subscription: UserSubscription
}

export type SubscriptionsApi = {
  getPublicPlans: () => Promise<{ success: boolean; data?: PlanRecord[] }>
  getSelfSubscriptionFull: () => Promise<{
    success: boolean
    data?: {
      billing_preference?: string
      subscriptions?: UserSubscriptionRecord[]
      all_subscriptions?: UserSubscriptionRecord[]
    }
  }>
  updateBillingPreference: (
    pref: unknown
  ) => Promise<{
    success: boolean
    message?: string
    data?: { billing_preference?: string }
  }>
  cancelSelfSubscription: (id: number) => Promise<{
    success: boolean
    message?: string
    data?: { message?: string }
  }>
  formatDuration: (plan: unknown, t: (k: string) => string) => string
  formatResetPeriod: (plan: unknown, t: (k: string) => string) => string
  SubscriptionPurchaseDialog: (props: Record<string, unknown>) => React.ReactElement | null
}

const FALLBACK: SubscriptionsApi = {
  async getPublicPlans() {
    return { success: true, data: [] }
  },
  async getSelfSubscriptionFull() {
    return { success: true, data: { subscriptions: [] } }
  },
  async updateBillingPreference() {
    return { success: false, message: 'Subscriptions plugin is not installed' }
  },
  async cancelSelfSubscription() {
    return { success: false, message: 'Subscriptions plugin is not installed' }
  },
  formatDuration: () => '',
  formatResetPeriod: () => '',
  SubscriptionPurchaseDialog: () => null,
}

function pickApi(mod: Record<string, unknown> | null): SubscriptionsApi {
  if (!mod) return FALLBACK
  return {
    getPublicPlans: mod.getPublicPlans as SubscriptionsApi['getPublicPlans'],
    getSelfSubscriptionFull:
      mod.getSelfSubscriptionFull as SubscriptionsApi['getSelfSubscriptionFull'],
    updateBillingPreference:
      mod.updateBillingPreference as SubscriptionsApi['updateBillingPreference'],
    cancelSelfSubscription:
      mod.cancelSelfSubscription as SubscriptionsApi['cancelSelfSubscription'],
    formatDuration: mod.formatDuration as SubscriptionsApi['formatDuration'],
    formatResetPeriod:
      mod.formatResetPeriod as SubscriptionsApi['formatResetPeriod'],
    SubscriptionPurchaseDialog:
      mod.SubscriptionPurchaseDialog as SubscriptionsApi['SubscriptionPurchaseDialog'],
  }
}

/** Load the subscriptions plugin module once and expose its wallet-facing API. */
export function useSubscriptionsApi(): SubscriptionsApi {
  const mod = usePluginModule('subscriptions')
  return pickApi(mod)
}
