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
    { value: '12k+', label: t('Requests per minute') },
    { value: '99.98%', label: t('Gateway uptime') },
    { value: '40+', label: t('Model providers') },
    { value: '<50ms', label: t('Routing overhead') },
  ]

  return (
    <section className='border-border bg-muted/40 border-b'>
      <div className='mx-auto max-w-6xl px-4 sm:px-6 lg:px-8'>
        <dl className='divide-border grid grid-cols-2 divide-x md:grid-cols-4'>
          {stats.map((stat, index) => (
            <div
              key={stat.label}
              className={`px-2 py-7 sm:px-6 ${index >= 2 ? 'border-border border-t md:border-t-0' : ''}`}
            >
              <dt className='text-muted-foreground text-[11px] tracking-[0.06em] uppercase'>
                {stat.label}
              </dt>
              <dd className='mt-2 font-mono text-[26px] leading-none font-medium tracking-[-0.02em] tabular-nums sm:text-[30px]'>
                {stat.value}
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  )
}
