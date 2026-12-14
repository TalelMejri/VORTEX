import { motion } from 'framer-motion'
import { Fragment, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { AreaChartCard, Histogram, LineChartCard, StackedBarChart } from '@/components/charts/CartesianChart'
import { DonutChart } from '@/components/charts/DonutChart'
import { useChartTheme } from '@/components/charts/theme'
import { MetricCard } from '@/components/shared/MetricCard'
import { LoadError, PageSkeleton } from '@/components/shared/states'
import { SEVERITY_COLOR } from '@/components/shared/StatusBadge'
import { Segmented } from '@/components/ui/controls'
import { useOverview } from '@/hooks/queries'
import { useFormat } from '@/hooks/useFormat'
import { usePrefs, type Workspace } from '@/stores/prefs'
import { BANDS, bandOf } from '@/contract/score'
import type { OverviewData } from '@/services'
import { DAY } from '@/contract/reference'
import { Briefing } from './Briefing'
import { LoyaltyChain } from './LoyaltyChain'
import { NextActions } from './NextActions'
import { TerrainExplorer } from './TerrainExplorer'
import { TileMap } from './TileMap'

type Block = 'loyalty' | 'ledger' | 'next' | 'terrain' | 'outlook'

/** The key figures first for everyone, then each team sees what it acts on. */
const ORDER: Record<Workspace, Block[]> = {
  national: ['ledger', 'next', 'terrain', 'loyalty', 'outlook'],
  care: ['ledger', 'next', 'loyalty', 'terrain', 'outlook'],
  network: ['ledger', 'outlook', 'terrain', 'next', 'loyalty'],
  marketing: ['ledger', 'loyalty', 'next', 'terrain', 'outlook'],
}

export function OverviewPage() {
  const { data, isError, refetch } = useOverview()
  if (isError) return <LoadError onRetry={() => void refetch()} />
  if (!data) return <PageSkeleton />
  return <Overview data={data} />
}

function Overview({ data }: { data: OverviewData }) {
  const { t } = useTranslation()
  const f = useFormat()
  const theme = useChartTheme()
  const [severityDays, setSeverityDays] = useState('30')
  const workspace = usePrefs((s) => s.workspace)

  const metrics = [
    { key: 'customers', trend: data.customers, value: f.int(data.customers.value), goodWhen: 'neutral' },
    { key: 'highRisk', trend: data.highRisk, value: f.int(data.highRisk.value), goodWhen: 'down' },
    { key: 'avgQoe', trend: data.avgQoe, value: f.score(data.avgQoe.value), unit: '/100', goodWhen: 'up' },
    { key: 'health', trend: data.health, value: f.score(data.health.value), unit: '/100', goodWhen: 'up' },
    { key: 'incidents', trend: data.incidents, value: f.int(data.incidents.value), goodWhen: 'down' },
    { key: 'sitesAtRisk', trend: data.sitesAtRisk, value: f.int(data.sitesAtRisk.value), goodWhen: 'down' },
  ] as const

  const asOf = Date.parse(data.asOf)
  const inWindow = data.incidentLog.filter((i) => asOf - Date.parse(i.start) <= Number(severityDays) * DAY)
  const severities = (['critical', 'major', 'minor'] as const).map((s) => ({
    key: s,
    name: t(`severity.${s}`),
    value: inWindow.filter((i) => i.severity === s).length,
    color: SEVERITY_COLOR[s] === 'var(--critical)' ? theme.critical : SEVERITY_COLOR[s] === 'var(--warning)' ? theme.warning : theme.series[1],
  }))

  const months = data.churnMonthly.map((m) => f.month(m.month))
  const churnSeries = (['mobile', 'maxbox'] as const).map((product, i) => ({ key: product, name: t(`product.${product}`), color: theme.series[i], data: data.churnMonthly.map((m) => m[product]) }))

  const blocks: Record<Block, ReactNode> = {
    loyalty: <LoyaltyChain loyalty={data.loyalty} />,
    next: <NextActions />,
    // Keyed by team, so each opens on its own measure.
    terrain: <TerrainExplorer key={workspace} governorates={data.governorates} />,
    // Six figures set as a ledger: rules instead of boxes.
    ledger: (
      <motion.section
        initial="hidden"
        animate="shown"
        variants={{ shown: { transition: { staggerChildren: 0.05 } } }}
        aria-label={t('overview.kpis')}
        className="grid grid-cols-1 gap-x-5 gap-y-4 min-[30rem]:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6"
      >
        <h2 className="sr-only">{t('overview.kpis')}</h2>
        {metrics.map((m) => (
          <motion.div key={m.key} variants={{ hidden: { opacity: 0, y: 8 }, shown: { opacity: 1, y: 0 } }} className="grid min-w-0">
            <MetricCard
              label={t(`metric.${m.key}.label`)}
              context={t(`metric.${m.key}.context`)}
              help={t(`metric.${m.key}.help`)}
              value={m.value}
              unit={'unit' in m ? m.unit : undefined}
              change={m.trend.change}
              goodWhen={m.goodWhen}
              series={m.trend.series}
            />
          </motion.div>
        ))}
      </motion.section>
    ),
    outlook: (
      <TileMap governorates={data.governorates} />
    ),
  }

  return (
    <div className="grid grid-cols-1 gap-5">
      <Briefing data={data} />

      {ORDER[workspace].map((block) => (
        <Fragment key={block}>{blocks[block]}</Fragment>
      ))}

      <h2 className="mt-2 flex items-center gap-3 text-xl font-extrabold">
        {t('overview.record')}
        <span className="h-px flex-1 bg-line-strong" aria-hidden />
      </h2>

      <div className="grid gap-4 xl:grid-cols-12">
        <AreaChartCard
          className="xl:col-span-8"
          title={t('overview.health.title')}
          subtitle={t('overview.health.subtitle')}
          categoryLabel={t('chart.date')}
          categories={data.history.map((h) => f.date(h.date))}
          series={[
            { key: 'health', name: t('metric.health.label'), color: theme.series[0], data: data.history.map((h) => h.health) },
          ]}
          format={f.score}
          axisFormat={f.int}
          min="dataMin"
          ranges={[
            { value: '7d', label: t('chart.range.d7'), take: 7 },
            { value: '30d', label: t('chart.range.d30'), take: 30 },
            { value: '90d', label: t('chart.range.d90'), take: 90 },
          ]}
          height={252}
        />
        <DonutChart
          className="xl:col-span-4"
          title={t('overview.severity.title')}
          subtitle={t('overview.severity.subtitle')}
          data={severities}
          format={f.int}
          centerValue={f.int(inWindow.length)}
          centerLabel={t('overview.severity.center')}
          categoryLabel={t('chart.severity')}
          valueLabel={t('chart.count')}
          actions={
            <Segmented
              size="sm"
              label={t('chart.timeRange')}
              value={severityDays}
              onChange={setSeverityDays}
              options={[
                { value: '7', label: t('chart.range.d7') },
                { value: '30', label: t('chart.range.d30') },
                { value: '90', label: t('chart.range.d90') },
              ]}
            />
          }
        />
        <LineChartCard
          className="xl:col-span-6"
          title={t('overview.churn.title')}
          subtitle={t('overview.churn.subtitle')}
          categoryLabel={t('chart.month')}
          categories={months}
          series={churnSeries}
          format={f.percent}
          min={0}
          ranges={[
            { value: '3m', label: t('chart.range.m3'), take: 3 },
            { value: '6m', label: t('chart.range.m6'), take: 6 },
            { value: 'all', label: t('chart.range.all'), take: months.length },
          ]}
        />
        <Histogram
          className="xl:col-span-6"
          title={t('overview.distribution.title')}
          subtitle={t('overview.distribution.subtitle')}
          categoryLabel={t('chart.scoreRange')}
          categories={data.histogram.map((b) => `${f.int(b.from)}–${f.int(b.to)}`)}
          series={[
            {
              key: 'count',
              name: t('chart.customers'),
              color: theme.series[1],
              data: data.histogram.map((b) => b.count),
              pointColors: data.histogram.map((b) => theme.band[bandOf(b.from)]),
            },
          ]}
          format={f.int}
          axisFormat={f.compact}
        />
        <StackedBarChart
          className="xl:col-span-12"
          title={t('overview.segments.title')}
          subtitle={t('overview.segments.subtitle')}
          categoryLabel={t('filter.segment')}
          categories={data.segments.map((s) => t(`segment.${s.segment}`))}
          series={[...BANDS, 'na' as const].map((band) => ({
            key: band,
            name: t(`band.${band}`),
            color: theme.band[band],
            data: data.segments.map((s) => {
              const total = Object.values(s.bands).reduce((a, b) => a + b, 0)
              return total ? s.bands[band] / total : 0
            }),
          }))}
          horizontal
          max={1}
          height={180}
          format={f.percent}
          axisFormat={f.percent0}
        />
      </div>
      <p className="text-center text-2xs text-ink-3">{t('source.footnote')}</p>
    </div>
  )
}
