import { ArrowDownRight, ArrowUpRight, Info, Minus } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { MetricSparkline } from '@/components/charts/MetricSparkline'
import { Tooltip } from '@/components/ui/menu'
import { useFormat } from '@/hooks/useFormat'
import { cn } from '@/lib/cn'

export function MetricCard({
  label,
  value,
  unit,
  context,
  help,
  change,
  goodWhen,
  series,
}: {
  label: string
  value: string
  unit?: string
  context: string
  help: string
  /** Relative variation against the previous period, as a ratio. */
  change: number
  goodWhen: 'up' | 'down' | 'neutral'
  series: number[]
}) {
  const { t } = useTranslation()
  const f = useFormat()
  const flat = Math.abs(change) < 0.0005
  const good = goodWhen === 'neutral' || flat ? null : change > 0 === (goodWhen === 'up')
  const Arrow = flat ? Minus : change > 0 ? ArrowUpRight : ArrowDownRight
  const color = good == null ? 'var(--chart-2)' : good ? 'var(--success)' : 'var(--critical)'

  return (
    <article className="flex min-w-0 flex-col gap-1.5 border-t-2 border-ink pt-2.5">
      <div className="flex items-start justify-between gap-2">
        <h3 className="!font-sans text-xs font-medium !tracking-normal text-ink-2">{label}</h3>
        <Tooltip content={help}>
          <button type="button" className="-m-1.5 rounded-sm p-1.5 text-ink-3 hover:text-ink" aria-label={t('metric.about', { label })}>
            <Info className="size-3.5" />
          </button>
        </Tooltip>
      </div>
      <p className="flex items-baseline gap-1.5 font-display text-[34px] leading-none font-extrabold">
        {value}
        {unit && (
          <span className="text-sm font-medium text-ink-3" dir="ltr">
            {unit}
          </span>
        )}
      </p>
      <div className="flex items-end justify-between gap-2">
        <div className="min-w-0">
          {series.length > 0 && <p className={cn('flex items-center gap-1 text-xs font-semibold', good == null ? 'text-ink-2' : good ? 'text-success-ink' : 'text-critical-ink')}>
            <Arrow className="size-3.5 rtl:-scale-x-100" aria-hidden />
            <span dir="ltr">{f.signed(change * 100)}%</span>
          </p>}
          <p className="truncate text-2xs text-ink-3" title={context}>
            {context}
          </p>
        </div>
        {series.length > 0 && <MetricSparkline data={series} color={color} label={t('metric.trend', { label })} />}
      </div>
    </article>
  )
}
