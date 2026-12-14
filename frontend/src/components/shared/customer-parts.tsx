/** Pieces of the customer picture reused by the drawer and Customer 360. */
import { AlertTriangle, CheckCircle2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Tooltip } from '@/components/ui/menu'
import { useFormat } from '@/hooks/useFormat'
import { ACTION_THRESHOLD } from '@/contract/score'
import { OBSERVED_MONTHS } from '@/contract/reference'
import type { Customer } from '@/contract/schemas'

/** One cell per observed month: was the line active or in a churn state. */
export function ChurnHistory({ customer }: { customer: Customer }) {
  const { t } = useTranslation()
  const f = useFormat()
  const state = customer.product === 'mobile' ? 'inactive' : 'suspended'
  return (
    <div>
      <ol className="grid grid-cols-10 gap-1">
        {Array.from({ length: OBSERVED_MONTHS }, (_, m) => {
          const churned = customer.churnedMonths.includes(m)
          const label = `${f.month(m)}: ${t(`history.${churned ? state : 'active'}`)}`
          return (
            <li key={m} className="text-center">
              <Tooltip content={label}>
                <span tabIndex={0} aria-label={label} className="block h-7 rounded-sm" style={{ background: churned ? 'var(--critical)' : 'color-mix(in srgb, var(--success) 45%, transparent)' }} />
              </Tooltip>
              <span className="mt-1 block text-2xs text-ink-3">{f.month(m)}</span>
            </li>
          )
        })}
        <li className="text-center">
          <span className="grid h-7 place-items-center rounded-sm border border-dashed border-brand text-2xs font-semibold text-brand-ink">{f.risk(customer.churnProbability)}</span>
          <span className="mt-1 block text-2xs font-semibold text-brand-ink">{f.month(OBSERVED_MONTHS)}</span>
        </li>
      </ol>
      <p className="mt-1.5 text-2xs text-ink-3">{t(`history.legend_${state}`)}</p>
    </div>
  )
}

/** Plain facts from the record; not an explanation of the churn model. */
export function RiskIndicators({ customer, contacts }: { customer: Customer; contacts: number }) {
  const { t } = useTranslation()
  const f = useFormat()
  const worst = Object.entries(customer.components ?? {}).sort((a, b) => a[1] - b[1])[0]

  const items = [
    {
      bad: customer.qoe != null && customer.qoe < ACTION_THRESHOLD,
      text: customer.qoe == null ? t('indicator.notEvaluated') : t('indicator.qoe', { score: f.score(customer.qoe) }),
    },
    { bad: customer.churnedMonths.length > 0, text: t('indicator.pastChurn', { count: customer.churnedMonths.length }) },
    { bad: contacts >= 2, text: t('indicator.contacts', { count: contacts }) },
    { bad: customer.tenureMonths <= 6, text: t('indicator.tenure', { count: customer.tenureMonths }) },
    // 80 is the lower bound of a good score in the official grid.
    ...(worst && worst[1] < 80 ? [{ bad: true, text: t('indicator.weakest', { factor: t(`t3.component.${worst[0]}`) }) }] : []),
  ].sort((a, b) => Number(b.bad) - Number(a.bad))

  return (
    <div>
      <ul className="grid gap-1.5">
        {items.map((item) => (
          <li key={item.text} className="flex items-start gap-2 text-body">
            {item.bad ? <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-warning" aria-hidden /> : <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-success" aria-hidden />}
            <span className={item.bad ? '' : 'text-ink-2'}>{item.text}</span>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-2xs text-ink-3">{t('indicator.disclaimer')}</p>
    </div>
  )
}
