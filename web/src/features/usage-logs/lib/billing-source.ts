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
/**
 * hc77 插件化：subscriptions 域拆到插件仓库后，主站侧保留的最小类型面
 * （与插件内 PlanRecord/UserSubscriptionRecord 的消费字段一致）。
 */
type PlanRecord = {
  plan: {
    id: number
    enabled?: boolean
    enable_billing_source?: boolean
    [key: string]: unknown
  }
}

type UserSubscriptionRecord = {
  subscription: {
    status: string
    end_time: number
    [key: string]: unknown
  }
}

interface BillingSourceVisibilityInput {
  isAdmin: boolean
  /** Admin view only: every system plan. */
  plans: PlanRecord[] | undefined
  /** Own-logs view only: active subscriptions returned by the self API. */
  subscriptions: UserSubscriptionRecord[] | undefined
}

/**
 * Every consume log carries `billing_source`, so the Wallet / Subscription
 * icon on the cost column is only a disambiguator. Admins see it when the
 * system has an enabled plan; own-logs views require an active subscription.
 */
export function shouldShowBillingSource(
  input: BillingSourceVisibilityInput
): boolean {
  if (input.isAdmin) {
    return (input.plans ?? []).some((record) => record.plan?.enabled === true)
  }
  return (input.subscriptions?.length ?? 0) > 0
}
