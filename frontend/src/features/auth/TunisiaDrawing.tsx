/** Tunisia drawn flat like a survey sheet, with the governorate the visitor is heading to marked. */
import { useMemo } from 'react'
import { project, projectedPolygons } from '@/components/three/geo'
import { useBoundaries } from '@/hooks/useBoundaries'
import { cn } from '@/lib/cn'
import { governorateById } from '@/contract/reference'

const MERIDIANS = [8, 9, 10, 11]
const PARALLELS = [31, 32, 33, 34, 35, 36, 37]

export function TunisiaDrawing({ highlight, className }: { highlight: string | null; className?: string }) {
  const { data } = useBoundaries()
  const shapes = useMemo(
    () =>
      data?.governorates.features.map((feature) => ({
        id: String(feature.properties?.id),
        d: projectedPolygons(feature.geometry)
          .flat()
          .map((ring) => `M${ring.map(([x, north]) => `${x.toFixed(3)} ${(-north).toFixed(3)}`).join('L')}Z`)
          .join(''),
      })),
    [data],
  )
  const centre = highlight ? governorateById.get(highlight)?.center : undefined
  const pin = centre && project(centre[0], centre[1])

  return (
    <svg viewBox="-2.55 -4.1 5.1 8.2" className={cn('size-full', className)} aria-hidden direction="ltr">
      <g className="stroke-[var(--model-grid)]" fill="none">
        {MERIDIANS.map((lng) => {
          const [x] = project(lng, 0)
          return <line key={lng} x1={x} x2={x} y1={-4.1} y2={4.1} vectorEffect="non-scaling-stroke" />
        })}
        {PARALLELS.map((lat) => {
          const [, north] = project(0, lat)
          return <line key={lat} x1={-2.55} x2={2.55} y1={-north} y2={-north} vectorEffect="non-scaling-stroke" />
        })}
      </g>
      <g className="fill-ink-3 font-mono text-[0.13px]">
        {PARALLELS.filter((lat) => lat % 2).map((lat) => (
          <text key={lat} x={-2.45} y={-project(0, lat)[1] - 0.06}>
            {lat}°N
          </text>
        ))}
      </g>
      {shapes?.map((shape) => (
        <path key={shape.id} d={shape.d} strokeWidth="1" vectorEffect="non-scaling-stroke" className={cn('stroke-[var(--model-edge)]', shape.id === highlight ? 'fill-brand' : 'fill-[var(--model-cap)]')} />
      ))}
      {pin && (
        <g transform={`translate(${pin[0]} ${-pin[1]})`} fill="none" className="stroke-[var(--model-hot-edge)]">
          <circle r="0.34" strokeWidth="1.5" vectorEffect="non-scaling-stroke" className="animate-[ping-ring_2s_ease-out_infinite]" />
          <circle r="0.05" className="fill-white" stroke="none" />
        </g>
      )}
    </svg>
  )
}
