/** What to do now: the top open item of each Action Center list, startable from here. */
import { ArrowRight, Lightbulb } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { LoadError, LoadingState } from '@/components/shared/states'
import { Pill } from '@/components/shared/StatusBadge'
import { Button } from '@/components/ui/button'
import { useRecommendations } from '@/hooks/queries'
import { useFormat } from '@/hooks/useFormat'
import { useGeoName } from '@/hooks/useGeoName'
import { useWorkflow } from '@/stores/app'

const KINDS = ['customer', 'site', 'segment'] as const

export function NextActions() {
  const { t } = useTranslation()
  const f = useFormat()
  const name = useGeoName()
  const { data, isError, refetch } = useRecommendations()
  const statuses = useWorkflow((s) => s.statuses)
  const setStatus = useWorkflow((s) => s.setStatus)

  if (isError) return <LoadError onRetry={() => void refetch()} />
  if (!data) return <LoadingState rows={3} />

  const items = KINDS.flatMap((kind) => data.filter((r) => r.kind === kind && statuses[r.id] !== 'resolved').sort((a, b) => a.rank - b.rank).slice(0, 1))

  return (
    <section className="panel min-w-0" aria-labelledby="next-title">
      <header className="flex flex-wrap items-end justify-between gap-3 border-b-2 border-ink px-4 pt-3 pb-2.5">
        <div>
          <h2 id="next-title" className="text-xl font-extrabold">
            {t('overview.next.title')}
          </h2>
          <p className="text-xs text-ink-3">{t('overview.next.subtitle')}</p>
        </div>
        <Button asChild variant="link" size="sm" className="px-0">
          <Link to="/actions">
            {t('overview.next.all')}
            <ArrowRight className="rtl:rotate-180" />
          </Link>
        </Button>
      </header>
      {items.length === 0 ? (
        <p className="p-4 text-body text-ink-2">{t('overview.next.done')}</p>
      ) : (
        <ul className="grid gap-px bg-line md:grid-cols-3">
          {items.map((r) => {
            const status = statuses[r.id] ?? 'new'
            const params = Object.fromEntries(Object.entries(r.reason.params).map(([k, v]) => [k, k === 'qoe' ? f.score(Number(v)) : v]))
            return (
              <li key={r.id} className="flex min-w-0 flex-col gap-1.5 bg-surface p-4">
                <p className="eyebrow">{t(`actions.section.${r.kind}`)}</p>
                <p>
                  <Link to={r.href} className="font-mono text-sm font-medium break-words underline decoration-brand decoration-2 underline-offset-4 hover:text-brand-ink">
                    {r.token}
                  </Link>
                  <span className="ms-2 text-xs text-ink-3">{name(r.governorateId)}</span>
                </p>
                <p className="text-body text-ink-2">{t(`reason.${r.reason.key}`, params)}</p>
                <p className="flex items-start gap-1.5 text-body font-semibold">
                  <Lightbulb className="mt-0.5 size-3.5 shrink-0 text-brand" aria-hidden />
                  {t(`playbook.${r.action}`)}
                </p>
                <div className="mt-auto pt-2">
                  {status === 'new' ? (
                    <Button
                      size="sm"
                      aria-label={t('overview.next.startFor', { token: r.token })}
                      onClick={() => {
                        setStatus(r.id, 'progress')
                        toast.success(t('actions.updated', { token: r.token, status: t('status.progress') }), { action: { label: t('actions.undo'), onClick: () => setStatus(r.id, 'new') } })
                      }}
                    >
                      {t('overview.next.start')}
                    </Button>
                  ) : (
                    <Pill color="var(--chart-2)">{t(`status.${status}`)}</Pill>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
