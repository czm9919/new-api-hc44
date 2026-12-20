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
/*
 * AI 管理员（/ai-risk，管理端）。
 *
 * 这个页面只做一件事：把「AI 已经看出来谁有问题」摆到管理员眼前，并且让
 * 处置动作一次点击就能发出——但绝不自作主张。
 *
 *  - 后端规则聚合打分（token 泄露 30 / 违规内容 30 / 用量异常 25 / 登录撞库 20，
 *    封顶 100），再按阈值切成 low/medium/high/critical；
 *  - `auto_disable_token` 恒为 false：AI 只给「建议 + 风险明细」，
 *    禁用密钥、解除登录锁定必须由管理员在这里手动确认；
 *  - 每一次处置都会写审计（category=security，action=ai_risk.*），
 *    所以详情面板里会把处置历史原样摊开。
 *
 * 四个区块：状态卡（概览数字）→ 生效配置（回显扫描节奏与开关）→
 * 风险用户列表（分数降序 + 四个筛选）→ 侧滑详情（信号明细 + 处置历史）。
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  AlertTriangle,
  CheckCircle2,
  History,
  KeyRound,
  LockOpen,
  Radar,
  RefreshCw,
  ScanSearch,
  Search,
  ShieldAlert,
  ShieldCheck,
  Users,
} from 'lucide-react'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { ConfirmDialog } from '@/components/confirm-dialog'
import { EmptyState } from '@/components/empty-state'
import { SectionPageLayout } from '@/components/layout'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { useDebounce } from '@/hooks'
import { formatTimestampToDate } from '@/lib/format'

import {
  AI_RISK_LEVEL_OPTIONS,
  AI_RISK_PAGE_SIZE,
  AI_RISK_STATUS_OPTIONS,
  getAIRiskDetail,
  getAIRiskList,
  getAIRiskStatus,
  postAIRiskAck,
  postAIRiskDisableToken,
  postAIRiskResolve,
  postAIRiskScan,
  postAIRiskUnlockLogin,
  type AIRiskAction,
  type AIRiskDetailResult,
  type AIRiskSignal,
  type AIRiskSnapshotView,
} from './api'

type BadgeVariant =
  | 'default'
  | 'secondary'
  | 'destructive'
  | 'warning'
  | 'outline'
  | 'ghost'
  | 'link'

/** 管理员能在这个页面上发起的四种处置。 */
type RiskActionKind = 'ack' | 'resolve' | 'disable-token' | 'unlock-login'

type PendingAction = {
  kind: RiskActionKind
  userId: number
  username: string
}

/** 最低分筛选档位（与后端阈值 30/55/80 对齐）。 */
const MIN_SCORE_OPTIONS = [
  { value: '0', labelKey: 'Any score' },
  { value: '30', labelKey: '30+' },
  { value: '55', labelKey: '55+' },
  { value: '80', labelKey: '80+' },
] as const

function levelMeta(level: string): { labelKey: string; variant: BadgeVariant } {
  if (level === 'critical') {
    return { labelKey: 'Critical', variant: 'destructive' }
  }
  if (level === 'high') {
    return { labelKey: 'High', variant: 'destructive' }
  }
  if (level === 'medium') {
    return { labelKey: 'Medium', variant: 'warning' }
  }
  if (level === 'low') {
    return { labelKey: 'Low', variant: 'secondary' }
  }
  return { labelKey: 'No data', variant: 'outline' }
}

function statusMeta(status: string): {
  labelKey: string
  variant: BadgeVariant
} {
  if (status === 'acked') {
    return { labelKey: 'Acknowledged', variant: 'secondary' }
  }
  if (status === 'resolved') {
    return { labelKey: 'Resolved', variant: 'outline' }
  }
  return { labelKey: 'Open', variant: 'warning' }
}

function signalLabelKey(type: string): string {
  if (type === 'token_leak') return 'Token leak'
  if (type === 'violation') return 'Content violation'
  if (type === 'login_brute') return 'Login brute force'
  if (type === 'quota_anomaly') return 'Quota anomaly'
  if (type === 'llm_recheck') return 'LLM recheck'
  return type
}

function actionLabelKey(action: string): string {
  if (action === 'ack') return 'Mark as acknowledged'
  if (action === 'resolve') return 'Mark as resolved'
  if (action === 'disable_token') return 'Disable tokens'
  if (action === 'unlock_login') return 'Unlock login'
  return action
}

