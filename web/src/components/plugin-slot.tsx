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
import { useTranslation } from 'react-i18next'

import { SectionPageLayout } from '@/components/layout'

/**
 * 附加功能插件未安装时的占位页（hc77）。
 *
 * 主站只保留基本功能；附加功能域拆到独立插件仓库（delta-api-plugins）。
 * 路由文件通过 lazy + import('@hc63-plugin/<domain>') 条件导入插件域入口：
 * 装了对应包就渲染插件，没装就渲染这个占位，绝不阻塞构建。
 */
export function PluginNotInstalled({ titleKey }: { titleKey: string }) {
  const { t } = useTranslation()
  return (
    <SectionPageLayout>
      <SectionPageLayout.Title>{t(titleKey)}</SectionPageLayout.Title>
      <div className='flex min-h-[40vh] flex-col items-center justify-center gap-2 border border-dashed'>
        <p className='type-eyebrow'>{t('Plugin')}</p>
        <p className='type-body'>
          {t(
            'This feature is provided by an optional plugin and is not installed.'
          )}
        </p>
      </div>
    </SectionPageLayout>
  )
}
