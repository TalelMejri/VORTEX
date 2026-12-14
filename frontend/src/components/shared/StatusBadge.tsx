/** Status is always icon or shape plus text, never colour alone. */
import { AlertOctagon, AlertTriangle, CheckCircle2, CircleDot, Info, MinusCircle } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/cn'
import { RISK_VAR, SEVERITY_VAR, bandVar } from '@/lib/palette'
import { bandOf } from '@/contract/score'
import type { Risk, Severity } from '@/contract/schemas'
import { useFormat } from '@/hooks/useFormat'

export const bandColor = bandVar

export function Pill({ color, children, className }: { color: string; children: ReactNode; className?: string }) {
  return (
    <span
      className={cn('inline-flex items-center gap-1.5 rounded-sm border px-1.5 py-0.5 text-2xs font-semibold whitespace-nowrap text-ink [&_svg]:size-3', className)}
      style={{ borderColor: `color-mix(in srgb, ${color} 45%, transparent)`, background: `color-mix(in srgb, ${color} 13%, transparent)` }}
    >
      {children}
    </span>
  )
}

const BAND_ICON = { excellent: CheckCircle2, good: CheckCircle2, degraded: AlertTriangle, severe: AlertTriangle, critical: AlertOctagon, na: MinusCircle }

export function ScoreBadge({ score, showLabel = false }: { score: number | null; showLabel?: boolean }) {
  const { t } = useTranslation()
  const f = useFormat()
  const band = bandOf(score)
  const Icon = BAND_ICON[band]
  return (
    <Pill color={bandColor(band)}>
      <Icon style={{ color: bandColor(band) }} aria-hidden />
      <span className="tnum">{score == null ? t('band.na') : f.score(score)}</span>
      {showLabel && score != null && <span className="font-medium text-ink-2">{t(`band.${band}`)}</span>}
      {!showLabel && score != null && <span className="sr-only">{t(`band.${band}`)}</span>}
    </Pill>
  )
}

export const RISK_COLOR = RISK_VAR

export function RiskBadge({ risk }: { risk: Risk }) {
  const { t } = useTranslation()
  const Icon = risk === 'high' ? AlertOctagon : risk === 'medium' ? AlertTriangle : CheckCircle2
  return (
    <Pill color={RISK_COLOR[risk]}>
      <Icon style={{ color: RISK_COLOR[risk] }} aria-hidden />
      {t(`risk.${risk}`)}
    </Pill>
  )
}

export const SEVERITY_COLOR = SEVERITY_VAR

export function SeverityBadge({ severity }: { severity: Severity }) {
  const { t } = useTranslation()
  const Icon = severity === 'critical' ? AlertOctagon : severity === 'major' ? AlertTriangle : Info
  return (
    <Pill color={SEVERITY_COLOR[severity]}>
      <Icon style={{ color: SEVERITY_COLOR[severity] }} aria-hidden />
      {t(`severity.${severity}`)}
    </Pill>
  )
}

export function IncidentStatusBadge({ status }: { status: 'open' | 'resolved' }) {
  const { t } = useTranslation()
  const color = status === 'open' ? 'var(--brand)' : 'var(--success)'
  const Icon = status === 'open' ? CircleDot : CheckCircle2
  return (
    <Pill color={color}>
      <Icon style={{ color }} aria-hidden />
      {t(`incidentStatus.${status}`)}
    </Pill>
  )
}
