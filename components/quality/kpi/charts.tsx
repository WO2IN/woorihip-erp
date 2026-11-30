'use client'

import { useMemo } from 'react'
import { Bar, CartesianGrid, Cell, ComposedChart, LabelList, Line, ReferenceLine, XAxis, YAxis } from 'recharts'
import { ChartContainer, ChartTooltip } from '@/components/ui/chart'
import { formatNumber1 } from '@/lib/format'
import { kpiMonthNotYetArrived, formatKpiRate, type InspectionLot, type PeriodStat } from '@/lib/incoming-kpi'
import { cn } from '@/lib/utils'
import { QuantityBucket, defectGapText } from './parts'

/** 출하 ComposedChart — 카드 높이에 맞춰 늘림 */
export const KPI_OUTGOING_CHART_CLASS =
  '!aspect-auto block h-full min-h-[252px] w-full shrink-0 !justify-start [&_.recharts-responsive-container]:!h-full [&_.recharts-responsive-container]:!w-full'

/** 수입·공정·고객·납기 막대 차트 — 옆 분기·반기표와 높이 맞춤 */
export const KPI_RATE_BAR_CHART_CLASS =
  '!aspect-auto block h-full min-h-[280px] w-full flex-1 !justify-start [&_.recharts-responsive-container]:!h-full [&_.recharts-responsive-container]:!min-h-[280px] [&_.recharts-responsive-container]:!w-full'

export const pct = formatKpiRate

export function rateAxisMax(peak: number) {
  const padded = Math.max(peak * 1.15 + 0.3, peak + 0.8)
  if (padded <= 6) return Math.max(4, Math.ceil(padded))
  if (padded <= 15) return Math.ceil(padded / 3) * 3
  if (padded <= 40) return Math.ceil(padded / 5) * 5
  if (padded <= 75) return Math.ceil(padded / 15) * 15
  return 100
}

export function rateChartAxis(months: PeriodStat[], higherBetter = false) {
  const active = months.filter((month) => month.inspected)
  const rates = active.map((month) => month.rate)
  if (!rates.length) return { min: 0, max: 100, ticks: [0, 25, 50, 75, 100] }

  if (higherBetter) {
    const minRate = Math.min(...rates)
    const min = Math.max(0, Math.min(85, Math.floor(minRate / 5) * 5 - 5))
    const max = 100
    const step = (max - min) / 4
    const ticks = [0, 1, 2, 3, 4].map((index) => (index === 4 ? max : Math.round(min + step * index)))
    return { min, max, ticks }
  }

  const peak = Math.max(...rates, ...active.map((month) => month.target))
  const max = rateAxisMax(peak)
  const min = 0
  const step = max / 4
  const ticks = [0, 1, 2, 3, 4].map((index) => {
    const value = index === 4 ? max : step * index
    return Math.round(value * 10) / 10
  })
  return { min, max, ticks }
}

export function quantityByMonth(lots: InspectionLot[]) {
  const byMonth = new Map<string, QuantityBucket>()
  const total: QuantityBucket = { Kg: 0, EA: 0, R: 0 }
  for (const lot of lots) {
    const unit = lot.unit === 'EA' || lot.unit === 'R' ? lot.unit : 'Kg'
    const key = lot.date.slice(0, 7)
    const bucket = byMonth.get(key) ?? { Kg: 0, EA: 0, R: 0 }
    bucket[unit] += lot.quantity
    total[unit] += lot.quantity
    byMonth.set(key, bucket)
  }
  return { byMonth, total }
}

