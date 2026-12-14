import { Info } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { BarChartCard, Histogram, LineChartCard, StackedBarChart } from '@/components/charts/CartesianChart'
import { useChartTheme } from '@/components/charts/theme'
import { CustomerDrawer } from '@/components/shared/CustomerDrawer'
import { DataTable, type Column } from '@/components/shared/DataTable'
import { FilterBar } from '@/components/shared/FilterBar'
import { PageHeader, StatStrip } from '@/components/shared/PageHeader'
import { LoadError, PageSkeleton } from '@/components/shared/states'
import { RiskBadge, ScoreBadge } from '@/components/shared/StatusBadge'
import { useChurn, useCustomers } from '@/hooks/queries'
import { useFormat } from '@/hooks/useFormat'
import { useGeoName } from '@/hooks/useGeoName'
import { filterRows, useTable } from '@/hooks/useTable'
import { BANDS, bandOf } from '@/contract/score'
import { CUSTOMER_PLAYBOOK } from '@/contract/reference'
import type { Customer } from '@/contract/schemas'
import type { ChurnOverview } from '@/services'

export function ChurnPage() {
  const { data, isError, refetch } = useChurn()
  if (isError) return <LoadError onRetry={() => void refetch()} />
  if (!data) return <PageSkeleton />
  return <Churn data={data} />
}

function Churn({ data }: { data: ChurnOverview }) {
  const { t } = useTranslation()
  const f = useFormat()
  const name = useGeoName()
  const theme = useChartTheme()

  const riskSeries = (rows: ChurnOverview['byProduct']) =>
    (['high', 'medium'] as const).map((risk) => ({
      key: risk,
      name: t(`risk.${risk}`),
      color: risk === 'high' ? theme.critical : theme.warning,
      data: rows.map((r) => (r.count ? r[risk] / r.count : 0)),
    }))

  const mean = (rows: ChurnOverview['byProduct']) => [{ key: 'mean', name: t('churn.meanProbability'), color: theme.series[0], data: rows.map((r) => r.meanProbability) }]

  const trendSeries = (['mobile', 'maxbox'] as const).map((product, i) => ({ key: product, name: t(`product.${product}`), color: theme.series[i], data: data.monthly.map((m) => m[product]) }))

  return (
    <div className="grid gap-4">
      <PageHeader eyebrow={t('churn.eyebrow')} title={t('churn.title')} subtitle={t('churn.subtitle')} />

      <div className="flex flex-wrap gap-x-6 gap-y-1 rounded-md border border-line bg-surface px-4 py-2.5 text-xs text-ink-2">
        <Info className="size-4 text-brand" aria-hidden />
        <span>{t('churn.definition.mobile')}</span>
        <span>{t('churn.definition.maxbox')}</span>
      </div>

      <StatStrip
        items={[
          { label: t('churn.total'), value: f.int(data.total) },
          { label: t('inspectorRisk.high'), value: f.int(data.high), hint: f.percent(data.high / data.total), accent: 'var(--critical)' },
          { label: t('inspectorRisk.medium'), value: f.int(data.medium), hint: f.percent(data.medium / data.total), accent: 'var(--warning)' },
          { label: t('inspectorRisk.low'), value: f.int(data.low), hint: f.percent(data.low / data.total), accent: 'var(--success)' },
          { label: t('churn.meanProbability'), value: f.risk(data.meanProbability), hint: t('churn.octoberTarget') },
        ]}
      />

      <div className="grid gap-4 xl:grid-cols-12">
        <Histogram
          className="xl:col-span-8"
          title={t('churn.distribution.title')}
          subtitle={t('churn.distribution.subtitle')}
          categoryLabel={t('churn.scoreBand')}
          categories={data.distribution.map((b) => `${f.int(b.from)}–${f.int(b.to)}`)}
          series={(['mobile', 'maxbox'] as const).map((p, i) => ({ key: p, name: t(`product.${p}`), color: theme.series[i], data: data.distribution.map((b) => b[p]) }))}
          log
          format={f.int}
          axisFormat={f.compact}
        />
        <StackedBarChart
          className="xl:col-span-4"
          title={t('churn.product.title')}
          subtitle={t('churn.product.subtitle')}
          categoryLabel={t('table.product')}
          categories={data.byProduct.map((r) => t(`product.${r.key}`))}
          series={riskSeries(data.byProduct)}
          format={f.percent}
          axisFormat={f.percent0}
        />
        <LineChartCard
          className="xl:col-span-8"
          title={t('churn.trend.title')}
          subtitle={t('churn.trend.subtitle')}
          categoryLabel={t('chart.month')}
          categories={data.monthly.map((m) => f.month(m.month))}
          series={trendSeries}
          format={f.percent}
          min={0}
          ranges={[
            { value: '3m', label: t('chart.range.m3'), take: 3 },
            { value: '6m', label: t('chart.range.m6'), take: 6 },
            { value: 'all', label: t('chart.range.all'), take: data.monthly.length },
          ]}
        />
        <BarChartCard
          className="xl:col-span-4"
          title={t('churn.tenure.title')}
          subtitle={t('churn.tenure.subtitle')}
          categoryLabel={t('table.tenure')}
          categories={data.byTenure.map((r) => t('churn.tenureBucket', { range: r.key }))}
          series={mean(data.byTenure)}
          format={f.risk}
          axisFormat={f.risk}
        />
        <BarChartCard
          className="xl:col-span-6"
          title={t('churn.offer.title')}
          subtitle={t('churn.offer.subtitle')}
          categoryLabel={t('table.offer')}
          categories={data.byOffer.map((r) => r.key)}
          series={mean(data.byOffer)}
          horizontal
          height={300}
          format={f.risk}
          axisFormat={f.risk}
        />
        <BarChartCard
          className="xl:col-span-6"
          title={t('churn.governorate.title')}
          subtitle={t('churn.governorate.subtitle')}
          categoryLabel={t('geo.governorate')}
          categories={data.byGovernorate.slice(0, 10).map((r) => name(r.key))}
          series={mean(data.byGovernorate.slice(0, 10))}
          horizontal
          height={300}
          format={f.risk}
          axisFormat={f.risk}
        />
      </div>

      <RiskTable />
    </div>
  )
}

