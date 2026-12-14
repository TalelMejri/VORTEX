import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { NOW } from '@/contract/reference'
import type { MetricFormat } from '@/contract/types'

const LOCALES: Record<string, string> = { en: 'en-GB', fr: 'fr-TN', ar: 'ar-TN' }

export const createFormatters = (language: string) => {
  const locale = LOCALES[language] ?? 'en-GB'
  const num = (options: Intl.NumberFormatOptions) => {
    const f = new Intl.NumberFormat(locale, options)
    return (v: number) => f.format(v)
  }
  const int = num({ maximumFractionDigits: 0 })
  const compact = num({ notation: 'compact', maximumFractionDigits: 1 })
  const percent = num({ style: 'percent', maximumFractionDigits: 1 })
  const percent0 = num({ style: 'percent', maximumFractionDigits: 0 })
  const score = num({ minimumFractionDigits: 1, maximumFractionDigits: 1 })
  const decimal = num({ maximumFractionDigits: 2 })
  // Model coefficients are quoted in full: rounding 0.085 to 0.09 would misstate the assumption.
  const coefficient = num({ maximumFractionDigits: 3 })
  const signed = num({ maximumFractionDigits: 1, signDisplay: 'exceptZero' })
  const date = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', timeZone: 'Africa/Tunis' })
  const fullDate = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Africa/Tunis' })
  const month = new Intl.DateTimeFormat(locale, { month: 'short', timeZone: 'Africa/Tunis' })
  const monthYear = new Intl.DateTimeFormat(locale, { month: 'short', year: 'numeric', timeZone: 'Africa/Tunis' })
  const time = new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'Africa/Tunis' })
  const dateTime = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'Africa/Tunis' })
  const relative = new Intl.RelativeTimeFormat(locale, { numeric: 'auto', style: 'short' })
  const hours = num({ style: 'unit', unit: 'hour', unitDisplay: 'short', maximumFractionDigits: 1 })
  const minutes = num({ style: 'unit', unit: 'minute', unitDisplay: 'short', maximumFractionDigits: 0 })

  /** The churn score is a rank out of 100, not a probability. */
  const risk = (v: number) => `${int(v * 100)}/100`

  return {
    locale,
    risk,
    int,
    compact,
    percent,
    percent0,
    score,
    decimal,
    coefficient,
    signed,
    date: (iso: string) => date.format(new Date(iso)),
    fullDate: (iso: string) => fullDate.format(new Date(iso)),
    month: (iso: string | number) => month.format(typeof iso === 'number' ? new Date(Date.UTC(2026, iso, 15)) : new Date(iso)),
    monthYear: (iso: string) => monthYear.format(new Date(iso)),
    dateTime: (iso: string) => dateTime.format(new Date(iso)),
    time: (iso: string) => time.format(new Date(iso)),
    /** Relative to the data's clock. */
    ago: (iso: string) => {
      const min = Math.round((Date.parse(iso) - NOW) / 60_000)
      if (Math.abs(min) < 60) return relative.format(min, 'minute')
      if (Math.abs(min) < 36 * 60) return relative.format(Math.round(min / 60), 'hour')
      return relative.format(Math.round(min / 1440), 'day')
    },
    duration: (min: number) => (min < 90 ? minutes(min) : hours(min / 60)),
    metric: (value: number, format: MetricFormat) =>
      format === 'risk' ? risk(value) : format === 'percent' ? percent(value) : format === 'score' ? score(value) : format === 'integer' ? int(value) : format === 'points' ? score(value) : decimal(value),
  }
}

export type Formatters = ReturnType<typeof createFormatters>

export const useFormat = () => {
  const { i18n } = useTranslation()
  return useMemo(() => createFormatters(i18n.language), [i18n.language])
}
