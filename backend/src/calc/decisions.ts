/**
 * What to do next. Every rank can be recomputed from the factors shown on the card, and no action
 * claims an effect, because none has been measured.
 */
import { CUSTOMER_PLAYBOOK, DAY, NOW, SEGMENT_PLAYBOOK, SITE_PLAYBOOK } from '../contract/reference'
import type { Customer, CustomerReason, Segment } from '../contract/schemas'
import { ACTION_THRESHOLD, bandOf } from '../contract/score'
import type { ActionService, InsightAnswer, InsightId, InsightService, NotificationItem, NotificationService, OverviewData, OverviewService, Recommendation, Trend } from '../contract/types'
import { churnQueries, qoeQueries } from './customers'
import { emptyBands, groupBy, networkQueries, round } from './network'
import { getWorld } from './world'

// ------------------------------------------------------------------------------- per customer
const VALUE_WEIGHT = { high: 1.5, medium: 1.2, low: 1 }
const experienceGap = (qoe: number | null) => (qoe == null ? 0 : Math.max(0, ACTION_THRESHOLD - qoe) / ACTION_THRESHOLD)

/** The main reason to act for a customer. `siteHealth` separates a network problem from a personal one. */
export const reasonOf = (c: Omit<Customer, 'reason' | 'priority'>, contacts: number, siteHealth: number): CustomerReason => {
  if (contacts >= 2) return 'repeatContact'
  if (c.churnedMonths.length >= 2) return 'pastChurn'
  if (c.tenureMonths <= 6) return 'newCustomer'
  if (c.qoe != null && c.qoe < ACTION_THRESHOLD) return siteHealth < ACTION_THRESHOLD ? 'lowQoe' : 'isolatedQoe'
  if (c.churnedMonths.length) return 'pastChurn'
  // With no trigger at all, only a raised churn score justifies reaching out.
  return c.risk === 'low' ? 'stable' : 'riskScore'
}

export const priorityOf = (c: Pick<Customer, 'churnProbability' | 'value' | 'qoe'>) => round(c.churnProbability * VALUE_WEIGHT[c.value] * (1 + experienceGap(c.qoe)) * 100, 1)

// ------------------------------------------------------------------------------------- actions
const level = (rank: number): Recommendation['level'] => (rank <= 5 ? 'p1' : rank <= 12 ? 'p2' : 'p3')

