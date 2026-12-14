import { BarChart, HeatmapChart, LineChart, PieChart, RadarChart } from 'echarts/charts'
import { AriaComponent, GridComponent, MarkLineComponent, RadarComponent, TooltipComponent, VisualMapComponent } from 'echarts/components'
import * as echarts from 'echarts/core'
import { CanvasRenderer } from 'echarts/renderers'
import { useEffect, useRef } from 'react'
import { cn } from '@/lib/cn'

echarts.use([BarChart, HeatmapChart, LineChart, PieChart, RadarChart, AriaComponent, GridComponent, MarkLineComponent, RadarComponent, TooltipComponent, VisualMapComponent, CanvasRenderer])

export type EChartsOption = echarts.EChartsCoreOption

export function EChart({
  option,
  label,
  height = 240,
  onSelect,
  className,
}: {
  option: EChartsOption
  label: string
  height?: number | string
  onSelect?: (index: number, name: string) => void
  className?: string
}) {
  const host = useRef<HTMLDivElement>(null)
  const chart = useRef<echarts.ECharts | null>(null)
  const select = useRef(onSelect)

  useEffect(() => {
    select.current = onSelect
  }, [onSelect])

  useEffect(() => {
    const element = host.current!
    const instance = echarts.init(element)
    chart.current = instance
    instance.on('click', (params) => select.current?.(params.dataIndex, params.name))
    const observer = new ResizeObserver(() => instance.resize())
    observer.observe(element)
    return () => {
      observer.disconnect()
      instance.dispose()
      chart.current = null
    }
  }, [])

  useEffect(() => {
    chart.current?.setOption(option, { replaceMerge: ['series', 'xAxis', 'yAxis'] })
  }, [option])

  // ECharts draws left to right; mirroring is done through axis options, not CSS direction.
  return <div ref={host} role="img" aria-label={label} dir="ltr" className={cn('w-full min-w-0', onSelect && 'cursor-pointer', className)} style={{ height }} />
}
