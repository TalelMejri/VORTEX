/** A self-contained MapLibre style: no tile server, glyphs or sprites, so it works offline. */
import type { ExpressionSpecification, StyleSpecification } from 'maplibre-gl'
import type { ShareBand } from '@/contract/score'

export interface MapColors {
  sea: string
  land: string
  border: string
  ink: string
  brand: string
  churn: string
  good: string
  degraded: string
  severe: string
  critical: string
  share: Record<ShareBand, string>
}

export const readMapColors = (): MapColors => {
  const css = getComputedStyle(document.documentElement)
  const v = (name: string) => css.getPropertyValue(name).trim()
  return {
    sea: v('--map-sea'),
    land: v('--map-land'),
    border: v('--map-border'),
    ink: v('--ink'),
    brand: v('--brand'),
    churn: v('--chart-4'),
    good: v('--band-good'),
    degraded: v('--band-degraded'),
    severe: v('--band-severe'),
    critical: v('--band-critical'),
    share: { low: v('--band-good'), moderate: v('--band-degraded'), high: v('--band-severe'), severe: v('--band-critical'), na: v('--band-na') },
  }
}

export const SITE_CLASSES = { good: 80, degraded: 65, severe: 50 } as const

export const siteColor = (c: MapColors): ExpressionSpecification => ['step', ['get', 'health'], c.critical, SITE_CLASSES.severe, c.severe, SITE_CLASSES.degraded, c.degraded, SITE_CLASSES.good, c.good]

export const siteClassColor = (health: number, c: MapColors) =>
  health >= SITE_CLASSES.good ? c.good : health >= SITE_CLASSES.degraded ? c.degraded : health >= SITE_CLASSES.severe ? c.severe : c.critical

const empty = { type: 'FeatureCollection' as const, features: [] }

export const baseStyle = (c: MapColors): StyleSpecification => ({
  version: 8,
  sources: {
    governorates: { type: 'geojson', data: empty },
    delegations: { type: 'geojson', data: empty },
    sites: {
      type: 'geojson',
      data: empty,
      cluster: true,
      // Wide enough that the rings drawn for two clusters do not cover each other.
      clusterRadius: 44,
      clusterMaxZoom: 7,
      clusterProperties: {
        good: ['+', ['case', ['>=', ['get', 'health'], SITE_CLASSES.good], 1, 0]],
        degraded: ['+', ['case', ['all', ['>=', ['get', 'health'], SITE_CLASSES.degraded], ['<', ['get', 'health'], SITE_CLASSES.good]], 1, 0]],
        severe: ['+', ['case', ['all', ['>=', ['get', 'health'], SITE_CLASSES.severe], ['<', ['get', 'health'], SITE_CLASSES.degraded]], 1, 0]],
        critical: ['+', ['case', ['<', ['get', 'health'], SITE_CLASSES.severe], 1, 0]],
        incidents: ['+', ['get', 'incidents']],
      },
    },
    degradation: { type: 'geojson', data: empty },
    churn: { type: 'geojson', data: empty },
    sectors: { type: 'geojson', data: empty },
  },
  layers: [
    { id: 'sea', type: 'background', paint: { 'background-color': c.sea } },
    { id: 'gov-fill', type: 'fill', source: 'governorates', paint: { 'fill-color': c.land, 'fill-opacity': 1 } },
    { id: 'deleg-fill', type: 'fill', source: 'delegations', filter: ['==', ['get', 'gov'], ''], paint: { 'fill-color': c.land } },
    { id: 'deleg-line', type: 'line', source: 'delegations', filter: ['==', ['get', 'gov'], ''], paint: { 'line-color': c.land, 'line-width': 1 } },
    { id: 'gov-line', type: 'line', source: 'governorates', paint: { 'line-color': c.border, 'line-width': ['interpolate', ['linear'], ['zoom'], 5, 0.7, 10, 1.6] } },
    {
      id: 'degradation',
      type: 'heatmap',
      source: 'degradation',
      paint: {
        'heatmap-weight': ['get', 'degradation'],
        'heatmap-intensity': ['interpolate', ['linear'], ['zoom'], 5, 0.9, 11, 1.8],
        'heatmap-radius': ['interpolate', ['linear'], ['zoom'], 5, 18, 8, 34, 12, 70],
        'heatmap-opacity': 0.82,
        'heatmap-color': ['interpolate', ['linear'], ['heatmap-density'], 0, 'rgba(255,179,71,0)', 0.15, 'rgba(255,179,71,0.35)', 0.45, '#ff8a1f', 0.75, '#e5484d', 1, '#b4256e'],
      },
    },
    {
      id: 'churn',
      type: 'circle',
      source: 'churn',
      paint: {
        'circle-radius': ['interpolate', ['linear'], ['get', 'share'], 0, 3, 0.03, 12, 0.1, 30],
        'circle-color': c.churn,
        'circle-opacity': 0.28,
        'circle-stroke-color': c.churn,
        'circle-stroke-width': 1.75,
      },
    },
    { id: 'selected-zone', type: 'line', source: 'governorates', filter: ['==', ['get', 'id'], ''], paint: { 'line-color': c.brand, 'line-width': 2.5 } },
    { id: 'selected-deleg', type: 'line', source: 'delegations', filter: ['==', ['get', 'id'], ''], paint: { 'line-color': c.brand, 'line-width': 2.5 } },
    { id: 'sector-fill', type: 'fill', source: 'sectors', paint: { 'fill-color': ['get', 'color'], 'fill-opacity': 0.3 } },
    { id: 'sector-line', type: 'line', source: 'sectors', paint: { 'line-color': ['get', 'color'], 'line-width': 1.5 } },
    {
      id: 'sites',
      type: 'circle',
      source: 'sites',
      filter: ['!', ['has', 'point_count']],
      paint: {
        'circle-radius': ['interpolate', ['linear'], ['zoom'], 6, 4.5, 10, 7, 13, 11],
        'circle-color': siteColor(c),
        'circle-stroke-color': '#ffffff',
        'circle-stroke-width': 1.5,
      },
    },
    {
      id: 'selected-site',
      type: 'circle',
      source: 'sites',
      filter: ['==', ['get', 'id'], ''],
      paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 6, 10, 13, 20], 'circle-color': 'rgba(0,0,0,0)', 'circle-stroke-color': c.brand, 'circle-stroke-width': 3 },
    },
  ],
})

