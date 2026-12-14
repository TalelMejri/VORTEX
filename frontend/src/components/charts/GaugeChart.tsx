import { HIGH_RANK, MEDIUM_RANK } from '@/contract/score'
/** Half-circle gauge drawn in SVG, segmented by the classes it measures against. */
import { useTranslation } from 'react-i18next'

export interface GaugeSegment {
  from: number
  to: number
  color: string
}

const point = (cx: number, cy: number, r: number, fraction: number) => {
  const angle = Math.PI * (1 - fraction)
  return [cx + r * Math.cos(angle), cy - r * Math.sin(angle)]
}

const arc = (from: number, to: number) => {
  const [x0, y0] = point(100, 96, 80, from)
  const [x1, y1] = point(100, 96, 80, to)
  return `M ${x0} ${y0} A 80 80 0 0 1 ${x1} ${y1}`
}

/** The gauge is coloured at the same thresholds that class a customer. */
const [MEDIUM_FROM, HIGH_FROM] = [MEDIUM_RANK * 100, HIGH_RANK * 100]
export const CHURN_SEGMENTS: GaugeSegment[] = [
  { from: 0, to: MEDIUM_FROM, color: 'var(--success)' },
  { from: MEDIUM_FROM, to: HIGH_FROM, color: 'var(--warning)' },
  { from: HIGH_FROM, to: 100, color: 'var(--critical)' },
]

export const QOE_SEGMENTS: GaugeSegment[] = [
  { from: 0, to: 50, color: 'var(--band-critical)' },
  { from: 50, to: 65, color: 'var(--band-severe)' },
  { from: 65, to: 80, color: 'var(--band-degraded)' },
  { from: 80, to: 90, color: 'var(--band-good)' },
  { from: 90, to: 100, color: 'var(--band-excellent)' },
]

export function GaugeChart({
  value,
  segments,
  display,
  caption,
  label,
  className,
}: {
  /** 0 to 100, or null when not evaluated. */
  value: number | null
  segments: GaugeSegment[]
  display: string
  caption: string
  label: string
  className?: string
}) {
  const { i18n } = useTranslation()
  const rtl = i18n.language === 'ar'
  const fraction = value == null ? null : Math.min(1, Math.max(0, value / 100))
  const [mx, my] = point(100, 96, 80, fraction ?? 0)
  return (
    <figure className={className} aria-label={`${label}: ${display}. ${caption}`} role="img">
      <svg viewBox="0 0 200 112" className="mx-auto w-full max-w-56">
        <g transform={rtl ? 'translate(200 0) scale(-1 1)' : undefined}>
          {segments.map((s) => (
            <path key={s.from} d={arc(s.from / 100 + 0.006, s.to / 100 - 0.006)} stroke={s.color} strokeWidth="11" fill="none" opacity={value == null || (value >= s.from && value < s.to) || (value === 100 && s.to === 100) ? 1 : 0.28} />
          ))}
          {fraction != null && <circle cx={mx} cy={my} r="8" fill="var(--surface)" stroke="var(--ink)" strokeWidth="3" />}
        </g>
        <text x="100" y="88" textAnchor="middle" fill="var(--ink)" fontSize="30" fontWeight="600" style={{ fontFamily: 'var(--font-display)' }}>
          {display}
        </text>
        <text x="100" y="107" textAnchor="middle" fill="var(--ink-3)" fontSize="11">
          {caption}
        </text>
      </svg>
    </figure>
  )
}
