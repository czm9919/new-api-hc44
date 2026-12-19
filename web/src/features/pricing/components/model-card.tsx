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
import { ChevronRight } from 'lucide-react'
import { memo, useMemo, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { CopyButton } from '@/components/copy-button'
import { Button } from '@/components/ui/button'
import { getLobeIcon } from '@/lib/lobe-icon'
import { cn } from '@/lib/utils'
import { useSystemConfigStore } from '@/stores/system-config-store'

import { DEFAULT_TOKEN_UNIT } from '../constants'
import { useBillingTime } from '../hooks/use-billing-time'
import {
  getCardExamplePrice,
  getDynamicDisplayGroupRatio,
  getDynamicPriceUnitLabelKey,
  getDynamicPricingSummary,
  isUnconfiguredTaskUsageModel,
} from '../lib/dynamic-price'
import { parseTags } from '../lib/filters'
import { isTokenBasedModel } from '../lib/model-helpers'
import { withBasePricing } from '../lib/plugin-pricing'
import { formatPrice, formatRequestPrice } from '../lib/price'
import { taskPriceLabel, taskUsageUnitLabel } from '../lib/task-price-display'
import type { PricingModel, PriceType, TokenUnit } from '../types'
import { ModelBillingModeBadge } from './model-billing-mode-badge'
import { ModelPerfBadge, type ModelPerfBadgeData } from './model-perf-badge'

export interface ModelCardProps {
  model: PricingModel
  onClick: (modelName: string) => void
  priceRate?: number
  usdExchangeRate?: number
  tokenUnit?: TokenUnit
  showRechargePrice?: boolean
  selectedGroup?: string
  perf?: ModelPerfBadgeData
}

export const ModelCard = memo(function ModelCard(props: ModelCardProps) {
  const { t, i18n } = useTranslation()
  const tokenUnit = props.tokenUnit ?? DEFAULT_TOKEN_UNIT
  const priceRate = props.priceRate ?? 1
  const usdExchangeRate = props.usdExchangeRate ?? 1
  const showRechargePrice = props.showRechargePrice ?? false
  // Prices summarise the model-level price when ordinary requests pay it.
  const model = useMemo(() => withBasePricing(props.model), [props.model])
  const isTokenBased = isTokenBasedModel(model)
  const tokenUnitLabel = tokenUnit === 'K' ? '1K' : '1M'
  const tags = parseTags(props.model.tags)
  const groups = props.model.enable_groups || []
  const endpoints = props.model.supported_endpoint_types || []
  const modelIconKey = props.model.icon || props.model.vendor_icon
  const modelIcon = modelIconKey ? getLobeIcon(modelIconKey, 28) : null
  const initial = props.model.model_name?.charAt(0).toUpperCase() || '?'
  const isUnconfiguredTaskUsage = isUnconfiguredTaskUsageModel(model)
  const billingTime = useBillingTime(model.billing_expr)
  const currency = useSystemConfigStore((state) => state.config.currency)
  const dynamicPriceOptions = useMemo(
    () => ({
      now: billingTime === undefined ? undefined : new Date(billingTime),
      tokenUnit,
      showRechargePrice,
      priceRate,
      usdExchangeRate,
      groupRatioMultiplier: getDynamicDisplayGroupRatio(
        model,
        props.selectedGroup
      ),
    }),
    [
      model,
      props.selectedGroup,
      billingTime,
      tokenUnit,
      showRechargePrice,
      priceRate,
      usdExchangeRate,
    ]
  )
  const dynamicSummary = useMemo(
    () => getDynamicPricingSummary(model, dynamicPriceOptions),
    // Currency is read indirectly by the price formatter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [model, dynamicPriceOptions, currency]
  )
  const cardExamplePrice = useMemo(
    () => getCardExamplePrice(model, dynamicPriceOptions),
    // Currency is read indirectly by the price formatter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [model, dynamicPriceOptions, currency]
  )
  let priceSummary: ReactNode
  if (dynamicSummary) {
    const cacheReadEntries = dynamicSummary.secondaryEntries.filter(
      (entry) => entry.field === 'cacheReadPrice' && entry.unit === 'token'
    )
    if (dynamicSummary.isSpecialExpression) {
      priceSummary = (
        <div className='col-span-full min-w-0'>
          <span className='text-warning'>
            {t('Special billing expression')}
          </span>
          <code className='text-muted-foreground mt-1 line-clamp-2 block font-mono text-xs break-all'>
            {dynamicSummary.rawExpression}
          </code>
        </div>
      )
    } else if (
      dynamicSummary.primaryEntries.length > 0 ||
      cacheReadEntries.length > 0
    ) {
      priceSummary = (
        <>
          {[
            dynamicSummary.primaryEntries.slice(
              0,
              dynamicSummary.providerCount ? 2 : undefined
            ),
            cacheReadEntries,
          ]
            .flat()
            .map((entry) => {
              const unitLabelKey = getDynamicPriceUnitLabelKey(entry)
              const unitLabel = taskUsageUnitLabel(
                entry,
                i18n.language,
                unitLabelKey ? t(unitLabelKey) : tokenUnitLabel
              )
              let label: ReactNode = null
              if (entry.labelKind !== 'schema') {
                label = t(entry.shortLabel)
              } else {
                label = taskPriceLabel(
                  entry.description,
                  entry.shortLabel,
                  i18n.language
                )
              }
              return (
                <div
                  key={entry.key}
                  className={cn(
                    'flex min-w-0 flex-col gap-1',
                    dynamicSummary.isTaskUsage && 'col-span-full'
                  )}
                >
                  {label && (
                    <span className='text-muted-foreground text-xs break-words whitespace-normal'>
                      {label}
                    </span>
                  )}
                  <span className='flex flex-wrap items-baseline gap-x-1 font-mono text-sm font-semibold tabular-nums'>
                    <span>{entry.formattedRange ?? entry.formatted}</span>
                    <span className='text-muted-foreground text-xs font-normal whitespace-nowrap'>
                      {' '}
                      / {unitLabel}
                    </span>
                  </span>
                </div>
              )
            })}
          {dynamicSummary.isTimePricing && (
            <span className='text-muted-foreground col-span-full text-xs'>
              {t('Current period price')}
            </span>
          )}
          {dynamicSummary.isMixedBilling && (
            <span className='text-muted-foreground col-span-full text-xs'>
              {t('Token or per-call pricing')}
            </span>
          )}
          {cardExamplePrice && (
            <span className='text-muted-foreground col-span-full text-xs break-words'>
              {cardExamplePrice.label} ≈ {cardExamplePrice.formatted}
            </span>
          )}
          {dynamicSummary.isTaskUsage &&
            dynamicSummary.tierCount > 1 &&
            dynamicSummary.tier?.label &&
            !dynamicSummary.primaryEntries.some(
              (entry) => entry.formattedRange
            ) && (
              <span className='text-muted-foreground col-span-full text-xs break-words'>
                ({dynamicSummary.tier.label})
              </span>
            )}
        </>
      )
    } else {
      priceSummary = (
        <span className='text-muted-foreground col-span-full'>
          {dynamicSummary.hasUnconfiguredProviders
            ? t('Usage-based billing · price not configured')
            : t('Dynamic Pricing')}
        </span>
      )
    }
  } else if (isUnconfiguredTaskUsage) {
    priceSummary = (
      <span className='text-muted-foreground col-span-full'>
        {t('Usage-based billing · price not configured')}
      </span>
    )
  } else if (isTokenBased) {
    const prices: { type: PriceType; label: string }[] = [
      { type: 'input', label: t('Input') },
      { type: 'output', label: t('Output') },
      ...(model.cache_ratio != null
        ? [{ type: 'cache' as const, label: t('Cached') }]
        : []),
    ]
    priceSummary = prices.map((price) => (
      <div key={price.type} className='flex min-w-0 flex-col gap-1'>
        <span className='text-muted-foreground text-xs'>{price.label}</span>
        <span className='font-mono text-sm font-semibold tabular-nums'>
          {formatPrice(
            model,
            price.type,
            tokenUnit,
            showRechargePrice,
            priceRate,
            usdExchangeRate,
            props.selectedGroup
          )}
          <span className='text-muted-foreground text-xs font-normal'>
            {' '}
            / {tokenUnitLabel}
          </span>
        </span>
      </div>
    ))
  } else {
    priceSummary = (
      <div className='col-span-full flex min-w-0 flex-col gap-1'>
        <span className='font-mono text-sm font-semibold tabular-nums'>
          {formatRequestPrice(
            model,
            showRechargePrice,
            priceRate,
            usdExchangeRate,
            props.selectedGroup
          )}
          <span className='text-muted-foreground text-xs font-normal'>
            {' '}
            / {t('request')}
          </span>
        </span>
      </div>
    )
  }

  return (
    <article className='group bg-card ring-border/70 hover:ring-primary/35 relative flex h-full min-w-0 flex-col overflow-hidden rounded-2xl ring-1 transition-all duration-200 hover:shadow-[0_16px_40px_-18px_rgba(10,89,247,0.35)]'>
      <div className='from-primary to-primary/40 absolute inset-x-0 top-0 h-[2.5px] bg-gradient-to-r opacity-0 transition-opacity group-hover:opacity-100' />

      {/* Identity ------------------------------------------------------- */}
      <div className='flex items-start gap-3 px-4 pt-4 pb-2'>
        <div
          aria-hidden
          className='bg-primary/[0.07] ring-primary/10 flex size-11 shrink-0 items-center justify-center rounded-xl ring-1'
        >
          {modelIcon || (
            <span className='text-primary text-sm font-bold'>{initial}</span>
          )}
        </div>
        <div className='min-w-0 flex-1'>
          <div className='flex items-start justify-between gap-1.5'>
            <div className='min-w-0 flex-1'>
              <h3
                className='line-clamp-2 text-[15px] leading-snug font-semibold tracking-tight [overflow-wrap:anywhere]'
                title={props.model.model_name}
              >
                {props.model.model_name}
              </h3>
              {props.model.vendor_name && (
                <p
                  className='text-muted-foreground mt-0.5 truncate text-xs'
                  title={props.model.vendor_name}
                >
                  {props.model.vendor_name}
                </p>
              )}
            </div>
            <CopyButton
              value={props.model.model_name}
              tooltip={t('Copy model name')}
              className='size-7 shrink-0'
              iconClassName='size-3.5'
            />
          </div>
        </div>
      </div>

      {/* Description + tags -------------------------------------------- */}
      <div className='flex min-w-0 flex-1 flex-col gap-2 px-4 pb-3'>
        <p className='text-muted-foreground line-clamp-2 text-[13px] leading-5 break-words'>
          {props.model.description || t('No description available.')}
        </p>
        {tags.length > 0 && (
          <div
            role='group'
            aria-label={t('Tags')}
            className='text-muted-foreground flex min-w-0 items-baseline gap-1.5 text-xs'
          >
            <span className='text-primary/70 shrink-0'>#</span>
            <span className='truncate' title={tags.join(', ')}>
              {tags.slice(0, 2).join(', ')}
            </span>
            {tags.length > 2 && (
              <span className='shrink-0' title={tags.slice(2).join(', ')}>
                +{tags.length - 2}
              </span>
            )}
          </div>
        )}
      </div>

      {/* Price band ---------------------------------------------------- */}
      <div className='mx-4 mb-3 rounded-xl bg-[#f5f8ff] px-3.5 py-3 ring-1 ring-[#e3ecfb] dark:bg-white/[0.04] dark:ring-white/10'>
        <div
          role='group'
          aria-label={t('Pricing')}
          className='flex min-w-0 flex-col gap-1.5'
        >
          <ModelBillingModeBadge model={props.model} appearance='caption' />
          {dynamicSummary?.providerCount && (
            <span className='text-muted-foreground text-xs break-words'>
              {t('{{count}} providers', {
                count: dynamicSummary.providerCount,
              })}
              {dynamicSummary.hasUnconfiguredProviders &&
                ` · ${t('Not configured for some providers')}`}
            </span>
          )}
          <div className='grid grid-cols-[repeat(auto-fit,minmax(88px,1fr))] gap-x-3 gap-y-2'>
            {priceSummary}
          </div>
        </div>
      </div>

      {/* Groups / endpoints -------------------------------------------- */}
      {(groups.length > 0 || endpoints.length > 0) && (
        <dl
          className={cn(
            'text-muted-foreground grid min-w-0 grid-cols-2 gap-x-3 gap-y-1.5 px-4 pb-3 text-xs',
            (groups.length === 0 || endpoints.length === 0) && 'grid-cols-1'
          )}
        >
          {groups.length > 0 && (
            <div className='flex min-w-0 items-baseline gap-1.5'>
              <dt className='shrink-0 opacity-70'>{t('Groups')}</dt>
              <dd className='flex min-w-0 items-baseline gap-1'>
                <span className='truncate' title={groups.join(', ')}>
                  {groups[0]}
                </span>
                {groups.length > 1 && (
                  <span
                    className='shrink-0 opacity-70'
                    title={groups.slice(1).join(', ')}
                  >
                    +{groups.length - 1}
                  </span>
                )}
              </dd>
            </div>
          )}
          {endpoints.length > 0 && (
            <div className='flex min-w-0 items-baseline gap-1.5'>
              <dt className='shrink-0 opacity-70'>{t('Endpoints')}</dt>
              <dd className='flex min-w-0 items-baseline gap-1'>
                <span className='truncate' title={endpoints.join(', ')}>
                  {endpoints.slice(0, 2).join(', ')}
                </span>
                {endpoints.length > 2 && (
                  <span
                    className='shrink-0 opacity-70'
                    title={endpoints.slice(2).join(', ')}
                  >
                    +{endpoints.length - 2}
                  </span>
                )}
              </dd>
            </div>
          )}
        </dl>
      )}

      {/* Perf + details ------------------------------------------------- */}
      <div className='border-border/60 mt-auto border-t px-4 py-2.5'>
        <ModelPerfBadge perf={props.perf} className=''>
          <Button
            variant='ghost'
            size='sm'
            onClick={() => props.onClick(props.model.model_name || '')}
            className='text-primary hover:bg-primary/10 hover:text-primary -mr-1.5 shrink-0 gap-0.5 px-2.5'
          >
            {t('Details')}
            <ChevronRight aria-hidden className='size-3.5' />
          </Button>
        </ModelPerfBadge>
      </div>
    </article>
  )
})
