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
    { value: '1', label: t('Unified endpoint'), sub: '/v1/chat/completions' },
    {
      value: '3',
      label: t('Protocol families'),
      sub: 'OpenAI · Anthropic · Gemini',
    },
    {
      value: '6',
      label: t('Routing policies'),
      sub: t('Weighted · priority · failover'),
    },
    {
      value: '100%',
      label: t('Metered requests'),
      sub: t('Logs, tokens & cost'),
    },
  ]

  return (
    <section className='pb-4'>
      <div className='mx-auto max-w-6xl px-5 sm:px-8'>
        <dl className='border-border/70 bg-card grid grid-cols-2 gap-y-8 rounded-[24px] border px-4 py-8 shadow-xs sm:px-6 lg:grid-cols-4'>
          {stats.map((s, index) => (
            <div
              key={s.label}
              className={`flex flex-col items-center px-3 text-center ${
                index > 0 ? 'lg:border-border/70 lg:border-l' : ''
              }`}
            >
              <dd className='text-primary text-[2.4rem] leading-none font-bold tracking-tight tabular-nums sm:text-[2.75rem]'>
                {s.value}
              </dd>
              <dt className='mt-3 text-sm font-semibold'>{s.label}</dt>
              <dd className='text-muted-foreground mt-1 font-code text-[11px]'>
                {s.sub}
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  )
}
