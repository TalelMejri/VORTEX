import { ArrowRight, ArrowUp, Database, FlaskConical, MessageSquarePlus, MessageSquareText } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { PageHeader, Panel } from '@/components/shared/PageHeader'
import { Skeleton } from '@/components/ui/controls'
import { Button } from '@/components/ui/button'
import { useInsight } from '@/hooks/queries'
import { useFormat } from '@/hooks/useFormat'
import { useGeoName } from '@/hooks/useGeoName'
import { cn } from '@/lib/cn'
import { INSIGHT_IDS, type InsightAnswer, type InsightId } from '@/services'
import { matchIntent, useChat, type Message } from './chatStore'
import { LoadError } from '@/components/shared/states'

export function InsightsPage() {
  const { t } = useTranslation()
  const { conversations, activeId, newConversation, select, ask } = useChat()
  const [draft, setDraft] = useState('')
  const [pending, setPending] = useState<number | null>(null)
  const end = useRef<HTMLDivElement>(null)
  const timer = useRef<number>(0)
  const conversation = conversations.find((c) => c.id === activeId) ?? conversations[0]
  const lastAnswer = [...conversation.messages].reverse().find((m) => m.answer)?.answer ?? null

  useEffect(() => () => window.clearTimeout(timer.current), [])

  const send = (question: Message['question'], answer: InsightId | null) => {
    ask(question, answer)
    setDraft('')
    setPending(conversation.messages.length + 1)
    window.clearTimeout(timer.current)
    // A short, finite pause so the answer reads as a reply. Nothing is being computed remotely.
    timer.current = window.setTimeout(() => {
      setPending(null)
      requestAnimationFrame(() => end.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }))
    }, 550)
  }

  const questionText = (q: Message['question']) => ('id' in q ? t(`insight.question.${q.id}`) : q.text)

  return (
    <div className="grid gap-4">
      <PageHeader eyebrow={t('insight.eyebrow')} title={t('insight.title')} subtitle={t('insight.subtitle')} />
      <p className="flex items-start gap-2 rounded-md border border-brand/40 bg-brand-soft px-3 py-2 text-xs" role="note">
        <FlaskConical className="mt-0.5 size-4 shrink-0 text-brand" aria-hidden />
        {t('insight.mode')}
      </p>

      <div className="grid gap-4 lg:grid-cols-[230px_minmax(0,1fr)] min-[87.5rem]:grid-cols-[230px_minmax(0,1fr)_270px]">
        <Panel title={t('insight.history')} bodyClassName="p-2" className="self-start">
          <Button size="sm" className="w-full" onClick={newConversation}>
            <MessageSquarePlus />
            {t('insight.new')}
          </Button>
          <ul className="mt-2 grid max-h-48 gap-0.5 overflow-y-auto lg:max-h-96">
            {conversations.map((c) => (
              <li key={c.id}>
                <button
                  type="button"
                  aria-current={c.id === conversation.id}
                  onClick={() => select(c.id)}
                  className={cn('w-full truncate rounded-sm px-2 py-1.5 text-start text-xs hover:bg-surface-2', c.id === conversation.id && 'bg-surface-3 font-semibold')}
                >
                  {c.messages[0] ? questionText(c.messages[0].question) : t('insight.untitled')}
                </button>
              </li>
            ))}
          </ul>
        </Panel>

        <section className="panel flex min-h-[560px] flex-col lg:h-[calc(100dvh-17rem)]" aria-label={t('insight.title')}>
          <div className="min-h-0 flex-1 overflow-y-auto p-4" aria-live="polite">
            {conversation.messages.length === 0 ? (
              <div className="grid h-full place-content-center justify-items-center gap-3 text-center">
                <MessageSquareText className="size-8 text-brand" aria-hidden />
                <h2 className="text-lg font-semibold">{t('insight.welcome')}</h2>
                <p className="max-w-sm text-xs text-ink-3">{t('insight.welcomeHint')}</p>
              </div>
            ) : (
              <ol className="grid gap-5">
                {conversation.messages.map((m) => (
                  <li key={m.id} className="grid gap-3">
                    <p className="max-w-[85%] justify-self-end rounded-lg rounded-ee-sm bg-surface-3 px-3.5 py-2 text-body text-ink">{questionText(m.question)}</p>
                    <div className="flex gap-3">
                      <span className="grid size-7 shrink-0 place-items-center rounded-md bg-brand text-[#1a0d00]" aria-hidden>
                        <MessageSquareText className="size-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        {pending === m.id ? (
                          <div className="grid gap-2" role="status" aria-label={t('states.loading')}>
                            <Skeleton className="h-4 w-3/4" />
                            <Skeleton className="h-4 w-1/2" />
                          </div>
                        ) : m.answer ? (
                          <Answer id={m.answer} />
                        ) : (
                          <p className="text-body">{t('insight.fallback')}</p>
                        )}
                      </div>
                    </div>
                  </li>
                ))}
              </ol>
            )}
            <div ref={end} />
          </div>

          <div className="border-t border-line p-3">
            <p className="eyebrow mb-1.5">{t('insight.suggested')}</p>
            <div className="mb-2 flex flex-wrap gap-1.5">
              {INSIGHT_IDS.map((id) => (
                <button key={id} type="button" onClick={() => send({ id }, id)} className="max-w-full rounded-sm border border-line-strong px-2.5 py-1.5 text-start text-xs hover:border-brand hover:text-brand-ink">
                  {t(`insight.question.${id}`)}
                </button>
              ))}
            </div>
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault()
                const text = draft.trim()
                if (text) send({ text }, matchIntent(text))
              }}
            >
              <input
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder={t('insight.placeholder')}
                aria-label={t('insight.placeholder')}
                maxLength={300}
                className="h-10 min-w-0 flex-1 rounded-md border border-line-strong bg-surface-2 px-3 text-body placeholder:text-ink-3"
              />
              <Button type="submit" variant="primary" size="icon" className="size-10" disabled={!draft.trim()} aria-label={t('insight.send')}>
                <ArrowUp />
              </Button>
            </form>
          </div>
        </section>

        <Panel title={t('insight.sources')} className="self-start lg:col-span-2 min-[87.5rem]:col-span-1">
          {lastAnswer && pending == null ? <Sources id={lastAnswer} /> : <p className="text-xs text-ink-3">{t('insight.noSources')}</p>}
        </Panel>
      </div>
    </div>
  )
}

