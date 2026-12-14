import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { BarChartCard, StackedBarChart } from '@/components/charts/CartesianChart'
import { DonutChart } from '@/components/charts/DonutChart'
import { Heatmap } from '@/components/charts/Heatmap'
import { useChartTheme } from '@/components/charts/theme'
import { DataTable, type Column } from '@/components/shared/DataTable'
import { FilterBar } from '@/components/shared/FilterBar'
import { PageHeader, StatStrip } from '@/components/shared/PageHeader'
import { LoadError, PageSkeleton } from '@/components/shared/states'
import { Pill } from '@/components/shared/StatusBadge'
import { Button } from '@/components/ui/button'
import { Sheet } from '@/components/ui/sheet'
import { useContacts, useTypology } from '@/hooks/queries'
import { useFormat } from '@/hooks/useFormat'
import { useGeoName } from '@/hooks/useGeoName'
import { filterRows, useTable } from '@/hooks/useTable'
import type { TypologyOverview } from '@/services'
import type { Contact, Family } from '@/contract/schemas'

const FAMILIES: Family[] = ['technical', 'commercial', 'cancellation']
const FAMILY_COLOR: Record<Family, string> = { technical: 'var(--chart-1)', commercial: 'var(--chart-2)', cancellation: 'var(--chart-4)' }

export function TypologyPage() {
  const { data, isError, refetch } = useTypology()
  if (isError) return <LoadError onRetry={() => void refetch()} />
  if (!data) return <PageSkeleton />
  return <Typology data={data} />
}

/** The first letters of a CRM code give its family. */
const PREFIX: Record<Family, string> = { technical: 'RET', commercial: 'REC', cancellation: 'RES' }

function Typology({ data }: { data: TypologyOverview }) {
  const { t } = useTranslation()
  const f = useFormat()
  const name = useGeoName()
  const theme = useChartTheme()
  const color: Record<Family, string> = { technical: theme.series[0], commercial: theme.series[1], cancellation: theme.series[3] }
  const count = (family: Family) => data.byFamily.find((x) => x.family === family)!.count

  const familySeries = <T extends Record<Family, number>>(rows: T[]) => FAMILIES.map((family) => ({ key: family, name: t(`family.${family}`), color: color[family], data: rows.map((r) => r[family]) }))
  const top = data.topCodes.slice(0, 8)
  const governorates = [...data.byGovernorate].sort((a, b) => b.technical + b.commercial + b.cancellation - (a.technical + a.commercial + a.cancellation)).slice(0, 12)

  return (
    <div className="grid gap-4">
      <PageHeader eyebrow={t('typology.eyebrow')} title={t('typology.title')} subtitle={t('typology.subtitle')} />

      <StatStrip
        items={[
          { label: t('typology.contacts'), value: f.int(data.total), hint: t('typology.period') },
          ...FAMILIES.map((family) => ({
            label: `${t(`family.${family}`)} (${PREFIX[family]})`,
            value: f.percent(count(family) / data.total),
            hint: t('typology.contactCount', { count: count(family), formatted: f.int(count(family)) }),
            accent: FAMILY_COLOR[family],
          })),
        ]}
      />

      <div className="grid gap-4 xl:grid-cols-12">
        <BarChartCard
          className="xl:col-span-8"
          title={t('typology.distribution.title')}
          subtitle={t('typology.distribution.subtitle')}
          categoryLabel={t('typology.codeLabel')}
          categories={top.map((c) => `${c.code} · ${t(`typology.code.${c.code}`)}`)}
          series={[{ key: 'count', name: t('typology.contacts'), color: color.technical, data: top.map((c) => c.count), pointColors: top.map((c) => color[c.family]) }]}
          horizontal
          height={300}
          format={f.int}
          axisFormat={f.compact}
        />
        <DonutChart
          className="xl:col-span-4"
          title={t('typology.families.title')}
          subtitle={t('typology.families.subtitle')}
          data={FAMILIES.map((family) => ({ key: family, name: t(`family.${family}`), value: count(family), color: color[family] }))}
          format={f.int}
          centerValue={f.compact(data.total)}
          centerLabel={t('typology.contacts')}
          categoryLabel={t('table.family')}
          valueLabel={t('chart.count')}
        />
        <StackedBarChart
          className="xl:col-span-7"
          title={t('typology.trend.title')}
          subtitle={t('typology.trend.subtitle')}
          categoryLabel={t('chart.month')}
          categories={data.monthly.map((m) => f.month(m.month))}
          series={familySeries(data.monthly)}
          format={f.int}
          axisFormat={f.compact}
        />
        <StackedBarChart
          className="xl:col-span-5"
          title={t('typology.product.title')}
          subtitle={t('typology.product.subtitle')}
          categoryLabel={t('table.product')}
          categories={data.byProduct.map((p) => t(`product.${p.product}`))}
          series={familySeries(data.byProduct)}
          format={f.int}
          axisFormat={f.compact}
        />
        <Heatmap
          className="xl:col-span-12"
          title={t('typology.heatmap.title')}
          subtitle={t('typology.heatmap.subtitle')}
          rowLabel={t('geo.governorate')}
          columns={FAMILIES.map((family) => t(`family.${family}`))}
          rows={governorates.map((g) => name(g.governorateId))}
          values={governorates.map((g) => FAMILIES.map((family) => g[family]))}
          format={f.int}
          height={400}
        />
      </div>

      <Explorer />
    </div>
  )
}

