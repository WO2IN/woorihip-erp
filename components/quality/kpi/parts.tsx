'use client'

import { Fragment, type ReactNode } from 'react'
import { Package } from 'lucide-react'
import { formatNumber1 } from '@/lib/format'
import { formatKpiRate, formatKpiRateFromParts, formatKpiRateGap, type PeriodStat } from '@/lib/incoming-kpi'
import { cn } from '@/lib/utils'

export type PeriodLine = { key: string; label: string; counts: (number | null)[]; rate: number | null; target: number; ok: boolean | null }

export function lineRateText(line: PeriodLine) {
  if (line.rate == null) return '—'
  if (line.counts.length > 2) return formatKpiRate(line.rate)
  const base = line.counts[0]
  const defect = line.counts[1]
  if (base != null && base > 0 && defect != null) return formatKpiRateFromParts(defect, base)
  return formatKpiRate(line.rate)
}

export type QuantityBucket = { Kg: number; EA: number; R: number }

export function quantityLines(bucket?: QuantityBucket) {
  if (!bucket) return [{ amount: '0', unit: '' }]
  const parts = (['Kg', 'EA', 'R'] as const)
    .filter((unit) => bucket[unit] > 0)
    .map((unit) => ({
      amount: bucket[unit].toLocaleString('ko-KR', { maximumFractionDigits: 1 }),
      unit,
    }))
  return parts.length ? parts : [{ amount: '0', unit: '' }]
}

/** 불량률 등 목표 이하가 좋을 때: 목표 − 실적 (%p). 양수면 목표 대비 여유 */
export function defectGapText(rate: number, target: number) {
  const gap = Math.round((target - rate) * 1000) / 1000
  return formatKpiRateGap(gap)
}

export function gapTextValue(rate: number, target: number) {
  return defectGapText(rate, target)
}

export function DefectGap({ rate, target }: { rate: number; target: number }) {
  const ok = rate <= target
  return <span className={cn('font-semibold', ok ? 'text-emerald-600' : 'text-rose-600')}>{gapTextValue(rate, target)}</span>
}

export function CloseStat({ label, value, unit, tone, compact = false }: { label: string; value: ReactNode; unit: string; tone?: 'rose' | 'green'; compact?: boolean }) {
  const dense = compact || (typeof value === 'string' && value.length > 11)
  return (
    <div className="min-w-0 rounded-xl border bg-card px-4 py-3 print:px-2 print:py-2">
      <p className="text-xs font-medium leading-snug text-muted-foreground">{label}</p>
      <div className={cn(
        'mt-1 font-bold tabular-nums text-slate-900 dark:text-white',
        dense ? 'text-sm leading-snug' : 'text-xl leading-none',
        tone === 'rose' && 'text-rose-600',
        tone === 'green' && 'text-emerald-600',
      )}>
        {value}
        {unit ? <span className="ml-1 text-xs font-semibold text-muted-foreground">{unit}</span> : null}
      </div>
    </div>
  )
}

export function Card({ title, aside, children, className }: { title: string; aside?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <article className={cn('min-w-0 rounded-2xl border bg-card p-5 shadow-sm', className)}>
      <div className="mb-4 flex shrink-0 items-center justify-between gap-3">
        <h2 className="text-[15px] font-bold text-slate-900 dark:text-white">{title}</h2>
        {aside}
      </div>
      {children}
    </article>
  )
}