export function KpiRateBarChart({ months, target, customer = false, process = false, delivery = false, certificates = false }: {
  months: PeriodStat[]
  target: number
  customer?: boolean
  process?: boolean
  delivery?: boolean
  certificates?: boolean
}) {
  const higherBetter = customer || delivery
  const axis = useMemo(() => rateChartAxis(months, higherBetter), [months, higherBetter])
  const chartData = useMemo(
    () => months.map((month) => {
      if (!month.inspected) return { ...month, rate: null, barRate: null }
      const barRate = month.rate === 0 ? Math.max(axis.min + (axis.max - axis.min) * 0.02, 0.12) : month.rate
      return { ...month, rate: month.rate, barRate }
    }),
    [months, axis.max, axis.min],
  )
  return (
    <ChartContainer config={{ rate: { label: '실적', color: '#2563eb' } }} className={KPI_RATE_BAR_CHART_CLASS}>
      <ComposedChart data={chartData} barCategoryGap="24%" margin={{ top: 28, right: customer ? 0 : 8, left: 0, bottom: 0 }}>
        <CartesianGrid vertical={false} strokeDasharray="3 3" />
        <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 12 }} height={20} />
        <YAxis
          domain={[axis.min, axis.max]}
          ticks={axis.ticks}
          padding={{ top: 8, bottom: 0 }}
          tickLine={false}
          axisLine={false}
          width={44}
          tick={{ fontSize: 11 }}
          tickFormatter={(value) => `${value}%`}
        />
        {customer && (
          <YAxis
            yAxisId="count"
            orientation="right"
            domain={[0, 'auto']}
            allowDecimals={false}
            tickLine={false}
            axisLine={false}
            width={40}
            tick={{ fontSize: 11 }}
            tickFormatter={(value) => `${value}건`}
          />
        )}
        <ReferenceLine y={target} stroke="#94a3b8" strokeDasharray="5 5" strokeWidth={1.5} />
        <ChartTooltip
          cursor={{ fill: 'rgba(37, 99, 235, 0.06)' }}
          content={({ active, payload }) => (
            <MonthTip
              active={active}
              row={payload?.[0]?.payload as PeriodStat | undefined}
              customer={customer}
              process={process}
              certificates={certificates}
              delivery={delivery}
            />
          )}
        />
        <Bar dataKey="barRate" name="rate" maxBarSize={28} radius={[4, 4, 0, 0]} isAnimationActive={false}>
          {months.map((month) => (
            <Cell
              key={month.key}
              fill={!month.inspected ? 'transparent' : month.ok ? '#16a34a' : month.ok === false ? '#e11d48' : '#2563eb'}
            />
          ))}
          <LabelList
            dataKey="rate"
            position="top"
            content={(props) => {
              const { x, y, width, index } = props
              const row = chartData[index ?? -1]
              if (x == null || y == null || width == null || !row?.inspected || row.rate == null) return null
              return (
                <text x={Number(x) + Number(width) / 2} y={Number(y) - 6} textAnchor="middle" className="fill-slate-600 text-[11px] font-semibold">
                  {formatKpiRate(row.rate)}
                </text>
              )
            }}
          />
        </Bar>
        {customer && (
          <Line
            yAxisId="count"
            type="monotone"
            dataKey="inspected"
            name="count"
            stroke="#f59e0b"
            strokeWidth={2.5}
            dot={{ r: 4, fill: '#f59e0b', stroke: '#ffffff', strokeWidth: 2 }}
            activeDot={{ r: 6 }}
            isAnimationActive={false}
          />
        )}
      </ComposedChart>
    </ChartContainer>
  )
}

export function formatOutgoingRate(rate: number) {
  if (rate === 0) return '0%'
  return formatKpiRate(rate)
}

export function OutgoingRateBarLabel(
  props: { x?: number | string; y?: number | string; width?: number | string; height?: number | string; index?: number },
  rows: { rate: number | null; ok: boolean | null; defect: number; rateBase: number }[],
) {
  const { x, y, width, height, index } = props
  const row = rows[index ?? -1]
  if (x == null || y == null || width == null || row?.rate == null) return null
  const cx = Number(x) + Number(width) / 2
  const barH = Number(height ?? 0)
  const lift = barH < 20 ? 34 : 16
  const cy = Math.max(12, Number(y) - lift)
  const label = formatOutgoingRate(row.rate)
  const failed = row.ok === false
  const stroke = failed ? '#fb7185' : '#4ade80'
  const fill = failed ? '#be123c' : '#15803d'
  const pillW = Math.max(44, label.length * 7 + 14)
  return (
    <g pointerEvents="none">
      <rect x={cx - pillW / 2} y={cy - 15} width={pillW} height={18} rx={5} fill="white" stroke={stroke} strokeWidth={1.25} className="dark:fill-slate-900" />
      <text x={cx} y={cy - 3} textAnchor="middle" fontSize={12} fontWeight={700} fill={fill}>
        {label}
      </text>
    </g>
  )
}

