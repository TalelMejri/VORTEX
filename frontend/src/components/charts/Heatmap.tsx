import { cssVar } from '@/lib/palette'
import { ChartCard } from './ChartCard'
import { EChart } from './EChart'
import { baseOption, escapeHtml, useChartTheme } from './theme'

/** Sequential single-hue heat map: darker means more. */
export function Heatmap({
  title,
  subtitle,
  columns,
  rows,
  values,
  format,
  rowLabel,
  height = 520,
  className,
}: {
  title: string
  subtitle?: string
  columns: string[]
  rows: string[]
  /** values[row][column] */
  values: number[][]
  format: (v: number) => string
  rowLabel: string
  height?: number
  className?: string
}) {
  const theme = useChartTheme()
  const max = Math.max(1, ...values.flat())
  const axis = (data: string[]) => ({ type: 'category' as const, data, axisLine: { show: false }, axisTick: { show: false }, axisLabel: { color: theme.ink2, fontSize: 11 } })
  const option = {
    ...baseOption(theme),
    grid: { left: 4, right: 4, top: 26, bottom: 4, containLabel: true },
    tooltip: {
      ...baseOption(theme).tooltip,
      formatter: (p: { value: [number, number, number] }) => `${escapeHtml(rows[p.value[1]])} · ${escapeHtml(columns[p.value[0]])}<br/><b>${escapeHtml(format(p.value[2]))}</b>`,
    },
    xAxis: { ...axis(columns), position: 'top', inverse: theme.rtl },
    yAxis: { ...axis(rows), inverse: true, position: theme.rtl ? 'right' : 'left' },
    visualMap: {
      show: false,
      min: 0,
      max,
      inRange: { color: [1, 2, 3, 4, 5].map((step) => cssVar(`--heat-${step}`)) },
    },
    series: [
      {
        type: 'heatmap',
        data: values.flatMap((row, r) =>
          // Label ink flips so it stays readable on both ends of the single-hue ramp.
          row.map((v, c) => ({ value: [c, r, v], label: { color: v / max > 0.55 ? (theme.theme === 'dark' ? '#0c111c' : '#ffffff') : theme.ink } })),
        ),
        label: { show: true, fontSize: 11, formatter: (p: { value: [number, number, number] }) => format(p.value[2]) },
        itemStyle: { borderColor: theme.surface, borderWidth: 2, borderRadius: 2 },
        emphasis: { itemStyle: { borderColor: theme.brand } },
      },
    ],
  }
  return (
    <ChartCard title={title} subtitle={subtitle} className={className} table={{ columns: [rowLabel, ...columns], rows: rows.map((r, i) => [r, ...values[i].map(format)]) }}>
      <EChart option={option} label={title} height={height} />
    </ChartCard>
  )
}
