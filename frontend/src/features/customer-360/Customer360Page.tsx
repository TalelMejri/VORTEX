import { ArrowLeft, Lightbulb, ListChecks, Map as MapIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router'
import { BarChartCard } from '@/components/charts/CartesianChart'
import { GaugeChart, CHURN_SEGMENTS, QOE_SEGMENTS } from '@/components/charts/GaugeChart'
import { NetworkTimeline } from '@/components/charts/NetworkTimeline'
import { RadarChart } from '@/components/charts/RadarChart'
import { useChartTheme } from '@/components/charts/theme'
import { ChurnHistory, RiskIndicators } from '@/components/shared/customer-parts'
import { NextContactReason } from '@/components/shared/NextContact'
import { Panel } from '@/components/shared/PageHeader'
import { QoeBreakdown } from '@/components/shared/QoeBreakdown'
import { EmptyState, LoadError, PageSkeleton } from '@/components/shared/states'
import { Pill, RiskBadge, ScoreBadge } from '@/components/shared/StatusBadge'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/controls'
import { useCustomerProfile, useQoe } from '@/hooks/queries'
import { useFormat } from '@/hooks/useFormat'
import { useGeoName } from '@/hooks/useGeoName'
import { GRADE_VAR } from '@/lib/palette'
import { KPI_DEFS, bandOf, gradeKpi } from '@/contract/score'
import { CUSTOMER_PLAYBOOK, OBSERVED_MONTHS } from '@/contract/reference'
import type { CustomerProfile } from '@/services'
import type { KpiId } from '@/contract/schemas'
import { useReference } from '@/lib/live'
import { CustomerGlyph } from './CustomerGlyph'
import { HistoryTimeline } from './HistoryTimeline'

const TABS = ['overview', 'churn', 'experience', 'contacts', 'network', 'insights'] as const

export function Customer360Page() {
  const { id = '' } = useParams()
  const { t } = useTranslation()
  const { data, isPending, isError, refetch } = useCustomerProfile(id)

  if (isError) return <LoadError onRetry={() => void refetch()} />
  if (isPending) return <PageSkeleton />
  if (!data)
    return (
      <EmptyState
        title={t('customer.notFound')}
        hint={t('customer.notFoundHint', { token: id })}
        action={
          <Button asChild>
            <Link to="/customers">{t('customer.back')}</Link>
          </Button>
        }
      />
    )
  return <Profile key={data.customer.id} profile={data} />
}

function Recommended({ profile }: { profile: CustomerProfile }) {
  const { t } = useTranslation()
  const f = useFormat()
  const { reason, priority } = profile.customer
  return (
    <div className="flex gap-3 rounded-lg border border-brand/40 bg-brand-soft p-4">
      <Lightbulb className="mt-0.5 size-5 shrink-0 text-brand" aria-hidden />
      <div className="min-w-0 flex-1">
        <h3 className="eyebrow !text-brand-ink">{t('customer.recommended')}</h3>
        <p className="mt-1 text-lead font-semibold">{t(`playbook.${CUSTOMER_PLAYBOOK[reason]}`)}</p>
        <p className="mt-1 text-xs text-ink-2">{t(`reason.${reason}`, { qoe: f.score(profile.customer.qoe ?? 0), months: profile.customer.churnedMonths.length, contacts: profile.contacts.length, tenure: profile.customer.tenureMonths })}</p>
        <p className="mt-1 text-xs text-ink-3">{t('customer.priorityScore', { value: f.decimal(priority) })}</p>
        <Button asChild size="sm" className="mt-2.5">
          <Link to="/actions">
            <ListChecks />
            {t('inspector.openActions')}
          </Link>
        </Button>
      </div>
    </div>
  )
}

function Profile({ profile }: { profile: CustomerProfile }) {
  const { t } = useTranslation()
  const f = useFormat()
  const name = useGeoName()
  const theme = useChartTheme()
  const { data: qoe } = useQoe()
  const [tab, setTab] = useState<string>('overview')
  const { customer: c, site, contacts, incidents, activity, nextContact } = profile
  const mapHref = `/map/${c.governorateId}/${c.delegationId.split('.')[1]}/${c.siteId}`
  // The component that costs the most points under the team's weights.
  const weights = useReference((s) => s.data?.formula?.weights[c.product])
  const parts = Object.entries(c.components ?? {}).map(([id, note]) => ({ id, note, weight: weights?.[id] ?? 0 }))
  const totalWeight = parts.reduce((s, p) => s + p.weight, 0)
  const lost = (p: { note: number; weight: number }) => (totalWeight ? ((100 - p.note) * p.weight) / totalWeight : 0)
  const weakest = [...parts].sort((a, b) => lost(b) - lost(a))[0]
  const compared = (qoe?.components ?? []).filter((x) => c.components?.[x.id] != null)

  const facts = [
    { label: t('table.product'), value: t(`product.${c.product}`) },
    { label: t('table.offer'), value: c.offer },
    { label: t('filter.offerType'), value: t(`offerType.${c.offerType}`) },
    { label: t('table.tenure'), value: t('customer.months', { count: c.tenureMonths }) },
    { label: t('customer.homeSite'), value: <Link to={mapHref} className="font-mono text-xs text-brand-ink hover:underline">{c.siteId}</Link> },
    { label: t('customer.location'), value: `${name(c.delegationId)}, ${name(c.governorateId)}` },
  ]

  return (
    <div className="grid gap-4">
      <Button asChild variant="ghost" size="sm" className="justify-self-start">
        <Link to="/customers">
          <ArrowLeft className="rtl:rotate-180" />
          {t('customer.back')}
        </Link>
      </Button>

      <section className="panel overflow-hidden">
        <div className="flex flex-wrap items-center gap-4 border-b border-line bg-rail px-5 py-4 text-rail-ink">
          <CustomerGlyph token={c.id} className="size-14 ring-1 ring-line-strong" />
          <div className="min-w-0 flex-1 basis-56">
            <p className="text-2xs font-semibold tracking-[0.14em] text-brand-ink uppercase">{t('customer.profile')}</p>
            <h1 className="truncate font-mono text-xl font-medium sm:text-2xl" dir="ltr">
              {c.id}
            </h1>
            <p className="text-xs text-rail-ink-2">
              {t(`segment.${c.segment}`)} · {t(`usage.${c.usage}`)} · {t('customer.value', { value: t(`value.${c.value}`) })}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 [&_span]:!text-rail-ink">
            <RiskBadge risk={c.risk} />
            <ScoreBadge score={c.qoe} showLabel />
          </div>
          <Button asChild variant="primary">
            <Link to={mapHref}>
              <MapIcon />
              {t('customer.showOnMap')}
            </Link>
          </Button>
        </div>
        <dl className="grid grid-cols-2 gap-px bg-line md:grid-cols-3 xl:grid-cols-6">
          {facts.map((x) => (
            <div key={x.label} className="min-w-0 bg-surface px-4 py-3">
              <dt className="text-2xs text-ink-3">{x.label}</dt>
              <dd className="truncate text-body font-medium">{x.value}</dd>
            </div>
          ))}
        </dl>
      </section>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <Panel>
          <GaugeChart
            label={t('customer.churnScore')}
            value={c.churnProbability * 100}
            segments={CHURN_SEGMENTS}
            display={f.risk(c.churnProbability)}
            caption={t('customer.churnScore')}
          />
        </Panel>
        <Panel>
          <GaugeChart label={t('customer.qoeScore')} value={c.qoe} segments={QOE_SEGMENTS} display={c.qoe == null ? '—' : f.int(c.qoe)} caption={`${t('customer.qoeScore')} · ${t(`band.${bandOf(c.qoe)}`)}`} />
        </Panel>
        <Panel>
          <NextContactReason next={nextContact} />
        </Panel>
        <Panel>
          <p className="eyebrow">{t('customer.networkExperience')}</p>
          <p className="mt-1.5 font-display text-2xl font-semibold">{f.score(site.state.health)}</p>
          <p className="text-body font-medium">{t('customer.siteHealth')}</p>
          <p className="mt-1 text-xs text-ink-3">{t(`cause.${site.cause}`)}</p>
          <p className="text-xs text-ink-3">{t('customer.openIncidentsAtSite', { count: site.state.openIncidents })}</p>
        </Panel>
      </div>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList aria-label={t('customer.sections')}>
          {TABS.map((key) => (
            <TabsTrigger key={key} value={key}>
              {t(`customer.tab.${key}`)}
            </TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value="overview" className="grid gap-4 xl:grid-cols-3">
          <Panel title={t('customer.historyTimeline')} subtitle={t('customer.historyHint')} className="xl:col-span-2">
            <HistoryTimeline profile={profile} />
          </Panel>
          <div className="grid content-start gap-4">
            <Recommended profile={profile} />
            <Panel title={t('customer.riskFactors')}>
              <RiskIndicators customer={c} contacts={contacts.length} />
            </Panel>
          </div>
        </TabsContent>

        <TabsContent value="churn" className="grid gap-4 xl:grid-cols-2">
          <Panel title={t('customer.churnEvents')} subtitle={t(`churn.definition.${c.product}`)}>
            <ChurnHistory customer={c} />
            <p className="mt-4 text-body">{t('customer.churnSummary', { value: f.risk(c.churnProbability), count: c.churnedMonths.length })}</p>
          </Panel>
          <BarChartCard
            title={t('customer.activity')}
            subtitle={t('customer.activityHint')}
            categoryLabel={t('chart.month')}
            categories={Array.from({ length: OBSERVED_MONTHS }, (_, m) => f.month(m))}
            series={[{ key: 'usage', name: t('customer.dataUsage'), color: theme.series[1], data: activity, pointColors: activity.map((_, m) => (c.churnedMonths.includes(m) ? theme.critical : theme.series[1])) }]}
            format={(v) => t('units.gb', { value: f.decimal(v) })}
            axisFormat={f.compact}
          />
        </TabsContent>

        <TabsContent value="experience" className="grid gap-4 xl:grid-cols-5">
          <Panel title={t('explain.title')} subtitle={t('explain.subtitle')} className="xl:col-span-3">
            <QoeBreakdown customer={c} />
          </Panel>
          {compared.length > 2 && (
            <RadarChart
              className="xl:col-span-2"
              title={t('customer.vsNational')}
              subtitle={t('customer.vsNationalHint')}
              categoryLabel={t('explain.parameter')}
              axes={compared.map((x) => t(`t3.component.${x.id}`))}
              series={[
                { key: 'customer', name: t('customer.thisCustomer'), color: theme.series[0], data: compared.map((x) => Math.round(c.components![x.id]!)) },
                { key: 'national', name: t('customer.nationalAverage'), color: theme.series[1], data: compared.map((x) => x.national) },
              ]}
              format={f.int}
              height={340}
            />
          )}
        </TabsContent>

        <TabsContent value="contacts" className="grid gap-4">
          <Panel title={t('customer.contactHistory')} subtitle={t('customer.contactCount', { count: contacts.length })} bodyClassName="">
            {contacts.length === 0 ? (
              <EmptyState title={t('customer.noContacts')} />
            ) : (
              <ol className="divide-y divide-line">
                {contacts.map((x) => (
                  <li key={x.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3">
                    <span className="w-24 text-xs text-ink-3">{f.date(x.date)}</span>
                    <span className="font-mono text-xs">{x.code}</span>
                    <span className="min-w-0 flex-1 text-body font-medium">{t(`typology.code.${x.code}`)}</span>
                    <Pill color={x.family === 'technical' ? 'var(--chart-1)' : x.family === 'commercial' ? 'var(--chart-2)' : 'var(--chart-4)'}>{t(`family.${x.family}`)}</Pill>
                    <span className="font-mono text-2xs text-ink-3">{x.id}</span>
                  </li>
                ))}
              </ol>
            )}
          </Panel>
        </TabsContent>

        <TabsContent value="network" className="grid gap-4">
          <Panel title={t('customer.homeSiteKpis')} subtitle={c.siteId} actions={<Button asChild size="sm"><Link to={mapHref}><MapIcon />{t('customer.showOnMap')}</Link></Button>} bodyClassName="">
            <dl className="grid grid-cols-2 gap-px bg-line md:grid-cols-3 xl:grid-cols-5">
              {(Object.keys(KPI_DEFS) as KpiId[]).filter((kpi) => site.kpis[kpi] != null).map((kpi) => {
                const grade = gradeKpi(site.kpis[kpi]!, KPI_DEFS[kpi])
                return (
                  <div key={kpi} className="bg-surface px-4 py-3">
                    <dt className="text-2xs text-ink-3">{t(`kpi.${kpi}`)}</dt>
                    <dd className="font-display text-lg font-semibold" dir="ltr">
                      {f.decimal(site.kpis[kpi]!)} <span className="text-xs font-medium text-ink-3">{KPI_DEFS[kpi].unit}</span>
                    </dd>
                    <dd className="flex items-center gap-1.5 text-2xs">
                      <span className="size-2 rounded-full" style={{ background: GRADE_VAR[grade] }} aria-hidden />
                      {t(`grade.${grade}`)}
                    </dd>
                  </div>
                )
              })}
            </dl>
          </Panel>
          <Panel title={t('customer.siteIncidents')} subtitle={t('customer.last90')} bodyClassName="pt-2">
            <NetworkTimeline incidents={incidents.slice(0, 8)} windowDays={90} />
          </Panel>
        </TabsContent>

        <TabsContent value="insights">
          <Panel title={t('customer.insightsTitle')} subtitle={t('customer.insightsSubtitle')}>
            <ul className="grid max-w-3xl gap-3 text-[14px] leading-relaxed">
              {[
                c.qoe == null
                  ? t('insight360.notEvaluated')
                  : weakest
                    ? t('insight360.experience', { score: f.score(c.qoe), band: t(`band.${bandOf(c.qoe)}`), factor: t(`t3.component.${weakest.id}`), points: f.score(lost(weakest)) })
                    : '',
                t(site.cause === 'none' ? 'insight360.siteHealthy' : 'insight360.siteDegraded', { site: c.siteId, health: f.score(site.state.health), cause: t(`cause.${site.cause}`) }),
                t('insight360.churn', { value: f.risk(c.churnProbability), risk: t(`risk.${c.risk}`), count: c.churnedMonths.length }),
                ...(nextContact ? [t('insight360.contact', { code: nextContact.code, label: t(`typology.code.${nextContact.code}`) })] : []),
                t('insight360.action', { action: t(`playbook.${CUSTOMER_PLAYBOOK[c.reason]}`) }),
              ]
                .filter(Boolean)
                .map((line) => (
                  <li key={line} className="flex gap-3">
                    <span className="mt-[9px] size-2 shrink-0 bg-brand" aria-hidden />
                    {line}
                  </li>
                ))}
            </ul>
            <p className="mt-4 text-2xs text-ink-3">{t('indicator.disclaimer')}</p>
          </Panel>
        </TabsContent>
      </Tabs>
    </div>
  )
}
