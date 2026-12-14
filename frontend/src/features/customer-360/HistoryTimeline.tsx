/** Month-by-month story of one customer: activity, churn events, contacts and home-site incidents. */
import { MessageSquare, RadioTower, UserX } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { SeverityBadge } from '@/components/shared/StatusBadge'
import { useFormat } from '@/hooks/useFormat'
import { cn } from '@/lib/cn'
import { OBSERVED_MONTHS } from '@/contract/reference'
import type { CustomerProfile } from '@/services'

export function HistoryTimeline({ profile }: { profile: CustomerProfile }) {
  const { t } = useTranslation()
  const f = useFormat()
  const { customer, contacts, incidents, activity } = profile
  const stateKey = customer.product === 'mobile' ? 'inactive' : 'suspended'

  // Months 0..11: observed BSS history runs to September; contacts and incidents continue to December.
  const months = Array.from({ length: 12 }, (_, m) => {
    const key = `2026-${String(m + 1).padStart(2, '0')}`
    return {
      m,
      usage: m < OBSERVED_MONTHS ? activity[m] : null,
      churned: customer.churnedMonths.includes(m),
      contacts: contacts.filter((c) => c.date.startsWith(key)),
      incidents: incidents.filter((i) => i.start.startsWith(key)),
    }
  })
  const lastEvent = [...months].reverse().find((x) => x.churned || x.contacts.length) ?? months[OBSERVED_MONTHS - 1]
  const [selected, setSelected] = useState(lastEvent.m)
  const current = months[selected]
  const max = Math.max(...activity, 1)

  return (
    <div className="grid gap-3">
      <div className="overflow-x-auto pb-1">
        <ol className="grid min-w-[36rem] grid-cols-12 gap-1">
          {months.map((x) => (
            <li key={x.m}>
              <button
                type="button"
                aria-pressed={selected === x.m}
                onClick={() => setSelected(x.m)}
                className={cn('flex w-full flex-col items-center gap-1.5 rounded-md border px-0.5 py-2', selected === x.m ? 'border-brand bg-brand-soft' : 'border-transparent hover:bg-surface-2')}
              >
                <span className="flex h-14 items-end" aria-hidden>
                  {x.usage == null ? (
                    <span className="h-14 w-3 rounded-sm border border-dashed border-line-strong" />
                  ) : (
                    <span className="w-3 rounded-t-sm" style={{ height: `${Math.max(4, (x.usage / max) * 100)}%`, background: x.churned ? 'var(--critical)' : 'var(--chart-2)' }} />
                  )}
                </span>
                <span className="flex h-4 items-center gap-0.5" aria-hidden>
                  {x.churned && <UserX className="size-3.5 text-critical" />}
                  {x.contacts.length > 0 && <MessageSquare className="size-3.5 text-brand" />}
                  {x.incidents.length > 0 && <RadioTower className="size-3.5 text-warning" />}
                </span>
                <span className="text-2xs text-ink-3">{f.month(x.m)}</span>
                <span className="sr-only">
                  {x.churned ? t(`history.${stateKey}`) : ''} {t('history.contacts', { count: x.contacts.length })}, {t('history.incidents', { count: x.incidents.length })}
                </span>
              </button>
            </li>
          ))}
        </ol>
      </div>
      <p className="flex flex-wrap gap-x-4 gap-y-1 text-2xs text-ink-3">
        <span className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-[2px] bg-[var(--chart-2)]" aria-hidden />
          {t('history.usageLegend')}
        </span>
        <span className="flex items-center gap-1.5">
          <UserX className="size-3.5 text-critical" aria-hidden />
          {t(`history.${stateKey}`)}
        </span>
        <span className="flex items-center gap-1.5">
          <MessageSquare className="size-3.5 text-brand" aria-hidden />
          {t('history.contact')}
        </span>
        <span className="flex items-center gap-1.5">
          <RadioTower className="size-3.5 text-warning" aria-hidden />
          {t('history.siteIncident')}
        </span>
      </p>

      <div className="rounded-md border border-line bg-surface-2 p-3" aria-live="polite">
        <p className="text-xs font-semibold">
          {f.month(current.m)} · {current.usage == null ? t('history.noBss') : t('history.usage', { value: f.decimal(current.usage) })}
          {current.churned && <span className="text-critical-ink"> · {t(`history.${stateKey}`)}</span>}
        </p>
        {current.contacts.length === 0 && current.incidents.length === 0 ? (
          <p className="mt-1 text-xs text-ink-3">{t('history.quiet')}</p>
        ) : (
          <ul className="mt-2 grid gap-1.5">
            {current.contacts.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center gap-2 text-xs">
                <MessageSquare className="size-3.5 text-brand" aria-hidden />
                <span className="text-ink-3">{f.date(c.date)}</span>
                <span className="font-mono">{c.code}</span>
                <span>{t(`typology.code.${c.code}`)}</span>
              </li>
            ))}
            {current.incidents.map((i) => (
              <li key={i.id} className="flex flex-wrap items-center gap-2 text-xs">
                <RadioTower className="size-3.5 text-warning" aria-hidden />
                <span className="text-ink-3">{f.date(i.start)}</span>
                <span className="font-mono">{i.id}</span>
                <span>
                  {t(`incidentCause.${i.cause}`)} · {f.duration(i.durationMinutes)}
                </span>
                <SeverityBadge severity={i.severity} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
