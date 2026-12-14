/** Reads the tables written by data/etl.py into memory and derives what each call needs. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { setNow } from '../contract/reference'
import type { Cause, Contact, Customer, Incident, KpiId, Site, SiteState, Technology } from '../contract/schemas'
import { KPI_DEFS, gradeKpi, normalise, riskOf } from '../contract/score'
import type { Reference } from '../contract/types'
import { priorityOf, reasonOf } from '../calc/decisions'
import type { World } from '../calc/world'

type Kpis = Partial<Record<KpiId, number>>

const entries = (kpis: Kpis) => (Object.keys(KPI_DEFS) as KpiId[]).filter((id) => kpis[id] != null).map((id) => [kpis[id]!, KPI_DEFS[id]] as const)

/** Weighted mean of the normalised indicators the network files provide. */
export const healthOf = (kpis: Kpis): number => {
  const present = entries(kpis)
  const weight = present.reduce((s, [, def]) => s + def.weight, 0)
  return weight ? Math.round((present.reduce((s, [value, def]) => s + normalise(value, def) * def.weight, 0) / weight) * 10) / 10 : 0
}

/** Weighted share of indicators outside their "good" threshold. */
const degradationOf = (kpis: Kpis): number => {
  const present = entries(kpis)
  const weight = present.reduce((s, [, def]) => s + def.weight, 0)
  return weight ? Math.round((present.reduce((s, [value, def]) => s + (normalise(value, def) < 80 - 1e-9 ? def.weight : 0), 0) / weight) * 1000) / 1000 : 0
}

const causeOf = (kpis: Kpis): Cause => {
  const grade = (id: KpiId) => (kpis[id] == null ? 'good' : gradeKpi(kpis[id]!, KPI_DEFS[id]))
  if (grade('prbLoad') !== 'good' || grade('dlThroughput') === 'bad') return 'congestion'
  if (grade('interference') !== 'good') return 'interference'
  if (grade('setupSuccess') === 'bad' || grade('dropRate') === 'bad') return 'availability'
  if (grade('cqi') !== 'good' || grade('ulThroughput') === 'bad') return 'coverage'
  return 'none'
}

export const loadWorld = (folder: string): { world: World; reference: Reference } => {
  const read = <T>(name: string): T => JSON.parse(readFileSync(join(folder, `${name}.json`), 'utf8')) as T
  const reference = read<Reference>('meta')
  setNow(reference.asOf)
  const incidents = read<Incident[]>('incidents')
  const weekly = read<Record<string, Kpis[]>>('kpis')

  const openBySite = new Map<string, number>()
  for (const i of incidents) if (i.status === 'open') for (const id of i.siteIds) openBySite.set(id, (openBySite.get(id) ?? 0) + 1)

  const weeklyHealth = new Map<string, (number | null)[]>()
  const measured: Site[] = []
  const every = read<{ id: string; governorateId: string; delegationId: string; position: [number, number]; technologies: Technology[] }[]>('sites').map((seed): Site => {
    const weeks = weekly[seed.id] ?? []
    const now = weeks.find((w) => Object.keys(w).length) ?? {}
    const state: SiteState = { health: healthOf(now), degradation: degradationOf(now), openIncidents: openBySite.get(seed.id) ?? 0 }
    const history = weeks.map((w) => (Object.keys(w).length ? healthOf(w) : null))
    weeklyHealth.set(seed.id, history)
    const known = Object.keys(now).length > 0
    const site: Site = { ...seed, kpis: now, cause: known ? causeOf(now) : 'none', weeksDegraded: history.filter((h) => h != null && h < 75).length, state }
    if (known) measured.push(site)
    return site
  })
  const siteById = new Map(every.map((s) => [s.id, s]))

  const rawContacts = read<(Omit<Contact, 'context' | 'predicted'> & { confidence: number })[]>('contacts')
  const contactCount = new Map<string, number>()
  for (const c of rawContacts) contactCount.set(c.customerId, (contactCount.get(c.customerId) ?? 0) + 1)
  const contacts = rawContacts.map(({ confidence, ...c }): Contact => ({ ...c, predicted: !confidence, context: siteById.get(c.siteId)?.cause ?? 'none' }))

  const activity = new Map<string, number[]>()
  const customers = read<(Omit<Customer, 'risk' | 'reason' | 'priority'> & { activity: number[] })[]>('customers').map(({ activity: months, ...rest }): Customer => {
    activity.set(rest.id, months)
    const customer = { ...rest, risk: riskOf(rest.churnProbability) }
    return { ...customer, reason: reasonOf(customer, contactCount.get(rest.id) ?? 0, siteById.get(rest.siteId)?.state.health ?? 100), priority: priorityOf(customer) }
  })

  const started = new Map<string, number>()
  for (const i of incidents) started.set(i.start.slice(0, 10), (started.get(i.start.slice(0, 10)) ?? 0) + 1)
  const history = read<(Kpis & { date: string })[]>('history').map(({ date, ...kpis }) => ({ date, health: healthOf(kpis), incidents: started.get(date) ?? 0 }))

  return {
    reference,
    world: {
      sites: measured,
      siteById,
      weeklyHealth,
      customers,
      customerById: new Map(customers.map((c) => [c.id, c])),
      contacts,
      incidents,
      activity,
      history,
      formula: reference.formula,
    },
  }
}
