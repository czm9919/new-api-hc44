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

interface HowItWorksProps {
  className?: string
}

export function HowItWorks(_props: HowItWorksProps) {
  const { t } = useTranslation()

  const steps = [
    {
      no: '01',
      title: t('Create a key'),
      desc: t('Generate a scoped API key for your application or team.'),
    },
    {
      no: '02',
      title: t('Connect upstream'),
      desc: t('Add provider credentials and route them into pooled channels.'),
    },
    {
      no: '03',
      title: t('Route traffic'),
      desc: t('Send requests to the unified endpoint and watch them flow.'),
    },
  ]

  return (
    <section className='bg-foreground text-background'>
      <div className='mx-auto max-w-6xl px-5 py-16 sm:px-8 md:py-24'>
        <div className='flex flex-col justify-between gap-6 md:flex-row md:items-end'>
          <div>
            <p className='text-background/55 ag-label'>{t('Procedure')}</p>
            <h2 className='font-display mt-4 max-w-2xl text-3xl leading-[1.06] font-medium tracking-[-0.015em] md:text-[2.75rem]'>
              {t('From zero to routed traffic in minutes.')}
            </h2>
          </div>
          <p className='text-background/65 max-w-sm text-sm leading-relaxed'>
            {t(
              'No SDK rewrite, no migration project. Point your client at one endpoint and go.'
            )}
          </p>
        </div>

        <div className='border-background/25 mt-12 grid border-t md:grid-cols-3'>
          {steps.map((step, index) => (
            <div
              key={step.no}
              className={`border-background/20 border-b py-7 md:border-b-0 md:px-7 ${
                index === 0 ? 'md:pl-0' : 'md:border-l'
              } ${index === 2 ? 'md:pr-0' : ''}`}
            >
              <span className='font-display text-background/40 block text-5xl leading-none font-medium'>
                {step.no}
              </span>
              <h3 className='mt-6 text-lg font-semibold tracking-tight'>
                {step.title}
              </h3>
              <p className='text-background/65 mt-2 max-w-xs text-sm leading-relaxed'>
                {step.desc}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
