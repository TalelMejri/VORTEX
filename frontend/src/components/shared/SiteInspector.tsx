/** Contextual panel for any map scope: country, governorate, delegation or site. */
import { ChevronRight, ListChecks, Wrench } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Button } from '@/components/ui/button'
import { useFormat } from '@/hooks/useFormat'
import { useGeoName } from '@/hooks/useGeoName'
import { cn } from '@/lib/cn'
import { GRADE_VAR, RISK_VAR, SHARE_VAR } from '@/lib/palette'
import { BANDS, KPI_DEFS, bandOf, gradeKpi, shareBandOf } from '@/contract/score'
import { NOW, SITE_PLAYBOOK } from '@/contract/reference'
import type { ScopeStats, SiteView } from '@/services'
import type { Customer, KpiId, Technology } from '@/contract/schemas'
import { IncidentStatusBadge, Pill, ScoreBadge, SeverityBadge, bandColor } from './StatusBadge'

const Section = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="border-t border-line px-4 py-3.5">
    <h3 className="eyebrow mb-2">{title}</h3>
    {children}
  </section>
)

const Figure = ({ label, value, hint }: { label: string; value: ReactNode; hint?: ReactNode }) => (
  <div className="bg-surface px-3 py-2.5">
    <dt className="text-2xs leading-tight text-ink-3">{label}</dt>
    <dd className="font-display text-lg font-semibold">{value}</dd>
    {hint && <dd className="text-2xs text-ink-3">{hint}</dd>}
  </div>
)

function Bars({ rows }: { rows: { label: string; value: number; display: string; color: string }[] }) {
  const max = Math.max(1e-9, ...rows.map((r) => r.value))
  return (
    <ul className="grid gap-1.5">
      {rows.map((r) => (
        <li key={r.label} className="grid grid-cols-[7.5rem_1fr_3.5rem] items-center gap-2 text-xs">
          <span className="truncate text-ink-2">{r.label}</span>
          <span className="h-1.5 rounded-full bg-surface-3" aria-hidden>
            <span className="block h-full rounded-full" style={{ width: `${(r.value / max) * 100}%`, background: r.color }} />
          </span>
          <span className="tnum text-end font-medium">{r.display}</span>
        </li>
      ))}
    </ul>
  )
}

interface Props {
  stats: ScopeStats
  title: string
  subtitle: string
  site?: SiteView
  customers?: Customer[]
  onSelectSite: (site: SiteView) => void
  onSelectCustomer: (id: string) => void
}

