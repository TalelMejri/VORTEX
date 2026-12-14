/** Customers and the three model results: churn (T1), contact typology (T2), experience (T3). */
import { GOVERNORATES, OBSERVED_MONTHS } from '../contract/reference'
import type { Contact, Customer, Family, Product } from '../contract/schemas'
import { ACTION_THRESHOLD, BANDS, bandOf } from '../contract/score'
import type { Breakdown, ChurnOverview, ChurnService, ComponentStat, CustomerService, QoeOverview, QoeService, TypologyOverview, TypologyService } from '../contract/types'
import { emptyBands, filteredCustomers, groupBy, inScope, round, viewSites } from './network'
import { nextContactOf } from './next'
import { getWorld } from './world'

export const customerService: CustomerService = {
  async list(scope, filters = {}) {
    const customers = filteredCustomers(filters)
    return scope ? customers.filter(inScope(scope)) : customers
  },
  async getProfile(id) {
    const world = getWorld()
    const customer = world.customerById.get(id)
    if (!customer) return null
    const [site] = viewSites([world.siteById.get(customer.siteId)!], groupBy(world.customers, (c) => c.siteId))
    return {
      customer,
      site,
      activity: world.activity.get(id) ?? [],
      contacts: world.contacts.filter((c) => c.customerId === id),
      incidents: world.incidents.filter((i) => i.siteIds.includes(customer.siteId)).reverse(),
      nextContact: nextContactOf(customer),
    }
  },
  async search(query, limit = 8) {
    const q = query.trim().toLowerCase()
    const out: Customer[] = []
    if (!q) return out
    for (const c of getWorld().customers) {
      if (c.id.toLowerCase().includes(q)) out.push(c)
      if (out.length >= limit) break
    }
    return out
  },
}

// ------------------------------------------------------------------------------------------ churn
const TENURE_BUCKETS = ['0-6', '7-12', '13-24', '25-48', '49+'] as const
const tenureBucket = (m: number) => (m <= 6 ? '0-6' : m <= 12 ? '7-12' : m <= 24 ? '13-24' : m <= 48 ? '25-48' : '49+')

const breakdown = (key: string, list: Customer[]): Breakdown => {
  let high = 0
  let medium = 0
  let sum = 0
  for (const c of list) {
    if (c.risk === 'high') high++
    else if (c.risk === 'medium') medium++
    sum += c.churnProbability
  }
  return { key, count: list.length, high, medium, low: list.length - high - medium, meanProbability: list.length ? sum / list.length : 0 }
}

const byKey = (customers: Customer[], key: (c: Customer) => string, keys?: readonly string[]) => {
  const groups = groupBy(customers, key)
  return (keys ?? [...groups.keys()]).map((k) => breakdown(k, groups.get(k) ?? []))
}

export const churnQueries = {
  /** Observed share of lines inactive or boxes suspended in each month. */
  monthly(): ChurnOverview['monthly'] {
    const { customers } = getWorld()
    const mobile = customers.filter((c) => c.product === 'mobile')
    const maxbox = customers.filter((c) => c.product === 'maxbox')
    const observed = (list: Customer[], month: number) => list.filter((c) => c.churnedMonths.includes(month)).length / Math.max(1, list.length)
    return Array.from({ length: OBSERVED_MONTHS }, (_, month) => ({ month, mobile: observed(mobile, month), maxbox: observed(maxbox, month) }))
  },
  overview(): ChurnOverview {
    const { customers } = getWorld()
    const all = breakdown('all', customers)
    const distribution = Array.from({ length: 10 }, (_, i) => ({ from: i * 10, to: (i + 1) * 10, mobile: 0, maxbox: 0 }))
    for (const c of customers) distribution[Math.min(9, Math.floor(c.churnProbability * 10))][c.product]++
    return {
      total: all.count,
      high: all.high,
      medium: all.medium,
      low: all.low,
      meanProbability: all.meanProbability,
      distribution,
      byProduct: byKey(customers, (c) => c.product, ['mobile', 'maxbox']),
      byOffer: byKey(customers, (c) => c.offer).sort((a, b) => b.meanProbability - a.meanProbability),
      byTenure: byKey(customers, (c) => tenureBucket(c.tenureMonths), TENURE_BUCKETS),
      byGovernorate: byKey(customers, (c) => c.governorateId, GOVERNORATES.map((g) => g.id)).sort((a, b) => b.meanProbability - a.meanProbability),
      monthly: churnQueries.monthly(),
    }
  },
}

export const churnService: ChurnService = { getOverview: async () => churnQueries.overview() }

// --------------------------------------------------------------------------------------- typology
const FAMILIES: Family[] = ['technical', 'commercial', 'cancellation']

