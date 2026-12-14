/**
 * The likely reason for a customer's next contact, found by counting: their own most frequent recorded
 * code, or else the most frequent code among customers with the same product and home-site condition.
 * No model and no confidence score: the counts are shown, with how often the same rule was right when
 * each customer's latest contact was hidden from it.
 */
import type { Contact, Customer } from '../contract/schemas'
import type { NextContact } from '../contract/types'
import { getWorld, type World } from './world'

type Counts = Map<string, number>

/** Most frequent code of a list given oldest first; on a tie, the most recent one. */
const topOf = (list: Contact[]) => {
  const counts: Counts = new Map()
  let best = ''
  for (const { code } of list) {
    counts.set(code, (counts.get(code) ?? 0) + 1)
    if (counts.get(code)! >= (counts.get(best) ?? 0)) best = code
  }
  return { code: best, matches: counts.get(best) ?? 0, total: list.length }
}

const build = (world: World) => {
  const groupOf = (c: Customer) => `${c.product}|${world.siteById.get(c.siteId)?.cause ?? 'none'}`
  const own = new Map<string, Contact[]>()
  for (const contact of [...world.contacts].sort((a, b) => a.date.localeCompare(b.date))) {
    if (contact.predicted) continue
    const list = own.get(contact.customerId)
    if (list) list.push(contact)
    else own.set(contact.customerId, [contact])
  }

  const collect = (contactsOf: (list: Contact[]) => Contact[]) => {
    const groups = new Map<string, Contact[]>()
    const all: Contact[] = []
    for (const [id, list] of own) {
      const customer = world.customerById.get(id)
      if (!customer) continue
      const key = groupOf(customer)
      const group = groups.get(key) ?? []
      for (const contact of contactsOf(list)) {
        group.push(contact)
        all.push(contact)
      }
      groups.set(key, group)
    }
    return { groups, all }
  }

  // The test: hide each customer's latest contact, guess it from everything else.
  const earlier = collect((list) => list.slice(0, -1))
  const groupTop = new Map([...earlier.groups].map(([key, list]) => [key, topOf(list).code]))
  const commonest = topOf(earlier.all).code
  let tested = 0
  let hits = 0
  let baselineHits = 0
  for (const [id, list] of own) {
    const customer = world.customerById.get(id)
    if (!customer) continue
    const truth = list[list.length - 1]!.code
    const before = list.slice(0, -1)
    const guess = before.length ? topOf(before).code : groupTop.get(groupOf(customer)) || commonest
    tested++
    if (guess === truth) hits++
    if (commonest === truth) baselineHits++
  }

  const groups = new Map([...collect((list) => list).groups].map(([key, list]) => [key, topOf(list)]))
  const test = { tested, hitRate: tested ? hits / tested : 0, baseline: tested ? baselineHits / tested : 0 }
  return { own, groups, groupOf, test }
}

let cache: { world: World; model: ReturnType<typeof build> } | null = null

export const nextContactOf = (customer: Customer): NextContact | null => {
  const world = getWorld()
  if (cache?.world !== world) cache = { world, model: build(world) }
  const { own, groups, groupOf, test } = cache.model
  const history = own.get(customer.id)
  if (history) return { ...topOf(history), basis: 'own', test }
  const similar = groups.get(groupOf(customer))
  return similar?.total ? { ...similar, basis: 'group', test } : null
}