export const actionQueries = {
  customers(limit = 30): Recommendation[] {
    const world = getWorld()
    const contactCount = new Map<string, number>()
    for (const c of world.contacts) contactCount.set(c.customerId, (contactCount.get(c.customerId) ?? 0) + 1)
    return [...world.customers]
      .sort((a, b) => b.priority - a.priority)
      .slice(0, limit)
      .map((c, i) => ({
        id: `customer:${c.id}`,
        kind: 'customer' as const,
        rank: i + 1,
        level: level(i + 1),
        priority: c.priority,
        token: c.id,
        href: `/customers/${c.id}`,
        governorateId: c.governorateId,
        detail: { product: c.product, offerType: c.offerType },
        metric: { key: 'churnProbability', value: c.churnProbability, format: 'risk' as const },
        reason: { key: c.reason, params: { qoe: c.qoe ?? 0, months: c.churnedMonths.length, contacts: contactCount.get(c.id) ?? 0, tenure: c.tenureMonths } },
        action: CUSTOMER_PLAYBOOK[c.reason],
        factors: { probability: c.churnProbability * 100, value: VALUE_WEIGHT[c.value], gap: 1 + experienceGap(c.qoe) },
      }))
  },
  sites(limit = 20): Recommendation[] {
    return networkQueries
      .sites({})
      .filter((s) => s.under65 > 0 && s.state.health < 80)
      .sort((a, b) => b.priority - a.priority)
      .slice(0, limit)
      .map((s, i) => ({
        id: `site:${s.id}`,
        kind: 'site' as const,
        rank: i + 1,
        level: level(i + 1),
        priority: s.priority,
        token: s.id,
        href: `/map/${s.governorateId}/${s.delegationId.split('.')[1]}/${s.id}`,
        governorateId: s.governorateId,
        detail: {},
        metric: { key: 'siteHealth', value: s.state.health, format: 'score' as const },
        reason: { key: `cause_${s.cause}`, params: { customers: s.under65, weeks: s.weeksDegraded } },
        action: SITE_PLAYBOOK[s.cause],
        factors: { impacted: s.under65, gravity: (100 - s.state.health) / 100, recurrence: 1 + s.weeksDegraded / 4 },
      }))
  },
  segments(limit = 12): Recommendation[] {
    const groups = groupBy(getWorld().customers, (c) => `${c.governorateId}|${c.product}|${c.offerType}`)
    return [...groups]
      .filter(([, list]) => list.length >= 25)
      .map(([key, list]) => {
        const expected = list.filter((c) => c.risk === 'high').length
        const scored = list.filter((c) => c.qoe != null)
        const share = scored.filter((c) => c.qoe! < ACTION_THRESHOLD).length / Math.max(1, scored.length)
        return { key, list, expected, share, priority: round(expected * (1 + share * 2), 1) }
      })
      .sort((a, b) => b.priority - a.priority)
      .slice(0, limit)
      .map(({ key, list, expected, share, priority }, i) => {
        const [governorateId, product, offerType] = key.split('|') as [string, Customer['product'], Customer['offerType']]
        const reason = share >= 0.2 ? ('experience' as const) : ('churn' as const)
        return {
          id: `segment:${key}`,
          kind: 'segment' as const,
          rank: i + 1,
          level: level(i + 1),
          priority,
          token: `SEG_${governorateId.slice(0, 3).toUpperCase()}_${product === 'mobile' ? 'MOB' : 'BOX'}_${offerType.slice(0, 3).toUpperCase()}`,
          href: `/map/${governorateId}`,
          governorateId,
          detail: { product, offerType },
          metric: { key: 'highRiskCustomers', value: expected, format: 'integer' as const },
          reason: { key: reason, params: { share: Math.round(share * 100), customers: list.length } },
          action: SEGMENT_PLAYBOOK[reason],
          factors: { expected, weight: 1 + share * 2 },
        }
      })
  },
}

export const actionService: ActionService = {
  getRecommendations: async () => [...actionQueries.customers(), ...actionQueries.sites(), ...actionQueries.segments()],
}

// ------------------------------------------------------------------------------------ overview
const trend = (value: number, previous: number, current: number, series: number[]): Trend => ({ value, previous, change: previous ? (current - previous) / previous : 0, series })

const weeklyIncidents = () => {
  const weeks = Array<number>(13).fill(0)
  for (const i of getWorld().incidents) {
    const age = Math.floor((NOW - Date.parse(i.start)) / (7 * DAY))
    if (age >= 0 && age < weeks.length) weeks[weeks.length - 1 - age]++
  }
  return weeks
}

const loyaltyChain = (sitesBelow: number): OverviewData['loyalty'] => {
  const { customers, contacts } = getWorld()
  const scored = customers.filter((c) => c.qoe != null)
  const impacted = scored.filter((c) => c.qoe! < ACTION_THRESHOLD)
  const others = scored.filter((c) => c.qoe! >= ACTION_THRESHOLD)
  const contacted = new Set(contacts.map((c) => c.customerId))
  const highShare = (list: Customer[]) => (list.length ? list.filter((c) => c.risk === 'high').length / list.length : 0)
  return {
    sitesBelow,
    evaluated: scored.length,
    impacted: impacted.length,
    contacted: impacted.filter((c) => contacted.has(c.id)).length,
    atRisk: impacted.filter((c) => c.risk !== 'low').length,
    riskImpacted: highShare(impacted),
    riskOthers: highShare(others),
  }
}

