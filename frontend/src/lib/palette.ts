/**
 * The one mapping from meaning to colour. Values live in styles/tokens.css; DOM code uses the CSS
 * variables, and canvas or WebGL code reads their current value with `cssVar`.
 */
import type { Risk, Severity } from '@/contract/schemas'
import type { Band, Grade, ShareBand } from '@/contract/score'

export const bandVar = (band: Band) => `var(--band-${band})`

export const SHARE_VAR: Record<ShareBand, string> = {
  low: bandVar('good'),
  moderate: bandVar('degraded'),
  high: bandVar('severe'),
  severe: bandVar('critical'),
  na: bandVar('na'),
}

export const RISK_VAR: Record<Risk, string> = { high: 'var(--critical)', medium: 'var(--warning)', low: 'var(--success)' }

export const SEVERITY_VAR: Record<Severity, string> = { critical: 'var(--critical)', major: 'var(--warning)', minor: 'var(--chart-2)' }

export const GRADE_VAR: Record<Grade, string> = { good: bandVar('good'), degraded: bandVar('degraded'), bad: bandVar('critical') }

export const cssVar = (name: string, element: Element = document.documentElement) => getComputedStyle(element).getPropertyValue(name).trim()
