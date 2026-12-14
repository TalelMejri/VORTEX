import { ChartCard, Legend, type LegendItem } from './ChartCard'
import { EChart } from './EChart'
import { baseOption, escapeHtml, useChartTheme } from './theme'

export interface Slice {
  key: string
  name: string
  value: number
  color: string
}

export function DonutChart({
  title,
  subtitle,
  data,
  format,
  centerValue,
  centerLabel,
  categoryLabel,
  valueLabel,
  actions,
  loading,
  className,
}: {
  title: string
  subtitle?: string
  data: Slice[]
  format: (v: number) => string
  centerValue: string
  centerLabel: string
  categoryLabel: string
  valueLabel: string
  actions?: React.ReactNode
  loading?: boolean
  className?: string
}) {
  const theme = useChartTheme()
  const option = {
    ...baseOption(theme),
    tooltip: {
      ...baseOption(theme).tooltip,
      trigger: 'item',
      formatter: (p: { name: string; value: number; percent: number }) => `${escapeHtml(p.name)}<br/><b>${escapeHtml(format(p.value))}</b> · ${p.percent}%`,
    },
    series: [
      {
        type: 'pie',
        radius: ['68%', '92%'],
        clockwise: !theme.rtl,
        label: { show: false },
        itemStyle: { borderColor: theme.surface, borderWidth: 2, borderRadius: 3 },
        data: data.map((d) => ({ name: d.name, value: d.value, itemStyle: { color: d.color } })),
      },
    ],
  }
  const legend: LegendItem[] = data.map((d) => ({ key: d.key, name: d.name, color: d.color, value: format(d.value) }))
  return (
    <ChartCard
      title={title}
      subtitle={subtitle}
      actions={actions}
      className={className}
      loading={loading}
      empty={!loading && data.every((d) => d.value === 0)}
      table={{ columns: [categoryLabel, valueLabel], rows: data.map((d) => [d.name, format(d.value)]) }}
    >
      <div className="relative">
        <EChart option={option} label={title} height={190} />
        <div className="pointer-events-none absolute inset-0 grid place-content-center text-center">
          <span className="font-display text-2xl font-semibold">{centerValue}</span>
          <span className="max-w-24 text-2xs leading-tight text-ink-3">{centerLabel}</span>
        </div>
      </div>
      <Legend items={legend} className="justify-center" />
    </ChartCard>
  )
}