export function StatTileRange({ icon: Icon, title, high, low, emptyLabel = '—' }: {
  icon: typeof Package
  title: string
  high?: { value: string; meta?: string; tone?: 'rose' | 'green' }
  low?: { value: string; meta?: string; tone?: 'rose' | 'green' }
  emptyLabel?: string
}) {
  const hasData = Boolean(high && low)
  return (
    <article className="min-w-0 rounded-2xl border bg-card p-4 shadow-sm">
      <div className="flex items-start gap-3">
        <div className="shrink-0 rounded-xl bg-muted p-2.5 text-muted-foreground">
          <Icon className="h-5 w-5" aria-hidden />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-medium leading-snug text-muted-foreground">{title}</p>
          {hasData ? (
            <>
              <div className="mt-1 flex items-baseline gap-x-1 whitespace-nowrap text-[20px] font-bold leading-tight tabular-nums xl:text-[22px]">
                {[high, low].map((item, i) => (
                  <Fragment key={i}>
                    {i === 1 && <span className="text-sm font-semibold text-muted-foreground">/</span>}
                    <span className={cn(
                      'text-slate-900 dark:text-white',
                      item?.tone === 'rose' && 'text-rose-600',
                      item?.tone === 'green' && 'text-emerald-600',
                    )}>
                      {item?.value.replace(/%$/, '')}
                      {item?.value.endsWith('%') && <span className="ml-0.5 text-sm font-semibold">%</span>}
                    </span>
                  </Fragment>
                ))}
              </div>
              <p className="mt-1.5 text-xs leading-snug text-muted-foreground">
                {high?.meta && low?.meta ? `최고 ${high.meta} · 최저 ${low.meta}` : high?.meta ?? low?.meta}
              </p>
            </>
          ) : (
            <p className="mt-1 text-[22px] font-bold leading-tight text-muted-foreground xl:text-[24px]">{emptyLabel}</p>
          )}
        </div>
      </div>
    </article>
  )
}

export function CloseStatRange({ label, high, low }: {
  label: string
  high?: { value: string; meta?: string }
  low?: { value: string; meta?: string }
}) {
  const hasData = Boolean(high && low)
  return (
    <div className="kpi-close-stat-range min-w-0 rounded-xl border bg-card px-4 py-3 print:px-2 print:py-2">
      <p className="text-xs font-medium leading-snug text-muted-foreground">{label}</p>
      {hasData ? (
        <>
          <div className="mt-1 flex items-baseline gap-1.5 whitespace-nowrap text-sm font-bold leading-snug tabular-nums">
            <span className="text-rose-600">{high?.value}</span>
            <span className="text-xs font-semibold text-muted-foreground">/</span>
            <span className="text-emerald-600">{low?.value}</span>
          </div>
          <div className="text-[11px] leading-snug text-muted-foreground">
            최고 {high?.meta} · 최저 {low?.meta}
          </div>
        </>
      ) : (
        <div className="mt-1 text-sm font-bold leading-snug">—</div>
      )}
    </div>
  )
}

export function StatTile({ icon: Icon, label, value, unit, sub, tone, compactValue = false }: {
  icon: typeof Package
  label: string
  value: ReactNode
  unit?: string
  sub?: string
  tone?: 'rose' | 'green'
  compactValue?: boolean
}) {
  const compact = compactValue || (typeof value === 'string' && value.length > 10)
  return (
    <article className="min-w-0 rounded-2xl border bg-card p-4 shadow-sm">
      <div className="flex items-start gap-3">
        <div className={cn(
          'shrink-0 rounded-xl p-2.5',
          tone === 'rose' && 'bg-rose-50 text-rose-600 dark:bg-rose-500/10',
          tone === 'green' && 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10',
          !tone && 'bg-muted text-muted-foreground',
        )}>
          <Icon className="h-5 w-5" aria-hidden />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-medium leading-snug text-muted-foreground">{label}</p>
          <div className={cn(
            'mt-1 font-bold tabular-nums',
            compact ? 'text-[15px] leading-snug' : 'text-[22px] leading-tight xl:text-[24px]',
            tone === 'rose' && 'text-rose-600',
            tone === 'green' && 'text-emerald-600',
          )}>
            {value}
            {unit && <span className="ml-1 text-sm font-semibold text-muted-foreground">{unit}</span>}
          </div>
          {sub && <p className="mt-1.5 text-xs leading-snug text-muted-foreground">{sub}</p>}
        </div>
      </div>
    </article>
  )
}

export const compactQty = new Intl.NumberFormat('ko-KR', { notation: 'compact', maximumFractionDigits: 1 })