const split = (list: Contact[]) => ({
  technical: list.filter((c) => c.family === 'technical').length,
  commercial: list.filter((c) => c.family === 'commercial').length,
  cancellation: list.filter((c) => c.family === 'cancellation').length,
})

export const typologyQueries = {
  overview(): TypologyOverview {
    const { contacts } = getWorld()
    const byCode = groupBy(contacts, (c) => c.code)
    const byMonth = groupBy(contacts, (c) => c.date.slice(0, 7))
    const byGov = groupBy(contacts, (c) => c.governorateId)
    // The last five complete months the data holds.
    const months = [...byMonth.keys()].sort().filter((m) => m < '2026-12').slice(-5)
    return {
      total: contacts.length,
      byFamily: FAMILIES.map((family) => ({ family, count: contacts.filter((c) => c.family === family).length })),
      topCodes: [...byCode].map(([code, list]) => ({ code, family: list[0].family, count: list.length })).sort((a, b) => b.count - a.count),
      monthly: months.map((month) => ({ month: `${month}-01`, ...split(byMonth.get(month) ?? []) })),
      byProduct: (['mobile', 'maxbox'] as const).map((product) => ({ product, ...split(contacts.filter((c) => c.product === product)) })),
      byGovernorate: GOVERNORATES.map((g) => ({ governorateId: g.id, ...split(byGov.get(g.id) ?? []) })),
    }
  },
}

export const typologyService: TypologyService = {
  getOverview: async () => typologyQueries.overview(),
  listContacts: async () => getWorld().contacts,
}

// ------------------------------------------------------------------------------------- experience
type Scored = Customer & { qoe: number }

const summary = (list: Scored[]) => ({
  average: list.length ? round(list.reduce((s, c) => s + c.qoe, 0) / list.length) : 0,
  shareUnder65: list.length ? list.filter((c) => c.qoe < ACTION_THRESHOLD).length / list.length : 0,
})

/** For each T3 component: its weight, its average note, and the points it costs a customer on average. */
const componentStats = (scored: Scored[]): ComponentStat[] => {
  const formula = getWorld().formula
  if (!formula) return []
  const totals = new Map<string, { n: number; note: number; weight: number; lost: number; poor: number; poorNote: number }>()
  for (const c of scored) {
    if (!c.components) continue
    const weights = formula.weights[c.product]
    const present = Object.keys(weights).filter((id) => weights[id] > 0 && c.components![id] != null)
    const total = present.reduce((s, id) => s + weights[id], 0)
    for (const id of present) {
      const t = totals.get(id) ?? { n: 0, note: 0, weight: 0, lost: 0, poor: 0, poorNote: 0 }
      const share = weights[id] / total
      const note = c.components[id]
      t.n++
      t.note += note
      t.weight += share
      t.lost += share * (100 - note)
      if (c.qoe < ACTION_THRESHOLD) {
        t.poor++
        t.poorNote += note
      }
      totals.set(id, t)
    }
  }
  return [...totals]
    .map(([id, t]) => ({ id, weight: round(t.weight / t.n, 3), national: round(t.note / t.n), impacted: t.poor ? round(t.poorNote / t.poor) : 0, pointsLost: round(t.lost / t.n, 2) }))
    .sort((a, b) => b.weight - a.weight)
}

export const qoeQueries = {
  histogram(scored: Scored[]): QoeOverview['histogram'] {
    const bins = Array.from({ length: 20 }, (_, i) => ({ from: i * 5, to: (i + 1) * 5, count: 0 }))
    for (const c of scored) bins[Math.min(19, Math.floor(c.qoe / 5))].count++
    return bins
  },
  overview(): QoeOverview {
    const { customers } = getWorld()
    const scored = customers.filter((c): c is Scored => c.qoe != null)
    const bands = emptyBands()
    for (const c of customers) bands[bandOf(c.qoe)]++
    const byGov = groupBy(scored, (c) => c.governorateId)
    return {
      average: summary(scored).average,
      evaluated: scored.length,
      notEvaluated: customers.length - scored.length,
      bands,
      histogram: qoeQueries.histogram(scored),
      byProduct: (['mobile', 'maxbox'] as Product[]).map((product) => ({ product, ...summary(scored.filter((c) => c.product === product)) })),
      byGovernorate: GOVERNORATES.map((g) => ({ governorateId: g.id, ...summary(byGov.get(g.id) ?? []) }))
        .filter((g) => byGov.has(g.governorateId))
        .sort((a, b) => a.average - b.average),
      churnByBand: BANDS.map((band) => {
        const list = customers.filter((c) => bandOf(c.qoe) === band)
        return { band, count: list.length, churnRate: list.length ? list.filter((c) => c.risk === 'high').length / list.length : 0 }
      }),
      components: componentStats(scored),
    }
  },
}

export const qoeService: QoeService = { getOverview: async () => qoeQueries.overview() }
