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
 * hc77 插件化构建兜底：本地通过 junction 挂载 @hc63-plugin/*（独立插件仓），
 * CI / Docker 构建环境没有插件包，rsbuild 解析 import('@hc63-plugin/<域>')
 * 会直接失败。本脚本为缺失的插件域生成「求值即抛错」的 stub 包：
 * 运行时动态 import 会 reject，调用方 catch 后渲染 PluginNotInstalled 占位页，
 * 与「插件未安装」语义一致。
 *
 * 已存在真实插件包的域直接跳过，不覆盖。
 */
import fs from 'node:fs'
import path from 'node:path'

const PLUGIN_DOMAINS = [
  'accel',
  'ai-risk',
  'buy',
  'channel-health',
  'chat',
  'consumption-rank',
  'cost-insight',
  'enhanced-settings',
  'key-pool',
  'lab',
  'model-deployments',
  'performance-metrics',
  'playground',
  'rankings',
  'request-processing',
  'security-overview',
  'subscriptions',
  'system-info',
  'system-update',
  'task-plugins',
  'token-risk',
]

const pluginsRoot = path.resolve(__dirname, '..', 'node_modules', '@hc63-plugin')
let created = 0
let skipped = 0

for (const domain of PLUGIN_DOMAINS) {
  const pkgDir = path.join(pluginsRoot, domain)
  if (fs.existsSync(path.join(pkgDir, 'package.json'))) {
    skipped++
    continue
  }
  fs.mkdirSync(pkgDir, { recursive: true })
  fs.writeFileSync(
    path.join(pkgDir, 'package.json'),
    JSON.stringify(
      {
        name: `@hc63-plugin/${domain}`,
        version: '0.0.0-stub',
        private: true,
        main: './index.js',
      },
      null,
      2
    )
  )
  // 求值即抛错：动态 import 的 promise 会 reject，调用方走「插件未安装」降级。
  fs.writeFileSync(
    path.join(pkgDir, 'index.js'),
    `throw new Error('@hc63-plugin/${domain} is not installed in this build')\n`
  )
  created++
}

console.log(
  `[ensure-plugin-stubs] created=${created} skipped=${skipped} (root=${pluginsRoot})`
)
