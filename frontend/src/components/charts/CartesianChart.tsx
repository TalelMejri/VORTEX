/** Line, area, bar, stacked bar and histogram cards built on one configuration. */
import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Segmented } from '@/components/ui/controls'
import { ChartCard, Legend } from './ChartCard'
import { EChart } from './EChart'
import { baseOption, categoryAxis, escapeHtml, useChartTheme, valueAxis } from './theme'

export interface Series {
  key: string
  name: string
  color: string
  data: (number | null)[]
  /** Draw as a dashed continuation (a prediction). */
  dashed?: boolean
  /** Per-point colours, for histograms and ranked bars. */
  pointColors?: string[]
}

export interface Range {
  value: string
  label: string
  /** Number of trailing points to keep. */
  take: number
}

export interface CartesianProps {
  title: string
  subtitle?: string
  categories: string[]
  series: Series[]
  format: (v: number) => string
  axisFormat?: (v: number) => string
  ranges?: Range[]
  height?: number
  stacked?: boolean
  horizontal?: boolean
  /** Lower bound of the value axis. Bars always start at zero. */
  min?: number | 'dataMin'
  max?: number
  /** Logarithmic value axis, for heavy-tailed counts. State it in the subtitle. */
  log?: boolean
  reference?: { value: number; label: string }
  categoryLabel: string
  onSelect?: (index: number) => void
  loading?: boolean
  actions?: ReactNode
  className?: string
  barGap?: string
}

