import { AnimatePresence, motion } from 'framer-motion'
import { ArrowUpRight, Lightbulb, Scale } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { PageHeader, StatStrip } from '@/components/shared/PageHeader'
import { EmptyState, LoadError, PageSkeleton } from '@/components/shared/states'
import { Pill } from '@/components/shared/StatusBadge'
import { Segmented, Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/controls'
import { useRecommendations } from '@/hooks/queries'
import { useFormat } from '@/hooks/useFormat'
import { useGeoName } from '@/hooks/useGeoName'
import { cn } from '@/lib/cn'
import type { Recommendation } from '@/services'
import { useWorkflow, type ActionStatus } from '@/stores/app'
import { usePrefs } from '@/stores/prefs'

const KINDS = ['customer', 'site', 'segment'] as const
const STATUSES: ActionStatus[] = ['new', 'progress', 'resolved']
const LEVEL_COLOR = { p1: 'var(--critical)', p2: 'var(--warning)', p3: 'var(--chart-2)' }

export function ActionCenterPage() {
  const { t } = useTranslation()
  const f = useFormat()
  const { data, isError, refetch } = useRecommendations()
  const statuses = useWorkflow((s) => s.statuses)
  // The workspace decides which list opens first.
  const workspace = usePrefs((s) => s.workspace)
  const [kind, setKind] = useState<string>(workspace === 'network' ? 'site' : workspace === 'marketing' ? 'segment' : 'customer')
  const [filter, setFilter] = useState<ActionStatus | 'all'>('all')

  if (isError) return <LoadError onRetry={() => void refetch()} />
  if (!data) return <PageSkeleton />

  const statusOf = (r: Recommendation) => statuses[r.id] ?? 'new'
  const count = (status: ActionStatus) => data.filter((r) => statusOf(r) === status).length

  return (
    <div className="grid gap-4">
      <PageHeader
        eyebrow={t('actions.eyebrow')}
        title={t('actions.title')}
        subtitle={t('actions.subtitle')}
        actions={
          <Segmented label={t('actions.filterStatus')} value={filter} onChange={setFilter} options={[{ value: 'all', label: t('actions.all') }, ...STATUSES.map((s) => ({ value: s, label: t(`status.${s}`) }))]} />
        }
      />

      <StatStrip
        items={[
          { label: t('actions.open'), value: f.int(data.length - count('resolved')), hint: t('actions.ofTotal', { total: f.int(data.length) }) },
          { label: t('status.new'), value: f.int(count('new')), accent: 'var(--brand)' },
          { label: t('status.progress'), value: f.int(count('progress')), accent: 'var(--chart-2)' },
          { label: t('status.resolved'), value: f.int(count('resolved')), accent: 'var(--success)' },
        ]}
      />

      <Tabs value={kind} onValueChange={setKind}>
        <TabsList aria-label={t('actions.title')}>
          {KINDS.map((k) => (
            <TabsTrigger key={k} value={k}>
              {t(`actions.section.${k}`)}
              <span className="ms-2 rounded-sm bg-surface-3 px-1.5 text-2xs">{f.int(data.filter((r) => r.kind === k).length)}</span>
            </TabsTrigger>
          ))}
        </TabsList>
        {KINDS.map((k) => {
          const list = data.filter((r) => r.kind === k && (filter === 'all' || statusOf(r) === filter))
          return (
            <TabsContent key={k} value={k} className="grid gap-3">
              <p className="flex items-start gap-2 text-xs text-ink-3">
                <Scale className="mt-0.5 size-3.5 shrink-0 text-brand" aria-hidden />
                {t(`actions.rule.${k}`)}
              </p>
              {list.length === 0 ? (
                <div className="panel">
                  <EmptyState />
                </div>
              ) : (
                <ol className="grid gap-2">
                  <AnimatePresence initial={false}>
                    {list.map((r) => (
                      <motion.li key={r.id} layout initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, height: 0 }}>
                        <RecommendationCard item={r} status={statusOf(r)} />
                      </motion.li>
                    ))}
                  </AnimatePresence>
                </ol>
              )}
            </TabsContent>
          )
        })}
      </Tabs>
      <p className="text-2xs text-ink-3">{t('actions.disclaimer')}</p>
    </div>
  )
}

function RecommendationCard({ item: r, status }: { item: Recommendation; status: ActionStatus }) {
  const { t } = useTranslation()
  const f = useFormat()
  const name = useGeoName()
  const setStatus = useWorkflow((s) => s.setStatus)
  const reasonParams = Object.fromEntries(Object.entries(r.reason.params).map(([k, v]) => [k, k === 'qoe' ? f.score(Number(v)) : v]))

  return (
    <article className={cn('panel grid gap-x-5 gap-y-3 p-4 lg:grid-cols-[3rem_minmax(12rem,1fr)_8rem_minmax(0,2fr)_auto] lg:items-center', status === 'resolved' && 'opacity-65')}>
      <div className="flex items-center gap-2 lg:block lg:text-center">
        <span className="font-display text-2xl font-semibold text-ink-3">{f.int(r.rank)}</span>
      </div>
      <div className="min-w-0">
        <Link to={r.href} className="inline-flex max-w-full items-center gap-1 font-mono text-body font-medium hover:text-brand-ink">
          <span className="truncate">{r.token}</span>
          <ArrowUpRight className="size-3.5 shrink-0 rtl:-scale-x-100" aria-hidden />
        </Link>
        <p className="text-xs text-ink-3">
          {name(r.governorateId)}
          {r.detail.product && ` · ${t(`product.${r.detail.product}`)}`}
          {r.detail.offerType && ` · ${t(`offerType.${r.detail.offerType}`)}`}
        </p>
        <div className="mt-1.5">
          <Pill color={LEVEL_COLOR[r.level]}>{t(`actions.level.${r.level}`)}</Pill>
        </div>
      </div>
      <div>
        <p className="font-display text-xl font-semibold">{f.metric(r.metric.value, r.metric.format)}</p>
        <p className="text-2xs leading-tight text-ink-3">{t(`metricName.${r.metric.key}`)}</p>
      </div>
      <div className="min-w-0">
        <p className="text-body">{t(`reason.${r.reason.key}`, reasonParams)}</p>
        <p className="mt-1 flex items-start gap-1.5 text-body font-semibold">
          <Lightbulb className="mt-0.5 size-3.5 shrink-0 text-brand" aria-hidden />
          {t(`playbook.${r.action}`)}
        </p>
        <p className="mt-1 text-2xs text-ink-3">
          {t(`actions.formula.${r.kind}`, { score: f.decimal(r.priority), ...Object.fromEntries(Object.entries(r.factors).map(([k, v]) => [k, f.decimal(v)])) })}
        </p>
      </div>
      <Segmented
        size="sm"
        label={t('actions.statusFor', { token: r.token })}
        value={status}
        onChange={(next) => {
          if (next === status) return
          setStatus(r.id, next)
          toast.success(t('actions.updated', { token: r.token, status: t(`status.${next}`) }), { action: { label: t('actions.undo'), onClick: () => setStatus(r.id, status) } })
        }}
        options={STATUSES.map((s) => ({ value: s, label: t(`status.${s}`) }))}
        className="justify-self-start"
      />
    </article>
  )
}
