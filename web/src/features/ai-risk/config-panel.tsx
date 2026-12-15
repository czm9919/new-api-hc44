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
 * AI 风控配置面板：总开关 + 规则层阈值 + 模型层（真正的 AI）配置。
 *
 * 两个层次在这里分开表达、一起落库：
 *  - 规则层：四信号加权打分，快、便宜、可解释，负责把全站账号过一遍筛子；
 *  - 模型层：只把规则筛出来的少数账号的**事实证据**（不含对话原文）送去
 *    大模型做语义研判，输出「是否可疑 / 置信度 / 结论 / 建议」。
 *
 * 所有写入都走 PUT /api/ai-risk/config，只提交改过的键；
 * 后端 UpdateOption 热回写 common.OptionMap，改完即刻生效、不用重启。
 */
import { useMutation } from '@tanstack/react-query'
import {
  AlertTriangle,
  Bot,
  Cpu,
  Gauge,
  Loader2,
  Save,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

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
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'

import {
  postAIRiskLLMTest,
  putAIRiskConfig,
  type AIRiskConfig,
  type AIRiskLLMVerdict,
  type AIRiskModelHealth,
} from './api'

/** 表单里全部用字符串存，提交时才转成后端要的类型（避免受控输入抖动）。 */
type Draft = {
  scan_interval_minutes: string
  window_days: string
  max_users_per_run: string
  token_multi_ip_threshold: string
  token_high_ip_threshold: string
  quota_multiplier: string
  login_failure_threshold: string
  level_medium_threshold: string
  level_high_threshold: string
  level_critical_threshold: string
  notify_max_per_run: string
  snapshot_retention_days: string
  user_whitelist: string
  llm_recheck_min_score: string
  llm_recheck_max_per_run: string
  llm_base_url: string
  llm_key: string
  llm_model: string
  llm_timeout_sec: string
  llm_max_concurrent: string
}

function draftFromConfig(config: AIRiskConfig): Draft {
  return {
    scan_interval_minutes: String(config.scan_interval_minutes ?? 30),
    window_days: String(config.window_days ?? 7),
    max_users_per_run: String(config.max_users_per_run ?? 300),
    token_multi_ip_threshold: String(config.token_multi_ip_threshold ?? 3),
    token_high_ip_threshold: String(config.token_high_ip_threshold ?? 5),
    quota_multiplier: config.quota_multiplier ?? '3.0',
    // 登录失败阈值目前不在 status 回显里，缺省按后端默认 5 显示。
    login_failure_threshold: '5',
    level_medium_threshold: String(config.level_medium_threshold ?? 30),
    level_high_threshold: String(config.level_high_threshold ?? 55),
    level_critical_threshold: String(config.level_critical_threshold ?? 80),
    notify_max_per_run: String(config.notify_max_per_run ?? 50),
    snapshot_retention_days: String(config.snapshot_retention_days ?? 30),
    user_whitelist: config.user_whitelist ?? '',
    llm_recheck_min_score: String(config.llm_min_score ?? 40),
    llm_recheck_max_per_run: String(config.llm_max_per_run ?? 5),
    llm_base_url: '',
    llm_key: '',
    llm_model: '',
    llm_timeout_sec: String(config.llm_timeout_sec ?? 25),
    llm_max_concurrent: '2',
  }
}

/** 整数输入：非法或空串时返回 undefined，后端就会跳过该键。 */
function toInt(value: string): number | undefined {
  const n = Number(value.trim())
  if (!Number.isFinite(n) || value.trim() === '') return undefined
  return Math.trunc(n)
}

/** 小数输入（配额倍数）。 */
function toFloat(value: string): number | undefined {
  const n = Number(value.trim())
  if (!Number.isFinite(n) || value.trim() === '') return undefined
  return n
}

function Field(props: {
  label: string
  hint?: string
  className?: string
  children: React.ReactNode
}) {
  return (
    <div className={`space-y-1.5 ${props.className ?? ''}`}>
      <Label className='text-xs'>{props.label}</Label>
      {props.children}
      {props.hint ? (
        <p className='text-muted-foreground text-xs leading-relaxed'>
          {props.hint}
        </p>
      ) : null}
    </div>
  )
}

function ToggleRow(props: {
  label: string
  hint?: string
  checked: boolean
  disabled?: boolean
  onChange: (value: boolean) => void
}) {
  return (
    <div className='flex items-start justify-between gap-3 rounded-lg border p-3'>
      <div className='min-w-0'>
        <p className='text-sm font-medium'>{props.label}</p>
        {props.hint ? (
          <p className='text-muted-foreground mt-0.5 text-xs leading-relaxed'>
            {props.hint}
          </p>
        ) : null}
      </div>
      <Switch
        size='sm'
        checked={props.checked}
        disabled={props.disabled}
        onCheckedChange={(v) => props.onChange(v)}
      />
    </div>
  )
}

function HealthBadge(props: { item: AIRiskModelHealth }) {
  const { t } = useTranslation()
  const cooling = props.item.cooldown_sec > 0
  return (
    <div className='flex flex-wrap items-center gap-2 text-xs'>
      <Badge variant={cooling ? 'destructive' : 'outline'}>
        {props.item.model}
      </Badge>
      <span className='text-muted-foreground tabular-nums'>
        {t('{{ok}} ok / {{fail}} failed', {
          ok: props.item.ok_count,
          fail: props.item.fail_count,
        })}
      </span>
      {props.item.last_latency > 0 ? (
        <span className='text-muted-foreground tabular-nums'>
          {props.item.last_latency} ms
        </span>
      ) : null}
      {cooling ? (
        <Badge variant='destructive'>
          {t('Cooling down {{n}}s', { n: props.item.cooldown_sec })}
        </Badge>
      ) : null}
    </div>
  )
}

export function AIRiskConfigPanel(props: {
  config: AIRiskConfig
  onSaved: () => void
}) {
  const { t } = useTranslation()
  const config = props.config

  const [draft, setDraft] = useState<Draft>(() => draftFromConfig(config))
  const [testResult, setTestResult] = useState<AIRiskLLMVerdict | null>(null)
  const [testHealth, setTestHealth] = useState<AIRiskModelHealth[]>([])

  // 服务端配置回填时同步草稿，但模型地址/密钥/模型池不覆盖，
  // 避免把管理员正在输入的内容冲掉（这三个只有保存后才回显）。
  useEffect(() => {
    setDraft((prev) => ({
      ...draftFromConfig(config),
      llm_base_url: prev.llm_base_url,
      llm_key: prev.llm_key,
      llm_model: prev.llm_model,
    }))
  }, [config])

  const patch = (key: keyof Draft, value: string) => {
    setDraft((prev) => ({ ...prev, [key]: value }))
  }

  const configMutation = useMutation({
    mutationFn: putAIRiskConfig,
    onSuccess: (result) => {
      toast.success(t('Saved {{n}} setting(s)', { n: result.applied }))
      props.onSaved()
    },
    onError: (error: unknown) => {
      const message = error instanceof Error ? error.message : String(error)
      toast.error(message)
    },
  })

  // 开关类一次点击就落库，不跟保存按钮混在一起：点总开关要立刻见效。
  const toggleMutation = useMutation({
    mutationFn: putAIRiskConfig,
    onSuccess: (result) => {
      toast.success(
        result.enabled
          ? t('AI risk scanning enabled')
          : t('AI risk scanning paused')
      )
      props.onSaved()
    },
    onError: (error: unknown) => {
      const message = error instanceof Error ? error.message : String(error)
      toast.error(message)
    },
  })

  const testMutation = useMutation({
    mutationFn: postAIRiskLLMTest,
    onSuccess: (result) => {
      setTestResult(result.verdict)
      setTestHealth(result.health ?? [])
      toast.success(
        t('Model replied - {{verdict}} ({{confidence}}%)', {
          verdict: result.verdict.verdict || '-',
          confidence: result.verdict.confidence,
        })
      )
      props.onSaved()
    },
    onError: (error: unknown) => {
      const message = error instanceof Error ? error.message : String(error)
      toast.error(message)
    },
  })

  const handleSave = () => {
    // 只提交真正填了值的模型字段：留空 = 不改，也等于「继续继承内容审核」。
    const payload: Parameters<typeof putAIRiskConfig>[0] = {
      scan_interval_minutes: toInt(draft.scan_interval_minutes),
      window_days: toInt(draft.window_days),
      max_users_per_run: toInt(draft.max_users_per_run),
      token_multi_ip_threshold: toInt(draft.token_multi_ip_threshold),
      token_high_ip_threshold: toInt(draft.token_high_ip_threshold),
      quota_multiplier: toFloat(draft.quota_multiplier),
      login_failure_threshold: toInt(draft.login_failure_threshold),
      level_medium_threshold: toInt(draft.level_medium_threshold),
      level_high_threshold: toInt(draft.level_high_threshold),
      level_critical_threshold: toInt(draft.level_critical_threshold),
      notify_max_per_run: toInt(draft.notify_max_per_run),
      snapshot_retention_days: toInt(draft.snapshot_retention_days),
      llm_recheck_min_score: toInt(draft.llm_recheck_min_score),
      llm_recheck_max_per_run: toInt(draft.llm_recheck_max_per_run),
      llm_timeout_sec: toInt(draft.llm_timeout_sec),
      llm_max_concurrent: toInt(draft.llm_max_concurrent),
    }
    const baseUrl = draft.llm_base_url.trim()
    if (baseUrl) payload.llm_base_url = baseUrl
    const model = draft.llm_model.trim()
    if (model) payload.llm_model = model
    const key = draft.llm_key.trim()
    if (key) payload.llm_key = key
    if (draft.user_whitelist !== (config.user_whitelist ?? '')) {
      payload.user_whitelist = draft.user_whitelist
    }
    configMutation.mutate(payload)
  }

  const toggleBusy = toggleMutation.isPending
  const saving = configMutation.isPending

  // 状态标签提前算好，避免在 JSX 里堆嵌套三元（lint 也不允许）。
  let toggleLabel = config.enabled ? t('Enabled') : t('Disabled')
  if (toggleBusy) {
    toggleLabel = t('Applying...')
  }

  let llmBadge: {
    variant: 'default' | 'destructive' | 'outline'
    label: string
  }
  if (config.llm_ready) {
    llmBadge = { variant: 'default', label: t('Ready') }
  } else if (config.llm_recheck) {
    llmBadge = { variant: 'destructive', label: t('Not configured') }
  } else {
    llmBadge = { variant: 'outline', label: t('Off') }
  }

  return (
    <div className='space-y-4'>
      {/* 总开关单独一张卡：它决定后台巡检到底跑不跑。 */}
      <Card
        className={
          config.enabled
            ? 'border-emerald-600/40 dark:border-emerald-400/40'
            : 'border-destructive/40'
        }
      >
        <CardContent className='flex flex-wrap items-center justify-between gap-4 pt-5'>
          <div className='flex min-w-0 items-start gap-3'>
            <div
              className={
                config.enabled
                  ? 'mt-0.5 text-emerald-600 dark:text-emerald-400'
                  : 'text-muted-foreground mt-0.5'
              }
            >
              <Gauge className='h-5 w-5' />
            </div>
            <div className='min-w-0'>
              <div className='flex flex-wrap items-center gap-2'>
                <p className='text-base font-semibold'>
                  {t('AI risk scanning master switch')}
                </p>
                <Badge variant={config.enabled ? 'default' : 'secondary'}>
                  {config.enabled ? t('Running') : t('Paused')}
                </Badge>
              </div>
              <p className='text-muted-foreground mt-1 text-xs leading-relaxed'>
                {config.enabled
                  ? t(
                      'The background scanner runs every {{n}} minutes on the master node. Turning it off stops the schedule immediately - manual scans still work.',
                      { n: config.scan_interval_minutes }
                    )
                  : t(
                      'The background scanner is paused. Nothing is scored automatically until you turn this on. Manual scans and the actions below still work.'
                    )}
              </p>
            </div>
          </div>
          <div className='flex items-center gap-2'>
            <span className='text-muted-foreground text-xs'>{toggleLabel}</span>
            <Switch
              checked={config.enabled}
              disabled={toggleBusy}
              onCheckedChange={(v) => toggleMutation.mutate({ enabled: v })}
            />
          </div>
        </CardContent>
      </Card>

      {/* 模型层（真正的 AI）：语义研判，不是规则打分。 */}
      <Card>
        <CardHeader>
          <CardTitle className='flex items-center gap-2 text-base'>
            <Bot className='h-4 w-4' />
            {t('Model review (real AI)')}
            <Badge variant={llmBadge.variant}>{llmBadge.label}</Badge>
          </CardTitle>
          <CardDescription>
            {t(
              'Rules only count facts and add them up. Once the rule score passes the threshold, the facts (never the conversation itself) go to an LLM that judges intent and writes the advice shown in the detail panel.'
            )}
          </CardDescription>
        </CardHeader>
        <CardContent className='space-y-4'>
          <ToggleRow
            label={t('Enable model review')}
            hint={t(
              'Let an LLM read the evidence of every user whose rule score reaches the threshold below.'
            )}
            checked={config.llm_recheck}
            disabled={toggleBusy}
            onChange={(v) => toggleMutation.mutate({ llm_recheck: v })}
          />

          {config.llm_recheck && !config.llm_ready ? (
            <Alert variant='destructive'>
              <AlertTriangle />
              <AlertTitle>{t('Model review is on but unusable')}</AlertTitle>
              <AlertDescription>
                {t(
                  'No chat model or base URL could be resolved. Fill in the fields below, or configure the content-moderation model first - it is reused automatically when these stay empty.'
                )}
              </AlertDescription>
            </Alert>
          ) : null}

          {config.llm_ready ? (
            <div className='space-y-2 rounded-lg border p-3'>
              <div className='flex flex-wrap items-center gap-2 text-xs'>
                <Cpu className='text-muted-foreground h-3.5 w-3.5' />
                <span className='text-muted-foreground'>
                  {t('Resolved upstream')}:
                </span>
                <span className='font-mono break-all'>
                  {config.llm_base_url || '-'}
                </span>
                {config.llm_inherit_vguard ? (
                  <Badge variant='outline'>
                    {t('Inherited from content moderation')}
                  </Badge>
                ) : null}
              </div>
              {config.llm_models.length > 0 ? (
                <div className='flex flex-wrap items-center gap-1.5'>
                  <span className='text-muted-foreground text-xs'>
                    {t('Model pool')}:
                  </span>
                  {config.llm_models.map((model) => (
                    <Badge key={model} variant='outline'>
                      {model}
                    </Badge>
                  ))}
                </div>
              ) : null}
              {config.llm_health.length > 0 ? (
                <div className='space-y-1.5'>
                  <span className='text-muted-foreground text-xs'>
                    {t('Model health')}:
                  </span>
                  <div className='space-y-1'>
                    {config.llm_health.map((item) => (
                      <HealthBadge
                        key={`${item.model}:${item.protocol}`}
                        item={item}
                      />
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}

          <div className='grid gap-3 sm:grid-cols-2'>
            <Field
              label={t('Base URL')}
              hint={t(
                'OpenAI-compatible root, no /v1 suffix needed. Leave empty to reuse the content-moderation upstream.'
              )}
              className='sm:col-span-2'
            >
              <Input
                value={draft.llm_base_url}
                onChange={(e) => patch('llm_base_url', e.target.value)}
                placeholder={
                  config.llm_ready
                    ? config.llm_base_url
                    : 'https://api.openai.com'
                }
                className='font-mono text-xs'
              />
            </Field>
            <Field
              label={t('API key')}
              hint={t(
                'Stored server-side and masked in the audit log. Leave empty to keep the current key.'
              )}
            >
              <Input
                type='password'
                value={draft.llm_key}
                onChange={(e) => patch('llm_key', e.target.value)}
                placeholder='sk-...'
                autoComplete='off'
                className='font-mono text-xs'
              />
            </Field>
            <Field
              label={t('Timeout (seconds)')}
              hint={t(
                'Clamped to 5-120. A slow model blocks the scan, so keep it tight.'
              )}
            >
              <Input
                value={draft.llm_timeout_sec}
                onChange={(e) => patch('llm_timeout_sec', e.target.value)}
                inputMode='numeric'
                className='tabular-nums'
              />
            </Field>
            <Field
              label={t('Model pool')}
              hint={t(
                'One per line: name[,protocol[,mode]]. Only chat models are used; others are skipped. Multiple lines give failover by health.'
              )}
              className='sm:col-span-2'
            >
              <Textarea
                value={draft.llm_model}
                onChange={(e) => patch('llm_model', e.target.value)}
                placeholder={'gpt-4o-mini,chat\nqwen-plus,chat'}
                className='font-mono text-xs'
                rows={3}
              />
            </Field>
            <Field
              label={t('Min rule score to review')}
              hint={t(
                'Users below this score are not sent to the model - it saves tokens and keeps the noise out.'
              )}
            >
              <Input
                value={draft.llm_recheck_min_score}
                onChange={(e) => patch('llm_recheck_min_score', e.target.value)}
                inputMode='numeric'
                className='tabular-nums'
              />
            </Field>
            <Field
              label={t('Max users reviewed per run')}
              hint={t(
                'Hard cap per scan, so a burst cannot burn your whole quota in one round.'
              )}
            >
              <Input
                value={draft.llm_recheck_max_per_run}
                onChange={(e) =>
                  patch('llm_recheck_max_per_run', e.target.value)
                }
                inputMode='numeric'
                className='tabular-nums'
              />
            </Field>
            <Field
              label={t('Max concurrent requests')}
              hint={t('Clamped to 1-8. Keep it low if the upstream is shared.')}
            >
              <Input
                value={draft.llm_max_concurrent}
                onChange={(e) => patch('llm_max_concurrent', e.target.value)}
                inputMode='numeric'
                className='tabular-nums'
              />
            </Field>
          </div>

          <div className='flex flex-wrap items-center gap-2'>
            <Button
              variant='outline'
              size='sm'
              onClick={() => testMutation.mutate()}
              disabled={testMutation.isPending}
            >
              {testMutation.isPending ? (
                <Loader2 className='mr-1 h-4 w-4 animate-spin' />
              ) : (
                <Sparkles className='mr-1 h-4 w-4' />
              )}
              {testMutation.isPending ? t('Testing...') : t('Test model')}
            </Button>
            <span className='text-muted-foreground text-xs'>
              {t(
                'Sends one fixed sample of evidence and shows the raw verdict - no real user data involved.'
              )}
            </span>
          </div>

          {testResult ? (
            <div className='space-y-2 rounded-lg border p-3'>
              <div className='flex flex-wrap items-center gap-2'>
                <Badge
                  variant={testResult.suspicious ? 'destructive' : 'secondary'}
                >
                  {testResult.suspicious
                    ? t('Judged suspicious')
                    : t('Judged normal')}
                </Badge>
                <Badge variant='outline'>
                  {t('Confidence')}: {testResult.confidence}%
                </Badge>
                {testResult.model ? (
                  <Badge variant='outline'>{testResult.model}</Badge>
                ) : null}
                {testResult.latency_ms > 0 ? (
                  <span className='text-muted-foreground text-xs tabular-nums'>
                    {testResult.latency_ms} ms
                  </span>
                ) : null}
              </div>
              {testResult.verdict ? (
                <p className='text-sm leading-relaxed'>{testResult.verdict}</p>
              ) : null}
              {testResult.advice ? (
                <p className='text-muted-foreground text-xs leading-relaxed'>
                  {t('Advice')}: {testResult.advice}
                </p>
              ) : null}
            </div>
          ) : null}

          {testHealth.length > 0 ? (
            <div className='space-y-1.5'>
              <span className='text-muted-foreground text-xs'>
                {t('Model health')}:
              </span>
              <div className='space-y-1'>
                {testHealth.map((item) => (
                  <HealthBadge key={item.model} item={item} />
                ))}
              </div>
            </div>
          ) : null}
        </CardContent>
      </Card>

      {/* 规则层：节奏、阈值、白名单。 */}
      <Card>
        <CardHeader>
          <CardTitle className='flex items-center gap-2 text-base'>
            <SlidersHorizontal className='h-4 w-4' />
            {t('Rule layer and thresholds')}
          </CardTitle>
          <CardDescription>
            {t(
              'Token leak 30 / content violation 30 / quota anomaly 25 / login brute force 20, capped at 100. Anything below 30 is not stored at all.'
            )}
          </CardDescription>
        </CardHeader>
        <CardContent className='space-y-4'>
          <div className='grid gap-3 sm:grid-cols-2 lg:grid-cols-4'>
            <Field label={t('Scan interval (minutes)')}>
              <Input
                value={draft.scan_interval_minutes}
                onChange={(e) => patch('scan_interval_minutes', e.target.value)}
                inputMode='numeric'
                className='tabular-nums'
              />
            </Field>
            <Field label={t('Window (days)')}>
              <Input
                value={draft.window_days}
                onChange={(e) => patch('window_days', e.target.value)}
                inputMode='numeric'
                className='tabular-nums'
              />
            </Field>
            <Field label={t('Max users per run')}>
              <Input
                value={draft.max_users_per_run}
                onChange={(e) => patch('max_users_per_run', e.target.value)}
                inputMode='numeric'
                className='tabular-nums'
              />
            </Field>
            <Field
              label={t('Snapshot retention (days)')}
              hint={t('Only low-risk snapshots are pruned.')}
            >
              <Input
                value={draft.snapshot_retention_days}
                onChange={(e) =>
                  patch('snapshot_retention_days', e.target.value)
                }
                inputMode='numeric'
                className='tabular-nums'
              />
            </Field>
            <Field label={t('Token multi-IP threshold')}>
              <Input
                value={draft.token_multi_ip_threshold}
                onChange={(e) =>
                  patch('token_multi_ip_threshold', e.target.value)
                }
                inputMode='numeric'
                className='tabular-nums'
              />
            </Field>
            <Field label={t('Token high-IP threshold')}>
              <Input
                value={draft.token_high_ip_threshold}
                onChange={(e) =>
                  patch('token_high_ip_threshold', e.target.value)
                }
                inputMode='numeric'
                className='tabular-nums'
              />
            </Field>
            <Field label={t('Quota anomaly multiplier')}>
              <Input
                value={draft.quota_multiplier}
                onChange={(e) => patch('quota_multiplier', e.target.value)}
                inputMode='decimal'
                className='tabular-nums'
              />
            </Field>
            <Field label={t('Login failure threshold')}>
              <Input
                value={draft.login_failure_threshold}
                onChange={(e) =>
                  patch('login_failure_threshold', e.target.value)
                }
                inputMode='numeric'
                className='tabular-nums'
              />
            </Field>
          </div>

          <div className='grid gap-3 sm:grid-cols-3'>
            <Field
              label={t('Medium threshold')}
              hint={t('Score at which a user becomes medium risk.')}
            >
              <Input
                value={draft.level_medium_threshold}
                onChange={(e) =>
                  patch('level_medium_threshold', e.target.value)
                }
                inputMode='numeric'
                className='tabular-nums'
              />
            </Field>
            <Field label={t('High threshold')}>
              <Input
                value={draft.level_high_threshold}
                onChange={(e) => patch('level_high_threshold', e.target.value)}
                inputMode='numeric'
                className='tabular-nums'
              />
            </Field>
            <Field label={t('Critical threshold')}>
              <Input
                value={draft.level_critical_threshold}
                onChange={(e) =>
                  patch('level_critical_threshold', e.target.value)
                }
                inputMode='numeric'
                className='tabular-nums'
              />
            </Field>
          </div>

          <div className='grid gap-3 sm:grid-cols-2'>
            <div className='space-y-2'>
              <ToggleRow
                label={t('Notify admins')}
                checked={config.notify_admins}
                disabled={toggleBusy}
                onChange={(v) => toggleMutation.mutate({ notify_admins: v })}
              />
              <ToggleRow
                label={t('Notify the user')}
                checked={config.notify_user}
                disabled={toggleBusy}
                onChange={(v) => toggleMutation.mutate({ notify_user: v })}
              />
            </div>
            <div className='space-y-3'>
              <Field
                label={t('Max admin notices per run')}
                hint={t('0 disables the digest entirely.')}
              >
                <Input
                  value={draft.notify_max_per_run}
                  onChange={(e) => patch('notify_max_per_run', e.target.value)}
                  inputMode='numeric'
                  className='tabular-nums'
                />
              </Field>
              <Field
                label={t('User whitelist')}
                hint={t(
                  'Usernames, comma or newline separated, case-insensitive. They are skipped by every signal.'
                )}
              >
                <Textarea
                  value={draft.user_whitelist}
                  onChange={(e) => patch('user_whitelist', e.target.value)}
                  placeholder='root, internal-bot'
                  className='font-mono text-xs'
                  rows={2}
                />
              </Field>
            </div>
          </div>

          <div className='flex flex-wrap items-center gap-2'>
            <Button size='sm' onClick={handleSave} disabled={saving}>
              {saving ? (
                <Loader2 className='mr-1 h-4 w-4 animate-spin' />
              ) : (
                <Save className='mr-1 h-4 w-4' />
              )}
              {saving ? t('Saving...') : t('Save settings')}
            </Button>
            <span className='text-muted-foreground text-xs'>
              {t(
                'Changes take effect immediately - no restart needed. Every save lands in the security audit log.'
              )}
            </span>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