/** 二次确认框的文案与危险等级。disabled-token 是唯一带破坏性的动作。 */
function confirmSpec(kind: RiskActionKind): {
  titleKey: string
  descKey: string
  confirmKey: string
  destructive: boolean
} {
  if (kind === 'disable-token') {
    return {
      titleKey: 'Disable risky keys',
      descKey:
        'Every enabled key of {{username}} flagged in the scan window will be disabled immediately. Requests using these keys stop working until you re-enable them.',
      confirmKey: 'Disable',
      destructive: true,
    }
  }
  if (kind === 'unlock-login') {
    return {
      titleKey: 'Unlock login',
      descKey:
        'Clear the failed-login lock on {{username}} so the account can sign in again.',
      confirmKey: 'Unlock',
      destructive: false,
    }
  }
  if (kind === 'resolve') {
    return {
      titleKey: 'Mark as resolved',
      descKey:
        '{{username}} will be moved out of the open risk list. The risk snapshot itself stays recorded.',
      confirmKey: 'Resolve',
      destructive: false,
    }
  }
  return {
    titleKey: 'Mark as acknowledged',
    descKey:
      'Record that you have reviewed the risk report of {{username}}. The score and signals stay unchanged.',
    confirmKey: 'Acknowledge',
    destructive: false,
  }
}

function StatTile(props: {
  icon: ReactNode
  label: string
  value: string
  hint?: string
  tone?: 'default' | 'danger' | 'ok'
}) {
  const tone = props.tone ?? 'default'
  let toneClass = 'text-primary'
  if (tone === 'danger') {
    toneClass = 'text-destructive'
  } else if (tone === 'ok') {
    toneClass = 'text-emerald-600 dark:text-emerald-400'
  }
  return (
    <div className='bg-card flex items-start gap-3 rounded-xl border p-4'>
      <div className={`mt-0.5 ${toneClass}`}>{props.icon}</div>
      <div className='min-w-0'>
        <p className='text-muted-foreground text-xs'>{props.label}</p>
        <p className='mt-1 truncate text-lg font-semibold tabular-nums'>
          {props.value}
        </p>
        {props.hint ? (
          <p className='text-muted-foreground mt-0.5 truncate text-xs'>
            {props.hint}
          </p>
        ) : null}
      </div>
    </div>
  )
}

function RiskLevelBadge(props: { level: string }) {
  const { t } = useTranslation()
  const meta = levelMeta(props.level)
  return <Badge variant={meta.variant}>{t(meta.labelKey)}</Badge>
}

function RiskStatusBadge(props: { status: string }) {
  const { t } = useTranslation()
  const meta = statusMeta(props.status)
  return <Badge variant={meta.variant}>{t(meta.labelKey)}</Badge>
}

function RiskRow(props: {
  item: AIRiskSnapshotView
  onOpen: (userId: number) => void
}) {
  const { t } = useTranslation()
  const item = props.item
  const signals = item.signals_parsed ?? []
  return (
    <TableRow>
      <TableCell>
        <button
          type='button'
          className='hover:text-primary text-left font-medium transition-colors'
          onClick={() => props.onOpen(item.user_id)}
        >
          {item.username || `#${item.user_id}`}
        </button>
        <p className='text-muted-foreground mt-0.5 text-xs tabular-nums'>
          #{item.user_id}
        </p>
      </TableCell>
      <TableCell>
        <RiskLevelBadge level={item.level} />
      </TableCell>
      <TableCell className='text-right'>
        <span className='font-semibold tabular-nums'>{item.score}</span>
        <span className='text-muted-foreground text-xs'> / 100</span>
      </TableCell>
      <TableCell>
        <div className='flex flex-wrap gap-1'>
          {signals.length === 0 ? (
            <span className='text-muted-foreground text-xs'>-</span>
          ) : (
            signals.map((signal) => (
              <Badge
                key={`${signal.type}:${signal.title}:${signal.score}`}
                variant='outline'
              >
                {t(signalLabelKey(signal.type))}
              </Badge>
            ))
          )}
        </div>
      </TableCell>
      <TableCell>
        <RiskStatusBadge status={item.status} />
      </TableCell>
      <TableCell className='text-muted-foreground text-right text-xs tabular-nums'>
        {formatTimestampToDate(item.updated_at)}
      </TableCell>
      <TableCell className='text-right'>
        <Button
          variant='outline'
          size='sm'
          onClick={() => props.onOpen(item.user_id)}
        >
          {t('Details')}
        </Button>
      </TableCell>
    </TableRow>
  )
}