export function periodStatusTone(ok: boolean | null) {
  if (ok == null) return { stroke: 'stroke-slate-300 dark:stroke-slate-600', track: 'stroke-slate-100 dark:stroke-slate-800', text: 'text-muted-foreground' }
  return ok
    ? { stroke: 'stroke-emerald-500', track: 'stroke-emerald-100 dark:stroke-emerald-500/15', text: 'text-emerald-600 dark:text-emerald-400' }
    : { stroke: 'stroke-rose-500', track: 'stroke-rose-100 dark:stroke-rose-500/15', text: 'text-rose-600 dark:text-rose-400' }
}

/** 높을수록 좋은 KPI는 0~100%, 낮을수록 좋은 KPI는 목표의 2배(또는 기간 최댓값)를 한 바퀴로 본다 */
export function PeriodRing({ rate, rateText, target, ok, scale, higherBetter, size }: { rate: number | null; rateText: string; target: number; ok: boolean | null; scale: number; higherBetter: boolean; size: number }) {
  const radius = 15.9155
  const span = higherBetter ? 100 : scale
  const fill = rate == null || span <= 0 ? 0 : Math.min(1, Math.max(0, rate / span))
  const targetAt = span > 0 ? Math.min(1, Math.max(0, target / span)) : null
  const tone = periodStatusTone(rate == null ? null : ok)
  const angle = targetAt == null ? 0 : targetAt * 2 * Math.PI - Math.PI / 2
  return (
    <div className="kpi-period-ring relative shrink-0" style={{ width: size, height: size }}>
      <svg viewBox="0 0 36 36" className="size-full">
        <circle cx="18" cy="18" r={radius} fill="none" strokeWidth="3.4" className={tone.track} />
        {fill > 0 && (
          <circle
            cx="18"
            cy="18"
            r={radius}
            fill="none"
            strokeWidth="3.4"
            strokeLinecap="round"
            strokeDasharray={`${fill * 100} 100`}
            transform="rotate(-90 18 18)"
            className={cn(tone.stroke, 'transition-[stroke-dasharray] duration-500')}
          />
        )}
        {targetAt != null && targetAt > 0 && targetAt < 1 && (
          <circle cx={18 + radius * Math.cos(angle)} cy={18 + radius * Math.sin(angle)} r="1.5" className="fill-slate-700 stroke-white dark:fill-slate-200 dark:stroke-slate-900" strokeWidth="0.8" />
        )}
      </svg>
      <span className={cn('absolute inset-0 flex items-center justify-center font-bold tabular-nums tracking-tight', tone.text, size >= 64 ? 'text-[13px]' : 'text-[11px]')}>
        {rateText}
      </span>
    </div>
  )
}

export function periodCountText(heads: string[], line: PeriodLine, full = false) {
  return line.counts
    .map((value, index) => (value == null ? null : `${heads[index]} ${full ? formatNumber1(value) : compactQty.format(value)}`))
    .filter(Boolean)
    .join(' · ')
}