function Explorer() {
  const { t } = useTranslation()
  const f = useFormat()
  const name = useGeoName()
  const { data = [], isError, refetch } = useContacts()
  const [query, setQuery] = useState('')
  const [family, setFamily] = useState('all')
  const [product, setProduct] = useState('all')
  const [code, setCode] = useState('all')
  const [selected, setSelected] = useState<Contact | null>(null)

  const rows = useMemo(
    () =>
      filterRows(
        data.filter((c) => (family === 'all' || c.family === family) && (product === 'all' || c.product === product) && (code === 'all' || c.code === code)),
        query,
        (c) => `${c.id} ${c.customerId} ${c.code}`,
      ),
    [data, query, family, product, code],
  )
  const table = useTable<Contact>(rows, { id: (c) => c.id, date: (c) => c.date, code: (c) => c.code, source: (c) => Number(c.predicted) }, { key: 'date', direction: 'desc' })

  const familyPill = (value: Family) => <Pill color={FAMILY_COLOR[value]}>{t(`family.${value}`)}</Pill>
  const columns: Column<Contact>[] = [
    { key: 'id', header: t('table.contact'), sortable: true, cell: (c) => <span className="font-mono text-xs">{c.id}</span> },
    { key: 'customer', header: t('table.customer'), cell: (c) => <span className="font-mono text-xs">{c.customerId}</span> },
    { key: 'product', header: t('table.product'), cell: (c) => t(`product.${c.product}`), hideOnMobile: true },
    { key: 'date', header: t('table.date'), sortable: true, cell: (c) => f.date(c.date) },
    { key: 'code', header: t('typology.codeLabel'), sortable: true, cell: (c) => <span className="font-mono text-xs font-medium">{c.code}</span> },
    { key: 'family', header: t('table.family'), cell: (c) => familyPill(c.family) },
    { key: 'source', header: t('table.source'), sortable: true, align: 'end', cell: (c) => t(c.predicted ? 'typology.predicted' : 'typology.recorded') },
    { key: 'context', header: t('table.context'), cell: (c) => <span className="text-xs text-ink-2">{t(`cause.${c.context}`)}</span> },
  ]

  return (
    <section className="panel" aria-labelledby="explorer">
      <header className="border-b border-line px-4 py-3">
        <h2 id="explorer" className="text-sm font-semibold">
          {t('typology.explorer.title')}
        </h2>
        <p className="text-xs text-ink-3">{t('typology.note')}</p>
      </header>
      <FilterBar
        query={query}
        onQuery={setQuery}
        placeholder={t('typology.explorer.search')}
        filters={[
          { key: 'family', label: t('table.family'), value: family, onChange: setFamily, options: FAMILIES.map((v) => ({ value: v, label: t(`family.${v}`) })) },
          { key: 'product', label: t('table.product'), value: product, onChange: setProduct, options: (['mobile', 'maxbox'] as const).map((v) => ({ value: v, label: t(`product.${v}`) })) },
          { key: 'code', label: t('typology.codeLabel'), value: code, onChange: setCode, options: [...new Set(data.map((c) => c.code))].sort().map((v) => ({ value: v, label: `${v} · ${t(`typology.code.${v}`)}` })) },
        ]}
      />
      {isError && <LoadError onRetry={() => void refetch()} className="m-3" />}
      <DataTable columns={columns} table={table} caption={t('typology.explorer.title')} rowKey={(c) => c.id} rowLabel={(c) => t('typology.openContact', { id: c.id })} onRowClick={setSelected} />

      <Sheet open={selected != null} onOpenChange={(open) => !open && setSelected(null)} title={selected?.id ?? ''} description={t('typology.contactDetail')}>
        {selected && (
          <div className="grid gap-4 p-5">
            <div className="panel p-4">
              <p className="eyebrow">{t('typology.codeLabel')}</p>
              <p className="mt-1 font-mono text-2xl font-medium">{selected.code}</p>
              <p className="font-medium">{t(`typology.code.${selected.code}`)}</p>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                {familyPill(selected.family)}
                <span className="text-xs text-ink-3">{t(selected.predicted ? 'typology.predicted' : 'typology.recorded')}</span>
              </div>
            </div>
            <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-md border border-line bg-line">
              {[
                [t('table.customer'), selected.customerId],
                [t('table.product'), t(`product.${selected.product}`)],
                [t('table.date'), f.dateTime(selected.date)],
                [t('geo.governorate'), name(selected.governorateId)],
                [t('customer.homeSite'), selected.siteId],
                [t('table.context'), t(`cause.${selected.context}`)],
              ].map(([label, value]) => (
                <div key={label} className="bg-surface px-3 py-2.5">
                  <dt className="text-2xs text-ink-3">{label}</dt>
                  <dd className="text-body font-medium break-all">{value}</dd>
                </div>
              ))}
            </dl>
            <p className="text-2xs text-ink-3">{t('typology.note')}</p>
            <Button asChild variant="primary">
              <Link to={`/customers/${selected.customerId}`}>{t('customer.open360')}</Link>
            </Button>
          </div>
        )}
      </Sheet>
    </section>
  )
}