function SignalItem(props: { signal: AIRiskSignal }) {
  const { t } = useTranslation()
  const signal = props.signal
  return (
    <div className='rounded-lg border p-3'>
      <div className='flex items-start justify-between gap-2'>
        <div className='flex min-w-0 items-center gap-2'>
          <ShieldAlert className='text-muted-foreground h-4 w-4 shrink-0' />
          <span className='truncate text-sm font-medium'>
            {t(signalLabelKey(signal.type))}
          </span>
        </div>
        <Badge variant='outline'>{`+${signal.score}`}</Badge>
      </div>
      {signal.title ? (
        <p className='mt-1.5 text-sm'>{signal.title}</p>
      ) : null}
      {signal.detail ? (
        <p className='text-muted-foreground mt-1 text-xs leading-relaxed'>
          {signal.detail}
        </p>
      ) : null}
    </div>
  )
}

function ActionItem(props: { item: AIRiskAction }) {
  const { t } = useTranslation()
  const item = props.item
  return (
    <li className='relative list-none border-l pb-4 pl-4 last:pb-0'>
      <span className='bg-primary absolute top-1.5 -left-[3px] h-1.5 w-1.5 rounded-full' />
      <div className='flex flex-wrap items-center gap-2'>
        <span className='text-sm font-medium'>
          {t(actionLabelKey(item.action))}
        </span>
        {item.level ? <RiskLevelBadge level={item.level} /> : null}
        <span className='text-muted-foreground text-xs tabular-nums'>
          {formatTimestampToDate(item.created_at)}
        </span>
      </div>
      <p className='text-muted-foreground mt-0.5 text-xs'>
        {t('Operator')}: {item.operator || '-'}
        {item.reason ? ` · ${t('Reason')}: ${item.reason}` : ''}
      </p>
      {item.detail ? (
        <p className='text-muted-foreground mt-0.5 text-xs leading-relaxed'>
          {item.detail}
        </p>
      ) : null}
    </li>
  )
}

function ListPagination(props: {
  page: number
  pageSize: number
  total: number
  onPage: (page: number) => void
}) {
  const { t } = useTranslation()
  const totalPages = Math.max(
    1,
    Math.ceil(props.total / Math.max(1, props.pageSize))
  )
  return (
    <div className='flex flex-wrap items-center justify-between gap-2 pt-2'>
      <p className='text-muted-foreground text-xs tabular-nums'>
        {t('{{n}} users', { n: props.total })}
      </p>
      <div className='flex items-center gap-2'>
        <Button
          variant='outline'
          size='sm'
          disabled={props.page <= 1}
          onClick={() => props.onPage(props.page - 1)}
        >
          {t('Previous')}
        </Button>
        <span className='text-muted-foreground text-xs tabular-nums'>
          {t('Page {{page}} of {{total}}', {
            page: props.page,
            total: totalPages,
          })}
        </span>
        <Button
          variant='outline'
          size='sm'
          disabled={props.page >= totalPages}
          onClick={() => props.onPage(props.page + 1)}
        >
          {t('Next')}
        </Button>
      </div>
    </div>
  )
}

function DetailLoading() {
  return (
    <div className='space-y-3'>
      <Skeleton className='h-16 w-full' />
      <Skeleton className='h-24 w-full' />
      <Skeleton className='h-40 w-full' />
    </div>
  )
}

