import { ChartColumn, Table2 } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Tooltip } from '@/components/ui/menu'
import { Panel } from '@/components/shared/PageHeader'
import { EmptyState, LoadingState } from '@/components/shared/states'
import { cn } from '@/lib/cn'

export interface LegendItem {
  key: string
  name: string
  color: string
  value?: string
  dashed?: boolean
}

export function Legend({ items, hidden, onToggle, className }: { items: LegendItem[]; hidden?: Set<string>; onToggle?: (key: string) => void; className?: string }) {
  return (
    <ul className={cn('flex flex-wrap items-center gap-x-4 gap-y-1', className)}>
      {items.map((item) => {
        const off = hidden?.has(item.key)
        const content = (
          <>
            {item.dashed ? (
              <span className="w-3 border-t-2 border-dashed" style={{ borderColor: item.color }} aria-hidden />
            ) : (
              <span className="size-2.5 rounded-[2px]" style={{ background: item.color }} aria-hidden />
            )}
            <span className={cn('text-ink-2', off && 'line-through opacity-50')}>{item.name}</span>
            {item.value && <span className="tnum font-semibold text-ink">{item.value}</span>}
          </>
        )
        return (
          <li key={item.key} className="text-xs">
            {onToggle ? (
              <button type="button" aria-pressed={!off} onClick={() => onToggle(item.key)} className="flex items-center gap-1.5">
                {content}
              </button>
            ) : (
              <span className="flex items-center gap-1.5">{content}</span>
            )}
          </li>
        )
      })}
    </ul>
  )
}

export interface TableData {
  columns: string[]
  rows: string[][]
}

/** Card shell shared by every chart: title, filters, legend, loading and empty states, table view. */
export function ChartCard({
  title,
  subtitle,
  actions,
  legend,
  table,
  loading,
  empty,
  children,
  className,
}: {
  title: string
  subtitle?: string
  actions?: ReactNode
  legend?: ReactNode
  table?: TableData
  loading?: boolean
  empty?: boolean
  children: ReactNode
  className?: string
}) {
  const { t } = useTranslation()
  const [asTable, setAsTable] = useState(false)
  return (
    <Panel
      title={title}
      subtitle={subtitle}
      className={className}
      bodyClassName="flex flex-col gap-3 p-4"
      actions={
        <div className="flex items-center gap-1.5">
          {actions}
          {table && (
            <Tooltip content={asTable ? t('chart.showChart') : t('chart.showTable')}>
              <Button variant="ghost" size="icon" className="size-8" aria-pressed={asTable} aria-label={asTable ? t('chart.showChart') : t('chart.showTable')} onClick={() => setAsTable((v) => !v)}>
                {asTable ? <ChartColumn /> : <Table2 />}
              </Button>
            </Tooltip>
          )}
        </div>
      }
    >
      {loading ? (
        <LoadingState rows={2} />
      ) : empty ? (
        <EmptyState />
      ) : asTable && table ? (
        <div className="max-h-72 overflow-auto">
          <table className="w-full text-xs">
            <caption className="sr-only">{title}</caption>
            <thead>
              <tr className="border-b border-line">
                {table.columns.map((c, i) => (
                  <th key={c} scope="col" className={cn('sticky top-0 bg-surface px-2 py-1.5 font-semibold text-ink-3', i ? 'text-end' : 'text-start')}>
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {table.rows.map((row) => (
                <tr key={row[0]} className="border-b border-line last:border-0">
                  {row.map((cell, i) => (
                    <td key={i} className={cn('px-2 py-1.5', i && 'tnum text-end')}>
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <>
          {legend}
          {children}
        </>
      )}
    </Panel>
  )
}
