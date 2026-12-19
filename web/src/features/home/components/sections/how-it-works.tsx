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
    <section className='border-border border-b'>
      <div className='mx-auto max-w-6xl px-4 sm:px-6 lg:px-8'>
        <div className='py-14 lg:py-20'>
          <div className='flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between'>
            <div>
              <div className='text-muted-foreground font-mono text-[11px] tracking-[0.14em] uppercase'>
                03 — {t('Quick start')}
              </div>
              <h2 className='mt-4 max-w-xl text-[1.9rem] leading-[1.15] font-semibold tracking-[-0.025em] text-balance sm:text-[2.2rem]'>
                {t('From zero to routed traffic in minutes.')}
              </h2>
            </div>
            <p className='text-muted-foreground max-w-sm text-[13px] leading-relaxed'>
              {t(
                'No SDK rewrite, no migration project. Point your client at one endpoint and go.'
              )}
            </p>
          </div>

          <ol className='border-border mt-12 grid border-t md:grid-cols-3'>
            {steps.map((step, index) => (
              <li
                key={step.no}
                className='border-border flex flex-col border-b py-7 md:border-b-0 md:[&:not(:last-child)]:border-r md:pr-8 md:[&:not(:first-child)]:pl-8'
              >
                <span className='text-muted-foreground font-mono text-[11px] tracking-[0.1em] tabular-nums'>
                  {step.no}
                </span>
                <h3 className='mt-3 text-[15px] font-semibold tracking-tight'>
                  {step.title}
                </h3>
                <p className='text-muted-foreground mt-1.5 text-[12.5px] leading-relaxed'>
                  {step.desc}
                </p>
                {index === steps.length - 1 && (
                  <div className='border-border mt-6 h-px w-full border-t border-dashed md:hidden' />
                )}
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  )
}
