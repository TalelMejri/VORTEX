import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import type { SortState, useTable } from '@/hooks/useTable'
import { useFormat } from '@/hooks/useFormat'
import { cn } from '@/lib/cn'
import { EmptyState } from './states'

export interface Column<T> {
  key: string
  header: string
  cell: (row: T) => ReactNode
  sortable?: boolean
  align?: 'start' | 'end'
  /** Hidden on the mobile card view. */
  hideOnMobile?: boolean
}

interface Props<T> {
  columns: Column<T>[]
  table: ReturnType<typeof useTable<T>>
  rowKey: (row: T) => string
  onRowClick?: (row: T) => void
  rowLabel?: (row: T) => string
  caption: string
}

const SortIcon = ({ sort, column }: { sort: SortState; column: string }) => {
  if (sort.key !== column) return <ArrowUpDown className="size-3 opacity-40" aria-hidden />
  return sort.direction === 'asc' ? <ArrowUp className="size-3 text-brand" aria-hidden /> : <ArrowDown className="size-3 text-brand" aria-hidden />
}

export function DataTable<T>({ columns, table, rowKey, onRowClick, rowLabel, caption }: Props<T>) {
  const { t } = useTranslation()
  const f = useFormat()

  if (!table.total) return <EmptyState />

  const open = (row: T) =>
    onRowClick
      ? {
          tabIndex: 0,
          'aria-label': rowLabel?.(row),
          onClick: () => onRowClick(row),
          onKeyDown: (e: React.KeyboardEvent) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault()
              onRowClick(row)
            }
          },
        }
      : {}

  return (
    <div>
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full border-collapse text-body">
          <caption className="sr-only">{caption}</caption>
          <thead>
            <tr className="border-b border-line">
              {columns.map((c) => (
                <th
                  key={c.key}
                  scope="col"
                  aria-sort={table.sort.key === c.key ? (table.sort.direction === 'asc' ? 'ascending' : 'descending') : undefined}
                  className={cn('px-3 py-2 text-2xs font-semibold tracking-wide whitespace-nowrap text-ink-3 uppercase', c.align === 'end' ? 'text-end' : 'text-start')}
                >
                  {c.sortable ? (
                    <button type="button" onClick={() => table.toggleSort(c.key)} className={cn('inline-flex items-center gap-1 uppercase hover:text-ink', c.align === 'end' && 'flex-row-reverse')}>
                      {c.header}
                      <SortIcon sort={table.sort} column={c.key} />
                    </button>
                  ) : (
                    c.header
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {table.rows.map((row) => (
              <tr key={rowKey(row)} {...open(row)} className={cn('border-b border-line last:border-0', onRowClick && 'cursor-pointer hover:bg-surface-2')}>
                {columns.map((c) => (
                  <td key={c.key} className={cn('px-3 py-2.5 align-middle', c.align === 'end' && 'text-end tnum')}>
                    {c.cell(row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul className="divide-y divide-line md:hidden">
        {table.rows.map((row) => (
          <li key={rowKey(row)} {...open(row)} role={onRowClick ? 'button' : undefined} className={cn('px-4 py-3', onRowClick && 'active:bg-surface-2')}>
            <div className="flex items-center justify-between gap-2">{columns[0].cell(row)}</div>
            <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1.5">
              {columns.slice(1).filter((c) => !c.hideOnMobile).map((c) => (
                <div key={c.key} className="min-w-0">
                  <dt className="text-2xs text-ink-3">{c.header}</dt>
                  <dd className="truncate text-body">{c.cell(row)}</dd>
                </div>
              ))}
            </dl>
          </li>
        ))}
      </ul>

      <nav className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-3 py-2.5" aria-label={t('table.pagination')}>
        <p className="text-xs text-ink-3">{t('table.summary', { page: f.int(table.page), pages: f.int(table.pages), total: f.int(table.total) })}</p>
        <div className="flex gap-1">
          <Button size="sm" disabled={table.page === 1} onClick={() => table.setPage(table.page - 1)}>
            <ChevronLeft className="rtl:rotate-180" />
            {t('table.previous')}
          </Button>
          <Button size="sm" disabled={table.page === table.pages} onClick={() => table.setPage(table.page + 1)}>
            {t('table.next')}
            <ChevronRight className="rtl:rotate-180" />
          </Button>
        </div>
      </nav>
    </div>
  )
}
