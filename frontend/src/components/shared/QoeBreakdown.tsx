/**
 * The team's T3 formula for one customer: score = (1 - λ) × weighted average + λ × weakest component,
 * over the components the customer has. Every figure on screen can be recomputed by hand.
 */
import { useTranslation } from 'react-i18next'
import { useFormat } from '@/hooks/useFormat'
import { useReference } from '@/lib/live'
import type { Customer } from '@/contract/schemas'
import { EmptyState } from './states'
import { ScoreBadge } from './StatusBadge'

export function QoeBreakdown({ customer }: { customer: Customer }) {
  const { t } = useTranslation()
  const f = useFormat()
  const formula = useReference((s) => s.data?.formula)
  const parts = Object.entries(formula?.weights[customer.product] ?? {})
    .flatMap(([id, weight]) => {
      const note = customer.components?.[id]
      return weight > 0 && note != null ? [{ id, weight, note }] : []
    })
    .sort((a, b) => b.weight - a.weight)

  if (customer.qoe == null) return <EmptyState title={t('band.na')} hint={t('explain.notEvaluated')} />

  const total = parts.reduce((s, p) => s + p.weight, 0)
  const average = total ? parts.reduce((s, p) => s + p.note * p.weight, 0) / total : 0
  const weakest = parts.length ? Math.min(...parts.map((p) => p.note)) : 0

  return (
    <div className="grid gap-3">
      <p className="flex flex-wrap items-baseline gap-3">
        <span className="font-display text-3xl font-semibold">
          {f.score(customer.qoe)}
          <span className="text-sm font-medium text-ink-3"> / {f.int(100)}</span>
        </span>
        <ScoreBadge score={customer.qoe} showLabel />
      </p>
      {!formula || !parts.length ? (
        <p className="text-xs text-ink-3">{t('explain.noBreakdown')}</p>
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[22rem] text-xs">
              <caption className="sr-only">{t('explain.title')}</caption>
              <thead>
                <tr className="border-b border-line text-2xs text-ink-3">
                  <th scope="col" className="py-2 text-start font-semibold">{t('explain.parameter')}</th>
                  <th scope="col" className="py-2 text-end font-semibold">{t('explain.normalised')}</th>
                  <th scope="col" className="py-2 text-end font-semibold">{t('explain.weight')}</th>
                  <th scope="col" className="py-2 text-end font-semibold">{t('explain.contribution')}</th>
                </tr>
              </thead>
              <tbody>
                {parts.map((p) => (
                  <tr key={p.id} className="border-b border-line">
                    <th scope="row" className="py-1.5 text-start font-medium">{t(`t3.component.${p.id}`)}</th>
                    <td className="tnum py-1.5 text-end">{f.int(p.note)}</td>
                    <td className="tnum py-1.5 text-end">{f.percent(p.weight / total)}</td>
                    <td className="tnum py-1.5 text-end font-semibold">{f.score((p.note * p.weight) / total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-2xs text-ink-3">{t('t3.formula', { lambda: f.decimal(formula.lambda), average: f.score(average), weakest: f.score(weakest) })}</p>
        </>
      )}
    </div>
  )
}
