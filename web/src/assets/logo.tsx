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
import { type SVGProps } from 'react'

import { cn } from '@/lib/utils'

export function Logo({ className, ...props }: SVGProps<SVGSVGElement>) {
  return (
    <svg
      id='aethergate-logo'
      viewBox='0 0 64 64'
      xmlns='http://www.w3.org/2000/svg'
      height='24'
      width='24'
      fill='none'
      className={cn('size-6', className)}
      {...props}
    >
      <title>AetherGate</title>
      <defs>
        <linearGradient id='ag-bg' x1='0' y1='0' x2='1' y2='1'>
          <stop offset='0' stopColor='#120f2e' />
          <stop offset='0.55' stopColor='#2b1a6b' />
          <stop offset='1' stopColor='#4a2ab8' />
        </linearGradient>
        <linearGradient id='ag-mark' x1='0.5' y1='0' x2='0.5' y2='1'>
          <stop offset='0' stopColor='#7df0ff' />
          <stop offset='1' stopColor='#ffffff' />
        </linearGradient>
        <radialGradient id='ag-glow' cx='0.78' cy='0.22' r='0.65'>
          <stop offset='0' stopColor='#2f96ff' stopOpacity='0.55' />
          <stop offset='1' stopColor='#2f96ff' stopOpacity='0' />
        </radialGradient>
      </defs>
      <rect width='64' height='64' rx='17' fill='url(#ag-bg)' />
      <rect width='64' height='64' rx='17' fill='url(#ag-glow)' />
      <path
        d='M20.4 43.4 32 20.6l11.6 22.8'
        stroke='url(#ag-mark)'
        strokeWidth='6'
        strokeLinecap='round'
        strokeLinejoin='round'
      />
      <path
        d='M25.6 36.4h12.8'
        stroke='url(#ag-mark)'
        strokeWidth='6'
        strokeLinecap='round'
      />
      <circle cx='47' cy='21' r='4.4' fill='#7df0ff' />
      <circle cx='47' cy='21' r='1.8' fill='#ffffff' />
    </svg>
  )
}
