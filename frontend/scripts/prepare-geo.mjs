// Turns geoBoundaries (ODbL) ADM1/ADM2 GeoJSON into the files VORTEX ships.
// Usage: node scripts/prepare-geo.mjs <directory containing ADM1.geojson and ADM2.geojson>
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const rawDir = process.argv[2]
if (!rawDir) {
  console.error('Usage: node scripts/prepare-geo.mjs <raw-geojson-directory>')
  process.exit(1)
}

const read = (name) => JSON.parse(readFileSync(join(rawDir, name), 'utf8'))
const namesFile = join(root, 'scripts', 'delegation-names.json')
const names = existsSync(namesFile) ? JSON.parse(readFileSync(namesFile, 'utf8')) : { latin: {}, arabic: {} }
// Latin names are listed per governorate, in the order the unnamed delegations appear in the source file.
const queues = Object.fromEntries(Object.entries(names.latin).map(([g, s]) => [g, s.split('|')]))

const slug = (s) =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

const GOVERNORATE_IDS = { 'El Kef': 'kef', 'Le Kef': 'kef', Mannouba: 'manouba' }

const round = (n) => Math.round(n * 1e4) / 1e4
const roundGeometry = (g) => {
  const walk = (c) => (typeof c[0] === 'number' ? [round(c[0]), round(c[1])] : c.map(walk))
  return { type: g.type, coordinates: walk(g.coordinates) }
}

const polygons = (g) => (g.type === 'Polygon' ? [g.coordinates] : g.coordinates)

const inRing = ([x, y], ring) => {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i]
    const [xj, yj] = ring[j]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}
const inGeometry = (p, g) =>
  polygons(g).some(([outer, ...holes]) => inRing(p, outer) && !holes.some((h) => inRing(p, h)))

const ringArea = (ring) =>
  Math.abs(ring.reduce((s, [x, y], i) => {
    const [nx, ny] = ring[(i + 1) % ring.length]
    return s + x * ny - nx * y
  }, 0) / 2)

const largestRing = (g) =>
  polygons(g).map((p) => p[0]).sort((a, b) => ringArea(b) - ringArea(a))[0]

const bbox = (ring) =>
  ring.reduce(([a, b, c, d], [x, y]) => [Math.min(a, x), Math.min(b, y), Math.max(c, x), Math.max(d, y)], [180, 90, -180, -90])

const centroid = (ring) => {
  let a = 0, cx = 0, cy = 0
  for (let i = 0; i < ring.length; i++) {
    const [x0, y0] = ring[i]
    const [x1, y1] = ring[(i + 1) % ring.length]
    const f = x0 * y1 - x1 * y0
    a += f
    cx += (x0 + x1) * f
    cy += (y0 + y1) * f
  }
  return [cx / (3 * a), cy / (3 * a)]
}

const interiorPoint = (geometry) => {
  const c = centroid(largestRing(geometry))
  if (inGeometry(c, geometry)) return c
  // A concave outline: take the middle of a vertex and the centroid that falls inside it.
  const inside = largestRing(geometry).map(([x, y]) => [(x + c[0]) / 2, (y + c[1]) / 2]).find((p) => inGeometry(p, geometry))
  return inside ?? c
}

const adm1 = read('ADM1.geojson').features.map((f) => {
  const latin = f.properties.shapeName
  const id = GOVERNORATE_IDS[latin] ?? slug(latin)
  const geometry = roundGeometry(f.geometry)
  return { id, geometry, center: interiorPoint(geometry), box: bbox(largestRing(geometry)) }
})

const seen = new Map()
const adm2 = read('ADM2.geojson').features.map((f) => {
  const raw = f.properties.shapeName.replace(/[\u200e\u200f\u202a-\u202e]/g, '').trim()
  const geometry = roundGeometry(f.geometry)
  const center = interiorPoint(geometry)
  const gov =
    adm1.find((g) => inGeometry(center, g.geometry)) ??
    [...adm1].sort(
      (a, b) => Math.hypot(a.center[0] - center[0], a.center[1] - center[1]) - Math.hypot(b.center[0] - center[0], b.center[1] - center[1]),
    )[0]
  const isLatin = /[A-Za-z]/.test(raw)
  const latin = isLatin ? raw : (queues[gov.id]?.shift() ?? raw)
  const ar = isLatin ? (names.arabic[raw] ?? raw) : raw
  let id = slug(latin) || `delegation-${f.properties.shapeID.slice(0, 6)}`
  const key = `${gov.id}/${id}`
  const n = (seen.get(key) ?? 0) + 1
  seen.set(key, n)
  if (n > 1) id = `${id}-${n}`
  return { id: `${gov.id}.${id}`, gov: gov.id, raw, name: latin, ar, geometry, center, box: bbox(largestRing(geometry)) }
})

mkdirSync(join(root, 'public', 'geo'), { recursive: true })
// The map index belongs to the API contract: copy it to backend/src/contract after regenerating.
mkdirSync(join(root, 'src', 'contract'), { recursive: true })

const collection = (items, props) => ({
  type: 'FeatureCollection',
  features: items.map((i) => ({ type: 'Feature', properties: props(i), geometry: i.geometry })),
})
writeFileSync(join(root, 'public', 'geo', 'governorates.json'), JSON.stringify(collection(adm1, (g) => ({ id: g.id }))))
writeFileSync(join(root, 'public', 'geo', 'delegations.json'), JSON.stringify(collection(adm2, (d) => ({ id: d.id, gov: d.gov }))))
writeFileSync(
  join(root, 'src', 'contract', 'geo-index.json'),
  JSON.stringify({
    governorates: adm1.map((g) => ({ id: g.id, center: g.center.map(round), box: g.box })),
    delegations: adm2.map((d) => ({
      id: d.id,
      gov: d.gov,
      name: d.name,
      ar: d.ar,
      center: d.center.map(round),
      box: d.box,
    })),
  }),
)

const missing = adm2.filter((d) => !/[A-Za-z]/.test(d.name))
console.log(`governorates ${adm1.length}, delegations ${adm2.length}, without Latin name ${missing.length}`)
if (missing.length) {
  const byGov = {}
  for (const d of missing) (byGov[d.gov] ??= []).push(d.raw)
  for (const [g, list] of Object.entries(byGov)) console.log(`${g}: ${list.join('|')}`)
}
const leftovers = Object.entries(queues).filter(([, q]) => q.length)
if (leftovers.length) console.log('unused names:', JSON.stringify(leftovers))
