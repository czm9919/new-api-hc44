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

/**
 * AetherGate mark: a vermilion tile, two ink brackets forming a gate, and a
 * single paper arrow passing through. Flat by design — no gradients, no glow.
 */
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
      <rect width='64' height='64' rx='6' fill='#d63a1c' />
      <path
        d='M15.7 14.7h13.1v6.1h-7.4v22.4h7.4v6.1H15.7z'
        fill='#14130f'
      />
      <path
        d='M48.3 14.7H35.2v6.1h7.4v22.4h-7.4v6.1h13.1z'
        fill='#14130f'
      />
      <rect x='28.8' y='29.8' width='6' height='4.4' fill='#f3efe6' />
      <path d='M33.3 24.6 39.4 32l-6.1 7.4z' fill='#f3efe6' />
    </svg>
  )
}
