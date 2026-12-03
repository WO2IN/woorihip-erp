'use client'

import { useId, useState } from 'react'
import { Area, CartesianGrid, ComposedChart, Line, ReferenceArea, ReferenceDot, ReferenceLine, XAxis, YAxis } from 'recharts'
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart'
import { cn } from '@/lib/utils'
import { numericAnswer, type ProcessAnswer, type ProcessCheckRecord, type ProcessFieldSpec } from '@/lib/process-checklist'

const chartConfig = {
  avg: { label: '평균', color: 'oklch(0.55 0.2 293)' },
  range: { label: '최소~최대', color: 'oklch(0.55 0.2 293)' },
} satisfies ChartConfig

const OUT_COLOR = 'oklch(0.6 0.22 20)'
const BAND_COLOR = 'oklch(0.7 0.15 150)'
const round = (value: number) => Math.round(value * 1000) / 1000

type Mode = 'trend' | 'heat'
const MODES: [Mode, string][] = [['trend', '추이'], ['heat', '히트맵']]

type Day = {
  date: string
  label: string
  avg: number
  range: [number, number]
  min: number
  max: number
  count: number
  values: number[]
  out: boolean
  [key: string]: unknown
}

/**
 * 도금두께 추이: 측정값(x1~x5)을 점으로 다 찍으면 너무 빽빽해서 날짜마다 하나로 묶고, 보는 방식을 두 가지로 나눴다.
 * 추이(평균선 + 그날 최소~최대 띠) / 히트맵(월×일 칸을 평균 두께 색으로).
 */
