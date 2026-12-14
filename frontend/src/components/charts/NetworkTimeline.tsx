/** Incident timeline: each row places one incident on a shared time window. */
import { useTranslation } from 'react-i18next'
import { IncidentStatusBadge, SEVERITY_COLOR, SeverityBadge } from '@/components/shared/StatusBadge'
import { EmptyState } from '@/components/shared/states'
import { useFormat } from '@/hooks/useFormat'
import { useGeoName } from '@/hooks/useGeoName'
import { NOW } from '@/contract/reference'
import type { Incident } from '@/contract/schemas'

export function NetworkTimeline({ incidents, windowDays, onSelect }: { incidents: Incident[]; windowDays: number; onSelect?: (incident: Incident) => void }) {
  const { t } = useTranslation()
  const f = useFormat()
  const name = useGeoName()
  const start = NOW - windowDays * 86_400_000
  const span = NOW - start

  if (!incidents.length) return <EmptyState />

  return (
    <div className="min-w-0">
      <div className="hidden grid-cols-[minmax(9rem,14rem)_1fr_minmax(11rem,auto)] gap-3 px-3 pb-1 text-2xs font-semibold text-ink-3 uppercase md:grid">
        <span>{t('timeline.incident')}</span>
        <span className="flex justify-between">
          <span>{f.date(new Date(start).toISOString())}</span>
          <span>{f.date(new Date(start + span / 2).toISOString())}</span>
          <span>{t('timeline.now')}</span>
        </span>
        <span className="text-end">{t('timeline.status')}</span>
      </div>
      <ul>
        {incidents.map((i) => {
          const from = Math.max(0, (Date.parse(i.start) - start) / span)
          const elapsed = Math.min(i.durationMinutes * 60_000, NOW - Date.parse(i.start))
          const width = Math.max(0.006, Math.min(1 - from, elapsed / span))
          const content = (
            <>
              <span className="min-w-0">
                <span className="block truncate font-mono text-2xs">{i.id}</span>
                <span className="block truncate text-xs text-ink-3">
                  {name(i.governorateId)} · {i.technologies.join(' ') || '—'} · {f.duration(elapsed / 60_000)}
                </span>
              </span>
              <span className="relative hidden h-6 rounded-sm bg-surface-2 md:block" aria-hidden>
                <span className="absolute top-1/2 h-2 -translate-y-1/2 rounded-full" style={{ insetInlineStart: `${from * 100}%`, width: `${width * 100}%`, background: SEVERITY_COLOR[i.severity] }} />
              </span>
              <span className="flex flex-wrap items-center justify-end gap-1.5">
                <span className="text-2xs whitespace-nowrap text-ink-3">{f.dateTime(i.start)}</span>
                <SeverityBadge severity={i.severity} />
                <IncidentStatusBadge status={i.status} />
              </span>
            </>
          )
          const layout = 'grid w-full grid-cols-1 items-center gap-x-3 gap-y-1 border-t border-line px-3 py-2 text-start md:grid-cols-[minmax(9rem,14rem)_1fr_minmax(11rem,auto)]'
          return (
            <li key={i.id}>
              {onSelect ? (
                <button type="button" className={`${layout} hover:bg-surface-2`} onClick={() => onSelect(i)}>
                  {content}
                </button>
              ) : (
                <div className={layout}>{content}</div>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
