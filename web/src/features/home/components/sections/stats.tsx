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
    <section className='border-border bg-card/50 border-b'>
      <div className='mx-auto max-w-6xl px-5 sm:px-8'>
        <dl className='grid grid-cols-2 lg:grid-cols-4'>
          {stats.map((s, index) => (
            <div
              key={s.label}
              className={`border-foreground/15 py-8 lg:py-10 ${
                index % 2 === 1 ? 'border-l pl-5 sm:pl-6' : ''
              } ${index >= 2 ? 'border-t lg:border-t-0' : ''} ${
                index === 2 ? 'lg:border-l lg:pl-6' : ''
              } ${index === 3 ? 'lg:border-l lg:pl-6' : ''}`}
            >
              <dd className='font-display text-4xl leading-none font-medium tracking-[-0.02em] md:text-5xl'>
                {s.value}
              </dd>
              <dt className='mt-4 text-sm font-semibold'>{s.label}</dt>
              <dd className='text-muted-foreground mt-1 font-code text-[10.5px]'>
                {s.sub}
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  )
}
