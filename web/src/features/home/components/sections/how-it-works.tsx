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
    <section className='border-border/60 bg-muted/20 relative z-10 border-y px-4 py-20 sm:px-6 md:py-24'>
      <div className='mx-auto max-w-6xl'>
        <div className='flex flex-col justify-between gap-4 md:flex-row md:items-end'>
          <div>
            <span className='text-primary font-mono text-[11px] font-semibold tracking-[0.22em] uppercase'>
              {t('How it works')}
            </span>
            <h2 className='mt-3 max-w-xl text-3xl font-bold tracking-[-0.03em] md:text-4xl'>
              {t('From zero to routed traffic in minutes.')}
            </h2>
          </div>
          <p className='text-muted-foreground max-w-sm text-sm leading-relaxed'>
            {t('No SDK rewrite, no migration project. Point your client at one endpoint and go.')}
          </p>
        </div>

        <div className='mt-12 grid gap-4 md:grid-cols-3'>
          {steps.map((step) => (
            <div
              key={step.no}
              className='border-border/70 bg-card relative overflow-hidden rounded-2xl border p-6 shadow-sm'
            >
              <span className='from-primary/80 to-fuchsia-500/60 absolute -top-3 right-4 bg-gradient-to-br bg-clip-text text-6xl font-black tracking-tighter text-transparent opacity-25 select-none'>
                {step.no}
              </span>
              <div className='text-primary font-mono text-xs font-semibold tracking-[0.2em]'>
                STEP {step.no}
              </div>
              <h3 className='mt-4 text-lg font-semibold'>{step.title}</h3>
              <p className='text-muted-foreground mt-2 text-sm leading-relaxed'>
                {step.desc}
              </p>
              <div className='from-primary/60 via-fuchsia-400/50 to-cyan-400/40 mt-6 h-1 w-12 rounded-full bg-gradient-to-r' />
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