function Cartesian({ kind, ...p }: CartesianProps & { kind: 'line' | 'area' | 'bar' }) {
  const theme = useChartTheme()
  const { t } = useTranslation()
  const [range, setRange] = useState(p.ranges?.[p.ranges.length - 1]?.value ?? '')
  const [hidden, setHidden] = useState<Set<string>>(new Set())

  const take = p.ranges?.find((r) => r.value === range)?.take ?? p.categories.length
  const categories = p.categories.slice(-take)
  const all = p.series.map((s) => ({ ...s, data: s.data.slice(-take), pointColors: s.pointColors?.slice(-take) }))
  // Series sharing a name (observed and predicted parts) behave as one entry in legend and table.
  const names = [...new Set(all.map((s) => s.name))]
  const visible = all.filter((s) => !hidden.has(s.name))
  const merged = names.map((name) => {
    const parts = all.filter((s) => s.name === name)
    return { name, color: parts[0].color, data: categories.map((_, i) => parts.map((s) => s.data[i]).find((v) => v != null) ?? null) }
  })
  const axisFormat = p.axisFormat ?? p.format

  const base = categoryAxis(theme, categories)
  // Short category lists keep every label.
  if (categories.length <= 8) Object.assign(base.axisLabel, { interval: 0, hideOverlap: false })
  const category = { ...base, inverse: p.horizontal ? true : theme.rtl, ...(p.horizontal ? { position: theme.rtl ? 'right' : 'left' } : {}) }
  const value = {
    ...valueAxis(theme, axisFormat),
    ...(p.log ? { type: 'log' as const, logBase: 10 } : {}),
    max: p.max,
    min: p.log ? 1 : kind === 'bar' ? 0 : p.min === 'dataMin' ? (range_: { min: number }) => Math.floor(range_.min - 1) : p.min,
    ...(p.horizontal ? { inverse: theme.rtl } : { position: theme.rtl ? 'right' : 'left' }),
  }

  const option = {
    ...baseOption(theme),
    // Horizontal charts keep room for the outermost value label on both sides.
    grid: { left: p.horizontal ? 16 : 6, right: p.horizontal ? 18 : 10, top: p.reference ? 22 : 12, bottom: 4, containLabel: true },
    tooltip: {
      ...baseOption(theme).tooltip,
      trigger: 'axis',
      axisPointer: { type: kind === 'bar' ? 'shadow' : 'line', lineStyle: { color: theme.axis }, shadowStyle: { color: theme.grid, opacity: 0.45 } },
      formatter: (params: { dataIndex: number; seriesIndex: number; value: number | null; color: string; seriesName: string }[]) => {
        if (!params.length) return ''
        const seen = new Set<string>()
        const rows = params
          .filter((x) => x.value != null && !seen.has(x.seriesName) && seen.add(x.seriesName))
          .map(
            (x) =>
              `<div style="display:flex;gap:14px;align-items:center;justify-content:space-between"><span style="display:inline-flex;gap:6px;align-items:center"><i style="width:8px;height:8px;border-radius:2px;background:${x.color}"></i>${escapeHtml(x.seriesName)}</span><b style="font-variant-numeric:tabular-nums">${escapeHtml(p.format(x.value!))}</b></div>`,
          )
        return `<div style="font-weight:600;margin-bottom:4px">${escapeHtml(categories[params[0].dataIndex])}</div>${rows.join('')}`
      },
    },
    xAxis: p.horizontal ? value : category,
    yAxis: p.horizontal ? category : value,
    series: visible.map((s, i) => ({
      id: s.key,
      name: s.name,
      type: kind === 'area' ? 'line' : kind,
      stack: p.stacked ? 'total' : undefined,
      data: s.pointColors ? s.data.map((v, j) => ({ value: v, itemStyle: { color: s.pointColors![j] } })) : s.data,
      color: s.color,
      ...(kind === 'bar'
        ? {
            barMaxWidth: p.horizontal ? 16 : 34,
            barCategoryGap: p.barGap ?? '34%',
            itemStyle: {
              borderRadius: p.stacked ? 0 : p.horizontal ? (theme.rtl ? [3, 0, 0, 3] : [0, 3, 3, 0]) : [3, 3, 0, 0],
              // A surface-coloured gap separates stacked segments.
              ...(p.stacked ? { borderColor: theme.surface, borderWidth: 1 } : {}),
            },
          }
        : {
            smooth: 0.25,
            symbol: 'circle',
            symbolSize: 8,
            showSymbol: false,
            lineStyle: { width: 2, type: s.dashed ? [5, 4] : 'solid' },
            connectNulls: false,
            areaStyle:
              kind === 'area'
                ? {
                    opacity: 1,
                    color: { type: 'linear', x: 0, y: 0, x2: 0, y2: 1, colorStops: [{ offset: 0, color: `${s.color}40` }, { offset: 1, color: `${s.color}05` }] },
                  }
                : undefined,
          }),
      markLine:
        i === 0 && p.reference
          ? {
              silent: true,
              symbol: 'none',
              lineStyle: { color: theme.ink3, type: [4, 4], width: 1 },
              label: { formatter: p.reference.label, color: theme.ink3, fontSize: 10, position: theme.rtl ? 'insideEndTop' : 'insideStartTop' },
              data: [{ yAxis: p.reference.value }],
            }
          : undefined,
    })),
  }

  const legendItems = merged.map((s) => ({ key: s.name, name: s.name, color: s.color }))

  return (
    <ChartCard
      title={p.title}
      subtitle={p.subtitle}
      className={p.className}
      loading={p.loading}
      empty={!p.loading && categories.length === 0}
      actions={
        <>
          {p.actions}
          {p.ranges && <Segmented size="sm" label={t('chart.timeRange')} value={range} onChange={setRange} options={p.ranges} />}
        </>
      }
      legend={
        legendItems.length > 1 ? (
          <Legend
            items={legendItems}
            hidden={hidden}
            onToggle={(key) =>
              setHidden((h) => {
                const next = new Set(h)
                if (next.has(key)) next.delete(key)
                else if (next.size < names.length - 1) next.add(key)
                return next
              })
            }
          />
        ) : undefined
      }
      table={{
        columns: [p.categoryLabel, ...names],
        rows: categories.map((c, i) => [c, ...merged.map((s) => (s.data[i] == null ? '—' : p.format(s.data[i]!)))]),
      }}
    >
      <EChart option={option} label={`${p.title}. ${p.subtitle ?? ''}`} height={p.height ?? 236} onSelect={p.onSelect ? (i) => p.onSelect!(i) : undefined} />
    </ChartCard>
  )
}

export const LineChartCard = (p: CartesianProps) => <Cartesian kind="line" {...p} />
export const AreaChartCard = (p: CartesianProps) => <Cartesian kind="area" {...p} />
export const BarChartCard = (p: CartesianProps) => <Cartesian kind="bar" {...p} />
export const StackedBarChart = (p: CartesianProps) => <Cartesian kind="bar" stacked {...p} />
export const Histogram = (p: CartesianProps) => <Cartesian kind="bar" barGap="6%" {...p} />