export function KpiPeriodPanel({ title, aside, heads, quarters, halves, total, higherBetter = false, className }: {
  title: string
  aside?: string
  heads: string[]
  quarters: PeriodLine[]
  halves: PeriodLine[]
  total: PeriodLine
  higherBetter?: boolean
  className?: string
}) {
  const lines = [...quarters, ...halves, total]
  const target = total.target
  const scale = Math.max(target * 2, ...lines.map((line) => line.rate ?? 0))
  const countHeads = heads.slice(0, -1)
  const dangerIndex = higherBetter && countHeads.length < 3 ? -1 : countHeads.length - 1

  return (
    <article className={cn('kpi-period-panel flex h-full min-h-0 flex-1 flex-col rounded-2xl border bg-card p-4 shadow-sm print:shadow-none', className)}>
      <header className="mb-3 flex shrink-0 items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="truncate text-[15px] font-bold text-slate-900 dark:text-white">{title}</h2>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            목표 {target}% {higherBetter ? '이상' : '이하'}
            {aside && <span> · {aside}</span>}
          </p>
        </div>
        {target > 0 && (
          <span className="flex shrink-0 items-center gap-1 text-[10px] text-muted-foreground">
            <span className="size-1.5 rounded-full bg-slate-700 dark:bg-slate-200" /> 목표 위치
          </span>
        )}
      </header>

      <div className="grid min-h-0 flex-1 grid-rows-[minmax(0,1fr)_minmax(0,1fr)] gap-2">
        <div className="grid min-h-0 grid-cols-4 gap-2">
          {quarters.map((line) => (
            <div
              key={line.key}
              title={periodCountText(countHeads, line, true) || undefined}
              className="flex min-h-0 min-w-0 flex-col items-center justify-center gap-1.5 rounded-xl border border-border/60 bg-muted/25 px-1 py-2"
            >
              <span className="text-[11px] font-semibold text-muted-foreground">{line.label}</span>
              <PeriodRing rate={line.rate} rateText={lineRateText(line)} target={target} ok={line.ok} scale={scale} higherBetter={higherBetter} size={58} />
              <VerdictPill ok={line.rate == null ? null : line.ok} />
            </div>
          ))}
        </div>
        <div className="grid min-h-0 grid-cols-2 gap-2">
          {halves.map((line) => (
            <div key={line.key} className="flex min-h-0 min-w-0 items-center gap-3 rounded-xl border border-border/60 bg-muted/25 px-3 py-2">
              <PeriodRing rate={line.rate} rateText={lineRateText(line)} target={target} ok={line.ok} scale={scale} higherBetter={higherBetter} size={66} />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-bold text-slate-900 dark:text-white">{line.label}</span>
                  <VerdictPill ok={line.rate == null ? null : line.ok} />
                </div>
                <dl className="mt-1.5 space-y-0.5 text-[11px]">
                  {line.counts.map((value, index) => (
                    <div key={countHeads[index]} className="flex items-baseline justify-between gap-2">
                      <dt className="text-muted-foreground">{countHeads[index]}</dt>
                      <dd
                        title={value == null ? undefined : formatNumber1(value)}
                        className={cn('truncate font-semibold tabular-nums text-slate-800 dark:text-slate-100', index === dangerIndex && (value ?? 0) > 0 && 'text-rose-600 dark:text-rose-400')}
                      >
                        {value == null ? '—' : compactQty.format(value)}
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>
            </div>
          ))}
        </div>
      </div>

      <footer className="mt-3 flex shrink-0 items-center gap-3 rounded-xl bg-slate-900 px-3.5 py-2.5 text-white dark:bg-slate-800">
        <span className="shrink-0 text-xs font-semibold text-slate-300">연간 누계</span>
        <span className="min-w-0 flex-1 truncate text-[11px] tabular-nums text-slate-400" title={periodCountText(countHeads, total, true)}>
          {periodCountText(countHeads, total, true) || '—'}
        </span>
        <span className={cn('shrink-0 text-base font-bold tabular-nums', total.rate != null && total.ok === false ? 'text-rose-400' : 'text-emerald-400', total.rate == null && 'text-slate-400')}>
          {lineRateText(total)}
        </span>
        <VerdictPill ok={total.rate == null ? null : total.ok} />
      </footer>
    </article>
  )
}

export function VerdictPill({ ok }: { ok: boolean | null }) {
  if (ok == null) return <span className="text-[10px] text-muted-foreground">—</span>
  return (
    <span className={cn(
      'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold',
      ok
        ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
        : 'bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300',
    )}>
      <span className={cn('size-1.5 rounded-full', ok ? 'bg-emerald-500' : 'bg-rose-500')} />
      {ok ? '달성' : '미달'}
    </span>
  )
}

export function SummaryRow<T extends PeriodStat>({ label, months, cell, total, danger, muted, emphasis, compare, totalOk }: { label: ReactNode; months: T[]; cell: (month: T, index: number) => ReactNode; total: ReactNode; danger?: boolean; muted?: boolean; emphasis?: boolean; compare?: boolean; totalOk?: boolean | null }) {
  return (
    <tr className={cn('border-b', muted && 'text-muted-foreground', emphasis && 'bg-sky-50 font-semibold dark:bg-sky-500/10')}>
      <td className={cn('py-2 pr-2 font-medium', emphasis ? 'text-sky-950 dark:text-sky-100' : 'text-foreground')}>{label}</td>
      {months.map((month, index) => (
        <td key={month.key} className={cn(
          'px-1 py-2 text-right align-top',
          emphasis && 'text-sky-950 dark:text-sky-100',
          danger && month.ok === false && 'font-semibold text-rose-600',
          compare && month.ok != null && (month.ok ? 'font-semibold text-emerald-600' : 'font-semibold text-rose-600'),
        )}>{cell(month, index)}</td>
      ))}
      <td className={cn(
        'py-2 pl-1 text-right align-top font-semibold',
        emphasis && 'text-sky-950 dark:text-sky-100',
        compare && totalOk === true && 'text-emerald-600',
        compare && totalOk === false && 'text-rose-600',
      )}>{total}</td>
    </tr>
  )
}

export function QuantityText({ bucket }: { bucket?: QuantityBucket }) {
  return (
    <span className="block">
      {quantityLines(bucket).map((line) => (
        <span key={`${line.amount}-${line.unit}`} className="block">
          {line.amount}
          {line.unit && <span className="ml-0.5 text-[11px] font-medium text-muted-foreground">{line.unit}</span>}
        </span>
      ))}
    </span>
  )
}

export function gapText(rate: number, target: number) {
  const gap = Math.round((rate - target) * 1000) / 1000
  return formatKpiRateGap(gap)
}

export function ReplyGap({ rate, target }: { rate: number | null; target: number }) {
  if (rate == null) return '—'
  const ok = rate >= target
  return <span className={cn('font-semibold', ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600')}>{gapText(rate, target)}</span>
}

export function Verdict({ ok, compact, passLabel = '달성', failLabel = '미달', className }: { ok: boolean | null; compact?: boolean; passLabel?: string; failLabel?: string; className?: string }) {
  if (ok == null) return <span className="text-xs text-muted-foreground/60">—</span>
  return (
    <span className={cn(
      'inline-flex items-center gap-1 text-xs font-semibold',
      className,
      ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400',
    )}>
      <span className={cn('h-1.5 w-1.5 rounded-full', ok ? 'bg-emerald-500' : 'bg-rose-500')} />
      {ok ? passLabel : failLabel}
    </span>
  )
}

export function Legend({ items }: { items: [string, string][] }) {
  return (
    <div className="flex gap-4 text-xs text-muted-foreground">
      {items.map(([swatch, label]) => (
        <span key={label} className="inline-flex items-center gap-1.5"><span className={cn('inline-block h-2 w-3 rounded-sm', swatch)} />{label}</span>
      ))}
    </div>
  )
}

export function PreviewStat({ label, before, after, unit, changed, note }: { label: string; before: string; after: string; unit?: string; changed: boolean; note?: string }) {
  return (
    <div className="flex flex-col justify-center border-r px-4 py-3 last:border-r-0">
      <p className="text-[13px] font-medium text-muted-foreground">{label}</p>
      <p className="mt-1 text-xl font-bold leading-none tabular-nums text-slate-900 dark:text-white">
        {after}
        {unit && <span className="ml-1 text-sm font-semibold text-muted-foreground">{unit}</span>}
      </p>
      <p className={cn('mt-1 text-xs', changed ? 'font-semibold text-sky-700 dark:text-sky-300' : 'text-muted-foreground')}>
        {changed ? `저장 전 ${before}` : (note ?? '변경 없음')}
      </p>
    </div>
  )
}

export function Empty({ text }: { text: string }) {
  return <p className="py-14 text-center text-sm text-muted-foreground">{text}</p>
}
