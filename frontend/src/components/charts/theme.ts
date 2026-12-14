import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { useReducedMotionPref } from '@/hooks/useMedia'
import { usePrefs } from '@/stores/prefs'

export const useChartTheme = () => {
  const theme = usePrefs((s) => s.resolvedTheme)
  const { i18n } = useTranslation()
  const reduced = useReducedMotionPref()
  return useMemo(() => {
    const css = getComputedStyle(document.documentElement)
    const v = (name: string) => css.getPropertyValue(name).trim()
    return {
      theme,
      reduced,
      rtl: i18n.language === 'ar',
      font: i18n.language === 'ar' ? "'IBM Plex Sans Arabic', sans-serif" : "'Inter Variable', system-ui, sans-serif",
      ink: v('--ink'),
      ink2: v('--ink-2'),
      ink3: v('--ink-3'),
      surface: v('--surface'),
      line: v('--line-strong'),
      grid: v('--chart-grid'),
      axis: v('--chart-axis'),
      brand: v('--brand'),
      series: [1, 2, 3, 4, 5].map((i) => v(`--chart-${i}`)),
      band: {
        excellent: v('--band-excellent'),
        good: v('--band-good'),
        degraded: v('--band-degraded'),
        severe: v('--band-severe'),
        critical: v('--band-critical'),
        na: v('--band-na'),
      },
      success: v('--success'),
      warning: v('--warning'),
      critical: v('--critical'),
    }
  }, [theme, reduced, i18n.language])
}

export type ChartTheme = ReturnType<typeof useChartTheme>

export const baseOption = (t: ChartTheme) => ({
  textStyle: { fontFamily: t.font, color: t.ink2 },
  animation: !t.reduced,
  animationDuration: 600,
  animationDurationUpdate: 450,
  tooltip: {
    confine: true,
    backgroundColor: t.surface,
    borderColor: t.line,
    borderWidth: 1,
    padding: [8, 10],
    textStyle: { color: t.ink, fontSize: 12, fontFamily: t.font },
    extraCssText: `border-radius:5px;box-shadow:0 12px 30px -10px rgba(5,10,20,.45);direction:${t.rtl ? 'rtl' : 'ltr'};`,
  },
  aria: { enabled: true },
})

export const categoryAxis = (t: ChartTheme, data: string[]) => ({
  type: 'category' as const,
  data,
  axisLine: { lineStyle: { color: t.axis } },
  axisTick: { show: false },
  axisLabel: { color: t.ink3, fontSize: 11, hideOverlap: true, margin: 10 },
})

export const valueAxis = (t: ChartTheme, format: (v: number) => string) => ({
  type: 'value' as const,
  axisLabel: { color: t.ink3, fontSize: 11, formatter: format },
  splitLine: { lineStyle: { color: t.grid } },
  splitNumber: 4,
})

export const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
