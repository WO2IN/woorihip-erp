'use client'

import type { ReactNode } from 'react'
import { CartesianGrid, Line, LineChart, ReferenceLine, XAxis, YAxis } from 'recharts'
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart'
import { getDayRange } from '@/lib/date-utils'

type Metric = 'temperature' | 'humidity'
interface TempHumidityChartProps {
  year: number
  month: number
  entries: { day: number; temperature?: string | null; humidity?: string | null }[]
  limits: Record<Metric, { lower: number; upper: number }>
  action?: ReactNode
}

// 관리기준 점선이 빨강이라 온도는 주황, 습도는 파랑으로 구분한다
const METRICS: { key: Metric; title: string; unit: string; light: string; dark: string; panel: string }[] = [
  { key: 'temperature', title: '온도', unit: '℃', light: '#ea7a0c', dark: '#f59a3c', panel: 'border-orange-200 bg-orange-50 dark:border-orange-400/30 dark:bg-orange-400/10' },
  { key: 'humidity', title: '습도', unit: '%', light: '#257de0', dark: '#338ced', panel: 'border-blue-200 bg-blue-50 dark:border-blue-400/30 dark:bg-blue-400/10' },
]

/** 온도와 습도는 단위가 달라 그래프를 나눈다. 인쇄용 그래프는 temp-humidity-print-sheet.tsx 에 따로 있다. */
export function TempHumidityChart({ year, month, entries, limits, action }: TempHumidityChartProps) {
  const byDay = new Map(entries.map((entry) => [entry.day, entry]))
  return (
    <div className="flex flex-col gap-4 rounded-xl border border-border bg-card p-4 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-bold">온/습도 추이</h2>
        {action}
      </div>
      {METRICS.map(({ key, title, unit, light, dark, panel }) => {
        const { lower, upper } = limits[key]
        const data = getDayRange(year, month).map((day) => {
          const value = byDay.get(day)?.[key]
          return { day: `${day}`, value: value == null || value === '' ? null : Number(value) }
        })
        const top = Math.ceil((Math.max(upper, ...data.map((row) => row.value ?? 0)) + 5) / 10) * 10
        return (
          <section key={key} className={`rounded-lg border p-3 ${panel}`}>
            <h3 className="flex items-center gap-1.5 text-sm font-semibold"><i className="inline-block h-1 w-4 rounded-full" style={{ backgroundColor: light }} />{title} <span className="font-normal text-muted-foreground">{unit}</span>
              <span className="ml-1 rounded-full border bg-background px-2.5 py-0.5 text-xs font-bold tabular-nums" style={{ borderColor: light, color: light }}>관리기준 {lower}~{upper}{unit}</span>
            </h3>
            <ChartContainer config={{ value: { label: `${title}(${unit})`, theme: { light, dark } } }} className="mt-1 aspect-auto h-60 w-full">
              <LineChart data={data} margin={{ left: 0, right: 12, top: 16, bottom: 0 }}>
                <CartesianGrid vertical={false} />
                <XAxis dataKey="day" tickLine={false} axisLine={false} tickMargin={6} interval={0} fontSize={11} />
                <YAxis tickLine={false} axisLine={false} tickMargin={6} width={32} domain={[0, top]} ticks={Array.from({ length: top / 10 + 1 }, (_, index) => index * 10)} />
                <ChartTooltip content={<ChartTooltipContent labelFormatter={(label) => `${month}월 ${label}일`} />} />
                {([['상한', upper], ['하한', lower]] as const).filter(([, value]) => value > 0).map(([label, value]) => (
                  <ReferenceLine key={label} y={value} stroke="#dc2626" strokeWidth={1.5} strokeDasharray="8 5" label={{ value: `${label} ${value}${unit}`, position: 'insideTopLeft', dy: -18, fontSize: 12, fontWeight: 700, fill: 'currentColor' }} />
                ))}
                <Line dataKey="value" type="linear" stroke="var(--color-value)" strokeWidth={2} dot={{ r: 3.5, fill: 'var(--color-value)', stroke: 'var(--card)', strokeWidth: 1.5 }} activeDot={{ r: 5 }} connectNulls isAnimationActive={false} />
              </LineChart>
            </ChartContainer>
          </section>
        )
      })}
    </div>
  )
}
