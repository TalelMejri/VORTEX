import { ChevronDown, ChevronRight, Columns2, Maximize2, Minimize2, SlidersHorizontal, UserRound } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useParams } from 'react-router'
import { toast } from 'sonner'
import { NetworkTimeline } from '@/components/charts/NetworkTimeline'
import { TunisiaMap, type MapLayers, type MapSelection } from '@/components/maps/TunisiaMap'
import { CustomerDrawer } from '@/components/shared/CustomerDrawer'
import { SiteInspector } from '@/components/shared/SiteInspector'
import { LoadError, LoadingState } from '@/components/shared/states'
import { Button } from '@/components/ui/button'
import { SearchInput, Segmented } from '@/components/ui/controls'
import { Sheet } from '@/components/ui/sheet'
import { usePlaceSearch } from '@/components/layout/CommandPalette'
import { useCustomerSearch, useCustomers, useIncidents, useRegions, useScope, useSites } from '@/hooks/queries'
import { useFormat } from '@/hooks/useFormat'
import { useGeoName } from '@/hooks/useGeoName'
import { useMediaQuery, useReducedMotionPref } from '@/hooks/useMedia'
import { cn } from '@/lib/cn'
import { DAY, NOW, delegationById, governorateById } from '@/contract/reference'
import type { Scope, ScopeStats } from '@/services'
import { CompareDialog } from './CompareDialog'
import { DEFAULT_FILTERS, MapControls, type MapFilters } from './MapControls'

const slug = (id: string) => id.split('.')[1]

