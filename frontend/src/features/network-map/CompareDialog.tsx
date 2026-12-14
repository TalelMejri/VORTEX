/** Two zones side by side. */
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Modal } from '@/components/ui/sheet'
import { Select } from '@/components/ui/menu'
import { useScope } from '@/hooks/queries'
import { useFormat } from '@/hooks/useFormat'
import { useGeoName } from '@/hooks/useGeoName'
import { cn } from '@/lib/cn'
import { DELEGATIONS, GOVERNORATES, delegationById } from '@/contract/reference'
import type { NetworkFilters, Scope, ScopeStats } from '@/services'
import { LoadError } from '@/components/shared/states'

const toScope = (id: string): Scope => ({ level: delegationById.has(id) ? 'delegation' : 'governorate', id })

export function CompareDialog({
  open,
  onOpenChange,
  current,
  filters,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  current?: string
  filters: NetworkFilters
}) {
  const { t } = useTranslation()
  const f = useFormat()
  const name = useGeoName()
  const [left, setLeft] = useState<string>()
  const [right, setRight] = useState<string>()
  const a = left ?? current ?? 'kasserine'
  const b = right ?? (a === 'tunis' ? 'sfax' : 'tunis')
  const { data: first, isError: firstFailed, refetch: retryFirst } = useScope(open ? toScope(a) : null, filters)
  const { data: second, isError: secondFailed, refetch: retrySecond } = useScope(open ? toScope(b) : null, filters)

  const zones = [
    ...GOVERNORATES.map((g) => ({ value: g.id, label: name(g.id) })),
    ...[a, b, current ?? '']
      .map((id) => delegationById.get(id)?.governorateId ?? id)
      .flatMap((gov) => DELEGATIONS.filter((d) => d.governorateId === gov))
      .filter((d, i, list) => list.findIndex((x) => x.id === d.id) === i)
      .map((d) => ({ value: d.id, label: `${name(d.governorateId)} › ${name(d.id)}` })),
  ]

  const rows: { label: string; get: (s: ScopeStats) => number | null; format: (v: number) => string; better: 'high' | 'low' | 'none' }[] = [
    { label: t('inspector.customers'), get: (s) => s.customers, format: f.int, better: 'none' },
    { label: t('inspector.avgQoe'), get: (s) => s.avgQoe, format: f.score, better: 'high' },
    { label: t('map.shareUnder65'), get: (s) => s.shareUnder65, format: f.percent, better: 'low' },
    { label: t('map.highRiskShare'), get: (s) => s.highRiskShare, format: f.percent, better: 'low' },
    { label: t('inspector.health'), get: (s) => s.health, format: f.score, better: 'high' },
    { label: t('metric.sitesAtRisk.label'), get: (s) => s.sitesAtRisk, format: f.int, better: 'low' },
    { label: t('inspector.openIncidents'), get: (s) => s.openIncidents, format: f.int, better: 'low' },
  ]

  return (
    <Modal open={open} onOpenChange={onOpenChange} title={t('compare.title')}>
      {(firstFailed || secondFailed) && (
        <LoadError
          className="mb-3"
          onRetry={() => {
            void retryFirst()
            void retrySecond()
          }}
        />
      )}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[26rem] table-fixed text-body">
          <caption className="sr-only">{t('compare.title')}</caption>
          <thead>
            <tr>
              <th scope="col" className="w-[36%] pb-3 text-start text-xs font-medium text-ink-3">
                {t('compare.metric')}
              </th>
              <th scope="col" className="pb-3">
                <Select label={t('compare.first')} value={a} onChange={setLeft} options={zones} className="w-full" />
              </th>
              <th scope="col" className="pb-3 ps-2">
                <Select label={t('compare.second')} value={b} onChange={setRight} options={zones} className="w-full" />
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const x = first ? row.get(first) : null
              const y = second ? row.get(second) : null
              const winner = row.better === 'none' || x == null || y == null || x === y ? -1 : (row.better === 'high') === x > y ? 0 : 1
              return (
                <tr key={row.label} className="border-t border-line">
                  <th scope="row" className="py-2.5 text-start text-xs font-medium text-ink-2">
                    {row.label}
                  </th>
                  {[x, y].map((v, i) => (
                    <td key={i} className={cn('tnum py-2.5 text-center', winner >= 0 && (winner === i ? 'font-semibold text-success-ink' : 'font-semibold text-critical-ink'))}>
                      {v == null ? '—' : row.format(v)}
                    </td>
                  ))}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-2xs text-ink-3">{t('compare.note')}</p>
    </Modal>
  )
}
