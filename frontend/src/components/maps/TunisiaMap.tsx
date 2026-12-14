import type { FeatureCollection } from 'geojson'
import maplibregl, { type GeoJSONSource, type MapGeoJSONFeature, type MapMouseEvent } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useBoundaries } from '@/hooks/useBoundaries'
import { useGeoName } from '@/hooks/useGeoName'
import { shareBandOf } from '@/contract/score'
import { DELEGATIONS, GOVERNORATES, delegationById, governorateById } from '@/contract/reference'
import type { ScopeStats, SiteView } from '@/services'
import { usePrefs } from '@/stores/prefs'
import type { Incident } from '@/contract/schemas'
import { SEVERITY_VAR } from '@/lib/palette'
import { SITE_CLASSES, baseStyle, clusterElement, readMapColors, sectorFeatures, siteClassColor, siteColor, type MapColors } from './mapStyle'

export interface MapLayers {
  health: boolean
  churn: boolean
  qoe: boolean
  incidents: boolean
  degradation: boolean
}

export interface MapSelection {
  gov?: string
  delegation?: string
  site?: string
}

interface Props {
  layers: MapLayers
  sites: SiteView[]
  incidents: Incident[]
  governorates: ScopeStats[]
  delegations: ScopeStats[]
  selection: MapSelection
  onSelect: (selection: MapSelection) => void
  tooltip: (stats: ScopeStats) => string
  clusterLabel: (count: number, incidents: number) => string
  reducedMotion: boolean
}

const NATIONAL_BOUNDS: [[number, number], [number, number]] = [
  [7.4, 30.3],
  [11.7, 37.45],
]
const CROWDED = new Set(['ariana', 'ben-arous', 'manouba'])

const points = (items: { position: [number, number]; properties: Record<string, unknown> }[]): FeatureCollection => ({
  type: 'FeatureCollection',
  features: items.map((i) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: i.position }, properties: i.properties })),
})

/** Match expression colouring each zone by the share of customers under the action threshold. */
const shareColor = (stats: ScopeStats[], colors: MapColors) => {
  if (!stats.length) return colors.land
  return ['match', ['get', 'id'], ...stats.flatMap((s) => [s.id, colors.share[shareBandOf(s.shareUnder65)]]), colors.land] as unknown as maplibregl.ExpressionSpecification
}

