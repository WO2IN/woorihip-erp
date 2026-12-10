'use client'

import { useMemo, useState } from 'react'
import { Area, CartesianGrid, ComposedChart, Line, ReferenceArea, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { refillTarget, valueText, type LiquidItem, type LiquidResult } from '@/lib/liquid-analysis'

const PALETTE = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647']
const DASHES = [undefined, '6 3', '2 3']
const CRITICAL = '#d03b3b'
const BAND = '#16a34a'

const REFILL = '#b45309'

const toPercent = (item: LiquidItem, value: number) => ((value - item.min!) / (item.max! - item.min!)) * 100
const realText = (item: LiquidItem, percent: number) =>
  String(Number((item.min! + (percent / 100) * (item.max! - item.min!)).toPrecision(4)))

const day = (date: string) => date.slice(5).replace('-', '.')
const label = (item: LiquidItem) => [item.process, item.name].filter(Boolean).join(' ')
const kind = (item: LiquidItem) => item.name.replace(/\s*\(.*\)\s*$/, '')

export function LiquidCompareChart({ items, results }: { items: LiquidItem[]; results: LiquidResult[] }) {
  const options = items.filter((item) => item.min !== null && item.max !== null && item.max > item.min)
  const kinds = [...new Set(options.map(kind))]
  const [picked, setPicked] = useState(() => options.filter((item) => kind(item) === kinds[0]).map((item) => item.id))
  const [pinned, setPinned] = useState<string | null>(null)
  const shown = options.filter((item) => picked.includes(item.id))
  const focus = shown.find((item) => item.id === pinned)
  const rows = useMemo(() => [...results].sort((a, b) => a.date.localeCompare(b.date)), [results])
  const data = useMemo(() => {
    const drawn = items.filter((item) => picked.includes(item.id) && item.min !== null && item.max !== null && item.max > item.min)
    return rows.map((row) => ({
      date: row.date,
      ...Object.fromEntries(drawn.map((item) => {
        const value = row.entries[item.id]?.value
        return [item.id, value == null ? null : toPercent(item, value)]
      })),
    }))
  }, [rows, items, picked])

  if (options.length < 2) return null

  const style = (item: LiquidItem) => {
    const index = options.indexOf(item)
    return { color: PALETTE[index % PALETTE.length], dash: DASHES[Math.floor(index / PALETTE.length) % DASHES.length] }
  }
  const kindIds = (name: string) => options.filter((item) => kind(item) === name).map((item) => item.id)
  const only = (ids: string[]) => ids.length === picked.length && ids.every((id) => picked.includes(id))

  const chartBody = (animate: boolean, idPrefix: string) => (
    <>
      <CartesianGrid vertical={false} stroke="currentColor" strokeOpacity={0.07} />
      <XAxis dataKey="date" tickFormatter={day} fontSize={12} minTickGap={28} tickLine={false} axisLine={false} />
      <YAxis
        domain={[(low: number) => Math.min(0, Math.floor(low / 10) * 10), (high: number) => Math.max(100, Math.ceil(high / 10) * 10)]}
        ticks={[0, 25, 50, 75, 100]}
        tickFormatter={(value: number) => (focus ? realText(focus, value) : `${value}%`)}
        fontSize={12}
        width={focus ? 56 : 44}
        tickLine={false}
        axisLine={false}
      />
      <ReferenceArea y1={0} y2={100} fill={BAND} fillOpacity={0.04} strokeOpacity={0} />
      {focus && refillTarget(focus) !== null && (
        <ReferenceLine
          y={toPercent(focus, refillTarget(focus)!)}
          stroke={REFILL}
          strokeOpacity={0.7}
          strokeDasharray="2 3"
          label={{ value: `보충기준 ${refillTarget(focus)}`, position: 'insideTopRight', fontSize: 11, fill: REFILL }}
        />
      )}
      <ReferenceLine
        y={100}
        stroke={CRITICAL}
        strokeDasharray="4 3"
        label={{ value: focus ? `상한 ${focus.max} ${focus.unit}` : '상한 (항목마다 관리범위 상한)', position: 'insideTopLeft', fontSize: 11, fill: CRITICAL }}
      />
      <ReferenceLine
        y={0}
        stroke={CRITICAL}
        strokeDasharray="4 3"
        label={{ value: focus ? `하한 ${focus.min} ${focus.unit}` : '하한 (항목마다 관리범위 하한)', position: 'insideBottomLeft', fontSize: 11, fill: CRITICAL }}
      />
      <defs>
        {shown.map((item) => (
          <linearGradient key={item.id} id={`${idPrefix}-${item.id}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={style(item).color} stopOpacity={0.28} />
            <stop offset="100%" stopColor={style(item).color} stopOpacity={0} />
          </linearGradient>
        ))}
      </defs>
      {shown.map((item) => {
        const { color, dash } = style(item)
        const dim = focus !== undefined && focus !== item
        return (
          <Area
            key={item.id}
            type="linear"
            dataKey={item.id}
            name={label(item)}
            stroke={color}
            strokeDasharray={dash}
            strokeWidth={focus === item ? 3 : 2}
            strokeOpacity={dim ? 0.12 : 1}
            fill={`url(#${idPrefix}-${item.id})`}
            fillOpacity={dim ? 0.1 : focus === item ? 1 : Math.min(1, 3 / shown.length)}
            dot={false}
            activeDot={dim ? false : { r: 4, strokeWidth: 2, stroke: 'var(--card)' }}
            connectNulls
            isAnimationActive={animate}
            animationDuration={900}
            animationEasing="ease-out"
            style={{ pointerEvents: 'none' }}
          />
        )
      })}
    </>
  )

  return (
    <div className="space-y-4 rounded-2xl border bg-card p-4 shadow-sm">
      <div className="no-print">
        <p className="text-base font-bold">분석 추이</p>
        <p className="text-xs text-muted-foreground">
          항목마다 관리범위가 달라, 각 항목의 하한을 0%, 상한을 100%로 맞췄습니다. 선을 누르면 축과 기준선이 그 항목의 실제 값으로 바뀌고 보충 기준도 함께 보입니다.
        </p>
      </div>

      <div className="space-y-2">
        <div className="no-print flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-xs font-semibold text-muted-foreground">빠른 선택</span>
          {[...kinds.map((name) => ({ name, ids: kindIds(name) })), { name: '전체', ids: options.map((item) => item.id) }].map(({ name, ids }) => (
            <button
              key={name}
              type="button"
              aria-pressed={only(ids)}
              onClick={() => setPicked(ids)}
              className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                only(ids) ? 'bg-foreground text-background' : 'bg-muted text-muted-foreground hover:text-foreground'
              }`}
            >
              {name}
            </button>
          ))}
          {picked.length > 0 && (
            <button type="button" onClick={() => setPicked([])} className="px-1.5 text-xs text-muted-foreground underline-offset-2 hover:underline">
              모두 끄기
            </button>
          )}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {options.map((item) => {
            const on = picked.includes(item.id)
            const { color, dash } = style(item)
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={on}
                onClick={() => setPicked(on ? picked.filter((id) => id !== item.id) : [...picked, item.id])}
                className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition-colors ${
                  on ? 'bg-background font-semibold text-foreground shadow-sm' : 'border-dashed text-muted-foreground/70 print:hidden'
                }`}
              >
                <svg width="16" height="6" aria-hidden className={on ? '' : 'opacity-25'}>
                  <line x1="1" x2="15" y1="3" y2="3" stroke={color} strokeWidth="2.5" strokeDasharray={dash} strokeLinecap="round" />
                </svg>
                {label(item)}
              </button>
            )
          })}
        </div>
      </div>

      {rows.length === 0 || shown.length === 0 ? (
        <p className="py-24 text-center text-sm text-muted-foreground">
          {rows.length === 0 ? '이 기간에 입력된 측정값이 없습니다.' : '보여 줄 항목을 골라 주세요.'}
        </p>
      ) : (
        <div className="relative select-none [&_*:focus]:outline-none">
        {focus && (
          <div className="pointer-events-none absolute right-6 top-3 z-10 flex items-center gap-2 rounded-lg border bg-card/95 px-3 py-1.5 text-sm font-semibold shadow-sm">
            <svg width="18" height="6" aria-hidden>
              <line x1="1" x2="17" y1="3" y2="3" stroke={style(focus).color} strokeWidth="3" strokeDasharray={style(focus).dash} strokeLinecap="round" />
            </svg>
            {label(focus)}
            <span className="text-xs font-normal text-muted-foreground">
              관리범위 {focus.min}~{focus.max} {focus.unit}
              {' · 선을 다시 누르면 해제'}
            </span>
          </div>
        )}
        <div className="print:hidden">
          <ResponsiveContainer width="100%" height={400}>
            <ComposedChart data={data} margin={{ top: 12, right: 16, bottom: 0, left: 0 }}>
              {chartBody(true, 'liquid-fill')}
              <Tooltip
                cursor={{ stroke: 'currentColor', strokeOpacity: 0.2 }}
                content={({ active, payload, label: date }) => {
                  if (!active || !payload?.length) return null
                  const point = data.find((row) => row.date === date) as Record<string, number | null> | undefined
                  const entries = rows.find((row) => row.date === date)?.entries
                  const lines = shown
                    .flatMap((item) => {
                      const value = entries?.[item.id]?.value
                      const percent = point?.[item.id]
                      return value != null && percent != null ? [{ item, value, percent }] : []
                    })
                    .sort((x, y) => y.percent - x.percent)
                  const picked = focus ? lines.filter((line) => line.item === focus) : lines
                  return (
                    <div className="min-w-56 rounded-xl border bg-card px-3 py-2 text-xs shadow-lg">
                      <p className="mb-1.5 font-semibold text-muted-foreground">{String(date)}</p>
                      {picked.map(({ item, value, percent }) => (
                        <div key={item.id} className={`flex items-center gap-2 ${focus ? 'py-0.5 text-sm' : 'py-px'}`}>
                          <svg width="14" height="6" aria-hidden className="shrink-0">
                            <line x1="1" x2="13" y1="3" y2="3" stroke={style(item).color} strokeWidth="2.5" strokeDasharray={style(item).dash} strokeLinecap="round" />
                          </svg>
                          <span className={focus ? 'font-semibold' : ''}>{label(item)}</span>
                          <span className="ml-auto pl-3 font-semibold tabular-nums">
                            {valueText(value, item.name)} {item.unit}
                          </span>
                          <span className="w-9 text-right tabular-nums text-muted-foreground">{Math.round(percent)}%</span>
                        </div>
                      ))}
                      {focus && lines.length > 1 && (
                        <p className="mt-1 text-muted-foreground">다른 항목 {lines.length - 1}개는 강조를 풀면 보입니다.</p>
                      )}
                    </div>
                  )
                }}
              />
              {shown.map((item) => (
                <Line
                  key={`hit-${item.id}`}
                  type="linear"
                  dataKey={item.id}
                  stroke="transparent"
                  strokeWidth={14}
                  dot={false}
                  activeDot={false}
                  tooltipType="none"
                  legendType="none"
                  connectNulls
                  isAnimationActive={false}
                  onClick={() => setPinned(pinned === item.id ? null : item.id)}
                  style={{ cursor: 'pointer' }}
                />
              ))}
            </ComposedChart>
          </ResponsiveContainer>
        </div>
        <div className="liquid-print-chart hidden print:block">
          <ComposedChart width={1040} height={540} data={data} margin={{ top: 12, right: 16, bottom: 0, left: 0 }}>
            {chartBody(false, 'liquid-print-fill')}
          </ComposedChart>
        </div>
        </div>
      )}
    </div>
  )
}
