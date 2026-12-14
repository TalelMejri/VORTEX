/** Projection and geometry helpers for the 3D map of Tunisia. */
import type { FeatureCollection, Geometry, Position } from 'geojson'

const LNG0 = 9.55
const LAT0 = 33.85
const SCALE = 1.05
const COS = Math.cos((LAT0 * Math.PI) / 180)

/** Local flat projection: [east, north] in scene units, centred on the country. */
export const project = (lng: number, lat: number): [number, number] => [(lng - LNG0) * COS * SCALE, (lat - LAT0) * SCALE]

/** Every polygon of a geometry as projected rings: the outline first, then any holes. */
export const projectedPolygons = (geometry: Geometry): [number, number][][][] => {
  const polygons: Position[][][] = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.type === 'MultiPolygon' ? geometry.coordinates : []
  return polygons.map((rings) => rings.map((ring) => ring.map(([lng, lat]) => project(lng, lat))))
}

/** Line segments (pairs of points) for all rings of every feature that passes the test. */
export const ringSegments = (collection: FeatureCollection, keep: (properties: Record<string, unknown>) => boolean): [number, number][] => {
  const out: [number, number][] = []
  for (const feature of collection.features) {
    if (!keep(feature.properties ?? {})) continue
    for (const polygon of projectedPolygons(feature.geometry))
      for (const ring of polygon) for (let i = 1; i < ring.length; i++) out.push(ring[i - 1], ring[i])
  }
  return out
}

export const hasWebGL = () => {
  try {
    const canvas = document.createElement('canvas')
    return !!(canvas.getContext('webgl2') ?? canvas.getContext('webgl'))
  } catch {
    return false
  }
}

export interface MapGovernorate {
  id: string
  /** Lines of the callout shown over a hovered governorate. */
  title: string
  secondary: string
  detail: string
  /** Label position in projected units. */
  centre: [number, number]
  /** Extrusion height in scene units. */
  height: number
  /** Antenna positions (delegation centres), projected. */
  masts: [number, number][]
}
