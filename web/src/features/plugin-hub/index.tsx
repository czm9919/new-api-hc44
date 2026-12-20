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
 * 插件管理页（/plugin-hub，super admin）。
 *
 * 参考智简魔方插件管理风格：每个插件域一张卡片，含首字母图标、名称、
 * domain 小字、版本、作者、描述、启停 Switch（乐观更新）与「配置」按钮。
 * 配置用 JSON textarea 编辑（JSON.parse 校验），保存走 PUT config。
 *
 * 容错：GET registry 404/失败时显示「后端插件注册表未就绪」空态卡片。
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Puzzle, RefreshCw } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { SectionPageLayout } from '@/components/layout'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import {
  resolveLocalizedText,
  type LocalizedTextValue,
} from '@/lib/localized-text'
import { getServerErrorMessage } from '@/lib/server-error-message'

import {
  getPluginRegistry,
  setPluginConfig,
  setPluginStatus,
  type PluginRegistryEntry,
} from './api'

function domainInitial(domain: string): string {
  const first = domain.trim().charAt(0)
  return first ? first.toUpperCase() : '?'
}

function localize(
  value: LocalizedTextValue | undefined | null,
  language: string
): string {
  return resolveLocalizedText(value, language)
}

/** 单个插件卡片：启停 Switch 乐观更新，失败回滚并报错。 */
function PluginCard(props: {
  entry: PluginRegistryEntry
  language: string
  onConfigure: (entry: PluginRegistryEntry) => void
}) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const entry = props.entry

  const statusMutation = useMutation({
    mutationFn: async (enabled: boolean) => {
      await setPluginStatus(entry.domain, enabled)
    },
    onMutate: async (enabled) => {
      // 乐观更新：先改缓存，失败再回滚。
      await queryClient.cancelQueries({ queryKey: ['plugin-registry'] })
      const previous =
        queryClient.getQueryData<PluginRegistryEntry[]>(['plugin-registry'])
      if (previous) {
        queryClient.setQueryData<PluginRegistryEntry[]>(
          ['plugin-registry'],
          previous.map((item) =>
            item.domain === entry.domain ? { ...item, enabled } : item
          )
        )
      }
      return { previous }
    },
    onError: (_error, _enabled, context) => {
      if (context?.previous) {
        queryClient.setQueryData(['plugin-registry'], context.previous)
      }
      toast.error(t('plugin_hub.status_update_failed'))
    },
    onSuccess: (_data, enabled) => {
      toast.success(
        t('plugin_hub.status_updated', {
          domain: entry.domain,
          state: enabled
            ? t('plugin_hub.state_enabled')
            : t('plugin_hub.state_disabled'),
        })
      )
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ['plugin-registry'] })
    },
  })

  const title = localize(entry.title, props.language) || entry.domain
  const description = localize(entry.description, props.language)

  return (
    <Card>
      <CardHeader>
        <div className='flex items-start justify-between gap-3'>
          <div className='flex min-w-0 items-start gap-3'>
            <div className='bg-primary/10 text-primary flex h-10 w-10 shrink-0 items-center justify-center rounded-lg font-semibold'>
              {domainInitial(entry.domain)}
            </div>
            <div className='min-w-0'>
              <CardTitle className='truncate text-base'>{title}</CardTitle>
              <CardDescription className='truncate font-mono text-xs'>
                {entry.domain}
                {entry.version ? ` · v${entry.version}` : ''}
                {entry.author ? ` · ${entry.author}` : ''}
              </CardDescription>
            </div>
          </div>
          <div className='flex shrink-0 items-center gap-2'>
            <Badge variant={entry.enabled ? 'default' : 'outline'}>
              {entry.enabled ? t('plugin_hub.enabled') : t('plugin_hub.disabled')}
            </Badge>
            <Switch
              checked={entry.enabled}
              disabled={statusMutation.isPending}
              aria-label={`${title} ${entry.enabled ? t('plugin_hub.enabled') : t('plugin_hub.disabled')}`}
              onCheckedChange={(checked) => statusMutation.mutate(checked)}
            />
          </div>
        </div>
      </CardHeader>
      <CardContent>
        {description ? (
          <p className='text-muted-foreground mb-3 line-clamp-2 text-sm'>
            {description}
          </p>
        ) : null}
        <div className='flex items-center justify-between gap-2'>
          <div className='text-muted-foreground flex flex-wrap items-center gap-1.5 text-xs'>
            {entry.installed ? (
              <Badge variant='secondary'>{t('plugin_hub.install_state')}</Badge>
            ) : null}
          </div>
          <Button
            variant='outline'
            size='sm'
            onClick={() => props.onConfigure(entry)}
          >
            {t('plugin_hub.config')}
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}

