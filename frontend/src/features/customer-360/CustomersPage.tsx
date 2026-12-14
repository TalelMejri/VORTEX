import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { DataTable, type Column } from '@/components/shared/DataTable'
import { FilterBar } from '@/components/shared/FilterBar'
import { PageHeader } from '@/components/shared/PageHeader'
import { LoadError, LoadingState } from '@/components/shared/states'
import { RiskBadge, ScoreBadge } from '@/components/shared/StatusBadge'
import { useCustomers, useCustomerSearch } from '@/hooks/queries'
import { useFormat } from '@/hooks/useFormat'
import { useGeoName } from '@/hooks/useGeoName'
import { filterRows, useTable } from '@/hooks/useTable'
import { BANDS, bandOf } from '@/contract/score'
import { GOVERNORATES } from '@/contract/reference'
import type { Customer } from '@/contract/schemas'
import { CustomerGlyph } from './CustomerGlyph'

export function CustomersPage() {
  const { t } = useTranslation()
  const f = useFormat()
  const name = useGeoName()
  const navigate = useNavigate()
  const { data, isError, refetch } = useCustomers()
  const [query, setQuery] = useState('')
  const [risk, setRisk] = useState('all')
  const [product, setProduct] = useState('all')
  const [band, setBand] = useState('all')
  const [gov, setGov] = useState('all')
  const { data: found } = useCustomerSearch(query)

  const rows = useMemo(
    () =>
      filterRows(
        ((query.trim() ? found : data) ?? []).filter(
          (c) => (risk === 'all' || c.risk === risk) && (product === 'all' || c.product === product) && (band === 'all' || bandOf(c.qoe) === band) && (gov === 'all' || c.governorateId === gov),
        ),
        query,
        (c) => c.id,
      ),
    [data, found, query, risk, product, band, gov],
  )

  const table = useTable<Customer>(
    rows,
    { id: (c) => c.id, tenure: (c) => c.tenureMonths, churn: (c) => c.churnProbability, qoe: (c) => c.qoe },
    { key: 'churn', direction: 'desc' },
    12,
  )

  const columns: Column<Customer>[] = [
    {
      key: 'id',
      header: t('table.customer'),
      sortable: true,
      cell: (c) => (
        <span className="flex items-center gap-2.5">
          <CustomerGlyph token={c.id} className="size-7" />
          <span className="font-mono text-xs">{c.id}</span>
        </span>
      ),
    },
    { key: 'product', header: t('table.product'), cell: (c) => t(`product.${c.product}`) },
    { key: 'gov', header: t('geo.governorate'), cell: (c) => name(c.governorateId) },
    { key: 'tenure', header: t('table.tenure'), sortable: true, align: 'end', cell: (c) => t('customer.months', { count: c.tenureMonths }) },
    { key: 'churn', header: t('table.churnProbability'), sortable: true, align: 'end', cell: (c) => f.risk(c.churnProbability) },
    { key: 'risk', header: t('table.risk'), cell: (c) => <RiskBadge risk={c.risk} /> },
    { key: 'qoe', header: t('table.qoe'), sortable: true, align: 'end', cell: (c) => <ScoreBadge score={c.qoe} /> },
  ]

  return (
    <div className="grid gap-4">
      <PageHeader eyebrow={t('customers.eyebrow')} title={t('customers.title')} subtitle={t('customers.subtitle')} />
      <p className="text-xs text-ink-3">{t('customers.capped')}</p>
      <section className="panel">
        <FilterBar
          query={query}
          onQuery={setQuery}
          placeholder={t('table.searchToken')}
          filters={[
            { key: 'risk', label: t('table.risk'), value: risk, onChange: setRisk, options: (['high', 'medium', 'low'] as const).map((v) => ({ value: v, label: t(`risk.${v}`) })) },
            { key: 'product', label: t('table.product'), value: product, onChange: setProduct, options: (['mobile', 'maxbox'] as const).map((v) => ({ value: v, label: t(`product.${v}`) })) },
            { key: 'band', label: t('table.qoe'), value: band, onChange: setBand, options: [...BANDS, 'na' as const].map((v) => ({ value: v, label: t(`band.${v}`) })) },
            { key: 'gov', label: t('geo.governorate'), value: gov, onChange: setGov, options: GOVERNORATES.map((g) => ({ value: g.id, label: name(g.id) })) },
          ]}
        />
        {isError ? (
          <LoadError onRetry={() => void refetch()} className="m-3" />
        ) : data ? (
          <DataTable columns={columns} table={table} caption={t('customers.title')} rowKey={(c) => c.id} rowLabel={(c) => t('table.openCustomer', { token: c.id })} onRowClick={(c) => void navigate(`/customers/${c.id}`)} />
        ) : (
          <LoadingState className="p-4" rows={5} />
        )}
      </section>
    </div>
  )
}
