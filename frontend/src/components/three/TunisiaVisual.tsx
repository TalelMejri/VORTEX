/** Loads the 3D map lazily; without WebGL the same map is drawn flat, and it works by keyboard too. */
import { lazy, Suspense, useEffect, useRef, useState, type PointerEvent } from 'react'
import { useTranslation } from 'react-i18next'
import type { FeatureCollection } from 'geojson'
import { ErrorBoundary } from '@/components/shared/states'
import { useBoundaries } from '@/hooks/useBoundaries'
import { useReducedMotionPref } from '@/hooks/useMedia'
import { hasWebGL, projectedPolygons, type MapGovernorate } from './geo'

const Scene = lazy(() => import('./TunisiaScene'))

function FlatMap({ governorates, selected, onSelect }: { governorates: FeatureCollection; selected: string | null; onSelect: (id: string) => void }) {
  return (
    <svg viewBox="-2.3 -4.1 4.6 8.2" className="size-full" aria-hidden>
      {governorates.features.map((feature) => {
        const id = String(feature.properties?.id)
        const d = projectedPolygons(feature.geometry)
          .flat()
          .map((ring) => `M${ring.map(([x, north]) => `${x.toFixed(3)} ${(-north).toFixed(3)}`).join('L')}Z`)
          .join('')
        return <path key={id} d={d} onClick={() => onSelect(id)} className="cursor-pointer stroke-[var(--model-edge)] hover:fill-brand" fill={selected === id ? 'var(--model-hot-cap)' : 'var(--model-cap)'} strokeWidth="0.012" />
      })}
    </svg>
  )
}

export function TunisiaVisual({
  regions,
  selected,
  onSelect,
  className,
}: {
  regions: MapGovernorate[]
  selected: string | null
  onSelect: (id: string) => void
  className?: string
}) {
  const { t } = useTranslation()
  const reduced = useReducedMotionPref()
  const { data: boundaries } = useBoundaries()
  const host = useRef<HTMLDivElement>(null)
  const [visible, setVisible] = useState(true)
  const [webgl] = useState(hasWebGL)
  const [lost, setLost] = useState(false)
  const [focused, setFocused] = useState<string | null>(null)
  const redraw = useRef<(() => void) | null>(null)
  const turn = useRef(0)
  const grab = useRef({ x: 0, turn: 0 })

  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting))
    observer.observe(host.current!)
    return () => observer.disconnect()
  }, [])

  const down = (event: PointerEvent) => {
    grab.current = { x: event.clientX, turn: turn.current }
  }
  const move = (event: PointerEvent) => {
    if (event.buttons !== 1) return
    turn.current = Math.min(0.9, Math.max(-0.9, grab.current.turn + (event.clientX - grab.current.x) / 260))
    redraw.current?.()
  }

  const flat = boundaries && <FlatMap governorates={boundaries.governorates} selected={focused ?? selected} onSelect={onSelect} />

  return (
    // Vertical swipes still scroll the page on touch screens; horizontal drags turn the model.
    <div ref={host} className={className} onPointerDown={down} onPointerMove={move} style={{ touchAction: 'pan-y' }}>
      <div className="size-full" role="img" aria-label={t('landing.mapLabel')} dir="ltr">
        {boundaries && webgl && !lost ? (
          <ErrorBoundary>
            <Suspense fallback={flat}>
              <Scene regions={regions} boundaries={boundaries} selected={focused ?? selected} turn={turn} animate={!reduced} visible={visible} onSelect={onSelect} redraw={redraw} onLost={() => setLost(true)} />
            </Suspense>
          </ErrorBoundary>
        ) : (
          flat
        )}
      </div>
      {/* One stop per governorate for keyboard and screen readers; the focused one becomes visible. */}
      <ul className="absolute start-4 bottom-4 z-10">
        {regions.map((r) => (
          <li key={r.id}>
            <button
              type="button"
              onClick={() => onSelect(r.id)}
              onFocus={() => setFocused(r.id)}
              onBlur={() => setFocused(null)}
              className="sr-only border-t-2 border-brand bg-[var(--model-paper)] text-[var(--model-paper-ink)] focus:not-sr-only focus:block focus:px-3 focus:py-2 focus:text-sm focus:font-semibold"
            >
              {r.title} · {r.detail}
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