export function OutgoingMonthTip({
  active,
  row,
  target,
  showKg,
  showEa,
}: {
  active?: boolean
  row?: {
    label: string
    rate: number | null
    ok: boolean | null
    rateBase: number
    defect: number
    Kg: number | null
    EA: number | null
  }
  target: number
  showKg: boolean
  showEa: boolean
}) {
  if (!active || !row) return null
  if (row.Kg == null && row.rate == null) return null
  const failed = row.ok === false
  return (
    <div className="min-w-[12rem] overflow-hidden rounded-xl border border-border/60 bg-popover text-popover-foreground shadow-xl">
      <div className="flex items-center justify-between gap-2 border-b bg-muted/50 px-3 py-2">
        <span className="text-sm font-bold text-foreground">{row.label}월</span>
        {row.rate != null && (
          <span
            className={cn(
              'rounded-full px-2 py-0.5 text-[10px] font-bold',
              failed ? 'bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300' : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300',
            )}
          >
            {failed ? '미달' : '달성'}
          </span>
        )}
      </div>
      <div className="space-y-2.5 px-3 py-2.5 text-xs">
        {row.rate != null && (
          <div>
            <p className="text-[10px] font-semibold text-muted-foreground">불량률</p>
            <p className={cn('text-xl font-bold tabular-nums leading-tight', failed ? 'text-rose-600' : 'text-emerald-600')}>
              {formatOutgoingRate(row.rate)}
            </p>
            <p className="mt-0.5 text-[11px] font-medium text-muted-foreground">목표 {target}% 이하 · {defectGapText(row.rate, target)}</p>
          </div>
        )}
        <dl className="grid grid-cols-[3.5rem_1fr] gap-x-2 gap-y-1 border-t border-border/50 pt-2">
          <dt className="text-muted-foreground">출하</dt>
          <dd className="text-right font-semibold tabular-nums">{formatNumber1(row.rateBase)}</dd>
          <dt className="text-muted-foreground">불량</dt>
          <dd className={cn('text-right font-semibold tabular-nums', row.defect > 0 && 'text-rose-600')}>{formatNumber1(row.defect)}</dd>
          {showKg && row.Kg != null && (row.Kg ?? 0) > 0 && (
            <>
              <dt className="text-blue-600 dark:text-blue-400">Kg</dt>
              <dd className="text-right font-semibold tabular-nums text-blue-700 dark:text-blue-300">{formatNumber1(row.Kg)}</dd>
            </>
          )}
          {showEa && row.EA != null && (row.EA ?? 0) > 0 && (
            <>
              <dt className="text-violet-600 dark:text-violet-400">EA</dt>
              <dd className="text-right font-semibold tabular-nums text-violet-700 dark:text-violet-300">{formatNumber1(row.EA)}</dd>
            </>
          )}
        </dl>
      </div>
    </div>
  )
}

