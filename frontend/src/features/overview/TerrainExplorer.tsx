/**
 * "Where it hurts": the country as a 3D model whose heights are the figures a team acts on, next to
 * the same figures as a ranked list and the detail of one governorate.
 */
import { ArrowRight, RotateCcw } from 'lucide-react'
import { lazy, Suspense, useMemo, useRef, useState, type PointerEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { ErrorBoundary, LoadingState } from '@/components/shared/states'
import { hasWebGL, project, projectedPolygons } from '@/components/three/geo'
import type { TerrainItem } from '@/components/three/TerrainScene'
import { Button } from '@/components/ui/button'
import { Segmented } from '@/components/ui/controls'
import { useRegions } from '@/hooks/queries'
import { useBoundaries } from '@/hooks/useBoundaries'
import { useFormat } from '@/hooks/useFormat'
import { useGeoName } from '@/hooks/useGeoName'
import { useReducedMotionPref } from '@/hooks/useMedia'
import { cn } from '@/lib/cn'
import { cssVar, SHARE_VAR } from '@/lib/palette'
import { SHARE_BANDS, shareBandOf } from '@/contract/score'
import type { ScopeStats } from '@/services'
import { governorateById } from '@/contract/reference'
import { usePrefs, type Workspace } from '@/stores/prefs'

const Scene = lazy(() => import('@/components/three/TerrainScene'))

const MEASURES = {
  experience: { count: (g: ScopeStats) => g.under65, rate: (g: ScopeStats) => g.shareUnder65 ?? 0 },
  churn: { count: (g: ScopeStats) => g.highRisk, rate: (g: ScopeStats) => g.highRiskShare },
  network: { count: (g: ScopeStats) => g.sitesAtRisk, rate: (g: ScopeStats) => (g.sites ? g.sitesAtRisk / g.sites : 0) },
}
type Measure = keyof typeof MEASURES
const FIRST: Record<Workspace, Measure> = { national: 'experience', care: 'experience', network: 'network', marketing: 'churn' }
/** One hue, light to dark, for rates that have no official grid. */
const RAMP = ['var(--heat-2)', 'var(--heat-3)', 'var(--heat-4)', 'var(--heat-5)']
const SHOWN = 6
const NO_FILTERS = {}

export function TerrainExplorer({ governorates }: { governorates: ScopeStats[] }) {
  const { t, i18n } = useTranslation()
  const f = useFormat()
  const name = useGeoName()
  const theme = usePrefs((s) => s.resolvedTheme)
  const workspace = usePrefs((s) => s.workspace)
  const reduced = useReducedMotionPref()
  const { data: regions = governorates } = useRegions('governorate', null, NO_FILTERS)
  const { data: boundaries } = useBoundaries()
  const [measure, setMeasure] = useState<Measure>(FIRST[workspace])
  const [picked, setPicked] = useState<string | null>(null)
  const [all, setAll] = useState(false)
  const [webgl] = useState(hasWebGL)
  const [lost, setLost] = useState(false)
  const redraw = useRef<(() => void) | null>(null)
  const turn = useRef(0)
  const grab = useRef({ x: 0, turn: 0 })

  const { count, rate } = MEASURES[measure]
  const rows = useMemo(() => [...regions].sort((a, b) => count(b) - count(a) || rate(b) - rate(a)), [regions, count, rate])
  const most = Math.max(1, ...rows.map(count))
  const peak = Math.max(0, ...rows.map(rate))
  const colorOf = (g: ScopeStats) => (measure === 'experience' ? SHARE_VAR[shareBandOf(g.shareUnder65)] : RAMP[peak ? Math.min(3, Math.floor((rate(g) / peak) * 4)) : 0])
  const current = rows.find((g) => g.id === picked) ?? rows[0]
  const place = rows.indexOf(current) + 1
  const arabic = i18n.language === 'ar'

  const items: TerrainItem[] = useMemo(
    () =>
      rows.map((g, i) => {
        const governorate = governorateById.get(g.id)!
        return {
          id: g.id,
          title: arabic ? governorate.ar : governorate.name,
          secondary: arabic ? governorate.name : governorate.ar,
          detail: `${f.int(count(g))} · ${f.percent0(rate(g))}`,
          centre: project(governorate.center[0], governorate.center[1]),
          height: 0.06 + (count(g) / most) * 1.05,
          // WebGL needs the value behind the token, which changes with the theme.
          color: cssVar(colorOf(g).slice(4, -1)),
          rank: i < 3 && count(g) > 0 ? i + 1 : null,
        }
      }),
    // colorOf, count and rate all follow from the measure.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [rows, arabic, f, measure, most, peak, theme],
  )

  const legend =
    measure === 'experience'
      ? SHARE_BANDS.map((band) => ({ color: SHARE_VAR[band], label: t(`shareBand.${band}`) }))
      : RAMP.map((color, i) => ({ color, label: `${f.percent0((peak * i) / 4)} – ${f.percent0((peak * (i + 1)) / 4)}` }))

  const drag = {
    onPointerDown: (event: PointerEvent) => {
      grab.current = { x: event.clientX, turn: turn.current }
    },
    onPointerMove: (event: PointerEvent) => {
      if (event.buttons !== 1) return
      turn.current = Math.min(0.9, Math.max(-0.9, grab.current.turn + (event.clientX - grab.current.x) / 260))
      redraw.current?.()
    },
  }

  const flat = boundaries && (
    <svg viewBox="-2.3 -4.1 4.6 8.2" className="size-full p-4" aria-hidden direction="ltr">
      {boundaries.governorates.features.map((feature) => {
        const id = String(feature.properties?.id)
        const region = rows.find((g) => g.id === id)!
        const d = projectedPolygons(feature.geometry)
          .flat()
          .map((ring) => `M${ring.map(([x, north]) => `${x.toFixed(3)} ${(-north).toFixed(3)}`).join('L')}Z`)
          .join('')
        return <path key={id} d={d} onClick={() => setPicked(id)} className="cursor-pointer" fill={colorOf(region)} stroke="var(--model-edge)" strokeWidth={id === current.id ? 0.05 : 0.012} />
      })}
    </svg>
  )

  return (
    <section className="panel min-w-0" aria-labelledby="terrain-title">
      <header className="flex flex-wrap items-end justify-between gap-3 border-b-2 border-ink px-4 pt-3 pb-2.5">
        <div className="min-w-0">
          <h2 id="terrain-title" className="text-xl font-extrabold">
            {t('overview.terrain.title')}
          </h2>
          <p className="text-xs text-ink-3">{t('overview.terrain.subtitle')}</p>
        </div>
        <div className="flex max-w-full flex-wrap items-center gap-2">
          <Segmented
            label={t('overview.terrain.measureLabel')}
            value={measure}
            onChange={setMeasure}
            // On a phone the three choices share the width and may wrap.
            className="max-sm:flex max-sm:w-full max-sm:[&>button]:flex-1 max-sm:[&>button]:px-1.5 max-sm:[&>button]:leading-tight max-sm:[&>button]:whitespace-normal"
            options={(Object.keys(MEASURES) as Measure[]).map((key) => ({ value: key, label: t(`overview.terrain.measure.${key}`) }))}
          />
        </div>
      </header>

      <div className="grid lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div className="relative flex min-w-0 flex-col border-b border-line lg:border-e lg:border-b-0">
          {/* Vertical swipes still scroll the page on touch screens; horizontal drags turn the model. */}
          <div className="relative h-[380px] sm:h-[480px] lg:h-auto lg:min-h-[560px] lg:flex-1" style={{ touchAction: 'pan-y' }} {...drag}>
            <div className="survey-field pointer-events-none absolute inset-0 [mask-image:radial-gradient(closest-side,black_60%,transparent)]" aria-hidden />
            <div className="absolute inset-0" role="img" aria-label={t('overview.terrain.canvas', { measure: t(`overview.terrain.value.${measure}`) })} dir="ltr">
              {!boundaries ? (
                <LoadingState rows={4} />
              ) : webgl && !lost ? (
                <ErrorBoundary>
                  <Suspense fallback={flat}>
                    <Scene items={items} boundaries={boundaries.governorates} selected={current.id} animate={!reduced} turn={turn} redraw={redraw} onSelect={setPicked} onLost={() => setLost(true)} />
                  </Suspense>
                </ErrorBoundary>
              ) : (
                flat
              )}
            </div>
          </div>
          <Button
            variant="ghost"
            size="icon"
            className="absolute end-2 top-2"
            aria-label={t('overview.terrain.reset')}
            title={t('overview.terrain.reset')}
            onClick={() => {
              turn.current = turn.current ? 0 : 0.6
              redraw.current?.()
            }}
          >
            <RotateCcw />
          </Button>
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-line px-4 py-2.5 text-2xs text-ink-3">
            <p className="font-semibold text-ink-2">{t('overview.terrain.height', { measure: t(`overview.terrain.value.${measure}`) })}</p>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <p>{t(`overview.terrain.rate.${measure}`)}</p>
              <ul className="flex flex-wrap gap-x-2.5 gap-y-1">
                {legend.map((entry) => (
                  <li key={entry.color} className="flex items-center gap-1">
                    <span className="size-2.5" style={{ background: entry.color }} aria-hidden />
                    <span>{entry.label}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>

        <div className="flex min-w-0 flex-col gap-4 p-4">
          <div aria-live="polite">
            <p className="font-mono text-2xs text-ink-3">{t('overview.terrain.rank', { rank: f.int(place), total: f.int(rows.length), measure: t(`overview.terrain.value.${measure}`) })}</p>
            <h3 className="mt-0.5 text-3xl leading-tight font-extrabold">{name(current.id)}</h3>
            <p className="text-xs text-ink-2">{t(`cause.${current.cause}`)}</p>
          </div>
          <dl className="grid grid-cols-3 gap-px border border-line bg-line">
            {[
              [t('inspector.belowThreshold'), `${f.int(current.under65)} · ${f.percent0(current.shareUnder65 ?? 0)}`],
              [t('inspector.avgQoe'), current.avgQoe == null ? '—' : f.score(current.avgQoe)],
              [t('overview.terrain.value.churn'), f.int(current.highRisk)],
              [t('inspector.customers'), f.int(current.customers)],
              [t('overview.terrain.value.network'), `${f.int(current.sitesAtRisk)} / ${f.int(current.sites)}`],
              [t('inspector.openIncidents'), f.int(current.openIncidents)],
            ].map(([label, value]) => (
              <div key={label} className="flex flex-col justify-between gap-1 bg-surface p-2.5">
                <dt className="text-2xs leading-tight text-ink-3">{label}</dt>
                <dd className="tnum text-body font-bold sm:text-sm">
                  <bdi dir="ltr">{value}</bdi>
                </dd>
              </div>
            ))}
          </dl>
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="primary">
              <Link to={`/map/${current.id}`}>
                {t('briefing.open', { gov: name(current.id) })}
                <ArrowRight className="rtl:rotate-180" />
              </Link>
            </Button>
          </div>

          <div className="border-t border-line pt-2">
            <ol aria-label={t('overview.terrain.ranking')}>
              {rows.slice(0, all ? rows.length : SHOWN).map((g, i) => (
                <li key={g.id}>
                  <button
                    type="button"
                    aria-pressed={g.id === current.id}
                    onClick={() => setPicked(g.id)}
                    className={cn('grid w-full grid-cols-[1.75rem_minmax(0,7.5rem)_minmax(0,1fr)_auto] items-center gap-2 px-1.5 py-1.5 text-start hover:bg-surface-2', g.id === current.id && 'bg-surface-3')}
                  >
                    <span className="tnum font-mono text-2xs text-ink-3">{f.int(i + 1)}</span>
                    <span className="truncate text-body font-medium">{name(g.id)}</span>
                    <span className="h-2 bg-surface-3" aria-hidden>
                      <span className="block h-full transition-[width] duration-500" style={{ width: `${(count(g) / most) * 100}%`, background: colorOf(g) }} />
                    </span>
                    <span className="tnum min-w-10 text-end text-body font-semibold">{f.int(count(g))}</span>
                  </button>
                </li>
              ))}
            </ol>
            <Button variant="link" size="sm" className="mt-1 px-1.5" aria-expanded={all} onClick={() => setAll((v) => !v)}>
              {all ? t('overview.terrain.fewer') : t('overview.terrain.all', { count: rows.length })}
            </Button>
          </div>
        </div>
      </div>
    </section>
  )
}