export function TunisiaMap(props: Props) {
  const { i18n, t } = useTranslation()
  const name = useGeoName()
  const theme = usePrefs((s) => s.resolvedTheme)
  const { data: boundaries, isError, refetch } = useBoundaries()
  const host = useRef<HTMLDivElement>(null)
  const map = useRef<maplibregl.Map | null>(null)
  const [ready, setReady] = useState(false)
  const [zoom, setZoom] = useState(5.5)
  // CSS variables change with the theme, so the palette is re-read whenever it does.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const colors = useMemo(() => readMapColors(), [theme])
  const latest = useRef({ props, colors })
  const rtl = i18n.language === 'ar'
  const incidentMarkers = useRef<{ siteId: string; element: HTMLElement }[]>([])
  const labels = useRef<{ id: string; marker: maplibregl.Marker; center: [number, number]; offset: number }[]>([])

  useEffect(() => {
    latest.current = { props, colors }
  })

  // Create the map once.
  useEffect(() => {
    const instance = new maplibregl.Map({
      container: host.current!,
      style: baseStyle(latest.current.colors),
      bounds: NATIONAL_BOUNDS,
      fitBoundsOptions: { padding: 16 },
      minZoom: 4.6,
      maxZoom: 14,
      attributionControl: false,
      dragRotate: false,
      pitchWithRotate: false,
    })
    map.current = instance
    instance.touchZoomRotate.disableRotation()
    instance.addControl(new maplibregl.AttributionControl({ compact: true, customAttribution: 'geoBoundaries · © OpenStreetMap contributors (ODbL)' }))

    const popup = new maplibregl.Popup({ closeButton: false, closeOnClick: false, offset: 10 })
    const clusters = new Map<string, maplibregl.Marker>()

    const syncClusters = () => {
      if (!instance.getSource('sites') || !instance.isSourceLoaded('sites')) return
      const seen = new Set<string>()
      const enabled = latest.current.props.layers.health
      for (const feature of enabled ? instance.querySourceFeatures('sites', { filter: ['has', 'point_count'] }) : []) {
        const p = feature.properties as { cluster_id: number; good: number; degraded: number; severe: number; critical: number; incidents: number }
        const coordinates = (feature.geometry as GeoJSON.Point).coordinates as [number, number]
        const key = `${p.cluster_id}-${p.good}-${p.degraded}-${p.severe}-${p.critical}-${p.incidents}-${coordinates.join()}-${latest.current.colors.land}`
        if (seen.has(key)) continue
        seen.add(key)
        if (clusters.has(key)) continue
        const element = clusterElement(p.good, p.degraded, p.severe, p.critical, p.incidents, latest.current.colors)
        element.setAttribute('aria-label', latest.current.props.clusterLabel(p.good + p.degraded + p.severe + p.critical, p.incidents))
        element.title = element.getAttribute('aria-label')!
        element.addEventListener('click', async (event) => {
          event.stopPropagation()
          const zoomTo = await (instance.getSource('sites') as GeoJSONSource).getClusterExpansionZoom(p.cluster_id)
          instance.easeTo({ center: coordinates, zoom: zoomTo })
        })
        clusters.set(key, new maplibregl.Marker({ element }).setLngLat(coordinates).addTo(instance))
      }
      for (const [key, marker] of clusters)
        if (!seen.has(key)) {
          marker.remove()
          clusters.delete(key)
        }

      // A clustered site shows its incidents on the ring; the diamond appears once the site is drawn alone.
      const alone = new Set(enabled ? instance.querySourceFeatures('sites', { filter: ['!', ['has', 'point_count']] }).map((f) => String(f.properties.id)) : [])
      for (const { siteId, element } of incidentMarkers.current) element.style.display = !enabled || alone.has(siteId) ? '' : 'none'
    }

    // Cluster rings carry numbers, so a place name that would cover one, or another name, moves below it.
    const tidyLabels = () => {
      const taken = [...clusters.values()].map((m) => {
        const at = instance.project(m.getLngLat())
        const radius = m.getElement().offsetWidth / 2
        return { x: at.x, y: at.y, halfWidth: radius, halfHeight: radius }
      })
      // The places in most trouble are named first.
      const trouble = new Map([...latest.current.props.governorates, ...latest.current.props.delegations].map((z) => [z.id, z.shareUnder65]))
      const inOrder = [...labels.current].sort((a, b) => (trouble.get(b.id) ?? 0) - (trouble.get(a.id) ?? 0))
      for (const { marker, center, offset } of inOrder) {
        const at = instance.project(center)
        const element = marker.getElement()
        const halfWidth = element.offsetWidth / 2
        const halfHeight = element.offsetHeight / 2
        const covered = (spot: { x: number; y: number }) => taken.find((box) => Math.abs(box.x - spot.x) < box.halfWidth + halfWidth && Math.abs(box.y - spot.y) < box.halfHeight + halfHeight)
        const home = { x: at.x, y: at.y + offset }
        const hit = covered(home)
        // Below, above, then beside whatever is in the way, but never far from the place it names.
        const spot = !hit
          ? home
          : [
              { x: at.x, y: hit.y + hit.halfHeight + halfHeight + 1 },
              { x: at.x, y: hit.y - hit.halfHeight - halfHeight - 1 },
              { x: hit.x - hit.halfWidth - halfWidth - 1, y: at.y },
              { x: hit.x + hit.halfWidth + halfWidth + 1, y: at.y },
            ].find((c) => !covered(c) && Math.hypot(c.x - at.x, c.y - at.y) < 48)
        // A name with nowhere close to go waits for a closer zoom rather than sit on its neighbour.
        element.style.visibility = spot ? '' : 'hidden'
        if (!spot) continue
        taken.push({ ...spot, halfWidth, halfHeight })
        marker.setOffset([spot.x - at.x, spot.y - at.y])
      }
    }

    const zoneStats = (feature: MapGeoJSONFeature, level: 'governorates' | 'delegations') =>
      latest.current.props[level].find((s) => s.id === feature.properties.id)

    const pick = (event: MapMouseEvent) => {
      const layers = ['sites', 'deleg-fill', 'gov-fill'].filter((id) => instance.getLayer(id))
      return instance.queryRenderedFeatures(event.point, { layers })[0]
    }

    instance.on('mousemove', (event) => {
      const feature = pick(event)
      instance.getCanvas().style.cursor = feature ? 'pointer' : ''
      if (!feature || feature.layer.id === 'sites') {
        const site = feature && latest.current.props.sites.find((s) => s.id === feature.properties.id)
        if (site) popup.setLngLat(site.position).setText(`${site.id} · ${site.state.health}`).addTo(instance)
        else popup.remove()
        return
      }
      const stats = zoneStats(feature, feature.layer.id === 'deleg-fill' ? 'delegations' : 'governorates')
      if (stats) popup.setLngLat(event.lngLat).setText(latest.current.props.tooltip(stats)).addTo(instance)
      else popup.remove()
    })
    instance.on('mouseout', () => popup.remove())

    instance.on('click', (event) => {
      const feature = pick(event)
      if (!feature) return
      const { onSelect } = latest.current.props
      const id = String(feature.properties.id)
      if (feature.layer.id === 'sites') {
        const site = latest.current.props.sites.find((s) => s.id === id)
        if (site) onSelect({ gov: site.governorateId, delegation: site.delegationId, site: site.id })
      } else if (feature.layer.id === 'deleg-fill') {
        onSelect({ gov: String(feature.properties.gov), delegation: id })
      } else {
        onSelect({ gov: id })
      }
    })

    instance.on('zoomend', () => setZoom(instance.getZoom()))
    instance.on('render', syncClusters)
    instance.on('idle', tidyLabels)
    instance.on('load', () => {
      setReady(true)
      setZoom(instance.getZoom())
    })

    const observer = new ResizeObserver(() => instance.resize())
    observer.observe(host.current!)
    return () => {
      observer.disconnect()
      clusters.forEach((m) => m.remove())
      popup.remove()
      instance.remove()
      map.current = null
      setReady(false)
    }
  }, [])

  // Controls sit on the inline end.
  useEffect(() => {
    const instance = map.current
    if (!instance) return
    const navigation = new maplibregl.NavigationControl({ showCompass: false })
    const scale = new maplibregl.ScaleControl({ unit: 'metric' })
    instance.addControl(navigation, rtl ? 'top-left' : 'top-right')
    instance.addControl(scale, rtl ? 'bottom-right' : 'bottom-left')
    return () => {
      if (instance !== map.current) return
      instance.removeControl(navigation)
      instance.removeControl(scale)
    }
  }, [rtl])

  useEffect(() => {
    const instance = map.current
    if (!instance || !ready || !boundaries) return
    ;(instance.getSource('governorates') as GeoJSONSource).setData(boundaries.governorates)
    ;(instance.getSource('delegations') as GeoJSONSource).setData(boundaries.delegations)
  }, [ready, boundaries])

  // Theme.
  useEffect(() => {
    const instance = map.current
    if (!instance || !ready) return
    instance.setPaintProperty('sea', 'background-color', colors.sea)
    instance.setPaintProperty('gov-line', 'line-color', colors.border)
    instance.setPaintProperty('deleg-line', 'line-color', colors.land)
    instance.setPaintProperty('sites', 'circle-color', siteColor(colors))
    instance.setPaintProperty('churn', 'circle-color', colors.churn)
    instance.setPaintProperty('churn', 'circle-stroke-color', colors.churn)
  }, [ready, colors])

  const { sites, layers, governorates, delegations, selection, incidents } = props

  useEffect(() => {
    const instance = map.current
    if (!instance || !ready) return
    const perSite = new Map<string, number>()
    if (layers.incidents) for (const i of incidents) perSite.set(i.siteIds[0], (perSite.get(i.siteIds[0]) ?? 0) + 1)
    const data = points(sites.map((s) => ({ position: s.position, properties: { id: s.id, health: s.state.health, degradation: s.state.degradation, incidents: perSite.get(s.id) ?? 0 } })))
    ;(instance.getSource('sites') as GeoJSONSource).setData(data)
    ;(instance.getSource('degradation') as GeoJSONSource).setData(data)
  }, [ready, sites, incidents, layers.incidents])

  useEffect(() => {
    const instance = map.current
    if (!instance || !ready) return
    const detailed = selection.gov ? delegations : []
    const churnSource = [...governorates.filter((g) => g.id !== selection.gov), ...detailed]
    ;(instance.getSource('churn') as GeoJSONSource).setData(
      points(
        churnSource
          .filter((s) => s.customers > 0)
          .map((s) => ({ position: (governorateById.get(s.id) ?? delegationById.get(s.id)!).center, properties: { id: s.id, share: s.highRiskShare } })),
      ),
    )
    instance.setPaintProperty('gov-fill', 'fill-color', layers.qoe ? shareColor(governorates, colors) : colors.land)
    instance.setPaintProperty('gov-fill', 'fill-opacity', layers.qoe ? (selection.gov ? 0.22 : 0.62) : 1)
    const filter: maplibregl.FilterSpecification = ['==', ['get', 'gov'], selection.gov ?? '']
    instance.setFilter('deleg-fill', filter)
    instance.setFilter('deleg-line', filter)
    instance.setPaintProperty('deleg-fill', 'fill-color', layers.qoe ? shareColor(delegations, colors) : colors.land)
    instance.setPaintProperty('deleg-fill', 'fill-opacity', layers.qoe ? (selection.site ? 0.25 : 0.66) : 1)
    instance.setPaintProperty('deleg-line', 'line-color', layers.qoe ? colors.land : colors.border)
    instance.setFilter('selected-zone', ['==', ['get', 'id'], selection.delegation ? '' : (selection.gov ?? '')])
    instance.setFilter('selected-deleg', ['==', ['get', 'id'], selection.delegation ?? ''])
    instance.setFilter('selected-site', ['==', ['get', 'id'], selection.site ?? ''])
    const visibility = (id: string, on: boolean) => instance.setLayoutProperty(id, 'visibility', on ? 'visible' : 'none')
    visibility('sites', layers.health)
    visibility('degradation', layers.degradation)
    visibility('churn', layers.churn)
    instance.triggerRepaint()
  }, [ready, layers, governorates, delegations, selection.gov, selection.delegation, selection.site, colors])

  useEffect(() => {
    const instance = map.current
    if (!instance || !ready) return
    const site = sites.find((s) => s.id === selection.site)
    const color = siteClassColor(site?.state.health ?? 0, colors)
    ;(instance.getSource('sectors') as GeoJSONSource).setData({ type: 'FeatureCollection', features: site && layers.health ? sectorFeatures(site.id, site.position, color) : [] })
  }, [ready, sites, selection.site, layers.health, colors])

  // Pulsing halos on critical sites once clusters have opened up.
  const unclustered = zoom > 7.2
  useEffect(() => {
    const instance = map.current
    if (!instance || !ready || !unclustered || !layers.health) return
    const markers = sites
      .filter((s) => s.state.health < SITE_CLASSES.degraded)
      .map((s) => {
        const element = document.createElement('span')
        element.className = 'site-halo'
        return new maplibregl.Marker({ element }).setLngLat(s.position).addTo(instance)
      })
    return () => markers.forEach((m) => m.remove())
  }, [ready, sites, layers.health, unclustered])

  // Place names are HTML, so Arabic shapes correctly without a glyph server.
  useEffect(() => {
    const instance = map.current
    if (!instance || !ready) return
    const places = [
      ...GOVERNORATES.filter((g) => g.id !== selection.gov && (zoom >= 8 || !CROWDED.has(g.id))).map((g) => ({ id: g.id, center: g.center, small: false })),
      ...(selection.gov && zoom >= 7.4 ? DELEGATIONS.filter((d) => d.governorateId === selection.gov).map((d) => ({ id: d.id, center: d.center, small: true })) : []),
    ]
    const created = places.map((p) => {
      const element = document.createElement('span')
      element.className = p.small ? 'map-label map-label-sm' : 'map-label'
      element.textContent = name(p.id)
      element.style.zIndex = '3'
      const offset = p.small ? 11 : 21
      return { id: p.id, marker: new maplibregl.Marker({ element, offset: [0, offset] }).setLngLat(p.center).addTo(instance), center: p.center, offset }
    })
    labels.current = created
    instance.triggerRepaint()
    return () => {
      labels.current = []
      created.forEach((l) => l.marker.remove())
    }
  }, [ready, selection.gov, zoom, name])

  useEffect(() => {
    const instance = map.current
    if (!instance || !ready || !layers.incidents) return
    const siteById = new Map(sites.map((s) => [s.id, s]))
    const perSite = new Map<string, number>()
    const created: { siteId: string; element: HTMLElement }[] = []
    const markers = incidents.flatMap((incident) => {
      const site = siteById.get(incident.siteIds[0])
      if (!site) return []
      const element = document.createElement('button')
      element.type = 'button'
      element.className = 'incident-marker'
      element.dataset.status = incident.status
      element.style.zIndex = '4'
      const stacked = perSite.get(site.id) ?? 0
      perSite.set(site.id, stacked + 1)
      element.style.setProperty('--marker', SEVERITY_VAR[incident.severity])
      element.title = `${incident.id} · ${t(`severity.${incident.severity}`)}`
      element.setAttribute('aria-label', element.title)
      element.addEventListener('click', (event) => {
        event.stopPropagation()
        latest.current.props.onSelect({ gov: site.governorateId, delegation: site.delegationId, site: site.id })
      })
      created.push({ siteId: site.id, element })
      return [new maplibregl.Marker({ element, offset: [12 + stacked * 24, -12] }).setLngLat(site.position).addTo(instance)]
    })
    incidentMarkers.current = created
    instance.triggerRepaint()
    return () => {
      incidentMarkers.current = []
      markers.forEach((m) => m.remove())
    }
  }, [ready, layers.incidents, incidents, sites, t])

  // Camera follows the selection.
  const hasSites = sites.length > 0
  useEffect(() => {
    const instance = map.current
    if (!instance || !ready) return
    const duration = latest.current.props.reducedMotion ? 0 : 900
    const site = selection.site ? latest.current.props.sites.find((s) => s.id === selection.site) : undefined
    if (site) {
      instance.easeTo({ center: site.position, zoom: Math.max(instance.getZoom(), 11.6), duration })
      return
    }
    const zone = selection.delegation ? delegationById.get(selection.delegation) : selection.gov ? governorateById.get(selection.gov) : undefined
    const bounds = zone ? ([[zone.box[0], zone.box[1]], [zone.box[2], zone.box[3]]] as [[number, number], [number, number]]) : NATIONAL_BOUNDS
    instance.fitBounds(bounds, { padding: zone ? 48 : 16, duration, maxZoom: 11 })
  }, [ready, selection.gov, selection.delegation, selection.site, hasSites])

  return (
    <div className="relative size-full min-h-0">
      <div ref={host} className="size-full" dir="ltr" role="region" aria-label={t('map.regionLabel')} />
      {isError && (
        <div className="absolute inset-x-4 top-4 flex items-center justify-between gap-3 rounded-md border border-line-strong bg-surface px-3 py-2 text-xs">
          <span>{t('map.boundariesError')}</span>
          <button type="button" className="font-semibold text-brand-ink" onClick={() => void refetch()}>
            {t('states.retry')}
          </button>
        </div>
      )}
    </div>
  )
}
