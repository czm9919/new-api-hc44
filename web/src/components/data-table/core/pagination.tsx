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
import type { Table } from '@tanstack/react-table'
import {
  ChevronLeft as ChevronLeftIcon,
  ChevronRight as ChevronRightIcon,
  ChevronsLeft as DoubleArrowLeftIcon,
  ChevronsRight as DoubleArrowRightIcon,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'

type DataTablePaginationProps<TData> = {
  table: Table<TData>
  compact?: boolean
}

const PAGE_SIZE_OPTIONS = [10, 20, 30, 40, 50, 100] as const
const PAGE_SIZE_SELECT_ITEMS = PAGE_SIZE_OPTIONS.map((pageSize) => ({
  value: `${pageSize}`,
  label: pageSize,
}))

export function DataTablePagination<TData>({
  table,
  compact = false,
}: DataTablePaginationProps<TData>) {
  const { t } = useTranslation()
  const pagination = table.getState().pagination
  const currentPage = pagination.pageIndex + 1
  const pageSize = pagination.pageSize
  const totalPages = table.getPageCount()
  const totalRows = table.getRowCount()
  if (compact) {
    return (
      <nav
        aria-label={t('Page')}
        className='flex w-full min-w-0 flex-wrap items-center justify-between gap-2 text-sm'
      >
        <span className='text-muted-foreground min-w-0 [overflow-wrap:anywhere]'>
          {t('Total:')} {totalRows.toLocaleString()}
        </span>
        <div className='flex items-center gap-2'>
          <Button
            variant='outline'
            size='icon'
            className='size-11'
            aria-label={t('Go to previous page')}
            onClick={() => table.previousPage()}
            disabled={!table.getCanPreviousPage()}
          >
            <ChevronLeftIcon />
          </Button>
          <span className='tabular-nums' aria-live='polite'>
            {currentPage} / {Math.max(1, totalPages)}
          </span>
          <Button
            variant='outline'
            size='icon'
            className='size-11'
            aria-label={t('Go to next page')}
            onClick={() => table.nextPage()}
            disabled={!table.getCanNextPage()}
          >
            <ChevronRightIcon />
          </Button>
        </div>
      </nav>
    )
  }

  return (
    <div className='flex min-w-0 flex-wrap items-center justify-between gap-3'>
      <div className='flex flex-wrap items-center gap-4 text-xs sm:text-[13px]'>
        <span className='text-muted-foreground whitespace-nowrap'>
          {t('Total:')}{' '}
          <span className='text-foreground font-semibold tabular-nums'>
            {totalRows.toLocaleString()}
          </span>
        </span>
        <div className='flex items-center gap-2'>
          <span className='text-muted-foreground hidden whitespace-nowrap sm:inline'>
            {t('Rows per page')}
          </span>
          <Select
            items={PAGE_SIZE_SELECT_ITEMS}
            value={`${pageSize}`}
            onValueChange={(value) => {
              table.setPageSize(Number(value))
            }}
          >
            <SelectTrigger className='text-foreground h-8 w-[68px] rounded-sm font-mono text-[11.5px] tabular-nums'>
              <SelectValue placeholder={pageSize} />
            </SelectTrigger>
            <SelectContent side='top' alignItemWithTrigger={false}>
              <SelectGroup>
                {PAGE_SIZE_OPTIONS.map((pageSize) => (
                  <SelectItem key={pageSize} value={`${pageSize}`}>
                    {pageSize}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className='flex items-center gap-1.5'>
        <Button
          variant='ghost'
          className='text-muted-foreground hover:text-foreground disabled:text-muted-foreground/40 size-8 rounded-sm p-0'
          onClick={() => table.setPageIndex(0)}
          disabled={!table.getCanPreviousPage()}
        >
          <span className='sr-only'>{t('Go to first page')}</span>
          <DoubleArrowLeftIcon className='h-3.5 w-3.5' />
        </Button>
        <Button
          variant='ghost'
          className='text-muted-foreground hover:text-foreground disabled:text-muted-foreground/40 size-8 rounded-sm p-0'
          onClick={() => table.previousPage()}
          disabled={!table.getCanPreviousPage()}
        >
          <span className='sr-only'>{t('Go to previous page')}</span>
          <ChevronLeftIcon className='h-4 w-4' />
        </Button>
        <span className='border-border bg-muted/60 text-foreground min-w-14 rounded-sm border px-3 py-1 text-center font-mono text-[11.5px] tabular-nums'>
          {currentPage} / {Math.max(1, totalPages)}
        </span>
        <Button
          variant='ghost'
          className='text-muted-foreground hover:text-foreground disabled:text-muted-foreground/40 size-8 rounded-sm p-0'
          onClick={() => table.nextPage()}
          disabled={!table.getCanNextPage()}
        >
          <span className='sr-only'>{t('Go to next page')}</span>
          <ChevronRightIcon className='h-4 w-4' />
        </Button>
        <Button
          variant='ghost'
          className='text-muted-foreground hover:text-foreground disabled:text-muted-foreground/40 size-8 rounded-sm p-0'
          onClick={() => table.setPageIndex(table.getPageCount() - 1)}
          disabled={!table.getCanNextPage()}
        >
          <span className='sr-only'>{t('Go to last page')}</span>
          <DoubleArrowRightIcon className='h-3.5 w-3.5' />
        </Button>
      </div>
    </div>
  )
}