function RiskTable() {
  const { t } = useTranslation()
  const f = useFormat()
  const { data = [], isError, refetch } = useCustomers()
  const [query, setQuery] = useState('')
  const [risk, setRisk] = useState('all')
  const [product, setProduct] = useState('all')
  const [offer, setOffer] = useState('all')
  const [band, setBand] = useState('all')
  const [selected, setSelected] = useState<string | null>(null)

  const offers = useMemo(() => [...new Set(data.map((c) => c.offer))].sort(), [data])

  const rows = useMemo(
    () =>
      filterRows(
        data.filter(
          (c) => (risk === 'all' || c.risk === risk) && (product === 'all' || c.product === product) && (offer === 'all' || c.offer === offer) && (band === 'all' || bandOf(c.qoe) === band),
        ),
        query,
        (c) => c.id,
      ),
    [data, query, risk, product, offer, band],
  )

  const table = useTable<Customer>(rows, { id: (c) => c.id, tenure: (c) => c.tenureMonths, churn: (c) => c.churnProbability, qoe: (c) => c.qoe, offer: (c) => c.offer }, { key: 'churn', direction: 'desc' })

  const columns: Column<Customer>[] = [
    { key: 'id', header: t('table.customer'), sortable: true, cell: (c) => <span className="font-mono text-xs">{c.id}</span> },
    { key: 'product', header: t('table.product'), cell: (c) => t(`product.${c.product}`) },
    { key: 'offer', header: t('table.offer'), sortable: true, cell: (c) => c.offer },
    { key: 'tenure', header: t('table.tenure'), sortable: true, align: 'end', cell: (c) => t('customer.months', { count: c.tenureMonths }) },
    { key: 'churn', header: t('table.churnProbability'), sortable: true, align: 'end', cell: (c) => f.risk(c.churnProbability) },
    { key: 'risk', header: t('table.risk'), cell: (c) => <RiskBadge risk={c.risk} /> },
    { key: 'qoe', header: t('table.qoe'), sortable: true, align: 'end', cell: (c) => <ScoreBadge score={c.qoe} /> },
    { key: 'action', header: t('table.action'), cell: (c) => <span className="text-xs text-ink-2">{t(`playbook.${CUSTOMER_PLAYBOOK[c.reason]}`)}</span> },
  ]

  return (
    <section className="panel" aria-labelledby="risk-table">
      <header className="border-b border-line px-4 py-3">
        <h2 id="risk-table" className="text-sm font-semibold">
          {t('churn.table.title')}
        </h2>
        <p className="text-xs text-ink-3">{t('churn.table.subtitle')}</p>
      </header>
      <FilterBar
        query={query}
        onQuery={setQuery}
        placeholder={t('table.searchToken')}
        filters={[
          { key: 'risk', label: t('table.risk'), value: risk, onChange: setRisk, options: (['high', 'medium', 'low'] as const).map((v) => ({ value: v, label: t(`risk.${v}`) })) },
          { key: 'product', label: t('table.product'), value: product, onChange: setProduct, options: (['mobile', 'maxbox'] as const).map((v) => ({ value: v, label: t(`product.${v}`) })) },
          { key: 'offer', label: t('table.offer'), value: offer, onChange: setOffer, options: offers.map((v) => ({ value: v, label: v })) },
          { key: 'band', label: t('table.qoe'), value: band, onChange: setBand, options: [...BANDS, 'na' as const].map((v) => ({ value: v, label: t(`band.${v}`) })) },
        ]}
      />
      {isError && <LoadError onRetry={() => void refetch()} className="m-3" />}
      <DataTable columns={columns} table={table} caption={t('churn.table.title')} rowKey={(c) => c.id} rowLabel={(c) => t('table.openCustomer', { token: c.id })} onRowClick={(c) => setSelected(c.id)} />
      <CustomerDrawer id={selected} onClose={() => setSelected(null)} />
    </section>
  )
}
