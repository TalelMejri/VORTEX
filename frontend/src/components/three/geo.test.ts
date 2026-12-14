import { readFileSync } from 'node:fs'
import type { FeatureCollection } from 'geojson'
import { describe, expect, it } from 'vitest'
import { project, projectedPolygons, ringSegments } from './geo'

const load = (name: string) => JSON.parse(readFileSync(`public/geo/${name}.json`, 'utf8')) as FeatureCollection

describe('3D map geometry', () => {
  it('puts north up and east right', () => {
    const [tunisX, tunisNorth] = project(10.18, 36.8)
    const [tozeurX, tozeurNorth] = project(8.13, 33.92)
    expect(tunisNorth).toBeGreaterThan(tozeurNorth)
    expect(tunisX).toBeGreaterThan(tozeurX)
  })

  it('turns all 24 governorates into closed outlines that fit the stage', () => {
    const governorates = load('governorates')
    expect(governorates.features).toHaveLength(24)
    for (const feature of governorates.features) {
      const polygons = projectedPolygons(feature.geometry)
      expect(polygons.length).toBeGreaterThan(0)
      for (const [outline] of polygons) {
        expect(outline[0]).toEqual(outline[outline.length - 1])
        for (const [x, north] of outline) {
          expect(Math.abs(x)).toBeLessThan(2.2)
          expect(Math.abs(north)).toBeLessThan(4.2)
        }
      }
    }
  })

  it('gives every governorate its own delegation lines', () => {
    const delegations = load('delegations')
    for (const feature of load('governorates').features) {
      const segments = ringSegments(delegations, (p) => p.gov === feature.properties!.id)
      expect(segments.length).toBeGreaterThan(0)
      expect(segments.length % 2).toBe(0)
    }
  })
})