/** 配置弹窗：JSON textarea 编辑，JSON.parse 校验后 PUT config。 */
function ConfigDialog(props: {
  entry: PluginRegistryEntry | null
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const entry = props.entry
  const [draft, setDraft] = useState('')
  const [error, setError] = useState<string | null>(null)

  // 打开时以当前 config 初始化草稿。
  const currentJson = useMemo(() => {
    if (!entry) return ''
    try {
      return JSON.stringify(entry.config ?? {}, null, 2)
    } catch {
      return '{}'
    }
  }, [entry])

  const saveMutation = useMutation({
    mutationFn: async (config: Record<string, unknown>) => {
      if (!entry) throw new Error('no entry')
      await setPluginConfig(entry.domain, config)
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['plugin-registry'] })
      toast.success(t('plugin_hub.config_saved'))
      props.onOpenChange(false)
    },
    onError: (err) => {
      toast.error(
        getServerErrorMessage(err, t('plugin_hub.config_save_failed'))
      )
    },
  })

  function handleSave() {
    try {
      const parsed = JSON.parse(draft) as unknown
      if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
        setError(t('plugin_hub.config_invalid_json') + t('plugin_hub.no_config'))
        return
      }
      setError(null)
      saveMutation.mutate(parsed as Record<string, unknown>)
    } catch (err) {
      setError(
        t('plugin_hub.config_invalid_json') +
          (err instanceof Error ? err.message : String(err))
      )
    }
  }

  return (
    <Dialog
      open={props.open}
      onOpenChange={(open) => {
        if (!open) setError(null)
        props.onOpenChange(open)
      }}
    >
      <DialogContent className='sm:max-w-2xl'>
        <DialogHeader>
          <DialogTitle>
            {entry
              ? t('plugin_hub.config_title', { domain: entry.domain })
              : t('plugin_hub.config')}
          </DialogTitle>
          <DialogDescription>
            {t('plugin_hub.config_json_label')}
          </DialogDescription>
        </DialogHeader>
        {entry && !entry.config ? (
          <p className='text-muted-foreground text-sm'>
            {t('plugin_hub.no_config')}
          </p>
        ) : null}
        <Textarea
          value={draft || currentJson}
          onChange={(event) => setDraft(event.target.value)}
          spellCheck={false}
          className='max-h-[50vh] min-h-48 font-mono text-xs'
          aria-label={t('plugin_hub.config_json_label')}
        />
        {error ? (
          <p className='text-destructive text-sm' role='alert'>
            {error}
          </p>
        ) : null}
        <DialogFooter>
          <Button
            variant='outline'
            onClick={() => props.onOpenChange(false)}
            disabled={saveMutation.isPending}
          >
            {t('plugin_hub.cancel')}
          </Button>
          <Button onClick={handleSave} disabled={saveMutation.isPending}>
            {t('plugin_hub.save')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export function PluginHubPage() {
  const { t, i18n } = useTranslation()
  const uiLanguage = i18n.language
  const [configTarget, setConfigTarget] = useState<PluginRegistryEntry | null>(
    null
  )
  const [configOpen, setConfigOpen] = useState(false)

  const registryQuery = useQuery({
    queryKey: ['plugin-registry'],
    queryFn: getPluginRegistry,
    retry: false,
    staleTime: 30 * 1000,
  })

  const entries = registryQuery.data

  let body
  if (registryQuery.isPending) {
    body = (
      <div className='grid gap-4 md:grid-cols-2'>
        <Skeleton className='h-44 w-full' />
        <Skeleton className='h-44 w-full' />
        <Skeleton className='h-44 w-full' />
        <Skeleton className='h-44 w-full' />
      </div>
    )
  } else if (registryQuery.isError || !entries) {
    body = (
      <Card>
        <CardHeader>
          <div className='flex items-center gap-3'>
            <div className='bg-muted text-muted-foreground flex h-10 w-10 items-center justify-center rounded-lg'>
              <Puzzle className='h-5 w-5' />
            </div>
            <div>
              <CardTitle className='text-base'>
                {t('plugin_hub.load_failed')}
              </CardTitle>
              <CardDescription className='font-mono text-xs'>
                /api/plugin/registry
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <p className='text-muted-foreground mb-3 text-sm'>
            {(registryQuery.error as Error | undefined)?.message}
          </p>
          <Button
            variant='outline'
            size='sm'
            onClick={() => registryQuery.refetch()}
          >
            {t('plugin_hub.retry')}
          </Button>
        </CardContent>
      </Card>
    )
  } else if (entries.length === 0) {
    body = (
      <Card>
        <CardContent className='py-10 text-center'>
          <Puzzle className='text-muted-foreground mx-auto mb-2 h-8 w-8' />
          <p className='text-muted-foreground text-sm'>
            {t('plugin_hub.empty')}
          </p>
        </CardContent>
      </Card>
    )
  } else {
    body = (
      <div className='grid gap-4 md:grid-cols-2'>
        {entries.map((entry) => (
          <PluginCard
            key={entry.domain}
            entry={entry}
            language={uiLanguage}
            onConfigure={(item) => {
              setConfigTarget(item)
              setConfigOpen(true)
            }}
          />
        ))}
      </div>
    )
  }

  return (
    <SectionPageLayout>
      <SectionPageLayout.Title>
        {t('plugin_hub.title')}
      </SectionPageLayout.Title>
      <SectionPageLayout.Actions>
        <Button
          variant='outline'
          size='sm'
          onClick={() => registryQuery.refetch()}
          disabled={registryQuery.isFetching}
        >
          <RefreshCw
            className={`mr-1 h-4 w-4 ${registryQuery.isFetching ? 'animate-spin' : ''}`}
          />
          {t('plugin_hub.refresh')}
        </Button>
      </SectionPageLayout.Actions>
      <SectionPageLayout.Content>
        <p className='text-muted-foreground mb-4 text-sm'>
          {t('plugin_hub.description')}
        </p>
        {body}
      </SectionPageLayout.Content>
      <ConfigDialog
        entry={configTarget}
        open={configOpen}
        onOpenChange={setConfigOpen}
      />
    </SectionPageLayout>
  )
}
