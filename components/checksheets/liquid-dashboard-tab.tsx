'use client'

import { useEffect, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { toast } from 'sonner'
import { apiRequest } from '@/lib/auth-client'
import { localIsoDate, shiftIsoDate } from '@/lib/date-nav'
import {
  judgeValue,
  lineTitle,
  rangeLabel,
  refillTarget,
  refillText,
  valueText,
  type LiquidFloor,
  type LiquidItem,
  type LiquidJudge,
  type LiquidResult,
} from '@/lib/liquid-analysis'
import type { ProductionLine } from '@/lib/production-lines'
import { cn } from '@/lib/utils'

/** 최근 상태와 작은 추이를 보는 기간(일). */
const DAYS = 30
const SPARK_DAYS = 14

type Status = 'ok' | 'out' | 'none'

/** 기록시트와 같은 판정: 관리범위를 벗어나면 부적합. */
function statusOf(judge: LiquidJudge): Status {
  if (judge === 'low' || judge === 'high') return 'out'
  if (judge === 'pass') return 'ok'
  return 'none'
}

const STATUS: Record<Status, { label: string; chip: string; dot: string; bar: string }> = {
  out: { label: '부적합', chip: 'bg-red-100 text-red-800 dark:bg-red-950/60 dark:text-red-300', dot: 'bg-red-500', bar: 'bg-red-500' },
  ok: { label: '적합', chip: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300', dot: 'bg-emerald-500', bar: 'bg-emerald-500' },
  none: { label: '미입력', chip: 'bg-muted text-muted-foreground', dot: 'bg-muted-foreground/40', bar: 'bg-muted-foreground/25' },
}
const SEVERITY: Status[] = ['out', 'ok', 'none']

type ItemState = {
  item: LiquidItem
  value: number | null
  date: string
  previous: number | null
  status: Status
  refill: string
  spark: (number | null)[]
}

function itemState(item: LiquidItem, rows: LiquidResult[]): ItemState {
  // 보충한 날은 보충 후 재분석 값이 그 날의 마지막 상태다.
  const measured = rows.flatMap((row) => {
    const entry = row.entries[item.id]
    const value = entry?.after ?? entry?.value
    return value == null ? [] : [{ date: row.date, value }]
  })
  const latest = measured.at(-1)
  const value = latest?.value ?? null
  const sparkFrom = shiftIsoDate(localIsoDate(), 1 - SPARK_DAYS)
  return {
    item,
    value,
    date: latest?.date ?? '',
    previous: measured.at(-2)?.value ?? null,
    // 지금 기준으로 다시 판정한다(대시보드는 현재 상태를 본다).
    status: statusOf(judgeValue(value, item)),
    refill: refillText(value, item),
    spark: rows.filter((row) => row.date >= sparkFrom).map((row) => row.entries[item.id]?.value ?? null),
  }
}

/** 'pH (1#)' → { name: 'pH', tank: '1#' } */
function splitTank(name: string) {
  const match = name.match(/^(.*?)\s*\(([^)]*)\)\s*$/)
  return match ? { name: match[1], tank: match[2] } : { name, tank: '' }
}

/** 공정 · 도금조별로 묶는다. */
function tankGroupsOf(states: ItemState[]) {
  const groups: { tank: string; states: ItemState[] }[] = []
  for (const state of states) {
    const tank = [state.item.process, splitTank(state.item.name).tank].filter(Boolean).join(' · ')
    const group = groups.find((other) => other.tank === tank)
    if (group) group.states.push(state)
    else groups.push({ tank, states: [state] })
  }
  return groups
}

const day = (date: string) => (date ? `${Number(date.slice(5, 7))}.${Number(date.slice(8))}` : '-')

/** 대시보드 탭: 층의 라인별 최근 액 상태 요약. */
export function LiquidDashboardTab({ floor, lines: lineList, process, items }: { floor: LiquidFloor; lines: ProductionLine[]; process: string; items: LiquidItem[] }) {
  const [results, setResults] = useState<LiquidResult[] | null>(null)
  // 펼쳐 볼 라인. 없으면 라인 카드만 보여 준다.
  const [openNo, setOpenNo] = useState<number | null>(null)
  const today = localIsoDate()

  useEffect(() => {
    let cancelled = false
    apiRequest<{ results: LiquidResult[] }>(
      `/api/liquid-analysis?floor=${floor}&from=${shiftIsoDate(today, 1 - DAYS)}&to=${today}`,
      { cache: 'no-store' },
      '액분석 자료를 불러오지 못했습니다.',
    )
      .then((data) => {
        if (!cancelled) setResults(data.results)
      })
      .catch((error: Error) => toast.error(error.message))
    return () => {
      cancelled = true
    }
  }, [floor, today])

  if (!results) return <p className="py-16 text-center text-sm text-muted-foreground">불러오는 중...</p>

  const shown = items.filter((item) => !process || item.process === process)
  const lines = lineList
    .map((line) => {
      const rows = results.filter((row) => row.lineNo === line.no).sort((a, b) => a.date.localeCompare(b.date))
      const states = shown.filter((item) => item.lineNo === line.no).map((item) => itemState(item, rows))
      const lastDate = states.reduce((last, state) => (state.date > last ? state.date : last), '')
      const worst = SEVERITY.find((status) => states.some((state) => state.status === status)) ?? 'none'
      return { line, states, lastDate, worst }
    })
    .filter((entry) => entry.states.length > 0)

  if (lines.length === 0) {
    return <p className="rounded-xl border bg-card px-4 py-10 text-center text-sm text-muted-foreground">등록된 분석 항목이 없습니다.</p>
  }

  const all = lines.flatMap((entry) => entry.states)
  const count = (status: Status) => all.filter((state) => state.status === status).length
  const todayDone = lines.filter((entry) => entry.lastDate === today).length
  // 조치가 필요한 항목: 관리범위를 벗어난 것.
  const actions = lines.flatMap((entry) => entry.states.filter((state) => state.status === 'out').map((state) => ({ ...state, line: entry.line })))
  const opened = lines.find((entry) => entry.line.no === openNo)

  const tiles = [
    { label: '오늘 분석한 라인', value: `${todayDone} / ${lines.length}`, tone: todayDone === lines.length ? '' : 'text-amber-700 dark:text-amber-400' },
    { label: '관리범위 이탈', value: `${count('out')}건`, tone: count('out') ? 'text-red-700 dark:text-red-400' : '' },
    { label: '미입력 항목', value: `${count('none')}건`, tone: count('none') ? 'text-muted-foreground' : '' },
    { label: '적합', value: `${count('ok')} / ${all.length}`, tone: '' },
  ]

  return (
    <section className="space-y-4">
      {/* 층 전체 요약: 라인 카드와 구분되게 회색 바탕의 띠 하나로 묶는다. */}
      <div className="grid grid-cols-2 overflow-hidden rounded-2xl border bg-muted/60 lg:grid-cols-4">
        {tiles.map((tile, index) => (
          <div
            key={tile.label}
            className={cn(
              'flex items-baseline justify-between gap-3 px-5 py-3',
              index % 2 === 1 && 'border-l',
              index >= 2 && 'border-t lg:border-t-0',
              index === 2 && 'lg:border-l',
            )}
          >
            <span className="text-sm font-semibold text-muted-foreground">{tile.label}</span>
            <span className={cn('text-xl font-extrabold tabular-nums', tile.tone)}>{tile.value}</span>
          </div>
        ))}
      </div>

      {actions.length > 0 && (
        <div className="overflow-hidden rounded-2xl border bg-card shadow-sm">
          <p className="border-b bg-muted/40 px-4 py-2 text-sm font-bold">조치 필요 {actions.length}건</p>
          <div className="max-h-48 divide-y overflow-y-auto">
            {actions.map((state) => (
              <div key={state.item.id} className="grid grid-cols-[6rem_1fr_auto_auto] items-center gap-3 px-4 py-2 text-sm sm:grid-cols-[8rem_1fr_7rem_6rem_6rem]">
                <span className="truncate font-semibold">{lineTitle(floor, state.line)}</span>
                <span className="truncate">
                  {[state.item.process, state.item.name].filter(Boolean).join(' ')}
                  <span className="ml-1.5 text-xs text-muted-foreground">관리범위 {rangeLabel(state.item)}</span>
                </span>
                <span className="text-right font-bold tabular-nums">
                  {valueText(state.value, state.item.name)} <span className="text-xs font-normal text-muted-foreground">{state.item.unit}</span>
                </span>
                <span className={cn('justify-self-start rounded-full px-2 py-0.5 text-xs font-bold', STATUS[state.status].chip)}>{STATUS[state.status].label}</span>
                <span className="hidden text-right text-xs tabular-nums text-muted-foreground sm:block">
                  {state.refill ? `보충 ${state.refill}` : day(state.date)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 라인 카드: 한눈에 보고, 누르면 아래에 항목별 상세를 펼친다. */}
      {/* 넓은 화면에서는 라인 수만큼 한 줄에 같은 폭으로 놓아 좌우 끝을 맞춘다. */}
      <div
        className="grid grid-cols-2 gap-2.5 md:grid-cols-3 xl:[grid-template-columns:repeat(var(--line-cols),minmax(0,1fr))]"
        style={{ '--line-cols': lines.length } as React.CSSProperties}
      >
        {lines.map(({ line, states, lastDate, worst }) => {
          const stale = lastDate !== today
          const active = openNo === line.no
          const counts = (['out', 'ok', 'none'] as Status[]).map((status) => ({ status, n: states.filter((state) => state.status === status).length }))
          return (
            <button
              key={line.no}
              type="button"
              aria-expanded={active}
              onClick={() => setOpenNo(active ? null : line.no)}
              className={cn(
                'flex flex-col gap-2 rounded-xl border bg-card px-3.5 py-3 text-left shadow-sm outline-none transition-colors hover:border-slate-400 focus-visible:ring-2 focus-visible:ring-ring',
                active && 'border-blue-600 ring-1 ring-blue-600',
              )}
            >
              <span className="flex items-center gap-2">
                <span className={cn('size-2.5 shrink-0 rounded-full', STATUS[worst].dot)} aria-hidden />
                <span className="truncate font-extrabold">{lineTitle(floor, line)}</span>
                <ChevronDown className={cn('ml-auto h-4 w-4 shrink-0 text-muted-foreground transition-transform', active && 'rotate-180')} />
              </span>
              {/* 적합·부적합·미입력 비율 막대 */}
              <span className="flex h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden>
                {counts.map(({ status, n }) => n > 0 && <span key={status} className={STATUS[status].bar} style={{ width: `${(n / states.length) * 100}%` }} />)}
              </span>
              <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs tabular-nums">
                {counts.map(({ status, n }) =>
                  n > 0 && (
                    <span key={status} className={cn('font-semibold', status === 'out' ? 'text-red-700 dark:text-red-400' : 'text-muted-foreground')}>
                      {STATUS[status].label} {n}
                    </span>
                  ),
                )}
              </span>
              <span className={cn('text-[11px] tabular-nums', stale ? 'font-semibold text-amber-700 dark:text-amber-400' : 'text-muted-foreground')}>
                {lastDate ? `최근 분석 ${day(lastDate)}${stale ? ' · 오늘 미입력' : ' · 오늘'}` : '분석 기록 없음'}
              </span>
            </button>
          )
        })}
      </div>

      {opened ? (
        <article className="overflow-hidden rounded-2xl border bg-card shadow-sm">
          <header className="flex items-center gap-2 border-b px-4 py-2.5">
            <span className={cn('size-2.5 rounded-full', STATUS[opened.worst].dot)} aria-hidden />
            <h3 className="text-base font-extrabold">{lineTitle(floor, opened.line)}</h3>
            <span className="text-xs text-muted-foreground">항목 {opened.states.length}개 · 막대의 초록 선은 보충기준</span>
          </header>
          {/* 공정 묶음을 2단으로 놓아 길이를 줄인다. */}
          <div className="grid gap-x-6 px-4 py-2 lg:grid-cols-2">
            {tankGroupsOf(opened.states).map((group) => (
              <div key={group.tank} className="border-b py-1.5 last:border-b-0">
                <p className="pb-0.5 text-[11px] font-bold text-sky-700 dark:text-sky-400">{group.tank || '전·후처리'}</p>
                {group.states.map((state) => (
                  <ItemLine key={state.item.id} state={state} />
                ))}
              </div>
            ))}
          </div>
        </article>
      ) : (
        <p className="text-center text-xs text-muted-foreground">라인을 누르면 항목별 상태를 볼 수 있습니다.</p>
      )}
    </section>
  )
}

/** 항목 한 줄: 이름, 관리범위 안 위치 막대, 최근 14일 추이, 값, 판정. */
function ItemLine({ state }: { state: ItemState }) {
  const { item, value, previous, status, spark } = state
  const hasRange = item.min !== null && item.max !== null && item.max > item.min
  const percent = (n: number) => Math.min(102, Math.max(-2, ((n - item.min!) / (item.max! - item.min!)) * 100))
  const change = value !== null && previous !== null ? value - previous : null
  return (
    <div className="grid grid-cols-[6.5rem_1fr_4.5rem_5.5rem_4.5rem] items-center gap-2 py-1 text-sm">
      <span className="truncate font-semibold" title={item.name}>
        {splitTank(item.name).name}
        {item.unit && <span className="ml-1 text-[10px] font-normal text-muted-foreground">{item.unit}</span>}
      </span>
      <span className="relative h-4" title={`관리범위 ${rangeLabel(item)}`}>
        {hasRange && (
          <>
            <span className="absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-muted" />
            {refillTarget(item) !== null && (
              <span className="absolute top-1/2 h-3 w-0.5 -translate-x-1/2 -translate-y-1/2 bg-emerald-600/60" style={{ left: `${percent(refillTarget(item)!)}%` }} />
            )}
            {value !== null && (
              <span
                className={cn('absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-card shadow', STATUS[status].dot)}
                style={{ left: `${percent(value)}%` }}
              />
            )}
          </>
        )}
      </span>
      <Spark values={spark} />
      <span className="text-right tabular-nums">
        <b>{value === null ? '-' : valueText(value, item.name)}</b>
        {change !== null && change !== 0 && (
          <span className={cn('ml-1 text-[10px]', change > 0 ? 'text-sky-600' : 'text-muted-foreground')}>{change > 0 ? '▲' : '▼'}</span>
        )}
      </span>
      <span className={cn('justify-self-end rounded-full px-2 py-0.5 text-[11px] font-bold', STATUS[status].chip)}>{STATUS[status].label}</span>
    </div>
  )
}

/** 최근 14일 값의 작은 선. 빈 날은 건너뛴다. */
function Spark({ values }: { values: (number | null)[] }) {
  const points = values.flatMap((value, index) => (value === null ? [] : [{ index, value }]))
  if (points.length < 2) return <span />
  const low = Math.min(...points.map((point) => point.value))
  const high = Math.max(...points.map((point) => point.value))
  const x = (index: number) => (index / Math.max(1, values.length - 1)) * 68 + 2
  const y = (value: number) => (high === low ? 9 : 16 - ((value - low) / (high - low)) * 14)
  return (
    <svg width="72" height="18" aria-hidden className="text-sky-600">
      <polyline
        points={points.map((point) => `${x(point.index)},${y(point.value)}`).join(' ')}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
    </svg>
  )
}