export const overviewQueries = {
  get(): OverviewData {
    const world = getWorld()
    const { customers, incidents, history } = world
    const national = networkQueries.scope({ level: 'national', id: 'tn' }, {})
    const governorates = networkQueries.regions('governorate', null, {})
    const health = national.health ?? 0
    const qoe = national.avgQoe ?? 0
    const month = history.slice(-31)
    const monthly = churnQueries.monthly()
    const churned = monthly.map((_, m) => customers.filter((c) => c.churnedMonths.includes(m)).length)
    const weekly = weeklyIncidents()
    // Sites below the threshold in each of the last four weeks, oldest first.
    const atRisk = [3, 2, 1, 0].map((week) => world.sites.filter((s) => (world.weeklyHealth.get(s.id)?.[week] ?? 100) < ACTION_THRESHOLD).length)

    const segments = (['consumer', 'pro', 'enterprise'] as Segment[]).map((segment) => {
      const bands = emptyBands()
      for (const c of customers) if (c.segment === segment) bands[bandOf(c.qoe)]++
      return { segment, bands }
    })

    const worst = [...governorates].sort((a, b) => b.under65 * (b.shareUnder65 ?? 0) - a.under65 * (a.shareUnder65 ?? 0))[0]
    const worstSites = networkQueries.sites({}).filter((s) => s.governorateId === worst.id && s.state.health < ACTION_THRESHOLD)

    return {
      loyalty: loyaltyChain(national.sitesAtRisk),
      asOf: new Date(NOW).toISOString(),
      customers: trend(customers.length, customers.length, customers.length, []),
      highRisk: trend(national.highRisk, churned[churned.length - 2], churned[churned.length - 1], churned),
      // The experience score is a single snapshot: there is nothing earlier to compare it with.
      avgQoe: trend(qoe, qoe, qoe, []),
      health: trend(health, month[0]?.health ?? health, health, month.filter((_, i) => i % 3 === 0).map((h) => h.health)),
      incidents: trend(national.openIncidents, weekly[weekly.length - 2], weekly[weekly.length - 1], weekly),
      sitesAtRisk: trend(national.sitesAtRisk, atRisk[0], atRisk[atRisk.length - 1], atRisk),
      history,
      churnMonthly: monthly,
      histogram: qoeQueries.histogram(customers.filter((c): c is typeof c & { qoe: number } => c.qoe != null)),
      segments,
      incidentLog: incidents.map((i) => ({ start: i.start, severity: i.severity })),
      governorates,
      // With no weak site, the customers counted are all those of the governorate below the threshold.
      decision: { governorateId: worst.id, sites: worstSites.length, customers: worstSites.length ? worstSites.reduce((s, x) => s + x.under65, 0) : worst.under65, cause: worst.cause },
    }
  },
}

export const overviewService: OverviewService = { get: async () => overviewQueries.get() }

