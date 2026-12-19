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
 * AetherGate mark: a HarmonyOS-blue rounded tile holding a white gate frame
 * and a single arrow passing through — flat, geometric, no gradients.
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
      <rect width='64' height='64' rx='15' fill='#4f46e5' />
      <rect x='15.4' y='14.7' width='5.8' height='34.6' rx='0.8' fill='#ffffff' />
      <rect x='15.4' y='14.7' width='13.4' height='5.8' rx='0.8' fill='#ffffff' />
      <rect x='15.4' y='43.5' width='13.4' height='5.8' rx='0.8' fill='#ffffff' />
      <rect x='42.8' y='14.7' width='5.8' height='34.6' rx='0.8' fill='#ffffff' />
      <rect x='35.2' y='14.7' width='13.4' height='5.8' rx='0.8' fill='#ffffff' />
      <rect x='35.2' y='43.5' width='13.4' height='5.8' rx='0.8' fill='#ffffff' />
      <rect x='28.2' y='29.8' width='6.2' height='4.4' rx='0.6' fill='#ffffff' />
      <path d='M33 24.6 40 32l-7 7.4z' fill='#ffffff' />
    </svg>
  )
}
