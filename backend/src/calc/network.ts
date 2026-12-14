/** One function produces the figures for every level of the map, from the country to a single site. */
import { DELEGATIONS, GOVERNORATES } from '../contract/reference'
import type { Cause, Customer, Incident, KpiId, Site, Technology, Usage } from '../contract/schemas'
import { ACTION_THRESHOLD, KPI_DEFS, bandOf, gradeKpi, type Band } from '../contract/score'
import type { DegradedKpi, NetworkFilters, NetworkService, Scope, ScopeStats, SiteView } from '../contract/types'
import { getWorld } from './world'

export const round = (v: number, d = 1) => Math.round(v * 10 ** d) / 10 ** d
export const mean = (values: number[]) => (values.length ? values.reduce((s, v) => s + v, 0) / values.length : null)
export const emptyBands = (): Record<Band, number> => ({ excellent: 0, good: 0, degraded: 0, severe: 0, critical: 0, na: 0 })

export const groupBy = <T>(items: T[], key: (item: T) => string): Map<string, T[]> => {
  const map = new Map<string, T[]>()
  for (const item of items) {
    const k = key(item)
    const list = map.get(k)
    if (list) list.push(item)
    else map.set(k, [item])
  }
  return map
}

const matchesCustomer = (c: Customer, f: NetworkFilters) =>
  (!f.product || f.product === 'all' || c.product === f.product) &&
  (!f.offerType || f.offerType === 'all' || c.offerType === f.offerType) &&
  (!f.segment || f.segment === 'all' || c.segment === f.segment) &&
  (!f.usage || f.usage === 'all' || c.usage === f.usage)

const matchesSite = (s: Site, f: NetworkFilters) => !f.technology || f.technology === 'all' || s.technologies.includes(f.technology)

/** Customers that satisfy the filters, restricted to sites carrying the selected technology. */
export const filteredCustomers = (filters: NetworkFilters) => {
  const { customers, siteById } = getWorld()
  const technology = filters.technology && filters.technology !== 'all' ? filters.technology : null
  return customers.filter((c) => matchesCustomer(c, filters) && (!technology || siteById.get(c.siteId)!.technologies.includes(technology)))
}

export const inScope = (scope: Scope) => (item: { governorateId: string; delegationId: string; siteId?: string; id: string }) =>
  scope.level === 'national' ||
  (scope.level === 'governorate' && item.governorateId === scope.id) ||
  (scope.level === 'delegation' && item.delegationId === scope.id) ||
  (scope.level === 'site' && (item.siteId ?? item.id) === scope.id)

const sitePriority = (under65: number, health: number, weeks: number) => round((under65 * (100 - health) * (1 + weeks / 4)) / 100, 1)

export const viewSites = (sites: Site[], customersBySite: Map<string, Customer[]>): SiteView[] =>
  sites.map((site) => {
    const list = customersBySite.get(site.id) ?? []
    let evaluated = 0
    let under65 = 0
    let highRisk = 0
    let sum = 0
    for (const c of list) {
      if (c.risk === 'high') highRisk++
      if (c.qoe == null) continue
      evaluated++
      sum += c.qoe
      if (c.qoe < ACTION_THRESHOLD) under65++
    }
    return {
      ...site,
      customers: list.length,
      evaluated,
      under65,
      highRisk,
      avgQoe: evaluated ? round(sum / evaluated) : null,
      priority: sitePriority(under65, site.state.health, site.weeksDegraded),
    }
  })

const degradedKpisOf = (sites: SiteView[]): DegradedKpi[] =>
  (Object.keys(KPI_DEFS) as KpiId[])
    .map((id) => {
      const affected = sites.filter((s) => s.kpis[id] != null && gradeKpi(s.kpis[id]!, KPI_DEFS[id]) !== 'good')
      const value = mean(affected.map((s) => s.kpis[id]!))
      return value == null
        ? null
        : { id, value: round(value, KPI_DEFS[id].decimals), sites: affected.length, severity: gradeKpi(value, KPI_DEFS[id]) === 'bad' ? ('bad' as const) : ('degraded' as const) }
    })
    .filter((v) => v !== null)
    .sort((a, b) => (a.severity === b.severity ? b.sites - a.sites : a.severity === 'bad' ? -1 : 1))
    .slice(0, 4)

const dominantCause = (sites: SiteView[]): Cause => {
  const affected = sites.filter((s) => s.cause !== 'none' && s.state.health < 80)
  if (!affected.length) return 'none'
  const weights = new Map<Cause, number>()
  for (const s of affected) weights.set(s.cause, (weights.get(s.cause) ?? 0) + s.under65 + 1)
  return [...weights].sort((a, b) => b[1] - a[1])[0][0]
}

