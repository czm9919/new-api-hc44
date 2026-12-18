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

interface StatsProps {
  className?: string
}

export function Stats(_props: StatsProps) {
  const { t } = useTranslation()

  const stats = [
    { value: '1', label: t('Unified endpoint'), sub: '/v1' },
    { value: '3+', label: t('Protocol families'), sub: 'OpenAI · Anthropic · Gemini' },
    { value: '6+', label: t('Routing policies'), sub: t('Weighted · priority · failover') },
    { value: '100%', label: t('Metered requests'), sub: t('Logs, tokens & cost') },
  ]

  return (
    <section className='relative z-10 px-4 sm:px-6'>
      <div className='mx-auto max-w-6xl'>
        <div className='border-border/70 bg-card grid grid-cols-2 gap-px overflow-hidden rounded-2xl border shadow-sm md:grid-cols-4'>
          {stats.map((s) => (
            <div key={s.label} className='bg-card px-5 py-6 text-center sm:px-6'>
              <div className='from-primary via-fuchsia-500 to-cyan-500 bg-gradient-to-r bg-clip-text text-3xl font-bold tracking-tight text-transparent'>
                {s.value}
              </div>
              <div className='mt-1 text-sm font-semibold'>{s.label}</div>
              <div className='text-muted-foreground mt-1 font-mono text-[10px] tracking-wide uppercase'>
                {s.sub}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
