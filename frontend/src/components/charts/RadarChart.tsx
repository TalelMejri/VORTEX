import { ChartCard, Legend } from './ChartCard'
import { EChart } from './EChart'
import { baseOption, useChartTheme } from './theme'

export function RadarChart({
  title,
  subtitle,
  axes,
  series,
  categoryLabel,
  format,
  className,
  height = 280,
}: {
  title: string
  subtitle?: string
  axes: string[]
  series: { key: string; name: string; color: string; data: number[] }[]
  categoryLabel: string
  format: (v: number) => string
  className?: string
  height?: number
}) {
  const theme = useChartTheme()
  const option = {
    ...baseOption(theme),
    tooltip: { ...baseOption(theme).tooltip, trigger: 'item' },
    radar: {
      radius: '66%',
      indicator: axes.map((name) => ({ name, max: 100 })),
      axisName: { color: theme.ink2, fontSize: 10, width: 86, overflow: 'break' },
      splitLine: { lineStyle: { color: theme.grid } },
      axisLine: { lineStyle: { color: theme.grid } },
      splitArea: { show: false },
    },
    series: [
      {
        type: 'radar',
        symbolSize: 5,
        data: series.map((s) => ({
          name: s.name,
          value: s.data,
          lineStyle: { color: s.color, width: 2 },
          itemStyle: { color: s.color },
          areaStyle: { color: s.color, opacity: 0.1 },
        })),
      },
    ],
  }
  return (
    <ChartCard
      title={title}
      subtitle={subtitle}
      className={className}
      legend={<Legend items={series.map((s) => ({ key: s.key, name: s.name, color: s.color }))} />}
      table={{ columns: [categoryLabel, ...series.map((s) => s.name)], rows: axes.map((a, i) => [a, ...series.map((s) => format(s.data[i]))]) }}
    >
      <EChart option={option} label={title} height={height} />
    </ChartCard>
  )
}
