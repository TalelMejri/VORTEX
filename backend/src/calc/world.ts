/** Everything the server loaded from the data step, held in memory. */
import type { Contact, Customer, Incident, Site } from '../contract/schemas'
import type { Reference } from '../contract/types'

export interface World {
  /** Sites with radio indicators: the ones drawn and averaged. */
  sites: Site[]
  /** Every site, including those without indicators, so that any customer's home site resolves. */
  siteById: Map<string, Site>
  /** Health of each site over the last four weeks, newest first. */
  weeklyHealth: Map<string, (number | null)[]>
  customers: Customer[]
  customerById: Map<string, Customer>
  contacts: Contact[]
  incidents: Incident[]
  /** Monthly data use per customer. */
  activity: Map<string, number[]>
  history: { date: string; health: number; incidents: number }[]
  formula: Reference['formula']
}

let current: World | null = null

export const setWorld = (world: World) => {
  current = world
}

export const getWorld = (): World => {
  if (!current) throw new Error('no data loaded')
  return current
}
