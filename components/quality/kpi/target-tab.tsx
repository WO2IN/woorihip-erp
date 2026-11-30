'use client'

import { useMemo, useState, type FormEvent, type KeyboardEvent, type PointerEvent } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import type { Floor3WorkLog } from '@/lib/floor3-work-log'
import {
  monthKey,
  summarize,
  summarizeOutgoingKpi,
  summarizeDeliveryKpi,
  summarizeReply,
  formatKpiRate,
  formatKpiRateFromParts,
  type KpiState,
} from '@/lib/incoming-kpi'
import { cn } from '@/lib/utils'
import { Card, PreviewStat, Verdict } from './parts'

export function TargetTab({ state, year, canManage, saving, certificates = false, customer = false, delivery = false, workLogs = [], shipmentByMonth = {}, onSave }: { state: KpiState; year: number; canManage: boolean; saving: boolean; certificates?: boolean; customer?: boolean; delivery?: boolean; workLogs?: Floor3WorkLog[]; shipmentByMonth?: Record<string, number>; onSave: (target: number, months: Record<string, number>) => void }) {
  const [target, setTarget] = useState(String(state.target))
  const [overrides, setOverrides] = useState<Record<string, string>>(() =>
    Object.fromEntries(Object.entries(state.monthTargets).map(([key, value]) => [key, String(value)])))
  const [selected, setSelected] = useState<Set<number>>(() => new Set())
  const [bulk, setBulk] = useState('')
  const parsed = Number(target)
  const valid = target.trim() !== '' && Number.isFinite(parsed) && parsed >= 0 && parsed <= 100
  const base = valid ? parsed : state.target
  const MONTH_NUMBERS = Array.from({ length: 12 }, (_, index) => index + 1)
  const keyOf = (month: number) => monthKey(year, month)
  const rateOf = (value: string | undefined) => {
    if (value == null || value.trim() === '') return null
    const number = Number(value)
    return Number.isFinite(number) && number >= 0 && number <= 100 ? number : NaN
  }

  const draftTargets = useMemo(() => {
    const months: Record<string, number> = {}
    for (const [key, value] of Object.entries(overrides)) {
      const number = rateOf(value)
      if (number != null && !Number.isNaN(number) && number !== base) months[key] = number
    }
    return months
  }, [overrides, base])
  const summarizeFor = useMemo(() => (s: KpiState, y: number) => {
    if (delivery) return summarizeDeliveryKpi(s, y, shipmentByMonth)
    if (customer) return summarizeReply(s, y)
    if (certificates) return summarizeOutgoingKpi(s, workLogs, y)
    return summarize(s, y)
  }, [certificates, customer, delivery, shipmentByMonth, workLogs])
  const higherGoal = customer || delivery
  const before = useMemo(() => summarizeFor(state, year), [summarizeFor, state, year])
  const after = useMemo(() => summarizeFor({ ...state, target: base, monthTargets: draftTargets }, year), [summarizeFor, state, year, base, draftTargets])
  const changes = MONTH_NUMBERS.filter((month) => before.months[month - 1].target !== after.months[month - 1].target).length
  const dirty = changes > 0 || base !== state.target
  const today = new Date()
  const remaining = MONTH_NUMBERS.filter((month) => year > today.getFullYear() || (year === today.getFullYear() && month >= today.getMonth() + 1))

  const setMonths = (months: number[], value: string) =>
    setOverrides((current) => ({ ...current, ...Object.fromEntries(months.map((month) => [keyOf(month), value])) }))
  const pick = (months: number[]) => setSelected((current) => {
    const all = months.every((month) => current.has(month))
    const next = new Set(current)
    for (const month of months) {
      if (all) next.delete(month)
      else next.add(month)
    }
    return next
  })
  const toggle = (month: number) => setSelected((current) => {
    const next = new Set(current)
    if (next.has(month)) next.delete(month)
    else next.add(month)
    return next
  })
  const applyBulk = (value: string) => {
    if (selected.size === 0) return
    const number = rateOf(value)
    if (Number.isNaN(number)) return toast.error('0~100 사이 숫자로 입력해 주세요.')
    setMonths([...selected], value)
    setSelected(new Set())
    setBulk('')
  }
  const step = (delta: number) => setTarget((current) => {
    const number = Number(current)
    const next = Math.min(100, Math.max(0, Math.round(((Number.isFinite(number) ? number : state.target) + delta) * 10) / 10))
    return String(next)
  })
  const reset = () => {
    setTarget(String(state.target))
    setOverrides(Object.fromEntries(Object.entries(state.monthTargets).map(([key, value]) => [key, String(value)])))
    setSelected(new Set())
    setBulk('')
  }
  const [dragMonth, setDragMonth] = useState<number | null>(null)
  const [dragScale, setDragScale] = useState<number | null>(null)
  const autoMax = Math.max(
    5,
    Math.ceil(Math.max(state.target, base, ...before.months.map((month) => Math.max(month.rate, month.target)), ...after.months.map((month) => month.target)) * 1.4),
  )
  const scaleMax = dragScale ?? autoMax
  const setFromPointer = (month: number, element: HTMLElement, clientX: number, max: number) => {
    const rect = element.getBoundingClientRect()
    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / Math.max(1, rect.width)))
    const value = Math.round(ratio * max * 10) / 10
    setMonths([month], value === base ? '' : String(value))
  }
  const startDrag = (month: number, event: PointerEvent<HTMLElement>) => {
    if (!canManage || event.button !== 0) return
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    setDragMonth(month)
    setDragScale(scaleMax)
    setFromPointer(month, event.currentTarget, event.clientX, scaleMax)
  }
  const moveDrag = (month: number, event: PointerEvent<HTMLElement>) => {
    if (dragMonth !== month || dragScale == null) return
    setFromPointer(month, event.currentTarget, event.clientX, dragScale)
  }
  const endDrag = () => {
    setDragMonth(null)
    setDragScale(null)
  }
  const nudge = (month: number, current: number, event: KeyboardEvent<HTMLElement>) => {
    const delta = event.key === 'ArrowRight' || event.key === 'ArrowUp' ? 1 : event.key === 'ArrowLeft' || event.key === 'ArrowDown' ? -1 : 0
    if (!canManage || delta === 0) return
    event.preventDefault()
    const value = Math.min(100, Math.max(0, Math.round((current + delta * (event.shiftKey ? 1 : 0.1)) * 10) / 10))
    setMonths([month], value === base ? '' : String(value))
  }

  const focusNext = (month: number) => {
    const next = document.querySelector<HTMLInputElement>(`[data-target-month="${month + 1}"]`)
    next?.focus()
    next?.select()
  }

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!valid) return toast.error('기본 목표는 0~100 사이 숫자로 입력해 주세요.')
    const months: Record<string, number> = {}
    for (const [key, value] of Object.entries(overrides)) {
      if (value.trim() === '') continue
      const number = Number(value)
      if (!Number.isFinite(number) || number < 0 || number > 100) return toast.error(`${Number(key.slice(5))}월 목표를 확인해 주세요.`)
      if (number !== parsed) months[key] = number
    }
    onSave(parsed, months)
  }

  return (
    <form onSubmit={submit} className="grid gap-4">
      <section className="grid min-w-0 overflow-x-auto rounded-xl border bg-card shadow-sm md:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
        <div className="px-4 py-3">
          <p className="text-[13px] font-semibold text-muted-foreground">{delivery ? '연간 기본 목표 · 납기준수율' : customer ? '연간 기본 목표 · 회신율' : certificates ? '연간 기본 목표 · 불량률' : '연간 기본 목표 · LOT 불량률'}</p>
          <div className="mt-2 flex items-center gap-1.5">
            <button type="button" aria-label="목표 0.1 내리기" disabled={!canManage} onClick={() => step(-0.1)} className="flex h-9 w-9 items-center justify-center rounded-lg border text-lg font-bold text-muted-foreground hover:bg-muted disabled:opacity-40">−</button>
            <span className="flex h-9 items-center gap-1 rounded-lg border bg-background px-2.5 focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/30">
              <input
                id="kpi-target"
                aria-label="연간 기본 목표"
                inputMode="decimal"
                value={target}
                disabled={!canManage}
                onChange={(event) => setTarget(event.target.value.replace(/[^\d.]/g, ''))}
                className="w-14 bg-transparent text-right text-xl font-bold tabular-nums outline-none"
              />
              <span className="text-sm font-semibold text-muted-foreground">{higherGoal ? '% 이상' : '% 이하'}</span>
            </span>
            <button type="button" aria-label="목표 0.1 올리기" disabled={!canManage} onClick={() => step(0.1)} className="flex h-9 w-9 items-center justify-center rounded-lg border text-lg font-bold text-muted-foreground hover:bg-muted disabled:opacity-40">+</button>
          </div>
          {canManage && (
            <div className="mt-2 flex flex-wrap gap-1">
              {(delivery ? ['90', '92', '95', '98', '100'] : higherGoal ? ['80', '85', '90', '95', '100'] : ['0.5', '1', '1.5', '2', '3', '5']).map((value) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setTarget(value)}
                  className={cn('h-7 rounded-full border px-2.5 text-xs font-semibold transition-colors', String(parsed) === value ? 'border-primary bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted hover:text-foreground')}
                >
                  {value}%
                </button>
              ))}
            </div>
          )}
          <p className="mt-2 text-xs leading-5 text-muted-foreground">따로 정하지 않은 달은 이 값으로 판정합니다. {delivery ? '준수 건 ÷ 납품 건이 목표 이상이면 달성입니다.' : customer ? '조치완료 ÷ 접수가 목표 이상이면 달성입니다.' : certificates ? '작업일보 불량수량 ÷ 성적서 출하수량이 목표 이하이면 달성입니다.' : '불량 LOT ÷ 검사 LOT가 목표 이하이면 달성입니다.'}</p>
        </div>
        <div className="grid grid-cols-2 border-t bg-muted/30 md:border-l md:border-t-0">
          <PreviewStat label="목표 달성" before={`${before.achieved} / ${before.judged}`} after={`${after.achieved} / ${after.judged}`} unit="개월" changed={before.achieved !== after.achieved} />
          <PreviewStat label="연간 판정" before={before.total.ok == null ? '—' : before.total.ok ? '달성' : '미달'} after={after.total.ok == null ? '—' : after.total.ok ? '달성' : '미달'} changed={before.total.ok !== after.total.ok} note={after.total.inspected ? `실적 ${after.total.rate.toFixed(3)}%` : (customer ? '접수 없음' : delivery ? '납품 없음' : '검사 없음')} />
        </div>
      </section>

      <Card
        title={`${year}년 월별 목표`}
        aside={canManage ? (
          <div className="flex flex-wrap items-center justify-end gap-2">
            {dirty && (
              <span className="mr-1 hidden text-xs text-muted-foreground lg:inline">
                달성 {before.achieved}/{before.judged} → {after.achieved}/{after.judged}개월
              </span>
            )}
            <Button type="button" variant="outline" size="sm" onClick={() => setMonths(MONTH_NUMBERS, '')}>
              모두 기본으로
            </Button>
            {dirty && (
              <Button type="button" variant="ghost" size="sm" onClick={reset}>
                취소
              </Button>
            )}
            <Button type="submit" size="sm" disabled={!dirty || saving}>
              {saving ? '저장 중…' : '저장'}
            </Button>
          </div>
        ) : undefined}
      >
        {canManage && (
          <div className="mb-3 flex flex-wrap items-center gap-2 rounded-xl border bg-muted/30 px-3 py-2">
            <span className="text-xs font-semibold text-muted-foreground">빠른 선택</span>
            {[
              ['전체', MONTH_NUMBERS],
              ['1분기', [1, 2, 3]],
              ['2분기', [4, 5, 6]],
              ['3분기', [7, 8, 9]],
              ['4분기', [10, 11, 12]],
              ['남은 달', remaining],
            ].map(([label, months]) => {
              const list = months as number[]
              const on = list.length > 0 && list.every((month) => selected.has(month))
              return (
                <button
                  key={label as string}
                  type="button"
                  disabled={list.length === 0}
                  onClick={() => pick(list)}
                  className={cn('h-7 rounded-full border px-3 text-xs font-semibold transition-colors disabled:opacity-40', on ? 'border-primary bg-primary/10 text-primary' : 'bg-card text-muted-foreground hover:text-foreground')}
                >
                  {label as string}
                </button>
              )
            })}
            {selected.size > 0 && (
              <div className="ml-auto flex items-center gap-2">
                <span className="text-xs font-semibold text-primary">{selected.size}개월 선택</span>
                <span className="flex h-8 items-center gap-1 rounded-lg border bg-background px-2">
                  <input
                    aria-label="선택한 달 목표"
                    inputMode="decimal"
                    value={bulk}
                    placeholder={String(base)}
                    onChange={(event) => setBulk(event.target.value.replace(/[^\d.]/g, ''))}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') {
                        event.preventDefault()
                        applyBulk(bulk)
                      }
                    }}
                    className="w-12 bg-transparent text-right text-sm font-semibold tabular-nums outline-none"
                  />
                  <span className="text-xs text-muted-foreground">%</span>
                </span>
                <Button type="button" size="sm" disabled={bulk.trim() === ''} onClick={() => applyBulk(bulk)}>적용</Button>
                <Button type="button" variant="ghost" size="sm" onClick={() => applyBulk('')}>기본으로</Button>
              </div>
            )}
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-[13px]">
            <thead>
              <tr className="border-b bg-muted/40 text-xs text-muted-foreground">
                {canManage && <th className="w-8 py-3" />}
                <th className="py-3 pr-3 text-left font-medium">월</th>
                <th className="py-3 pr-3 text-right font-medium">
                  <span className="block">{customer ? '접수' : delivery ? '납품' : certificates ? '출하검사 실적' : '검사한 LOT'}</span>
                  <span className="block font-normal text-muted-foreground/70">{customer ? '그 중 조치완료' : delivery ? '그 중 지연' : '그 중 불량'}</span>
                </th>
                <th className="py-3 pr-3 text-left font-medium">
                  <span className="block">{customer ? '실적 회신율' : delivery ? '실적 준수율' : '실적 불량률'}{canManage ? ' · 점을 끌면 목표' : ''}</span>
                  <span className="block font-normal text-muted-foreground/70">색 막대는 실적, 점은 목표</span>
                </th>
                <th className="w-40 py-3 pr-3 text-left font-medium">
                  <span className="block">이 달 목표</span>
                  <span className="block font-normal text-muted-foreground/70">비우면 기본 {base}%</span>
                </th>
                <th className="w-16 py-3 text-right font-medium">판정</th>
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {MONTH_NUMBERS.map((month) => {
                const key = keyOf(month)
                const row = after.months[month - 1]
                const value = overrides[key] ?? ''
                const custom = value.trim() !== '' && rateOf(value) !== base
                const invalid = Number.isNaN(rateOf(value))
                const changed = before.months[month - 1].target !== row.target
                const scale = scaleMax
                const dragging = dragMonth === month
                return (
                  <tr key={key} className={cn('border-b last:border-0', selected.has(month) && 'bg-primary/5')}>
                    {canManage && (
                      <td className="py-1.5">
                        <input type="checkbox" aria-label={`${month}월 선택`} checked={selected.has(month)} onChange={() => toggle(month)} className="h-4 w-4 accent-[oklch(0.52_0.19_258)]" />
                      </td>
                    )}
                    <td className="py-1.5 pr-3 font-semibold">
                      {month}월
                      {changed && <span className="ml-1.5 rounded bg-sky-100 px-1 py-px text-[10px] font-semibold text-sky-700 dark:bg-sky-400/15 dark:text-sky-300">변경</span>}
                    </td>
                    <td className="py-1.5 pr-3 text-right">
                      {row.inspected > 0 ? (
                        <div className="leading-tight" title={customer ? `접수 ${row.inspected}건 중 조치완료 ${row.defect}건` : delivery ? `납품 ${row.inspected}건 중 지연 ${row.defect}건` : `${certificates ? '출하검사 실적' : '검사'} ${row.inspected}건 중 불량 ${row.defect}건`}>
                          <div className="text-foreground"><span className="font-semibold">{row.inspected}</span><span className="ml-1 text-[11px] font-medium text-muted-foreground">{customer || certificates || delivery ? '건' : 'LOT'}</span></div>
                          <div className="text-[11px] text-muted-foreground">{customer ? '조치' : delivery ? '지연' : '불량'} <span className={cn('font-semibold', row.defect > 0 ? 'text-rose-600' : 'text-foreground')}>{row.defect}</span></div>
                        </div>
                      ) : (
                        <span className="text-xs text-muted-foreground">{customer ? '접수 없음' : delivery ? '납품 없음' : '검사 없음'}</span>
                      )}
                    </td>
                    <td className="py-1.5 pr-3">
                      <div className="flex items-center gap-2">
                        <span
                          className={cn('relative flex h-7 flex-1 touch-none select-none items-center', canManage && 'cursor-ew-resize')}
                          onPointerDown={(event) => startDrag(month, event)}
                          onPointerMove={(event) => moveDrag(month, event)}
                          onPointerUp={endDrag}
                          onPointerCancel={endDrag}
                        >
                          <span className="relative h-2 w-full rounded-full bg-muted">
                            {row.inspected > 0 && (
                              <span className={cn('absolute inset-y-0 left-0 rounded-full', row.ok === false ? 'bg-rose-500' : 'bg-emerald-500')} style={{ width: `${Math.min(100, (row.rate / scale) * 100)}%` }} />
                            )}
                            <span className="absolute -inset-y-1 w-0.5 -translate-x-1/2 rounded-full bg-slate-700 dark:bg-white" style={{ left: `${Math.min(100, (row.target / scale) * 100)}%` }} />
                          </span>
                          <span
                            role="slider"
                            tabIndex={canManage ? 0 : -1}
                            aria-label={`${month}월 목표`}
                            aria-valuemin={0}
                            aria-valuemax={scale}
                            aria-valuenow={row.target}
                            aria-valuetext={`${row.target}%`}
                            onKeyDown={(event) => nudge(month, row.target, event)}
                            className={cn(
                              'absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 bg-white shadow-sm outline-none transition-[width,height] focus-visible:ring-3 focus-visible:ring-ring/40 dark:bg-slate-900',
                              custom || changed ? 'border-primary' : 'border-slate-700 dark:border-white',
                              dragging && 'h-5 w-5',
                              !canManage && 'hidden',
                            )}
                            style={{ left: `${Math.min(100, (row.target / scale) * 100)}%` }}
                          />
                          {dragging && (
                            <span className="pointer-events-none absolute -top-5 -translate-x-1/2 rounded bg-slate-900 px-1.5 py-0.5 text-[11px] font-semibold text-white dark:bg-white dark:text-slate-900" style={{ left: `${Math.min(100, (row.target / scale) * 100)}%` }}>
                              {row.target}%
                            </span>
                          )}
                        </span>
                        <span className="w-14 text-right leading-tight" title={row.inspected ? (customer ? `회신율 ${formatKpiRate(row.rate)} (조치 ${row.defect} ÷ 접수 ${row.inspected})` : delivery ? `준수율 ${formatKpiRate(row.rate)} (준수 ${row.inspected - row.defect} ÷ 납품 ${row.inspected})` : `실적 불량률 ${formatKpiRateFromParts(row.defect, row.inspected)} (불량 ${row.defect} ÷ 검사 ${row.inspected})`) : (customer ? '접수 없음' : delivery ? '납품 없음' : '검사 없음')}>
                          <span className="block text-[10px] font-medium text-muted-foreground">실적</span>
                          <span className={cn('text-sm font-bold', row.ok === false ? 'text-rose-600' : row.inspected ? 'text-emerald-600' : 'text-muted-foreground')}>{row.inspected ? (customer || delivery ? formatKpiRate(row.rate) : formatKpiRateFromParts(row.defect, row.inspected)) : '—'}</span>
                        </span>
                      </div>
                    </td>
                    <td className="py-1.5 pr-3">
                      <span className={cn(
                        'flex h-8 items-center gap-1 rounded-lg border px-2 focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/30',
                        custom ? 'border-primary/50 bg-primary/5' : 'bg-background',
                        invalid && 'border-rose-400',
                      )}>
                        <input
                          data-target-month={month}
                          aria-label={`${month}월 목표`}
                          inputMode="decimal"
                          value={value}
                          placeholder={`${base}`}
                          disabled={!canManage}
                          onChange={(event) => setMonths([month], event.target.value.replace(/[^\d.]/g, ''))}
                          onKeyDown={(event) => {
                            if (event.key === 'Enter' || event.key === 'ArrowDown') {
                              event.preventDefault()
                              focusNext(month)
                            }
                            if (event.key === 'ArrowUp') {
                              event.preventDefault()
                              focusNext(month - 2)
                            }
                          }}
                          className="w-full min-w-0 bg-transparent text-right text-sm font-semibold outline-none placeholder:font-normal placeholder:text-muted-foreground/60"
                        />
                        <span className="text-xs text-muted-foreground">%</span>
                        {custom ? (
                          canManage && <button type="button" aria-label={`${month}월 기본 목표로`} onClick={() => setMonths([month], '')} className="ml-0.5 rounded px-1 text-xs text-muted-foreground hover:bg-muted hover:text-foreground">×</button>
                        ) : (
                          <span className="ml-0.5 shrink-0 whitespace-nowrap rounded bg-muted px-1 text-[10px] font-semibold text-muted-foreground">기본</span>
                        )}
                      </span>
                    </td>
                    <td className="py-1.5 text-right"><Verdict ok={row.ok} compact /></td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
          <span>실적 % = {delivery ? '준수 건 ÷ 납품 건' : customer ? '조치완료 ÷ 접수' : certificates ? '불량수량 ÷ 출하수량' : '불량 LOT ÷ 검사 LOT'}</span>
          <span className="inline-flex items-center gap-1.5"><span className="h-2 w-4 rounded-full bg-emerald-500" />{higherGoal ? '실적이 목표 이상 · 달성' : '실적이 목표 이하 · 달성'}</span>
          <span className="inline-flex items-center gap-1.5"><span className="h-2 w-4 rounded-full bg-rose-500" />{higherGoal ? '실적이 목표보다 낮음 · 미달' : '실적이 목표보다 높음 · 미달'}</span>
          <span className="inline-flex items-center gap-1.5"><span className="h-3 w-3 rounded-full border-2 border-slate-700 bg-white dark:border-white dark:bg-slate-900" />점 = 목표{canManage ? ', 끌어서 조정' : ''}</span>
        </p>
      </Card>
    </form>
  )
}
