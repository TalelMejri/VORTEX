/** Administrative geography (geoBoundaries, ODbL). */
import index from './geo-index.json'

export interface Governorate {
  id: string
  name: string
  ar: string
  center: [number, number]
  box: [number, number, number, number]
}

export interface Delegation {
  id: string
  governorateId: string
  name: string
  ar: string
  center: [number, number]
  box: [number, number, number, number]
}

const NAMES: Record<string, [name: string, ar: string]> = {
  tunis: ['Tunis', 'تونس'],
  ariana: ['Ariana', 'أريانة'],
  'ben-arous': ['Ben Arous', 'بن عروس'],
  manouba: ['Manouba', 'منوبة'],
  nabeul: ['Nabeul', 'نابل'],
  zaghouan: ['Zaghouan', 'زغوان'],
  bizerte: ['Bizerte', 'بنزرت'],
  beja: ['Béja', 'باجة'],
  jendouba: ['Jendouba', 'جندوبة'],
  kef: ['Le Kef', 'الكاف'],
  siliana: ['Siliana', 'سليانة'],
  sousse: ['Sousse', 'سوسة'],
  monastir: ['Monastir', 'المنستير'],
  mahdia: ['Mahdia', 'المهدية'],
  sfax: ['Sfax', 'صفاقس'],
  kairouan: ['Kairouan', 'القيروان'],
  kasserine: ['Kasserine', 'القصرين'],
  'sidi-bouzid': ['Sidi Bouzid', 'سيدي بوزيد'],
  gabes: ['Gabès', 'قابس'],
  medenine: ['Médenine', 'مدنين'],
  tataouine: ['Tataouine', 'تطاوين'],
  gafsa: ['Gafsa', 'قفصة'],
  tozeur: ['Tozeur', 'توزر'],
  kebili: ['Kébili', 'قبلي'],
}

export const GOVERNORATES: Governorate[] = index.governorates.map((g) => {
  const [name, ar] = NAMES[g.id]
  return { id: g.id, name, ar, center: g.center as [number, number], box: g.box as Governorate['box'] }
})

export const DELEGATIONS: Delegation[] = index.delegations.map((d) => ({
  id: d.id,
  governorateId: d.gov,
  name: d.name,
  ar: d.ar,
  center: d.center as [number, number],
  box: d.box as Delegation['box'],
}))

export const governorateById = new Map(GOVERNORATES.map((g) => [g.id, g]))
export const delegationById = new Map(DELEGATIONS.map((d) => [d.id, d]))