function RiskDetailPanel(props: {
  detail: AIRiskDetailResult | undefined
  isPending: boolean
  errorMessage: string
  onRequestAction: (kind: RiskActionKind) => void
}) {
  const { t } = useTranslation()
  if (props.isPending) {
    return <DetailLoading />
  }
  if (props.errorMessage) {
    return (
      <p className='text-destructive py-8 text-center text-sm'>
        {props.errorMessage}
      </p>
    )
  }
  const detail = props.detail
  if (!detail) {
    return (
      <p className='text-muted-foreground py-8 text-center text-sm'>
        {t('No data')}
      </p>
    )
  }
  const snapshot = detail.snapshot
  const signals = snapshot.signals_parsed ?? []
  return (
    <div className='space-y-5 pb-4'>
      <div className='flex flex-wrap items-center gap-2'>
        <RiskLevelBadge level={snapshot.level} />
        <RiskStatusBadge status={snapshot.status} />
        <Badge variant='outline'>
          {t('Score')}: {snapshot.score}
        </Badge>
        <Badge variant='outline'>
          {t('Window')}: {snapshot.window_days}d
        </Badge>
      </div>

      {snapshot.summary ? (
        <div className='rounded-lg border p-3'>
          <p className='text-muted-foreground text-xs'>{t('Summary')}</p>
          <p className='mt-1 text-sm leading-relaxed'>{snapshot.summary}</p>
        </div>
      ) : null}

      {snapshot.suggestion ? (
        <Alert>
          <Radar />
          <AlertTitle>{t('Suggestion')}</AlertTitle>
          <AlertDescription>{snapshot.suggestion}</AlertDescription>
        </Alert>
      ) : null}

      <div>
        <p className='mb-2 text-sm font-medium'>
          {t('Risk signals')}
          <span className='text-muted-foreground ml-1 text-xs tabular-nums'>
            ({signals.length})
          </span>
        </p>
        {signals.length === 0 ? (
          <p className='text-muted-foreground text-sm'>{t('No data')}</p>
        ) : (
          <div className='space-y-2'>
            {signals.map((signal) => (
              <SignalItem
                key={`${signal.type}:${signal.title}:${signal.score}`}
                signal={signal}
              />
            ))}
          </div>
        )}
      </div>

      <div className='flex flex-wrap gap-2'>
        <Button
          variant='outline'
          size='sm'
          onClick={() => props.onRequestAction('ack')}
          disabled={snapshot.status !== 'open'}
        >
          <CheckCircle2 className='mr-1 h-4 w-4' />
          {t('Mark as acknowledged')}
        </Button>
        <Button
          variant='outline'
          size='sm'
          onClick={() => props.onRequestAction('resolve')}
          disabled={snapshot.status === 'resolved'}
        >
          <CheckCircle2 className='mr-1 h-4 w-4' />
          {t('Mark as resolved')}
        </Button>
        <Button
          variant='destructive'
          size='sm'
          onClick={() => props.onRequestAction('disable-token')}
        >
          <KeyRound className='mr-1 h-4 w-4' />
          {t('Disable tokens')}
        </Button>
        <Button
          variant='outline'
          size='sm'
          onClick={() => props.onRequestAction('unlock-login')}
        >
          <LockOpen className='mr-1 h-4 w-4' />
          {t('Unlock login')}
        </Button>
      </div>

      <div>
        <p className='mb-2 flex items-center gap-1.5 text-sm font-medium'>
          <History className='text-muted-foreground h-4 w-4' />
          {t('Action history')}
          <span className='text-muted-foreground text-xs tabular-nums'>
            ({detail.action_total})
          </span>
        </p>
        {detail.actions.length === 0 ? (
          <p className='text-muted-foreground text-sm'>{t('No data')}</p>
        ) : (
          <ul className='m-0 p-0'>
            {detail.actions.map((item) => (
              <ActionItem key={item.id} item={item} />
            ))}
          </ul>
        )}
      </div>

      <p className='text-muted-foreground text-xs tabular-nums'>
        {t('Detected at')}: {formatTimestampToDate(snapshot.generated_at)} ·{' '}
        {t('Updated at')}: {formatTimestampToDate(snapshot.updated_at)}
      </p>
    </div>
  )
}