export function SiteInspector({ stats, title, subtitle, site, customers = [], onSelectSite, onSelectCustomer }: Props) {
  const { t } = useTranslation()
  const f = useFormat()
  const name = useGeoName()
  const share = shareBandOf(stats.shareUnder65)
  const asOf = f.fullDate(new Date(NOW).toISOString())
  const risky = [...customers].sort((a, b) => b.churnProbability - a.churnProbability).slice(0, 6)

  return (
    <div>
      <header className="px-4 py-3.5">
        <p className="eyebrow">{subtitle}</p>
        <h2 className={cn('mt-0.5 text-lg font-semibold', site && 'font-mono !text-base')}>{title}</h2>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <Pill color={bandColor(bandOf(stats.health))}>
            {t('inspector.health')} <span className="tnum">{stats.health == null ? '—' : f.score(stats.health)}</span>
          </Pill>
          {stats.shareUnder65 != null && (
            <Pill color={SHARE_VAR[share]}>
              <span className="tnum">{f.percent0(stats.shareUnder65)}</span> {t('inspector.under65')}
            </Pill>
          )}
        </div>
      </header>

      <dl className="grid grid-cols-2 gap-px border-t border-line bg-line">
        <Figure label={t('inspector.customers')} value={f.int(stats.customers)} hint={t('inspector.evaluated', { value: f.int(stats.evaluated) })} />
        <Figure label={t('inspector.impacted')} value={f.int(stats.under65)} hint={t('inspector.belowThreshold')} />
        <Figure
          label={t('inspector.avgQoe')}
          value={stats.avgQoe == null ? '—' : f.score(stats.avgQoe)}
        />
        <Figure label={t('inspector.openIncidents')} value={f.int(site ? site.state.openIncidents : stats.openIncidents)} hint={site ? undefined : t('inspector.sitesAtRisk', { count: stats.sitesAtRisk })} />
      </dl>

      <Section title={t('inspector.churnDistribution')}>
        <Bars
          rows={(['high', 'medium', 'low'] as const).map((risk) => {
            const value = risk === 'high' ? stats.highRisk : risk === 'medium' ? stats.mediumRisk : stats.lowRisk
            return { label: t(`risk.${risk}`), value, display: f.int(value), color: RISK_VAR[risk] }
          })}
        />
      </Section>

      <Section title={t('inspector.qoeDistribution')}>
        <Bars rows={[...BANDS, 'na' as const].map((b) => ({ label: t(`band.${b}`), value: stats.bands[b], display: f.int(stats.bands[b]), color: bandColor(b) }))} />
      </Section>

      {site ? (
        <Section title={t('inspector.radioKpis')}>
          <ul className="grid gap-1">
            {(Object.keys(KPI_DEFS) as KpiId[]).filter((id) => site.kpis[id] != null).map((id) => {
              const def = KPI_DEFS[id]
              const grade = gradeKpi(site.kpis[id]!, def)
              return (
                <li key={id} className="flex items-center justify-between gap-2 text-xs">
                  <span className="text-ink-2">{t(`kpi.${id}`)}</span>
                  <span className="flex items-center gap-2">
                    <span className="tnum font-medium" dir="ltr">
                      {f.decimal(site.kpis[id]!)} {def.unit}
                    </span>
                    <span className="size-2 rounded-full" style={{ background: GRADE_VAR[grade] }} aria-hidden />
                    <span className="sr-only">{t(`grade.${grade}`)}</span>
                  </span>
                </li>
              )
            })}
          </ul>
        </Section>
      ) : (
        <Section title={t('inspector.degradedKpis')}>
          {stats.degradedKpis.length === 0 ? (
            <p className="text-xs text-ink-3">{t('inspector.noDegradedKpi')}</p>
          ) : (
            <ul className="grid gap-1.5">
              {stats.degradedKpis.map((k) => (
                <li key={k.id} className="flex items-center justify-between gap-2 text-xs">
                  <span className="flex items-center gap-2 text-ink-2">
                    <span className="size-2 rounded-full" style={{ background: GRADE_VAR[k.severity] }} aria-hidden />
                    {t(`kpi.${k.id}`)}
                  </span>
                  <span className="text-ink-3">
                    <b className="tnum text-ink" dir="ltr">
                      {f.decimal(k.value)} {KPI_DEFS[k.id].unit}
                    </b>{' '}
                    · {t('inspector.sitesCount', { count: k.sites })}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Section>
      )}

      <Section title={t('inspector.technology')}>
        <Bars rows={(['2G', '3G', '4G', '5G'] as Technology[]).map((tech) => ({ label: tech, value: stats.techMix[tech], display: f.int(stats.techMix[tech]), color: 'var(--chart-2)' }))} />
      </Section>

      <Section title={t('inspector.cause')}>
        <p className="text-body font-medium">{t(`cause.${site ? site.cause : stats.cause}`)}</p>
        {(site ? site.weeksDegraded : stats.recurrenceWeeks) > 0 && <p className="text-xs text-ink-3">{t('inspector.recurrence', { count: site ? site.weeksDegraded : stats.recurrenceWeeks })}</p>}
        <p className="mt-2 flex gap-2 rounded-sm border border-brand/40 bg-brand-soft p-2.5 text-xs">
          <Wrench className="mt-0.5 size-3.5 shrink-0 text-brand" aria-hidden />
          {t(`playbook.${SITE_PLAYBOOK[site ? site.cause : stats.cause]}`)}
        </p>
        <Button asChild size="sm" className="mt-2 w-full">
          <Link to="/actions">
            <ListChecks />
            {t('inspector.openActions')}
          </Link>
        </Button>
      </Section>

      {!site && stats.worstSites.length > 0 && (
        <Section title={t('inspector.worstSites')}>
          <ul className="grid gap-1">
            {stats.worstSites.map((s) => (
              <li key={s.id}>
                <button type="button" onClick={() => onSelectSite(s)} className="flex w-full items-center gap-2 rounded-sm px-1.5 py-1.5 text-xs hover:bg-surface-3">
                  <span className="font-mono">{s.id}</span>
                  <span className="truncate text-ink-3">{name(s.delegationId)}</span>
                  <span className="ms-auto tnum text-ink-3">{t('inspector.priority', { value: f.decimal(s.priority) })}</span>
                  <ChevronRight className="size-3.5 text-ink-3 rtl:rotate-180" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
          <p className="mt-1.5 text-2xs text-ink-3">{t('inspector.priorityRule')}</p>
        </Section>
      )}

      {(stats.level === 'delegation' || stats.level === 'site') && risky.length > 0 && (
        <Section title={t('inspector.customersToWatch')}>
          <ul className="grid gap-1">
            {risky.map((c) => (
              <li key={c.id}>
                <button type="button" onClick={() => onSelectCustomer(c.id)} className="flex w-full items-center justify-between gap-2 rounded-sm px-1.5 py-1.5 text-xs hover:bg-surface-3">
                  <span className="font-mono">{c.id}</span>
                  <span className="ms-auto tnum font-medium">{f.risk(c.churnProbability)}</span>
                  <ScoreBadge score={c.qoe} />
                </button>
              </li>
            ))}
          </ul>
        </Section>
      )}

      <Section title={t('inspector.events')}>
        {stats.recentIncidents.length === 0 ? (
          <p className="text-xs text-ink-3">{t('inspector.noEvents')}</p>
        ) : (
          <ul className="grid gap-2">
            {stats.recentIncidents.map((i) => (
              <li key={i.id} className="flex flex-wrap items-center justify-between gap-1.5 text-xs">
                <span>
                  <span className="font-mono">{i.id}</span> <span className="text-ink-3">{f.dateTime(i.start)}</span>
                </span>
                <span className="flex gap-1">
                  <SeverityBadge severity={i.severity} />
                  <IncidentStatusBadge status={i.status} />
                </span>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <p className="border-t border-line px-4 py-3 text-2xs text-ink-3">{t('inspector.source', { date: asOf })}</p>
    </div>
  )
}
