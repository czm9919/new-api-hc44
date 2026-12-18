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
    <section className='px-5 pb-20 sm:px-8 md:pb-24'>
      <div className='mx-auto max-w-6xl'>
        <div className='border-border/70 bg-card rounded-[28px] border px-6 py-12 shadow-xs sm:px-10 md:py-14'>
          <div className='mx-auto max-w-2xl text-center'>
            <span className='bg-primary/10 text-primary inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold'>
              {t('Quick start')}
            </span>
            <h2 className='mt-4 text-3xl leading-tight font-bold tracking-tight text-balance sm:text-[2.1rem]'>
              {t('From zero to routed traffic in minutes.')}
            </h2>
            <p className='text-muted-foreground mt-4 text-[15px] leading-relaxed'>
              {t(
                'No SDK rewrite, no migration project. Point your client at one endpoint and go.'
              )}
            </p>
          </div>

          <div className='mt-12 grid gap-8 md:grid-cols-3 md:gap-6'>
            {steps.map((step, index) => (
              <div
                key={step.no}
                className='relative flex flex-col items-center text-center'
              >
                <span className='bg-primary/10 text-primary flex size-14 items-center justify-center rounded-full text-lg font-bold'>
                  {step.no}
                </span>
                {index < steps.length - 1 && (
                  <span
                    aria-hidden='true'
                    className='border-border absolute top-7 left-[calc(50%+3rem)] hidden h-px w-[calc(100%-6rem)] border-t border-dashed md:block'
                  />
                )}
                <h3 className='mt-5 text-lg font-semibold tracking-tight'>
                  {step.title}
                </h3>
                <p className='text-muted-foreground mt-2 max-w-xs text-sm leading-relaxed'>
                  {step.desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}
