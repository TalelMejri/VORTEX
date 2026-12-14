import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router'
import { BarChartCard, Histogram } from '@/components/charts/CartesianChart'
import { GaugeChart, QOE_SEGMENTS } from '@/components/charts/GaugeChart'
import { RadarChart } from '@/components/charts/RadarChart'
import { useChartTheme } from '@/components/charts/theme'
import { PageHeader, Panel } from '@/components/shared/PageHeader'
import { QoeBreakdown } from '@/components/shared/QoeBreakdown'
import { LoadError, PageSkeleton } from '@/components/shared/states'
import { bandColor, ScoreBadge } from '@/components/shared/StatusBadge'
import { Button } from '@/components/ui/button'
import { SearchInput } from '@/components/ui/controls'
import { useCustomers, useCustomerSearch, useQoe } from '@/hooks/queries'
import { useFormat } from '@/hooks/useFormat'
import { useGeoName } from '@/hooks/useGeoName'
import { cn } from '@/lib/cn'
import { BANDS, bandOf, type Band } from '@/contract/score'
import { useReference } from '@/lib/live'
import type { QoeOverview } from '@/services'
import type { Customer } from '@/contract/schemas'

export function QoePage() {
  const { data, isError, refetch } = useQoe()
  if (isError) return <LoadError onRetry={() => void refetch()} />
  if (!data) return <PageSkeleton />
  return <Qoe data={data} />
}

const RANGE: Record<Band, string> = { excellent: '≥ 90', good: '80 – 89', degraded: '65 – 79', severe: '50 – 64', critical: '< 50', na: '—' }