export function PlatingTrend({
  field,
  records,
  days = 30,
  expanded = false,
  onExpand,
}: {
  field: ProcessFieldSpec
  records: ProcessCheckRecord[]
  days?: number
  expanded?: boolean
  onExpand?: () => void
}) {
  const [mode, setMode] = useState<Mode>('trend')
  const [hoverLabel, setHoverLabel] = useState<string | null>(null)
  const gid = useId().replace(/:/g, '')
  const byDate = new Map<string, number[]>()
  for (const record of records) {
    const value = numericAnswer(record.answers[field.id] as ProcessAnswer)
    if (value == null) continue
    byDate.set(record.writtenDate, [...(byDate.get(record.writtenDate) ?? []), value])
  }
  const all: Day[] = [...byDate.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, values]) => {
    const min = Math.min(...values)
    const max = Math.max(...values)
    return {
      date,
      label: expanded ? date.slice(2).replace(/-/g, '.') : date.slice(5).replace('-', '.'),
      avg: round(values.reduce((sum, value) => sum + value, 0) / values.length),
      range: [min, max],
      min,
      max,
      count: values.length,
      values,
      out: (field.min != null && min < field.min) || (field.max != null && max > field.max),
    }
  })
  // 달력은 기간 전체, 나머지는 카드에서 최근 N일
  const data = expanded || mode === 'heat' ? all : all.slice(-days)
  const latest = data.at(-1)
  const lows = data.map((point) => point.min)
  const highs = data.map((point) => point.max)
  const avgs = data.map((point) => point.avg)
  const center = avgs.length ? avgs.reduce((sum, value) => sum + value, 0) / avgs.length : 0
  const stats = data.length ? { avg: round(center), min: Math.min(...lows), max: Math.max(...highs) } : null
  const outDays = data.filter((point) => point.out).length
  const lo = Math.floor((Math.min(...lows, field.min ?? Infinity) - 0.1) * 10) / 10
  const hi = Math.ceil((Math.max(...highs, field.min ?? -Infinity) + 0.1) * 10) / 10
  const plotData = data
  const peak = {
    max: avgs.length > 1 ? avgs.indexOf(Math.max(...avgs)) : -1,
    min: avgs.length > 1 ? avgs.indexOf(Math.min(...avgs)) : -1,
  }
  const interactive = Boolean(onExpand) && !expanded
  const hoverPoint = hoverLabel ? data.find((point) => point.label === hoverLabel) : undefined

  const tooltip = (
    <ChartTooltip
      offset={28}
      allowEscapeViewBox={{ y: true }}
      cursor={{ stroke: 'var(--color-avg)', strokeOpacity: 0.3 }}
      content={(
        <ChartTooltipContent
          className="border-border/40 bg-background/60 shadow-lg backdrop-blur-md"
          hideIndicator
          labelFormatter={(_, payload) => payload?.[0]?.payload?.date}
          formatter={(_, name, item) => {
            if (name !== 'avg') return null
            const point = item.payload as Day
            return (
              <div className="grid gap-0.5 tabular-nums">
                <span>평균 <b>{point.avg}</b></span>
                <span>최소 {point.min} ~ 최대 {point.max}</span>
                <span className="text-muted-foreground">측정 {point.count}개{point.out ? ' · 기준 이탈' : ''}</span>
              </div>
            )
          }}
        />
      )}
    />
  )
  const specLines = (
    <>
      <ReferenceArea y1={field.min} y2={field.max} ifOverflow="hidden" fill={BAND_COLOR} fillOpacity={0.1} strokeOpacity={0} />
      <ReferenceLine y={field.min} stroke={BAND_COLOR} strokeDasharray="4 4" strokeOpacity={0.7} ifOverflow="hidden" />
      <ReferenceLine y={field.max} stroke={BAND_COLOR} strokeDasharray="4 4" strokeOpacity={0.7} ifOverflow="hidden" />
    </>
  )
  const axes = (
    <>
      <CartesianGrid vertical={false} strokeDasharray="3 3" strokeOpacity={0.6} />
      <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} minTickGap={24} fontSize={11} />
      <YAxis tickLine={false} axisLine={false} width={40} domain={[lo, hi]} allowDataOverflow fontSize={11} tickFormatter={(value: number) => value.toFixed(1)} />
    </>
  )
  const chartClass = cn('aspect-auto w-full px-2', expanded ? 'h-80 pt-4' : 'h-48 pt-3')

  return (
    <section
      role={interactive ? 'button' : undefined}
      tabIndex={interactive ? 0 : undefined}
      aria-label={interactive ? '도금두께 전체 기간 보기' : undefined}
      onClick={interactive ? onExpand : undefined}
      onKeyDown={interactive ? (event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onExpand?.() } } : undefined}
      className={cn(
        'flex h-full min-w-0 flex-col overflow-hidden rounded-xl border bg-card transition-shadow hover:shadow-md',
        latest?.out && 'border-rose-200 dark:border-rose-900/60',
        interactive && 'cursor-zoom-in outline-none hover:border-violet-300 focus-visible:ring-2 focus-visible:ring-violet-400 dark:hover:border-violet-800',
      )}
    >
      <div className="flex items-start justify-between gap-3 px-4 pt-4">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold">도금두께</h3>
          <span className="mt-1.5 inline-block whitespace-nowrap rounded-md bg-emerald-50 px-1.5 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-200 tabular-nums dark:bg-emerald-950/40 dark:text-emerald-300 dark:ring-emerald-900">
            기준 {field.min} ~ {field.max} {field.unit}
          </span>
        </div>
        <div className="shrink-0 text-right">
          <p className={cn('text-[26px] font-extrabold leading-none tracking-tight tabular-nums', latest?.out && 'text-rose-600 dark:text-rose-400')}>
            {latest?.avg ?? '-'}
            {latest && <span className="ml-1 text-xs font-semibold text-muted-foreground">{field.unit}</span>}
          </p>
          {latest && <p className="mt-1.5 text-[11px] text-muted-foreground tabular-nums">{latest.date.slice(2).replace(/-/g, '.')} 평균 · {latest.count}개 측정</p>}
          <p className="mt-0.5 text-[11px] text-muted-foreground tabular-nums">{expanded || mode === 'heat' ? '전체' : '최근'} {data.length}일</p>
        </div>
      </div>

      <div className="flex gap-2 px-4 pt-3" role="tablist" aria-label="차트 모양" onClick={(event) => event.stopPropagation()} onKeyDown={(event) => event.stopPropagation()}>
        {MODES.map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={mode === key}
            onClick={() => setMode(key)}
            className={cn(
              'min-w-24 rounded-full border px-5 py-1.5 text-sm font-semibold transition',
              mode === key ? 'border-violet-600 bg-violet-600 text-white dark:border-violet-500 dark:bg-violet-500' : 'text-muted-foreground hover:border-violet-300 hover:text-foreground',
            )}
          >
            {label}
          </button>
        ))}
              </div>

      {data.length === 0 ? (
        <p className="m-4 flex h-40 items-center justify-center rounded-lg bg-muted/40 text-sm text-muted-foreground">아직 기록된 수치가 없습니다.</p>
      ) : mode === 'heat' ? (
        <Calendar data={data} expanded={expanded} />
      ) : mode === 'trend' ? (
        <ChartContainer config={chartConfig} className={chartClass}>
          <ComposedChart data={plotData} onMouseMove={(state) => setHoverLabel(state?.activeLabel != null ? String(state.activeLabel) : null)} onMouseLeave={() => setHoverLabel(null)} margin={{ left: 0, right: 16, top: 22, bottom: 0 }}>
            <defs>
              <linearGradient id={`${gid}-band`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--color-range)" stopOpacity={0.38} />
                <stop offset="100%" stopColor="var(--color-range)" stopOpacity={0.08} />
              </linearGradient>
              <linearGradient id={`${gid}-line`} x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="oklch(0.62 0.2 270)" />
                <stop offset="100%" stopColor="oklch(0.55 0.24 310)" />
              </linearGradient>
            </defs>
            {axes}
            {specLines}
            <ReferenceLine
              y={round(center)}
              stroke="var(--muted-foreground)"
              strokeOpacity={0.55}
              strokeDasharray="2 4"
              label={{ value: `평균 ${round(center)}`, position: 'insideBottomLeft', fontSize: 10, fill: 'var(--muted-foreground)' }}
            />
            {hoverPoint && (
              <>
                <ReferenceLine segment={[{ x: hoverPoint.label, y: hoverPoint.min }, { x: hoverPoint.label, y: hoverPoint.max }]} stroke={OUT_COLOR} strokeDasharray="4 3" strokeWidth={2} ifOverflow="extendDomain" />
                <ReferenceDot x={hoverPoint.label} y={hoverPoint.max} r={3.5} fill={OUT_COLOR} stroke="white" strokeWidth={1.5} ifOverflow="extendDomain" label={{ value: hoverPoint.max, position: 'top', fontSize: 13, fontWeight: 800, fill: OUT_COLOR }} />
                <ReferenceDot x={hoverPoint.label} y={hoverPoint.min} r={3.5} fill={OUT_COLOR} stroke="white" strokeWidth={1.5} ifOverflow="extendDomain" label={{ value: hoverPoint.min, position: 'bottom', fontSize: 13, fontWeight: 800, fill: OUT_COLOR }} />
              </>
            )}
            {tooltip}
            <Area dataKey="range" type="monotone" stroke="none" fill={`url(#${gid}-band)`} activeDot={false} isAnimationActive={false} />
            <Line
              dataKey="avg"
              type="monotone"
              stroke={`url(#${gid}-line)`}
              strokeWidth={2.75}
              strokeLinecap="round"
              style={{ filter: 'drop-shadow(0 3px 5px oklch(0.55 0.2 293 / 0.35))' }}
              isAnimationActive={false}
              activeDot={{ r: 6, strokeWidth: 3, stroke: 'white', fill: 'oklch(0.55 0.22 293)' }}
              dot={(props: { cx?: number; cy?: number; index?: number; payload?: Day }) => {
                const { cx, cy, index, payload } = props
                if (cx == null || cy == null || index == null || !payload) return <g key={index} />
                if (payload.out) return <circle key={index} cx={cx} cy={cy} r={5.5} fill={OUT_COLOR} stroke="white" strokeWidth={2} />
                if (index === data.length - 1) {
                  return (
                    <g key={index}>
                      <circle cx={cx} cy={cy} r={11} fill="oklch(0.55 0.2 293)" fillOpacity={0.15} />
                      <circle cx={cx} cy={cy} r={5} fill="oklch(0.55 0.22 293)" stroke="white" strokeWidth={2.5} />
                      <text x={cx} y={cy - 14} textAnchor="middle" fontSize={11} fontWeight={700} fill="oklch(0.45 0.2 293)">{payload.avg}</text>
                    </g>
                  )
                }
                if (index === peak.max || index === peak.min) {
                  const top = index === peak.max
                  return (
                    <g key={index}>
                      <circle cx={cx} cy={cy} r={3.5} fill="white" stroke="oklch(0.55 0.2 293)" strokeWidth={2} />
                      <text x={cx} y={top ? cy - 9 : cy + 16} textAnchor="middle" fontSize={10} fontWeight={600} fill="var(--muted-foreground)">{payload.avg}</text>
                    </g>
                  )
                }
                return <g key={index} />
              }}
            />
          </ComposedChart>
        </ChartContainer>
      ) : null}

      {stats && (
        <dl className="mt-1 grid grid-cols-4 divide-x border-t bg-muted/25 text-center">
          {[['평균', stats.avg], ['최소', stats.min], ['최대', stats.max]].map(([label, value]) => (
            <div key={label} className="px-2 py-2">
              <dt className="text-[10px] font-medium text-muted-foreground">{label}</dt>
              <dd className="text-sm font-bold tabular-nums">{value}</dd>
            </div>
          ))}
          <div className="px-2 py-2">
            <dt className="text-[10px] font-medium text-muted-foreground">이탈</dt>
            <dd className={cn('text-sm font-bold tabular-nums', outDays ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400')}>{outDays}일</dd>
          </div>
        </dl>
      )}
    </section>
  )
}