export function NetworkMapPage() {
  const { t } = useTranslation()
  const f = useFormat()
  const name = useGeoName()
  const navigate = useNavigate()
  const params = useParams()
  const reduced = useReducedMotionPref()
  const wide = useMediaQuery('(min-width: 1280px)')

  const gov = params.gov && governorateById.has(params.gov) ? params.gov : undefined
  const delegationId = gov && params.delegation ? `${gov}.${params.delegation}` : undefined
  const delegation = delegationId && delegationById.has(delegationId) ? delegationId : undefined
  const siteId = delegation ? params.site : undefined

  const [layers, setLayers] = useState<MapLayers>({ health: true, qoe: true, churn: false, incidents: true, degradation: false })
  const [filters, setFilters] = useState<MapFilters>(DEFAULT_FILTERS)
  const [controlsOpen, setControlsOpen] = useState(false)
  const [compareOpen, setCompareOpen] = useState(false)
  const [customerId, setCustomerId] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [days, setDays] = useState('7')
  const [shown, setShown] = useState(6)
  const [timelineOpen, setTimelineOpen] = useState(true)
  const [fullscreen, setFullscreen] = useState(false)
  const workspace = useRef<HTMLDivElement>(null)

  const { severity, ...networkFilters } = filters
  const { data: sites, isError: sitesFailed, refetch: retrySites } = useSites(networkFilters)
  const { data: governorates } = useRegions('governorate', null, networkFilters)
  const { data: delegations } = useRegions('delegation', gov ?? null, networkFilters)
  const { data: incidents = [] } = useIncidents()
  const site = sites?.find((s) => s.id === siteId)

  const scope: Scope = siteId ? { level: 'site', id: siteId } : delegation ? { level: 'delegation', id: delegation } : gov ? { level: 'governorate', id: gov } : { level: 'national', id: 'tn' }
  const { data: stats, isError: statsFailed, refetch: retryStats } = useScope(scope, networkFilters)
  const { data: customers = [] } = useCustomers(scope, networkFilters)
  const hits = usePlaceSearch(query)
  const { data: foundCustomers = [] } = useCustomerSearch(query)

  const select = useCallback(
    (next: MapSelection) => {
      const path = ['/map', next.gov, next.delegation && slug(next.delegation), next.site].filter(Boolean).join('/')
      void navigate(path, { preventScrollReset: true })
    },
    [navigate],
  )

  useEffect(() => {
    const onChange = () => setFullscreen(document.fullscreenElement === workspace.current)
    document.addEventListener('fullscreenchange', onChange)
    return () => document.removeEventListener('fullscreenchange', onChange)
  }, [])

  const openIncidents = useMemo(
    () =>
      incidents.filter(
        (i) => i.status === 'open' && (severity === 'all' || i.severity === severity) && (networkFilters.technology === 'all' || i.technologies.includes(networkFilters.technology)),
      ),
    [incidents, severity, networkFilters.technology],
  )

  const siteIds = useMemo(() => new Set((sites ?? []).filter((s) => (!gov || s.governorateId === gov) && (!delegation || s.delegationId === delegation) && (!siteId || s.id === siteId)).map((s) => s.id)), [sites, gov, delegation, siteId])

  const timeline = useMemo(
    () =>
      incidents.filter(
        (i) =>
          NOW - Date.parse(i.start) <= Number(days) * DAY &&
          (severity === 'all' || i.severity === severity) &&
          (networkFilters.technology === 'all' || i.technologies.includes(networkFilters.technology)) &&
          i.siteIds.some((id) => siteIds.has(id)),
      ),
    [incidents, days, severity, networkFilters.technology, siteIds],
  )

  const tooltip = useCallback(
    (s: ScopeStats) =>
      `${name(s.id)} · QoE ${s.avgQoe == null ? '—' : f.score(s.avgQoe)} · ${s.shareUnder65 == null ? '—' : f.percent0(s.shareUnder65)} ${t('inspector.under65')} · ${f.percent(s.highRiskShare)} ${t('map.highRiskShort')}`,
    [name, f, t],
  )

  const title = siteId ?? (delegation ? name(delegation) : gov ? name(gov) : t('geo.country'))
  const subtitle = siteId ? `${t('geo.site')} · ${name(delegation!)}` : delegation ? `${t('geo.delegation')} · ${name(gov!)}` : gov ? t('geo.governorate') : t('geo.national')

  const crumbs = [
    { label: t('geo.country'), to: '/map' },
    ...(gov ? [{ label: name(gov), to: `/map/${gov}` }] : []),
    ...(delegation ? [{ label: name(delegation), to: `/map/${gov}/${slug(delegation)}` }] : []),
    ...(siteId ? [{ label: siteId, to: `/map/${gov}/${slug(delegation!)}/${siteId}` }] : []),
  ]

  const controls = (
    <MapControls layers={layers} onLayers={setLayers} filters={filters} onFilters={setFilters} gov={gov} delegation={delegation} onZone={(g, d) => select({ gov: g, delegation: d })} />
  )

  const inspector = sitesFailed || statsFailed ? (
    <LoadError
      className="m-3"
      onRetry={() => {
        void retrySites()
        void retryStats()
      }}
    />
  ) : stats ? (
    <SiteInspector
      stats={stats}
      title={title}
      subtitle={subtitle}
      site={site}
      customers={customers}
      onSelectSite={(s) => select({ gov: s.governorateId, delegation: s.delegationId, site: s.id })}
      onSelectCustomer={setCustomerId}
    />
  ) : (
    <LoadingState className="p-4" />
  )

  return (
    <div className="grid gap-4">
      <h1 className="sr-only">{t('nav.map')}</h1>
      <div ref={workspace} className={cn('panel flex flex-col overflow-hidden', fullscreen && 'rounded-none border-0')}>
        <div className="flex flex-wrap items-center gap-2 border-b border-line px-3 py-2">
          <nav aria-label={t('map.breadcrumb')} className="min-w-0 basis-full sm:basis-auto">
            <ol className="flex flex-wrap items-center gap-1 text-body">
              {crumbs.map((c, i) => (
                <li key={c.to} className="flex items-center gap-1">
                  {i > 0 && <ChevronRight className="size-3.5 text-ink-3 rtl:rotate-180" aria-hidden />}
                  <Link to={c.to} aria-current={i === crumbs.length - 1 ? 'page' : undefined} className={cn('rounded-sm px-1 py-0.5 hover:text-brand-ink', i === crumbs.length - 1 ? 'font-semibold' : 'text-ink-3')}>
                    {c.label}
                  </Link>
                </li>
              ))}
            </ol>
          </nav>
          <div className="relative min-w-40 flex-1 sm:ms-auto sm:max-w-72">
            <SearchInput value={query} onChange={setQuery} placeholder={t('map.searchPlaceholder')} />
            {query.trim() && (
              <ul className="absolute inset-x-0 top-full z-20 mt-1 max-h-72 overflow-y-auto rounded-md border border-line-strong bg-surface p-1 shadow-pop">
                {hits.length === 0 && foundCustomers.length === 0 && <li className="px-2.5 py-3 text-center text-xs text-ink-3">{t('search.empty')}</li>}
                {hits.map((h) => (
                  <li key={h.id}>
                    <Link to={h.href} onClick={() => setQuery('')} className="flex items-center gap-2 rounded-sm px-2.5 py-1.5 text-body hover:bg-surface-3">
                      <h.icon className="size-4 text-ink-3" />
                      <span className="truncate">{h.label}</span>
                      <span className="ms-auto truncate text-2xs text-ink-3">{h.hint}</span>
                    </Link>
                  </li>
                ))}
                {query.trim() &&
                  foundCustomers.slice(0, 5).map((c) => (
                    <li key={c.id}>
                      <button
                        type="button"
                        onClick={() => {
                          setQuery('')
                          setCustomerId(c.id)
                        }}
                        className="flex w-full items-center gap-2 rounded-sm px-2.5 py-1.5 text-body hover:bg-surface-3"
                      >
                        <UserRound className="size-4 text-ink-3" />
                        <span className="font-mono text-xs">{c.id}</span>
                        <span className="ms-auto truncate text-2xs text-ink-3">{name(c.governorateId)}</span>
                      </button>
                    </li>
                  ))}
              </ul>
            )}
          </div>
          <div className="flex gap-1.5">
            {!wide && (
              <Button size="sm" onClick={() => setControlsOpen(true)}>
                <SlidersHorizontal />
                {t('map.layersFilters')}
              </Button>
            )}
            <Button size="sm" onClick={() => setCompareOpen(true)}>
              <Columns2 />
              <span className="max-sm:sr-only">{t('map.compare')}</span>
            </Button>
            <Button
              size="sm"
              aria-label={fullscreen ? t('map.exitFullscreen') : t('map.fullscreen')}
              onClick={() => void (fullscreen ? document.exitFullscreen() : workspace.current?.requestFullscreen().catch(() => toast.error(t('map.fullscreenError'))))}
            >
              {fullscreen ? <Minimize2 /> : <Maximize2 />}
            </Button>
          </div>
        </div>

        <div className={cn('flex min-h-0 flex-col xl:flex-row', fullscreen ? 'flex-1' : 'xl:h-[max(560px,calc(100dvh-13.5rem))]')}>
          {wide && <aside className="w-60 shrink-0 overflow-y-auto border-e border-line" aria-label={t('map.layersFilters')}>{controls}</aside>}
          <div className={cn('relative min-w-0 flex-1', fullscreen ? 'min-h-[60vh]' : 'h-[62vh] min-h-[380px] xl:h-auto')}>
            <TunisiaMap
              layers={layers}
              sites={sites ?? []}
              incidents={openIncidents}
              governorates={governorates ?? []}
              delegations={gov ? (delegations ?? []) : []}
              selection={{ gov, delegation, site: siteId }}
              onSelect={select}
              tooltip={tooltip}
              clusterLabel={(count, open) => [t('inspector.sitesCount', { count }), open ? t('map.incidentsCount', { count: open }) : ''].filter(Boolean).join(', ')}
              reducedMotion={reduced}
            />
          </div>
          <aside className="w-full shrink-0 overflow-y-auto border-t border-line xl:w-[340px] xl:border-s xl:border-t-0 2xl:w-[370px]" aria-label={t('map.inspector')} aria-live="polite">
            {inspector}
          </aside>
        </div>
      </div>

      <section className="panel">
        <header className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
          <button type="button" aria-expanded={timelineOpen} onClick={() => setTimelineOpen((v) => !v)} className="flex items-center gap-2 text-sm font-semibold">
            <ChevronDown className={cn('size-4 transition-transform', !timelineOpen && '-rotate-90 rtl:rotate-90')} aria-hidden />
            {t('timeline.title')}
            <span className="font-normal text-ink-3">{t('timeline.count', { count: timeline.length, place: title })}</span>
          </button>
          <Segmented
            size="sm"
            label={t('chart.timeRange')}
            value={days}
            onChange={(v) => {
              setDays(v)
              setShown(6)
            }}
            options={[
              { value: '7', label: t('chart.range.d7') },
              { value: '30', label: t('chart.range.d30') },
              { value: '90', label: t('chart.range.d90') },
            ]}
          />
        </header>
        {timelineOpen && (
          <div className="border-t border-line pt-2">
            <NetworkTimeline
              incidents={timeline.slice(0, shown)}
              windowDays={Number(days)}
              onSelect={(i) => {
                const target = sites?.find((s) => s.id === i.siteIds[0])
                if (!target) return
                select({ gov: target.governorateId, delegation: target.delegationId, site: target.id })
                window.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' })
              }}
            />
            {timeline.length > shown && (
              <div className="border-t border-line p-2 text-center">
                <Button size="sm" variant="ghost" onClick={() => setShown((v) => v + 10)}>
                  {t('timeline.more')}
                </Button>
              </div>
            )}
          </div>
        )}
      </section>

      <Sheet open={controlsOpen && !wide} onOpenChange={setControlsOpen} title={t('map.layersFilters')} side="start" className="w-[min(92vw,320px)]">
        {controls}
      </Sheet>
      <CompareDialog open={compareOpen} onOpenChange={setCompareOpen} current={delegation ?? gov} filters={networkFilters} />
      <CustomerDrawer id={customerId} onClose={() => setCustomerId(null)} />
    </div>
  )
}