function Qoe({ data }: { data: QoeOverview }) {
  const { t } = useTranslation()
  const f = useFormat()
  const name = useGeoName()
  const theme = useChartTheme()
  const navigate = useNavigate()
  const [band, setBand] = useState<Band>('severe')
  const total = data.evaluated + data.notEvaluated
  const worst = data.byGovernorate.slice(0, 10)
  const lost = [...data.components].sort((a, b) => b.pointsLost - a.pointsLost)

  return (
    <div className="grid gap-4">
      <PageHeader eyebrow={t('qoe.eyebrow')} title={t('qoe.title')} subtitle={t('qoe.subtitle')} />

      <div className="grid gap-px overflow-hidden rounded-lg border border-line bg-line lg:grid-cols-[minmax(230px,1fr)_3.4fr]">
        <div className="bg-surface p-4">
          <GaugeChart label={t('metric.avgQoe.label')} value={data.average} segments={QOE_SEGMENTS} display={f.score(data.average)} caption={t('metric.avgQoe.label')} />
          <p className="mt-1 text-center text-xs text-ink-3">{t('qoe.coverage', { evaluated: f.int(data.evaluated), missing: f.int(data.notEvaluated) })}</p>
        </div>
        <div className="grid grid-cols-2 gap-px bg-line sm:grid-cols-5" role="radiogroup" aria-label={t('qoe.segments')}>
          {BANDS.map((b) => (
            <button
              key={b}
              type="button"
              role="radio"
              aria-checked={band === b}
              onClick={() => setBand(b)}
              className={cn('relative flex flex-col justify-end gap-1 bg-surface p-4 text-start hover:bg-surface-2', band === b && 'bg-surface-2')}
            >
              <span className="absolute inset-x-0 top-0 h-1" style={{ background: bandColor(b), opacity: band === b ? 1 : 0.45 }} aria-hidden />
              <span className="text-xs font-semibold">{t(`band.${b}`)}</span>
              <span className="text-2xs text-ink-3" dir="ltr">
                {RANGE[b]}
              </span>
              <span className="mt-2 font-display text-2xl font-semibold">{f.int(data.bands[b])}</span>
              <span className="text-xs text-ink-3">{f.percent(data.bands[b] / total)}</span>
            </button>
          ))}
        </div>
      </div>

      <Explainability band={band} />

      <div className="grid gap-4 xl:grid-cols-12">
        <Histogram
          className="xl:col-span-8"
          title={t('overview.distribution.title')}
          subtitle={t('overview.distribution.subtitle')}
          categoryLabel={t('chart.scoreRange')}
          categories={data.histogram.map((b) => `${f.int(b.from)}–${f.int(b.to)}`)}
          series={[{ key: 'count', name: t('chart.customers'), color: theme.series[1], data: data.histogram.map((b) => b.count), pointColors: data.histogram.map((b) => theme.band[bandOf(b.from)]) }]}
          format={f.int}
          axisFormat={f.compact}
        />
        <BarChartCard
          className="xl:col-span-4"
          title={t('qoe.product.title')}
          subtitle={t('qoe.product.subtitle')}
          categoryLabel={t('table.product')}
          categories={data.byProduct.map((p) => t(`product.${p.product}`))}
          series={[{ key: 'avg', name: t('metric.avgQoe.label'), color: theme.series[0], data: data.byProduct.map((p) => p.average) }]}
          format={f.score}
          axisFormat={f.int}
        />
        <BarChartCard
          className="xl:col-span-6"
          title={t('qoe.vsChurn.title')}
          subtitle={t('qoe.vsChurn.subtitle')}
          categoryLabel={t('qoe.segment')}
          categories={data.churnByBand.map((b) => t(`band.${b.band}`))}
          series={[{ key: 'churn', name: t('churn.meanProbability'), color: theme.series[0], data: data.churnByBand.map((b) => b.churnRate), pointColors: data.churnByBand.map((b) => theme.band[b.band]) }]}
          format={f.percent}
          axisFormat={f.percent0}
        />
        <BarChartCard
          className="xl:col-span-6"
          title={t('qoe.governorate.title')}
          subtitle={t('qoe.governorate.subtitle')}
          categoryLabel={t('geo.governorate')}
          categories={worst.map((g) => name(g.governorateId))}
          series={[{ key: 'avg', name: t('metric.avgQoe.label'), color: theme.series[1], data: worst.map((g) => g.average) }]}
          horizontal
          height={300}
          format={f.score}
          axisFormat={f.int}
          onSelect={(i) => void navigate(`/map/${worst[i].governorateId}`)}
        />
        <RadarChart
          className="xl:col-span-6"
          title={t('qoe.factors.title')}
          subtitle={t('qoe.factors.subtitle')}
          categoryLabel={t('explain.parameter')}
          axes={data.components.map((x) => t(`t3.component.${x.id}`))}
          series={[
            { key: 'national', name: t('customer.nationalAverage'), color: theme.series[1], data: data.components.map((x) => x.national) },
            { key: 'impacted', name: t('qoe.impacted'), color: theme.series[0], data: data.components.map((x) => x.impacted) },
          ]}
          format={f.score}
          height={340}
        />
        <BarChartCard
          className="xl:col-span-6"
          title={t('qoe.lost.title')}
          subtitle={t('qoe.lost.subtitle')}
          categoryLabel={t('explain.parameter')}
          categories={lost.map((x) => t(`t3.component.${x.id}`))}
          series={[{ key: 'lost', name: t('qoe.pointsLost'), color: theme.series[0], data: lost.map((x) => x.pointsLost) }]}
          horizontal
          height={340}
          format={f.decimal}
        />
        <FormulaPanel className="xl:col-span-6" />
      </div>
    </div>
  )
}