/** 월 × 일 칸을 그날 평균 도금두께의 진하기로 칠한다. 기준을 벗어난 날은 빨간 테두리. */
function Calendar({ data, expanded }: { data: Day[]; expanded: boolean }) {
  const byDay = new Map(data.map((point) => [point.date, point]))
  const months = [...new Set(data.map((point) => point.date.slice(0, 7)))]
  const avgs = data.map((point) => point.avg)
  const low = Math.min(...avgs)
  const high = Math.max(...avgs)
  const span = high - low || 1
  return (
    <div className={cn('px-4 pb-1 pt-3', expanded && 'pt-5')}>
      <div className="grid items-center gap-[3px]" style={{ gridTemplateColumns: 'auto repeat(31, minmax(0, 1fr))' }}>
        <span />
        {Array.from({ length: 31 }, (_, index) => (
          <span key={index} className="text-center text-[9px] tabular-nums text-muted-foreground">{(index + 1) % 5 === 0 || index === 0 ? index + 1 : ''}</span>
        ))}
        {months.map((month) => (
          <div key={month} className="contents">
            <span className="pr-1.5 text-right text-[11px] tabular-nums text-muted-foreground">{+month.slice(5)}월</span>
            {Array.from({ length: 31 }, (_, index) => {
              const date = `${month}-${String(index + 1).padStart(2, '0')}`
              const point = byDay.get(date)
              if (!point) return <span key={index} className={cn('rounded-[3px] bg-muted/40', expanded ? 'h-5' : 'h-4')} />
              const pct = 18 + ((point.avg - low) / span) * 82
              return (
                <span
                  key={index}
                  title={`${date} · 평균 ${point.avg} (최소 ${point.min} ~ 최대 ${point.max}, ${point.count}개)${point.out ? ' · 기준 이탈' : ''}`}
                  className={cn('rounded-[3px]', expanded ? 'h-5' : 'h-4', point.out && 'ring-2 ring-rose-500')}
                  style={{ background: `color-mix(in oklch, oklch(0.55 0.2 293) ${pct}%, transparent)` }}
                />
              )
            })}
          </div>
        ))}
      </div>
      <div className="mt-3 flex items-center justify-end gap-2 text-[11px] tabular-nums text-muted-foreground">
        <span>{round(low)}</span>
        <span className="h-2 w-24 rounded-full" style={{ background: 'linear-gradient(to right, color-mix(in oklch, oklch(0.55 0.2 293) 18%, transparent), oklch(0.55 0.2 293))' }} />
        <span>{round(high)}</span>
        <span>㎛ (진할수록 두꺼움)</span>
      </div>
    </div>
  )
}