const useLabels = () => {
  const { t } = useTranslation()
  const name = useGeoName()
  return (type: InsightAnswer['table'][number]['labelType'], label: string) =>
    type === 'governorate' ? name(label) : type === 'component' ? t(`t3.component.${label}`) : type === 'product' ? t(`product.${label}`) : label
}

function Answer({ id }: { id: InsightId }) {
  const { t } = useTranslation()
  const f = useFormat()
  const name = useGeoName()
  const label = useLabels()
  const { data, isError, refetch } = useInsight(id)
  if (isError) return <LoadError onRetry={() => void refetch()} />
  if (!data) return <Skeleton className="h-24" />

  const params = Object.fromEntries(
    Object.entries(data.params).map(([key, value]) => [
      key,
      key === 'gov' ? name(String(value)) : key === 'factor' ? t(`t3.component.${value}`) : typeof value === 'number' ? f.decimal(value) : value,
    ]),
  )

  return (
    <div className="grid gap-3">
      <p className="text-body leading-relaxed">{t(`insight.answer.${id}`, { ...params, count: Number(data.params.count ?? 0) })}</p>
      <dl className="grid grid-cols-1 gap-px overflow-hidden rounded-md border border-line bg-line sm:grid-cols-3">
        {data.metrics.map((m) => (
          <div key={m.key} className="bg-surface px-3 py-2">
            <dt className="text-2xs text-ink-3">{t(`metricName.${m.key}`)}</dt>
            <dd className="font-display text-lg font-semibold">{f.metric(m.value, m.format)}</dd>
          </div>
        ))}
      </dl>
      <ol className="overflow-hidden rounded-md border border-line">
        {data.table.map((row, i) => (
          <li key={row.label} className="border-b border-line last:border-0">
            <Link to={row.href} className="flex items-center gap-3 px-3 py-2 text-xs hover:bg-surface-2">
              <span className="w-4 text-ink-3">{f.int(i + 1)}</span>
              <span className={cn('min-w-0 flex-1 truncate', (row.labelType === 'site' || row.labelType === 'token') && 'font-mono')}>{label(row.labelType, row.label)}</span>
              <span className="tnum font-semibold">{f.metric(row.value, row.format)}</span>
              <ArrowRight className="size-3.5 text-ink-3 rtl:rotate-180" aria-hidden />
            </Link>
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-2xs text-ink-3">
          {t(`insight.tableNote.${id}`)} · {t('insight.tag')}
        </p>
        <Button asChild variant="link" size="sm" className="h-auto px-0">
          <Link to={data.href}>
            {t('insight.explore')}
            <ArrowRight className="rtl:rotate-180" />
          </Link>
        </Button>
      </div>
    </div>
  )
}

function Sources({ id }: { id: InsightId }) {
  const { t } = useTranslation()
  const f = useFormat()
  const { data } = useInsight(id)
  if (!data) return <Skeleton className="h-20" />
  return (
    <ul className="grid gap-3">
      {data.sources.map((s) => (
        <li key={s.dataset} className="flex gap-2.5">
          <Database className="mt-0.5 size-4 shrink-0 text-brand" aria-hidden />
          <div className="min-w-0">
            <p className="font-mono text-xs">{s.dataset}</p>
            <p className="text-xs">{t(`insight.dataset.${s.dataset}`)}</p>
            <p className="text-2xs text-ink-3">{t('insight.rows', { count: s.rows, formatted: f.int(s.rows) })}</p>
          </div>
        </li>
      ))}
    </ul>
  )
}