/** Pick any customer and see how the score is built. */
function Explainability({ band }: { band: Band }) {
  const { t } = useTranslation()
  const f = useFormat()
  const name = useGeoName()
  const { data = [] } = useCustomers()
  const [query, setQuery] = useState('')
  const [chosen, setChosen] = useState<Customer | null>(null)
  const [seen, setSeen] = useState(band)
  if (seen !== band) {
    setSeen(band)
    setChosen(null)
  }
  const { data: found = [] } = useCustomerSearch(query)
  const examples = useMemo(() => data.filter((c) => bandOf(c.qoe) === band).sort((a, b) => b.churnProbability - a.churnProbability).slice(0, 6), [data, band])
  const list = query.trim() ? found : examples
  const current = chosen ?? examples[0]

  return (
    <Panel title={t('explain.title')} subtitle={t('explain.subtitle')} bodyClassName="">
      <div className="grid lg:grid-cols-[280px_1fr]">
        <div className="border-b border-line p-3 lg:border-e lg:border-b-0">
          <SearchInput value={query} onChange={setQuery} placeholder={t('table.searchToken')} />
          <p className="eyebrow mt-3 mb-1">{query.trim() ? t('search.group.customers') : t('explain.examples', { band: t(`band.${band}`) })}</p>
          <ul className="grid gap-0.5">
            {list.map((c) => (
              <li key={c.id}>
                <button
                  type="button"
                  aria-pressed={current?.id === c.id}
                  onClick={() => setChosen(c)}
                  className={cn('flex w-full items-center justify-between gap-2 rounded-sm border-s-2 border-transparent px-2 py-1.5 hover:bg-surface-2', current?.id === c.id && 'border-s-brand bg-surface-2')}
                >
                  <span className="font-mono text-2xs">{c.id}</span>
                  <ScoreBadge score={c.qoe} />
                </button>
              </li>
            ))}
            {list.length === 0 && <li className="py-4 text-center text-xs text-ink-3">{t('search.empty')}</li>}
          </ul>
        </div>
        <div className="min-w-0 p-4">
          {current && (
            <>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-ink-3">
                  <span className="font-mono text-ink">{current.id}</span> · {t(`product.${current.product}`)} · {name(current.governorateId)} · {t('table.churnProbability')} {f.risk(current.churnProbability)}
                </p>
                <Button asChild size="sm">
                  <Link to={`/customers/${current.id}`}>{t('customer.open360')}</Link>
                </Button>
              </div>
              <QoeBreakdown customer={current} />
            </>
          )}
        </div>
      </div>
    </Panel>
  )
}

/** The whole formula and its weights: nothing hidden. */
function FormulaPanel({ className }: { className?: string }) {
  const { t } = useTranslation()
  const f = useFormat()
  const formula = useReference((s) => s.data?.formula)
  if (!formula) return null
  const { mobile = {}, maxbox = {} } = formula.weights
  const ids = [...new Set([...Object.keys(mobile), ...Object.keys(maxbox)])].sort((a, b) => (mobile[b] ?? 0) - (mobile[a] ?? 0))
  const share = (weight: number | undefined) => (weight ? f.percent0(weight) : '—')
  return (
    <Panel title={t('qoe.formula.title')} subtitle={t('qoe.formula.subtitle')} className={className} bodyClassName="p-4">
      <p className="rounded-sm border border-line bg-surface-2 px-3 py-2 text-center font-mono text-xs" dir="ltr">
        QoE = (1 − λ) × Σ wᵢnᵢ / Σ wᵢ + λ × min nᵢ, λ = {f.decimal(formula.lambda)}
      </p>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full text-xs">
          <caption className="sr-only">{t('qoe.formula.title')}</caption>
          <thead>
            <tr className="border-b border-line text-2xs text-ink-3 uppercase">
              <th scope="col" className="py-1.5 text-start">{t('explain.parameter')}</th>
              <th scope="col" className="py-1.5 text-end">{t('product.mobile')}</th>
              <th scope="col" className="py-1.5 text-end">{t('product.maxbox')}</th>
            </tr>
          </thead>
          <tbody>
            {ids.map((id) => (
              <tr key={id} className="border-b border-line last:border-0">
                <th scope="row" className="py-1.5 text-start font-medium">{t(`t3.component.${id}`)}</th>
                <td className="tnum py-1.5 text-end">{share(mobile[id])}</td>
                <td className="tnum py-1.5 text-end">{share(maxbox[id])}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-2xs text-ink-3">{t('qoe.formula.note')}</p>
    </Panel>
  )
}