export function AIRiskPage() {
  const { t } = useTranslation()
  const queryClient = useQueryClient()

  const [page, setPage] = useState(1)
  const [level, setLevel] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [minScore, setMinScore] = useState(0)
  const [keywordInput, setKeywordInput] = useState('')
  const keyword = useDebounce(keywordInput, 400)
  const [selectedUserId, setSelectedUserId] = useState(0)
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null)

  // 筛选条件一变就回到第一页，避免停在越界页码上看到空表。
  useEffect(() => {
    setPage(1)
  }, [keyword, level, statusFilter, minScore])

  const statusQuery = useQuery({
    queryKey: ['ai-risk', 'status'],
    queryFn: getAIRiskStatus,
    staleTime: 30 * 1000,
  })

  const listQuery = useQuery({
    queryKey: ['ai-risk', 'list', page, level, statusFilter, minScore, keyword],
    queryFn: () =>
      getAIRiskList({
        page,
        pageSize: AI_RISK_PAGE_SIZE,
        keyword,
        level,
        status: statusFilter,
        minScore,
      }),
    staleTime: 15 * 1000,
  })

  const detailQuery = useQuery({
    queryKey: ['ai-risk', 'detail', selectedUserId],
    queryFn: () => getAIRiskDetail(selectedUserId),
    enabled: selectedUserId > 0,
    staleTime: 10 * 1000,
  })

  const invalidateAll = () => {
    void queryClient.invalidateQueries({ queryKey: ['ai-risk'] })
  }

  const scanMutation = useMutation({
    mutationFn: postAIRiskScan,
    onSuccess: (result) => {
      toast.success(
        t('Scan finished - {{n}} of {{total}} users need attention', {
          n: result.risky,
          total: result.evaluated,
        })
      )
      invalidateAll()
    },
    onError: (error: unknown) => {
      const message = error instanceof Error ? error.message : String(error)
      toast.error(message)
    },
  })

  const ackMutation = useMutation({
    mutationFn: postAIRiskAck,
    onSuccess: () => {
      toast.success(t('Marked as acknowledged'))
      setPendingAction(null)
      invalidateAll()
    },
    onError: (error: unknown) => {
      const message = error instanceof Error ? error.message : String(error)
      toast.error(message)
    },
  })

  const resolveMutation = useMutation({
    mutationFn: postAIRiskResolve,
    onSuccess: () => {
      toast.success(t('Marked as resolved'))
      setPendingAction(null)
      invalidateAll()
    },
    onError: (error: unknown) => {
      const message = error instanceof Error ? error.message : String(error)
      toast.error(message)
    },
  })

  const disableMutation = useMutation({
    mutationFn: (userId: number) => postAIRiskDisableToken(userId),
    onSuccess: (result) => {
      toast.success(t('Disabled {{n}} key(s)', { n: result.count }))
      setPendingAction(null)
      invalidateAll()
    },
    onError: (error: unknown) => {
      const message = error instanceof Error ? error.message : String(error)
      toast.error(message)
    },
  })

  const unlockMutation = useMutation({
    mutationFn: postAIRiskUnlockLogin,
    onSuccess: (result) => {
      toast.success(
        t('Unlocked {{username}}', { username: result.username || '-' })
      )
      setPendingAction(null)
      invalidateAll()
    },
    onError: (error: unknown) => {
      const message = error instanceof Error ? error.message : String(error)
      toast.error(message)
    },
  })

  const confirmLoading =
    ackMutation.isPending ||
    resolveMutation.isPending ||
    disableMutation.isPending ||
    unlockMutation.isPending

  const handleConfirm = () => {
    if (!pendingAction) {
      return
    }
    const { kind, userId } = pendingAction
    if (kind === 'ack') {
      ackMutation.mutate(userId)
      return
    }
    if (kind === 'resolve') {
      resolveMutation.mutate(userId)
      return
    }
    if (kind === 'disable-token') {
      disableMutation.mutate(userId)
      return
    }
    unlockMutation.mutate(userId)
  }

  const overview = statusQuery.data?.overview
  const config = statusQuery.data?.config
  const list = listQuery.data
  const items = useMemo(() => list?.items ?? [], [list])

  const requestAction = (kind: RiskActionKind) => {
    if (!detailQuery.data) {
      return
    }
    setPendingAction({
      kind,
      userId: detailQuery.data.snapshot.user_id,
      username: detailQuery.data.snapshot.username || '-',
    })
  }

  const body = useMemo<ReactNode>(() => {
    if (statusQuery.isPending || listQuery.isPending) {
      return (
        <div className='space-y-4'>
          <Skeleton className='h-20 w-full' />
          <Skeleton className='grid h-24 w-full' />
          <Skeleton className='h-64 w-full' />
        </div>
      )
    }
    if (statusQuery.isError || listQuery.isError) {
      const error = statusQuery.error ?? listQuery.error
      return (
        <p className='text-destructive py-8 text-center text-sm'>
          {error instanceof Error ? error.message : String(error)}
        </p>
      )
    }
    return (
      <div className='space-y-5'>
        {config && !config.enabled ? (
          <Alert variant='destructive'>
            <AlertTriangle />
            <AlertTitle>{t('AI risk scanning is disabled')}</AlertTitle>
            <AlertDescription>
              {t(
                'The background scanner does not run while it is disabled. Manual scans and the actions below still work.'
              )}
            </AlertDescription>
          </Alert>
        ) : null}

        <Alert>
          <ShieldCheck />
          <AlertTitle>{t('Manual action required')}</AlertTitle>
          <AlertDescription>
            {t(
              'The AI manager only scores users and suggests what to do. No account is locked and no key is revoked automatically - every action below waits for your confirmation and lands in the audit log.'
            )}
          </AlertDescription>
        </Alert>

        {config ? (
          <div className='flex flex-wrap items-center gap-2'>
            <Badge variant='outline'>
              {t('Scan interval')}: {config.scan_interval_minutes} min
            </Badge>
            <Badge variant='outline'>
              {t('Window')}: {config.window_days}d
            </Badge>
            <Badge variant='outline'>
              {t('Snapshot retention')}: {config.snapshot_retention_days}d
            </Badge>
            <Badge variant='outline'>
              {t('Auto disable token')}:{' '}
              {config.auto_disable_token ? t('Enabled') : t('Disabled')}
            </Badge>
            <Badge variant='outline'>
              {t('Notify admins')}:{' '}
              {config.notify_admins ? t('Enabled') : t('Disabled')}
            </Badge>
            <Badge variant='outline'>
              {t('Notify user')}:{' '}
              {config.notify_user ? t('Enabled') : t('Disabled')}
            </Badge>
          </div>
        ) : null}

        <div className='grid gap-3 sm:grid-cols-2 lg:grid-cols-4'>
          <StatTile
            icon={<Users className='h-4 w-4' />}
            label={t('Total')}
            value={String(overview?.total ?? 0)}
          />
          <StatTile
            icon={<AlertTriangle className='h-4 w-4' />}
            label={t('Open')}
            value={String(overview?.open ?? 0)}
            tone={(overview?.open ?? 0) > 0 ? 'danger' : 'ok'}
            hint={
              (overview?.open ?? 0) > 0 ? t('Waiting for review') : undefined
            }
          />
          <StatTile
            icon={<ShieldAlert className='h-4 w-4' />}
            label={t('High risk users')}
            value={String(overview?.high_risk ?? 0)}
            tone={(overview?.high_risk ?? 0) > 0 ? 'danger' : 'ok'}
          />
          <StatTile
            icon={<CheckCircle2 className='h-4 w-4' />}
            label={t('Resolved')}
            value={String(overview?.resolved ?? 0)}
            tone='ok'
          />
        </div>

        <Card>
          <CardHeader>
            <CardTitle className='text-base'>{t('Risk users')}</CardTitle>
            <CardDescription>
              {t(
                'Scored by rule signals and sorted by risk score. Open a user to see the signals and the action history.'
              )}
            </CardDescription>
          </CardHeader>
          <CardContent className='space-y-3'>
            {items.length === 0 ? (
              <EmptyState
                icon={ScanSearch}
                title={t('No risk records')}
                description={t(
                  'Nothing above the noise floor in this window. Run a scan or loosen the filters.'
                )}
              />
            ) : (
              <>
                <div className='overflow-x-auto'>
                  <Table aria-label={t('Risk users')}>
                    <TableHeader>
                      <TableRow>
                        <TableHead className='min-w-36'>
                          {t('Username')}
                        </TableHead>
                        <TableHead>{t('Risk level')}</TableHead>
                        <TableHead className='text-right'>
                          {t('Score')}
                        </TableHead>
                        <TableHead className='min-w-40'>
                          {t('Risk signals')}
                        </TableHead>
                        <TableHead>{t('Status')}</TableHead>
                        <TableHead className='text-right'>
                          {t('Updated at')}
                        </TableHead>
                        <TableHead className='text-right'>
                          {t('Actions')}
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {items.map((item) => (
                        <RiskRow
                          key={item.id}
                          item={item}
                          onOpen={setSelectedUserId}
                        />
                      ))}
                    </TableBody>
                  </Table>
                </div>
                <ListPagination
                  page={list?.page ?? page}
                  pageSize={list?.page_size ?? AI_RISK_PAGE_SIZE}
                  total={list?.total ?? 0}
                  onPage={setPage}
                />
              </>
            )}
          </CardContent>
        </Card>
      </div>
    )
  }, [
    config,
    items,
    level,
    list,
    listQuery.error,
    listQuery.isError,
    listQuery.isPending,
    overview,
    page,
    statusQuery.error,
    statusQuery.isError,
    statusQuery.isPending,
    t,
  ])

  const confirm = pendingAction ? confirmSpec(pendingAction.kind) : null

  return (
    <SectionPageLayout>
      <SectionPageLayout.Title>{t('AI Risk')}</SectionPageLayout.Title>
      <SectionPageLayout.Actions>
        <Button
          size='sm'
          onClick={() => scanMutation.mutate()}
          disabled={scanMutation.isPending}
        >
          <Radar
            className={`mr-1 h-4 w-4 ${scanMutation.isPending ? 'animate-spin' : ''}`}
          />
          {scanMutation.isPending ? t('Scanning...') : t('Scan now')}
        </Button>
        <Select
          value={level}
          onValueChange={(value) => setLevel(value ?? 'all')}
        >
          <SelectTrigger className='w-36' aria-label={t('Risk level')}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {AI_RISK_LEVEL_OPTIONS.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {t(option.labelKey)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select
          value={statusFilter}
          onValueChange={(value) => setStatusFilter(value ?? 'all')}
        >
          <SelectTrigger className='w-36' aria-label={t('Status')}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {AI_RISK_STATUS_OPTIONS.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {t(option.labelKey)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select
          value={String(minScore)}
          onValueChange={(value) => setMinScore(Number(value ?? '0'))}
        >
          <SelectTrigger className='w-32' aria-label={t('Score')}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {MIN_SCORE_OPTIONS.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {t(option.labelKey)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <div className='relative'>
          <Search className='text-muted-foreground absolute top-1/2 left-2 h-4 w-4 -translate-y-1/2' />
          <Input
            value={keywordInput}
            onChange={(event) => setKeywordInput(event.target.value)}
            placeholder={t('Search users')}
            aria-label={t('Search users')}
            className='w-44 pl-8'
          />
        </div>
        <Button
          variant='outline'
          size='sm'
          onClick={() => {
            void statusQuery.refetch()
            void listQuery.refetch()
          }}
          disabled={statusQuery.isFetching || listQuery.isFetching}
        >
          <RefreshCw
            className={`mr-1 h-4 w-4 ${
              statusQuery.isFetching || listQuery.isFetching
                ? 'animate-spin'
                : ''
            }`}
          />
          {t('Refresh')}
        </Button>
      </SectionPageLayout.Actions>
      <SectionPageLayout.Content>{body}</SectionPageLayout.Content>

      <Sheet
        open={selectedUserId > 0}
        onOpenChange={(open) => {
          if (!open) {
            setSelectedUserId(0)
          }
        }}
      >
        <SheetContent
          side='right'
          className='flex h-full w-full flex-col sm:max-w-2xl'
        >
          <SheetHeader>
            <SheetTitle>
              {detailQuery.data?.snapshot.username || `#${selectedUserId}`}
            </SheetTitle>
            <SheetDescription>
              {t('Risk score, signals and every action taken on this account.')}
            </SheetDescription>
          </SheetHeader>
          <div className='-mx-1 flex-1 overflow-y-auto px-1'>
            <RiskDetailPanel
              detail={detailQuery.data}
              isPending={detailQuery.isPending}
              errorMessage={
                detailQuery.isError
                  ? detailQuery.error instanceof Error
                    ? detailQuery.error.message
                    : String(detailQuery.error)
                  : ''
              }
              onRequestAction={requestAction}
            />
          </div>
        </SheetContent>
      </Sheet>

      <ConfirmDialog
        open={pendingAction !== null}
        onOpenChange={(open) => {
          if (!open) {
            setPendingAction(null)
          }
        }}
        title={confirm ? t(confirm.titleKey) : ''}
        desc={
          confirm
            ? t(confirm.descKey, { username: pendingAction?.username ?? '-' })
            : ''
        }
        confirmText={confirm ? t(confirm.confirmKey) : t('Continue')}
        destructive={confirm?.destructive ?? false}
        isLoading={confirmLoading}
        handleConfirm={handleConfirm}
      />
    </SectionPageLayout>
  )
}