// ------------------------------------------------------------------------------ prepared answers
/** No AI service is connected: each question has a calculation, and its sources are stated. */
const answers: Record<InsightId, () => InsightAnswer> = {
  churnGovernorates() {
    const churn = churnQueries.overview()
    const top = churn.byGovernorate.slice(0, 5)
    const national = churn.meanProbability
    return {
      id: 'churnGovernorates',
      params: { gov: top[0].key, value: round(top[0].meanProbability * 100), ratio: round(top[0].meanProbability / national) },
      metrics: [
        { key: 'highRiskCustomers', value: churn.high, format: 'integer' },
        { key: 'nationalMeanRisk', value: national, format: 'risk' },
        { key: 'topMeanRisk', value: top[0].meanProbability, format: 'risk' },
      ],
      table: top.map((g) => ({ label: g.key, labelType: 'governorate', value: g.meanProbability, format: 'risk', href: `/map/${g.key}` })),
      sources: [{ dataset: 'churnScores', rows: churn.total }],
      href: '/churn',
    }
  },
  sitesAttention() {
    const sites = actionQueries.sites(5)
    // With no affected customer anywhere there is no ranking: name the weakest site instead.
    const first = sites[0] ?? [...networkQueries.sites({})].sort((a, b) => a.state.health - b.state.health).map((s) => ({ governorateId: s.governorateId, token: s.id }))[0]
    const national = networkQueries.scope({ level: 'national', id: 'tn' }, {})
    return {
      id: 'sitesAttention',
      params: { count: national.sitesAtRisk, gov: first.governorateId, token: first.token },
      metrics: [
        { key: 'sitesAtRisk', value: national.sitesAtRisk, format: 'integer' },
        { key: 'openIncidents', value: national.openIncidents, format: 'integer' },
        { key: 'networkHealth', value: national.health ?? 0, format: 'score' },
      ],
      table: sites.map((s) => ({ label: s.token, labelType: 'site', value: s.priority, format: 'decimal', href: s.href })),
      sources: [
        { dataset: 'siteKpis', rows: national.sites },
        { dataset: 'incidents', rows: getWorld().incidents.length },
      ],
      href: '/actions',
    }
  },
  qoeDrivers() {
    const qoe = qoeQueries.overview()
    const worst = [...qoe.components].sort((a, b) => b.pointsLost - a.pointsLost).slice(0, 5)
    return {
      id: 'qoeDrivers',
      params: { factor: worst[0]?.id ?? 'site', points: worst[0]?.pointsLost ?? 0 },
      metrics: [
        { key: 'avgQoe', value: qoe.average, format: 'score' },
        { key: 'customersUnder65', value: qoe.bands.severe + qoe.bands.critical, format: 'integer' },
        { key: 'evaluated', value: qoe.evaluated, format: 'integer' },
      ],
      table: worst.map((f) => ({ label: f.id, labelType: 'component', value: f.pointsLost, format: 'points', href: '/qoe' })),
      sources: [{ dataset: 'qoeScores', rows: qoe.evaluated }],
      href: '/qoe',
    }
  },
  priorityCustomers() {
    const list = actionQueries.customers(5)
    const churn = churnQueries.overview()
    return {
      id: 'priorityCustomers',
      params: { token: list[0].token, count: churn.high },
      metrics: [
        { key: 'highRiskCustomers', value: churn.high, format: 'integer' },
        { key: 'mediumRiskCustomers', value: churn.medium, format: 'integer' },
        { key: 'topRisk', value: list[0].metric.value, format: 'risk' },
      ],
      table: list.map((c) => ({ label: c.token, labelType: 'token', value: c.metric.value, format: 'risk', href: c.href })),
      sources: [
        { dataset: 'churnScores', rows: churn.total },
        { dataset: 'qoeScores', rows: qoeQueries.overview().evaluated },
      ],
      href: '/actions',
    }
  },
  mobileVsMaxbox() {
    const churn = churnQueries.overview()
    const qoe = qoeQueries.overview()
    const [mobile, maxbox] = qoe.byProduct
    const [mobileChurn, maxboxChurn] = churn.byProduct
    return {
      id: 'mobileVsMaxbox',
      params: { mobile: mobile.average, maxbox: maxbox.average },
      metrics: [
        { key: 'mobileRisk', value: mobileChurn.meanProbability, format: 'risk' },
        { key: 'maxboxRisk', value: maxboxChurn.meanProbability, format: 'risk' },
        { key: 'avgQoe', value: qoe.average, format: 'score' },
      ],
      table: [
        { label: 'mobile', labelType: 'product', value: mobile.shareUnder65, format: 'percent', href: '/qoe' },
        { label: 'maxbox', labelType: 'product', value: maxbox.shareUnder65, format: 'percent', href: '/qoe' },
      ],
      sources: [
        { dataset: 'churnScores', rows: churn.total },
        { dataset: 'qoeScores', rows: qoe.evaluated },
      ],
      href: '/churn',
    }
  },
}

export const insightService: InsightService = { answer: async (id) => answers[id]() }

// ------------------------------------------------------------------------------- notifications
export const notificationService: NotificationService = {
  async list() {
    const { incidents, siteById, customers } = getWorld()
    const siteHref = (id: string) => {
      const site = siteById.get(id)!
      return `/map/${site.governorateId}/${site.delegationId.split('.')[1]}/${site.id}`
    }
    const open: NotificationItem[] = incidents
      .filter((i) => i.status === 'open' && i.severity !== 'minor')
      .slice(-3)
      .reverse()
      .map((i) => ({
        id: i.id,
        type: 'incident',
        tone: i.severity === 'critical' ? 'critical' : 'warning',
        params: { severity: i.severity, site: i.siteIds[0], gov: i.governorateId },
        at: i.start,
        href: siteHref(i.siteIds[0]),
      }))
    const high = customers.filter((c) => c.risk === 'high').length
    return [...open, { id: 'churn-scores', type: 'churn', tone: 'info', params: { count: high }, at: new Date(NOW - 3 * 3_600_000).toISOString(), href: '/churn' }]
  },
}