export function OutgoingKpiVisual({ year, months, shipped, target, className }: {
  year: number
  months: PeriodStat[]
  shipped: ReturnType<typeof quantityByMonth>
  target: number
  className?: string
}) {
  type OutgoingChartRow = {
    key: string
    label: string
    Kg: number | null
    EA: number | null
    rate: number | null
    barRate: number | null
    ok: boolean | null
    inspected: number
    defect: number
    rateBase: number
  }
  const shipChart = useMemo((): OutgoingChartRow[] => months.map((month) => {
    const upcoming =
      kpiMonthNotYetArrived(year, month.key) &&
      (month.rateBase ?? 0) === 0 &&
      month.defect === 0 &&
      month.inspected === 0
    const bucket = shipped.byMonth.get(month.key)
    const rateBase = month.rateBase ?? 0
    const hasShip = !upcoming && ((bucket?.Kg ?? 0) > 0 || (bucket?.EA ?? 0) > 0)
    const hasRate = !upcoming && (hasShip || month.defect > 0 || rateBase > 0)
    return {
      key: month.key,
      label: month.label.replace('월', ''),
      Kg: upcoming ? null : (bucket?.Kg ?? 0),
      EA: upcoming ? null : (bucket?.EA ?? 0),
      rate: hasRate ? month.rate : null,
      barRate: null,
      ok: upcoming ? null : month.ok,
      inspected: month.inspected,
      defect: month.defect,
      rateBase,
    }
  }), [months, shipped.byMonth, year])
  const showKg = shipChart.some((row) => (row.Kg ?? 0) > 0)
  const showEa = shipChart.some((row) => (row.EA ?? 0) > 0)
  const rateMax = useMemo(() => {
    const rates = shipChart.map((row) => row.rate).filter((value): value is number => value != null)
    const peak = Math.max(target, ...rates, 0)
    if (peak <= 0.05) return Math.max(peak * 1.45, 0.008, target > 0 ? target * 1.2 : 0.008)
    return Math.max(peak * 1.08, 1)
  }, [shipChart, target])
  const shipChartWithBars = useMemo(
    () =>
      shipChart.map((row) => {
        if (row.rate == null) return row
        // 목표(예: 5%) 축에서는 0.002%처럼 아주 작은 값은 픽셀이 안 나온다.
        const floor = rateMax * 0.07
        const barRate = row.rate === 0 ? floor * 0.65 : row.rate < floor ? floor : row.rate
        return { ...row, barRate }
      }),
    [rateMax, shipChart],
  )
  const axisTick = (value: number) => {
    if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`
    if (value >= 10_000) return `${Math.round(value / 1_000)}k`
    return value.toLocaleString('ko-KR', { maximumFractionDigits: 0 })
  }
  return (
    <div className={cn('kpi-close-chart flex h-full min-h-[22rem] w-full min-w-0 flex-col gap-1', className)}>
      <p className="shrink-0 text-[11px] font-medium text-muted-foreground">
        월별 막대 · Kg/EA 출하 · 불량률=불량÷그달 출하량(많은 단위) · 점선=목표 {target}%
      </p>
      <div className="relative min-h-[18rem] flex-1 print:min-h-0">
        <ChartContainer
          config={{
            Kg: { label: 'Kg', color: '#2563eb' },
            EA: { label: 'EA', color: '#8b5cf6' },
            rate: { label: '불량률', color: '#16a34a' },
          }}
          initialDimension={{ width: 960, height: 360 }}
          className={cn(
            KPI_OUTGOING_CHART_CLASS,
            'absolute inset-0 max-w-none !h-full !min-h-[18rem] print:!min-h-0',
          )}
        >
          <ComposedChart data={shipChartWithBars} margin={{ top: 44, right: showEa ? 8 : 8, left: 4, bottom: 4 }} barCategoryGap="18%" barGap={2}>
            <CartesianGrid vertical={false} strokeDasharray="3 3" />
            <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 10 }} height={18} />
            <YAxis yAxisId="rate" hide domain={[0, rateMax]} />
            {showKg && (
              <YAxis
                yAxisId="kg"
                tickLine={false}
                axisLine={false}
                width={36}
                tick={{ fontSize: 10 }}
                tickFormatter={axisTick}
              />
            )}
            {showEa && (
              <YAxis
                yAxisId={showKg ? 'ea' : 'kg'}
                orientation={showKg ? 'right' : 'left'}
                tickLine={false}
                axisLine={false}
                width={36}
                tick={{ fontSize: 10 }}
                tickFormatter={axisTick}
              />
            )}
            {!showKg && !showEa && (
              <YAxis
                yAxisId="kg"
                hide
              />
            )}
            <ReferenceLine yAxisId="rate" y={target} stroke="#60a5fa" strokeDasharray="5 5" strokeWidth={1.5} />
            <ChartTooltip
              cursor={{ fill: 'rgba(37, 99, 235, 0.06)' }}
              wrapperStyle={{ outline: 'none' }}
              content={({ active, payload }) => (
                <OutgoingMonthTip
                  active={active}
                  row={payload?.[0]?.payload as OutgoingChartRow | undefined}
                  target={target}
                  showKg={showKg}
                  showEa={showEa}
                />
              )}
            />
            {showKg && (
              <Bar yAxisId="kg" dataKey="Kg" name="출하 Kg" fill="#2563eb" maxBarSize={showEa ? 10 : 18} radius={[3, 3, 0, 0]} isAnimationActive={false} />
            )}
            {showEa && (
              <Bar yAxisId={showKg ? 'ea' : 'kg'} dataKey="EA" name="출하 EA" fill="#8b5cf6" maxBarSize={showKg ? 10 : 18} radius={[3, 3, 0, 0]} isAnimationActive={false} />
            )}
            <Bar yAxisId="rate" dataKey="barRate" name="불량률" maxBarSize={14} radius={[4, 4, 0, 0]} isAnimationActive={false}>
              {shipChartWithBars.map((row) => (
                <Cell
                  key={row.key}
                  fill={row.rate == null ? 'transparent' : row.ok === false ? '#e11d48' : '#16a34a'}
                />
              ))}
              <LabelList
                dataKey="barRate"
                content={(props) => OutgoingRateBarLabel(props, shipChartWithBars)}
              />
            </Bar>
          </ComposedChart>
        </ChartContainer>
      </div>
      <p className="shrink-0 text-[10px] leading-tight text-muted-foreground">
        같은 달 막대 = 출하 Kg/EA + 불량률 · %는 막대 위 · 상세는 하단 집계표
      </p>
    </div>
  )
}

export function RateBars({ months, target, min, max, ticks, countLine = false }: { months: PeriodStat[]; target: number; min: number; max: number; ticks: number[]; countLine?: boolean }) {
  const span = max - min || 1
  const level = (value: number) => `${Math.min(100, Math.max(0, ((value - min) / span) * 100))}%`
  /** 고객부적합 발생건수(접수) 꺾은선: 우측 건수 축 (0 · step · 2step · 3step · 4step) */
  const countMax = Math.max(0, ...months.map((month) => month.inspected))
  const countStep = Math.max(1, Math.ceil(countMax / 4))
  const countSpan = countStep * 4
  const countTicks = [0, 1, 2, 3, 4].map((index) => index * countStep)
  const countRatio = (value: number) => Math.min(1, Math.max(0, value / countSpan))
  const countPoints = months.map((month, index) => ({
    x: ((index + 0.5) / months.length) * 100,
    y: countRatio(month.inspected) * 100,
    value: month.inspected,
  }))
  return (
    <div className="kpi-close-chart flex min-h-[220px] flex-1 gap-2 text-[10px] text-muted-foreground print:min-h-0 print:flex-none">
      <div className="relative w-8 shrink-0 pb-4">
        {ticks.map((tick) => (
          <span key={tick} className="absolute right-0 translate-y-1/2 tabular-nums" style={{ bottom: `calc(1rem + (100% - 1rem) * ${(tick - min) / span})` }}>
            {tick}%
          </span>
        ))}
      </div>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="relative flex-1 border-b border-slate-300">
          {ticks.map((tick) => (
            <span key={tick} className="absolute inset-x-0 border-t border-dashed border-slate-200" style={{ bottom: level(tick) }} />
          ))}
          <span className="absolute inset-x-0 z-10 border-t-[1.5px] border-dashed border-slate-500" style={{ bottom: level(Math.min(max, Math.max(min, target))) }} />
          {countLine && (
            <>
              <svg
                className="pointer-events-none absolute z-20"
                style={{ left: '0.25rem', top: 0, width: 'calc(100% - 0.5rem)', height: '100%' }}
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
              >
                <polyline
                  points={countPoints.map((point) => `${point.x},${100 - point.y}`).join(' ')}
                  fill="none"
                  stroke="#f59e0b"
                  strokeWidth={2.5}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  vectorEffect="non-scaling-stroke"
                />
              </svg>
              {countPoints.map((point, index) => (
                <span
                  key={months[index].key}
                  className="absolute z-30 h-2.5 w-2.5 -translate-x-1/2 translate-y-1/2 rounded-full border-2 border-white bg-amber-500 shadow-sm"
                  style={{ left: `calc(0.25rem + (100% - 0.5rem) * ${point.x / 100})`, bottom: `${point.y}%` }}
                  title={`${months[index].label} 접수 ${point.value}건`}
                />
              ))}
            </>
          )}
          <div className="absolute inset-0 grid grid-cols-12 items-end gap-1 px-1">
            {months.map((month) => (
              <div key={month.key} className="flex h-full flex-col items-center justify-end">
                {month.inspected > 0 && (
                  <>
                    <span className="mb-0.5 whitespace-nowrap text-[9px] font-semibold leading-none text-slate-600">
                      {formatKpiRate(month.rate)}
                    </span>
                    <div
                      className={cn('w-3/5 max-w-7 rounded-t-[3px]', month.ok === false ? 'bg-rose-600' : 'bg-emerald-600')}
                      style={{ height: month.rate === 0 ? '2px' : level(month.rate) }}
                    />
                  </>
                )}
              </div>
            ))}
          </div>
        </div>
        <div className="grid h-4 grid-cols-12 gap-1 px-1">
          {months.map((month) => <span key={month.key} className="text-center leading-4">{month.label}</span>)}
        </div>
      </div>
      {countLine && (
        <div className="relative w-8 shrink-0 pb-4 text-amber-600">
          {countTicks.map((tick) => (
            <span key={tick} className="absolute right-0 translate-y-1/2 tabular-nums" style={{ bottom: `calc(1rem + (100% - 1rem) * ${countRatio(tick)})` }}>
              {tick}건
            </span>
          ))}
        </div>
      )}
    </div>
  )
}

export type CustomerMonth = PeriodStat & { received: number; closed: number }

export function MonthTip({ active, row, customer = false, process = false, delivery = false, certificates = false }: { active?: boolean; row?: PeriodStat & Partial<CustomerMonth>; customer?: boolean; process?: boolean; delivery?: boolean; certificates?: boolean }) {
  if (!active || !row) return null
  if (customer) {
    const received = row.received ?? row.inspected ?? 0
    const closed = row.closed ?? row.defect ?? 0
    if (!received || row.rate == null) {
      return (
        <div className="rounded-xl border bg-card px-3 py-2 text-xs shadow-lg">
          <p className="font-semibold">{row.label}</p>
          <p className="mt-1 text-muted-foreground">접수 0건</p>
        </div>
      )
    }
    return (
      <div className="rounded-xl border bg-card px-3 py-2 text-xs shadow-lg">
        <p className="font-semibold">{row.label}</p>
        <p className="mt-1 text-muted-foreground">접수 {received.toLocaleString('ko-KR')}건 · 조치완료 {closed.toLocaleString('ko-KR')}건</p>
        <p className={cn('mt-0.5 font-semibold', row.ok ? 'text-slate-700 dark:text-slate-200' : 'text-rose-600')}>
          회신율 {pct(row.rate)} (목표 {row.target}% 이상)
        </p>
      </div>
    )
  }
  return (
    <div className="rounded-xl border bg-card px-3 py-2 text-xs shadow-lg">
      <p className="font-semibold">{row.label}</p>
      {row.inspected ? (
        <>
          <p className="mt-1 text-muted-foreground">
            {delivery
              ? `납품 ${row.inspected.toLocaleString('ko-KR')}건 · 지연 ${row.defect.toLocaleString('ko-KR')}건`
              : certificates
                ? `출하 ${(row.rateBase ?? 0).toLocaleString('ko-KR')} · 불량 ${row.defect.toLocaleString('ko-KR')}`
                : `${process ? '생산량' : '전체'} ${row.inspected.toLocaleString('ko-KR')} · ${process ? '불량수량' : '불량'} ${row.defect.toLocaleString('ko-KR')}`}
          </p>
          <p className={cn('mt-0.5 font-semibold', row.ok ? 'text-slate-700 dark:text-slate-200' : 'text-rose-600')}>
            {delivery ? '납기준수율' : '불량률'} {pct(row.rate)} (목표 {row.target}% {delivery ? '이상' : '이하'})
          </p>
        </>
      ) : (
        <p className="mt-1 text-muted-foreground">{delivery ? '납품 없음' : '검사 없음'}</p>
      )}
    </div>
  )
}