/** Donut marker showing the health mix of a cluster of sites, with its incident count in a diamond. */
export const clusterElement = (good: number, degraded: number, severe: number, critical: number, incidents: number, c: MapColors) => {
  const total = good + degraded + severe + critical
  const size = total >= 30 ? 42 : total >= 10 ? 36 : 30
  const radius = 15
  const length = 2 * Math.PI * radius
  let offset = 0
  const arcs = [
    [critical, c.critical],
    [severe, c.severe],
    [degraded, c.degraded],
    [good, c.good],
  ]
    .filter(([n]) => (n as number) > 0)
    .map(([n, color]) => {
      const part = ((n as number) / total) * length
      const arc = `<circle cx="18" cy="18" r="${radius}" fill="none" stroke="${color}" stroke-width="5" stroke-dasharray="${part} ${length - part}" stroke-dashoffset="${-offset}" transform="rotate(-90 18 18)"/>`
      offset += part
      return arc
    })
    .join('')
  const element = document.createElement('button')
  element.type = 'button'
  element.style.cssText = `width:${size}px;height:${size}px;padding:0;border:0;background:none;cursor:pointer`
  const badge = incidents
    ? `<rect x="24.5" y="-1.5" width="13" height="13" transform="rotate(45 31 5)" fill="#b4232a" stroke="#fff" stroke-width="1.25"/><text x="31" y="8.2" text-anchor="middle" font-size="9" font-weight="700" fill="#fff">${incidents}</text>`
    : ''
  element.innerHTML = `<svg viewBox="0 0 36 36" width="${size}" height="${size}" overflow="visible"><circle cx="18" cy="18" r="17.5" fill="${c.land}"/>${arcs}<text x="18" y="22" text-anchor="middle" font-size="11" font-weight="700" fill="${c.ink}">${total}</text>${badge}</svg>`
  return element
}

/** Three illustrative antenna sectors, oriented deterministically from the site token. */
export const sectorFeatures = (id: string, [lng, lat]: [number, number], color: string): GeoJSON.Feature[] => {
  const base = (Number(id.slice(-3)) * 37) % 120
  const radius = 2200
  return [0, 120, 240].map((offset) => {
    const arc = Array.from({ length: 13 }, (_, i) => {
      const azimuth = ((base + offset - 32 + (i * 64) / 12) * Math.PI) / 180
      return [lng + (radius * Math.sin(azimuth)) / (111_320 * Math.cos((lat * Math.PI) / 180)), lat + (radius * Math.cos(azimuth)) / 111_320]
    })
    return { type: 'Feature', properties: { color }, geometry: { type: 'Polygon', coordinates: [[[lng, lat], ...arc, [lng, lat]]] } }
  })
}
