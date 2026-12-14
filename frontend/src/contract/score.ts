/**
 * The scales both halves read the data with: the official experience classes, the radio thresholds
 * of the Orange data dictionary, and the churn risk groups.
 */
import type { KpiId, Risk } from './schemas'

export const BANDS = ['excellent', 'good', 'degraded', 'severe', 'critical'] as const
export type Band = (typeof BANDS)[number] | 'na'

/** Official grid: >=90, 80-89, 65-79, 50-64, <50. Action threshold is below 65. */
export const bandOf = (score: number | null): Band =>
  score == null ? 'na' : score >= 90 ? 'excellent' : score >= 80 ? 'good' : score >= 65 ? 'degraded' : score >= 50 ? 'severe' : 'critical'

export const ACTION_THRESHOLD = 65

/** Map classes for the share of customers below the action threshold. */
export const SHARE_BANDS = ['low', 'moderate', 'high', 'severe'] as const
export type ShareBand = (typeof SHARE_BANDS)[number] | 'na'

export const shareBandOf = (share: number | null): ShareBand =>
  share == null ? 'na' : share < 0.1 ? 'low' : share < 0.2 ? 'moderate' : share < 0.35 ? 'high' : 'severe'

/**
 * The churn model's scores give an order, not a probability, so customers are classed by rank:
 * the top 5% are high risk and the next 15% medium.
 */
export const HIGH_RANK = 0.95
export const MEDIUM_RANK = 0.8
export const riskOf = (rank: number): Risk => (rank >= HIGH_RANK ? 'high' : rank >= MEDIUM_RANK ? 'medium' : 'low')

export interface Scale {
  unit: string
  /** Value that earns 100, the "good" threshold (80), the "bad" threshold (50) and the value that earns 0. */
  best: number
  good: number
  bad: number
  worst: number
}

export const KPI_DEFS: Readonly<Record<KpiId, Scale & { decimals: number; weight: number }>> = {
  availability: { unit: '%', best: 100, good: 98, bad: 96, worst: 85, decimals: 1, weight: 0.18 },
  setupSuccess: { unit: '%', best: 100, good: 98, bad: 97, worst: 88, decimals: 1, weight: 0.12 },
  dropRate: { unit: '%', best: 0, good: 1.5, bad: 2, worst: 8, decimals: 2, weight: 0.12 },
  prbLoad: { unit: '%', best: 30, good: 78, bad: 80, worst: 100, decimals: 0, weight: 0.18 },
  dlThroughput: { unit: 'Mbit/s', best: 25, good: 5, bad: 4, worst: 0, decimals: 1, weight: 0.16 },
  ulThroughput: { unit: 'Mbit/s', best: 6, good: 1.2, bad: 1, worst: 0, decimals: 1, weight: 0.06 },
  cqi: { unit: '', best: 12, good: 7.5, bad: 7, worst: 3, decimals: 1, weight: 0.08 },
  interference: { unit: 'dBm', best: -118, good: -105, bad: -100, worst: -88, decimals: 0, weight: 0.05 },
  dlDelay: { unit: 'ms', best: 40, good: 190, bad: 200, worst: 420, decimals: 0, weight: 0.05 },
}

const GOOD = 80
const BAD = 50

const piecewise = (x: number, points: readonly (readonly [number, number])[]): number => {
  const sorted = [...points].sort((a, b) => a[0] - b[0])
  if (x <= sorted[0][0]) return sorted[0][1]
  for (let i = 1; i < sorted.length; i++) {
    const [x1, y1] = sorted[i]
    if (x <= x1) {
      const [x0, y0] = sorted[i - 1]
      return y0 + ((x - x0) / (x1 - x0)) * (y1 - y0)
    }
  }
  return sorted[sorted.length - 1][1]
}

export const normalise = (value: number, s: Scale): number =>
  piecewise(value, [
    [s.best, 100],
    [s.good, GOOD],
    [s.bad, BAD],
    [s.worst, 0],
  ])

export type Grade = 'good' | 'degraded' | 'bad'

export const gradeKpi = (value: number, s: Scale): Grade => {
  const score = normalise(value, s)
  return score >= GOOD - 1e-9 ? 'good' : score >= BAD - 1e-9 ? 'degraded' : 'bad'
}