export const computeStats = (scope: Scope, customers: Customer[], sites: SiteView[], incidents: Incident[]): ScopeStats => {
  const bands = emptyBands()
  const impactedByUsage: Record<Usage, number> = { voice: 0, data: 0, mixed: 0 }
  let evaluated = 0
  let under65 = 0
  let sum = 0
  let highRisk = 0
  let mediumRisk = 0
  let churn = 0
  for (const c of customers) {
    bands[bandOf(c.qoe)]++
    churn += c.churnProbability
    if (c.risk === 'high') highRisk++
    else if (c.risk === 'medium') mediumRisk++
    if (c.qoe == null) continue
    evaluated++
    sum += c.qoe
    if (c.qoe < ACTION_THRESHOLD) {
      under65++
      impactedByUsage[c.usage]++
    }
  }
  const siteIds = new Set(sites.map((s) => s.id))
  const weightTotal = sites.reduce((s, x) => s + x.customers + 1, 0)
  const techMix: Record<Technology, number> = { '2G': 0, '3G': 0, '4G': 0, '5G': 0 }
  for (const s of sites) for (const t of s.technologies) techMix[t]++
  const own = incidents.filter((i) => i.siteIds.some((id) => siteIds.has(id)))

  return {
    level: scope.level,
    id: scope.id,
    customers: customers.length,
    evaluated,
    avgQoe: evaluated ? round(sum / evaluated) : null,
    under65,
    shareUnder65: evaluated ? under65 / evaluated : null,
    bands,
    highRisk,
    mediumRisk,
    lowRisk: customers.length - highRisk - mediumRisk,
    highRiskShare: customers.length ? highRisk / customers.length : 0,
    meanChurn: customers.length ? churn / customers.length : 0,
    sites: sites.length,
    sitesAtRisk: sites.filter((s) => s.state.health < ACTION_THRESHOLD).length,
    health: sites.length ? round(sites.reduce((s, x) => s + x.state.health * (x.customers + 1), 0) / weightTotal) : null,
    degradation: sites.length ? sites.reduce((s, x) => s + x.state.degradation, 0) / sites.length : 0,
    openIncidents: own.filter((i) => i.status === 'open').length,
    techMix,
    impactedByUsage,
    degradedKpis: degradedKpisOf(sites),
    cause: dominantCause(sites),
    recurrenceWeeks: Math.max(0, ...sites.filter((s) => s.state.health < 80).map((s) => s.weeksDegraded)),
    worstSites: [...sites].sort((a, b) => b.priority - a.priority || a.state.health - b.state.health).slice(0, 5),
    recentIncidents: [...own].sort((a, b) => b.start.localeCompare(a.start)).slice(0, 5),
  }
}

const prepare = (filters: NetworkFilters) => {
  const customers = filteredCustomers(filters)
  const sites = viewSites(getWorld().sites.filter((s) => matchesSite(s, filters)), groupBy(customers, (c) => c.siteId))
  return { customers, sites }
}

export const networkQueries = {
  sites: (filters: NetworkFilters): SiteView[] => prepare(filters).sites,
  regions(level: 'governorate' | 'delegation', parentId: string | null, filters: NetworkFilters): ScopeStats[] {
    const { customers, sites } = prepare(filters)
    const key = level === 'governorate' ? 'governorateId' : 'delegationId'
    const byCustomer = groupBy(customers, (c) => c[key])
    const bySite = groupBy(sites, (s) => s[key])
    const ids = level === 'governorate' ? GOVERNORATES.map((g) => g.id) : DELEGATIONS.filter((d) => !parentId || d.governorateId === parentId).map((d) => d.id)
    return ids.map((id) => computeStats({ level, id }, byCustomer.get(id) ?? [], bySite.get(id) ?? [], getWorld().incidents))
  },
  scope(scope: Scope, filters: NetworkFilters): ScopeStats {
    const { customers, sites } = prepare(filters)
    return computeStats(scope, customers.filter(inScope(scope)), sites.filter(inScope(scope)), getWorld().incidents)
  },
}

export const networkService: NetworkService = {
  getSites: async (filters) => networkQueries.sites(filters),
  getRegions: async (level, parentId, filters) => networkQueries.regions(level, parentId, filters),
  getScope: async (scope, filters) => networkQueries.scope(scope, filters),
  getIncidents: async () => [...getWorld().incidents].reverse(),
}
