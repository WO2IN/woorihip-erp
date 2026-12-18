'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { ChevronLeft, ChevronRight, PenLine, Plus, Printer, Settings2, Trash2, X } from 'lucide-react'
import { toast } from 'sonner'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { useAuth } from '@/components/auth/auth-context'
import { GaugeCheckPrintSheet } from '@/components/equipment/gauge-check-print-sheet'
import { SignatureOrName } from '@/components/shared/signature-or-name'
import { BAND_BUTTON_PRIMARY } from '@/components/shared/page-header'
import { JSON_HEADERS } from '@/lib/auth-client'
import { localIsoDate } from '@/lib/date-nav'
import {
  INTERNAL_CHECK_FLOORS, INTERNAL_CHECK_SIGN_STEPS, READING_COUNT, emptyFloorSetup, evaluate, limits, normalizeSetup, specimenLabel,
  type CheckFloor, type CheckSetup, type CheckSignStep, type CheckSigns, type FloorSetup, type InternalCheck,
} from '@/lib/gauge-internal-check'
import type { Gauge } from '@/lib/gauges'
import { cn } from '@/lib/utils'
import { FilterSelect } from '@/components/shared/list-filters'

/** 표의 세로 구분선: 묶음(시편사양 | 관리범위 | 두께결과 | 판정) 사이는 진하게, 묶음 안 칸 사이는 연하게 */
const GROUP_LINE = 'border-l border-slate-300 dark:border-white/20'
const CELL_LINE = 'border-l border-slate-200 dark:border-white/10'

const blankReadings = () => Array.from({ length: READING_COUNT }, () => '')
const fmt = (value: number) => (Number.isFinite(value) ? String(Math.round(value * 10000) / 10000) : '')
const shiftMonth = (month: string, delta: number) => {
  const [year, mon] = month.split('-').map(Number)
  const date = new Date(year, mon - 1 + delta, 1)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
}

async function readError(response: Response, fallback: string) {
  const body = await response.json().catch(() => null)
  return typeof body?.error === 'string' ? body.error : fallback
}

function JudgeBadge({ judge }: { judge: 'PASS' | 'FAIL' }) {
  return (
    <span className={cn('inline-block rounded-md px-2 py-0.5 text-xs font-bold', judge === 'PASS' ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300' : 'bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300')}>
      {judge}
    </span>
  )
}

/** 사내 검교정 탭: 층마다 도금두께측정기를 매일 교정시편으로 5번 재서 기준값 ±범위 안인지 기록한다 (종이 '사내 검교정 성적서' 양식). */
export function GaugeInternalCheckPanel({ editable }: { editable: boolean }) {
  const { user } = useAuth()
  const canManage = user?.role === 'admin'
  const today = localIsoDate()
  const [signs, setSigns] = useState<CheckSigns>({})
  const [floor, setFloor] = useState<CheckFloor>('1')
  const [month, setMonth] = useState(today.slice(0, 7))
  const [setup, setSetup] = useState<CheckSetup>(() => normalizeSetup(null))
  const [rows, setRows] = useState<InternalCheck[]>([])
  const [ready, setReady] = useState(false)
  const [date, setDate] = useState(today)
  const [readings, setReadings] = useState<Record<string, string[]>>({})
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)
  const [setupOpen, setSetupOpen] = useState(false)
  /** 지울 하루치 기록 (같은 날 시편 줄들) */
  const [pendingDelete, setPendingDelete] = useState<InternalCheck[] | null>(null)
  const current = setup[floor]

  const load = useCallback(async () => {
    try {
      const response = await fetch(`/api/gauges/internal-checks?floor=${floor}&month=${month}`, { cache: 'no-store' })
      if (!response.ok) throw new Error(await readError(response, '사내 검교정 기록을 불러오지 못했습니다.'))
      const body = await response.json() as { data: InternalCheck[]; setup: unknown; signs?: CheckSigns }
      setRows(body.data)
      setSetup(normalizeSetup(body.setup))
      setSigns(body.signs ?? {})
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '사내 검교정 기록을 불러오지 못했습니다.')
    } finally {
      setReady(true)
    }
  }, [floor, month])

  useEffect(() => { void load() }, [load])

  // 인쇄할 때만 종이 양식(body 바로 아래에 따로 그린 서식)을 보이게 한다. globals.css .gauge-check-sheet 참고.
  const [mounted, setMounted] = useState(false)
  useEffect(() => {
    setMounted(true)
    const onBefore = () => document.body.classList.add('gauge-check-print')
    const onAfter = () => document.body.classList.remove('gauge-check-print')
    window.addEventListener('beforeprint', onBefore)
    window.addEventListener('afterprint', onAfter)
    return () => {
      window.removeEventListener('beforeprint', onBefore)
      window.removeEventListener('afterprint', onAfter)
      onAfter()
    }
  }, [])
  useEffect(() => { setReadings({}); setNote('') }, [floor])

  const days = useMemo(() => new Set(rows.map((row) => row.date)).size, [rows])
  // 날짜별로 번갈아 배경을 칠하려고, 날짜마다 몇 번째 날인지 정해 둔다.
  const dayIndex = useMemo(() => new Map([...new Set(rows.map((row) => row.date))].map((date, index) => [date, index])), [rows])
  const fails = useMemo(() => rows.filter((row) => evaluate(row).judge === 'FAIL').length, [rows])
  const doneToday = rows.some((row) => row.date === today)

  function setReading(key: string, index: number, value: string) {
    setReadings((prev) => {
      const next = [...(prev[key] ?? blankReadings())]
      next[index] = value
      return { ...prev, [key]: next }
    })
  }

  async function save() {
    const filled = current.specimens
      .map((item) => ({ element: item.element, standard: item.value, readings: (readings[specimenLabel(item)] ?? blankReadings()).map((value) => value.trim()) }))
      .filter((row) => row.readings.some(Boolean))
    if (filled.length === 0) {
      toast.error('측정값을 입력해 주세요.')
      return
    }
    setSaving(true)
    try {
      const response = await fetch('/api/gauges/internal-checks', { method: 'POST', headers: JSON_HEADERS, body: JSON.stringify({ floor, date, note, rows: filled }) })
      if (!response.ok) throw new Error(await readError(response, '저장하지 못했습니다.'))
      const { data } = await response.json() as { data: InternalCheck[] }
      const failed = data.filter((row) => evaluate(row).judge === 'FAIL')
      if (failed.length) toast.error(`${failed.map(specimenLabel).join(', ')} 관리범위를 벗어났습니다. Calibration 후 2차 측정해 주세요.`)
      else toast.success('사내 검교정을 등록했습니다.')
      setReadings({})
      setNote('')
      if (date.startsWith(month)) setRows((prev) => [...prev, ...data].sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt)))
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '저장하지 못했습니다.')
    } finally {
      setSaving(false)
    }
  }

  async function sign(step: CheckSignStep, action: 'sign' | 'clear') {
    try {
      const response = await fetch('/api/gauges/internal-checks/sign', { method: 'PUT', headers: JSON_HEADERS, body: JSON.stringify({ floor, month, step, action }) })
      if (!response.ok) throw new Error(await readError(response, '서명하지 못했습니다.'))
      const body = await response.json() as { signs: CheckSigns }
      setSigns(body.signs)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '서명하지 못했습니다.')
    }
  }

  /** 그날 측정 기록(시편 줄 전부)을 한 번에 지운다. */
  async function removeDay(day: InternalCheck[]) {
    const response = await fetch('/api/gauges/internal-checks', { method: 'DELETE', headers: JSON_HEADERS, body: JSON.stringify({ floor, date: day[0].date }) })
    if (!response.ok) {
      toast.error(await readError(response, '삭제하지 못했습니다.'))
      return
    }
    setRows((prev) => prev.filter((item) => item.date !== day[0].date))
    setPendingDelete(null)
    toast.success(`${day[0].date.slice(5).replace('-', '/')} 측정 기록을 삭제했습니다.`)
  }

  return (
    <div className="flex flex-col gap-4 p-4">
      <div className="flex flex-wrap items-center gap-3 print:hidden">
        <div className="flex rounded-xl bg-muted p-1">
          {INTERNAL_CHECK_FLOORS.map((item) => (
            <button key={item} type="button" onClick={() => setFloor(item)} className={cn('rounded-lg px-4 py-1.5 text-sm font-bold transition-colors', floor === item ? 'bg-slate-800 text-white shadow-sm dark:bg-slate-200 dark:text-slate-900' : 'text-muted-foreground hover:text-foreground')}>
              {item}층
            </button>
          ))}
        </div>
        <div className="flex items-center gap-1">
          <Button type="button" variant="ghost" size="icon" className="size-8" aria-label="이전 달" onClick={() => setMonth(shiftMonth(month, -1))}><ChevronLeft className="size-4" /></Button>
          <span className="w-24 text-center font-bold tabular-nums">{month.replace('-', '년 ')}월</span>
          <Button type="button" variant="ghost" size="icon" className="size-8" aria-label="다음 달" onClick={() => setMonth(shiftMonth(month, 1))}><ChevronRight className="size-4" /></Button>
        </div>
        <p className="text-sm text-muted-foreground">
          <b className="text-foreground tabular-nums">{days}</b>일 측정 · FAIL <b className={cn('tabular-nums', fails ? 'text-red-600' : 'text-foreground')}>{fails}</b>건
          {month === today.slice(0, 7) ? <span className={cn('ml-2 rounded-md px-2 py-0.5 text-xs font-bold', doneToday ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700')}>{doneToday ? '오늘 측정 완료' : '오늘 측정 전'}</span> : null}
        </p>
        <div className="ml-auto flex gap-2">
          {editable ? <Button type="button" variant="outline" className="h-9" onClick={() => setSetupOpen(true)}><Settings2 className="size-4" /> {floor}층 설정</Button> : null}
          <Button type="button" variant="outline" className="h-9" onClick={() => window.print()}><Printer className="size-4" /> 인쇄</Button>
        </div>
      </div>

      <div className="flex flex-wrap items-start justify-between gap-4 rounded-xl border p-4 print:rounded-none print:border-black">
        <div>
          <h2 className="text-lg font-extrabold">사내 검교정 성적서 <span className="text-sm font-semibold text-muted-foreground">{floor}층 · {month.replace('-', '년 ')}월</span></h2>
          <dl className="mt-2 grid grid-cols-2 gap-x-6 gap-y-1 text-sm sm:grid-cols-3">
            {([['계측기명', current.gaugeName], ['관리번호', current.gaugeNo], ['사용장소', current.place], ['제작회사', current.maker], ['검교정 담당자', current.owner], ['관리범위', `기준값 ±${current.tolerancePct}% 이내 합격`]] as const).map(([label, value]) => (
              <div key={label} className="flex gap-2"><dt className="shrink-0 text-muted-foreground">{label}</dt><dd className="font-semibold">{value || '—'}</dd></div>
            ))}
          </dl>
        </div>
        <div className="flex self-end text-center text-xs">
          {INTERNAL_CHECK_SIGN_STEPS.map((step) => {
            const signed = signs[step]
            return (
              <div key={step} className="-ml-px flex w-24 flex-col border border-slate-500">
                <div className="border-b border-slate-500 bg-muted py-0.5 font-bold">{step}</div>
                <div className="p-1">
                  {signed ? (
                    <div className="relative flex h-14 items-center justify-center rounded-md border border-emerald-300 bg-white dark:border-emerald-400/40">
                      <SignatureOrName
                        key={signed.at}
                        src={`/api/gauges/internal-checks/sign?floor=${floor}&month=${month}&step=${encodeURIComponent(step)}&v=${encodeURIComponent(signed.at)}`}
                        name={`${signed.name} 서명`}
                        className="h-11 w-auto max-w-[90%] object-contain"
                      />
                      {(signed.userId === user?.id || canManage) && editable ? (
                        <button type="button" onClick={() => void sign(step, 'clear')} aria-label={`${step} 서명 해제`} title="서명 해제" className="absolute right-0.5 top-0.5 flex size-5 items-center justify-center rounded-full bg-background/90 text-muted-foreground shadow-sm ring-1 ring-border hover:text-destructive print:hidden">
                          <X className="size-3" />
                        </button>
                      ) : null}
                    </div>
                  ) : editable ? (
                    <button type="button" onClick={() => void sign(step, 'sign')} className="flex h-14 w-full flex-col items-center justify-center gap-1 rounded-md border border-dashed text-muted-foreground transition-colors hover:border-emerald-400 hover:bg-emerald-50/60 hover:text-emerald-700 print:hidden dark:hover:bg-emerald-400/10 dark:hover:text-emerald-300">
                      <PenLine className="size-4" />
                      <span>서명</span>
                    </button>
                  ) : <div className="h-14" />}
                  <p className="mt-0.5 h-4 truncate text-[11px] text-muted-foreground">{signed?.name ?? ''}</p>
                </div>
              </div>
            )
          })}
        </div>
      </div>

      {editable ? (
        <div className="rounded-xl border p-4 print:hidden">
          <div className="flex flex-wrap items-center gap-3">
            <h3 className="mr-auto flex items-center gap-1.5 text-sm font-bold"><Plus className="size-4 text-violet-600" /> 측정 등록</h3>
            <label className="flex items-center gap-2 text-sm font-medium">측정일 <Input type="date" value={date} onChange={(event) => setDate(event.target.value)} className="h-9 w-40" /></label>
          </div>
          {current.specimens.length === 0 ? (
            <p className="mt-3 text-sm text-muted-foreground">{floor}층 설정에서 교정시편을 먼저 등록해 주세요.</p>
          ) : (
            <div className="mt-3 flex flex-col gap-2">
              {current.specimens.map((item) => {
                const key = specimenLabel(item)
                const values = readings[key] ?? blankReadings()
                const range = limits(item.value, current.tolerancePct)
                const complete = values.every((value) => value.trim() !== '' && Number.isFinite(Number(value)))
                const result = complete ? evaluate({ standard: item.value, tolerancePct: current.tolerancePct, readings: values.map(Number) }) : null
                return (
                  <div key={key} className="flex flex-wrap items-center gap-2 rounded-xl bg-muted/40 px-3 py-2">
                    <div className="w-36">
                      <p className="font-bold">{key} ㎛</p>
                      <p className="text-xs text-muted-foreground tabular-nums">{fmt(range.min)} ~ {fmt(range.max)}</p>
                    </div>
                    {values.map((value, index) => {
                      const number = Number(value)
                      const out = value.trim() !== '' && Number.isFinite(number) && (number < range.min || number > range.max)
                      return <Input key={index} inputMode="decimal" autoComplete="off" placeholder={`#${index + 1}`} value={value} onChange={(event) => setReading(key, index, event.target.value)} className={cn('h-9 w-20 text-right tabular-nums', out && 'border-red-400 text-red-600')} />
                    })}
                    <span className="w-24 text-sm tabular-nums text-muted-foreground">{result ? `평균 ${fmt(result.avg)}` : ''}</span>
                    {result ? <JudgeBadge judge={result.judge} /> : null}
                  </div>
                )
              })}
              <div className="flex flex-wrap items-center gap-2">
                <Input value={note} onChange={(event) => setNote(event.target.value)} placeholder="비고 (선택)" autoComplete="off" className="h-9 min-w-0 flex-1" />
                <Button type="button" className={BAND_BUTTON_PRIMARY} disabled={saving} onClick={() => void save()}><Plus className="size-4" /> {saving ? '저장 중…' : '등록'}</Button>
              </div>
            </div>
          )}
        </div>
      ) : null}

      <div className="overflow-x-auto rounded-xl border print:overflow-visible print:rounded-none print:border-black">
        <table className="w-full min-w-[900px] text-center text-sm tabular-nums print:min-w-0 print:text-[10px]">
          <thead className="bg-muted/60 text-xs font-semibold text-muted-foreground">
            <tr>
              <th rowSpan={2} className="border-b px-2 py-2">일자</th>
              <th rowSpan={2} className="border-b px-2">시편사양 (㎛)</th>
              <th colSpan={2} className={cn(GROUP_LINE, 'border-b px-2 py-1')}>관리범위</th>
              <th colSpan={READING_COUNT + 3} className={cn(GROUP_LINE, 'border-b px-2 py-1')}>두께결과 (㎛)</th>
              <th rowSpan={2} className={cn(GROUP_LINE, 'border-b px-2')}>판정</th>
              <th rowSpan={2} className={cn(CELL_LINE, 'border-b px-2')}>비고</th>
              {editable ? <th rowSpan={2} className="border-b px-1 print:hidden" /> : null}
            </tr>
            <tr>
              {['Min', 'Max', ...Array.from({ length: READING_COUNT }, (_, index) => `#${index + 1}`), 'Min', 'Max', 'Avr.'].map((label, index) => <th key={index} className={cn(index === 0 || index === 2 ? GROUP_LINE : CELL_LINE, 'border-b px-2 py-1')}>{label}</th>)}
            </tr>
          </thead>
          <tbody>
            {!ready ? null : rows.length === 0 ? (
              <tr><td colSpan={editable ? 15 : 14} className="py-12 text-muted-foreground">이 달 기록이 없습니다.</td></tr>
            ) : rows.map((row, index) => {
              const result = evaluate(row)
              const firstOfDay = index === 0 || rows[index - 1].date !== row.date
              const span = firstOfDay ? rows.filter((item) => item.date === row.date).length : 0
              return (
                <tr key={row.id} className={cn(
                  'border-b border-slate-200 last:border-b-0 dark:border-white/10',
                  // 하루가 시작되는 줄은 굵은 선으로 갈라서, 날짜 묶음이 한눈에 구분되게 한다.
                  firstOfDay && index > 0 && 'border-t-2 border-t-slate-400 dark:border-t-slate-500',
                  (dayIndex.get(row.date) ?? 0) % 2 === 1 && 'bg-slate-100/70 dark:bg-white/[0.04]',
                  result.judge === 'FAIL' && 'bg-red-50/60 dark:bg-red-500/5',
                )}>
                  {firstOfDay ? <td rowSpan={span} className="border-r border-slate-300 px-2 py-1.5 font-semibold dark:border-white/15">{row.date.slice(5).replace('-', '/')}</td> : null}
                  <td className="px-2 font-semibold">{specimenLabel(row)}</td>
                  <td className={cn(GROUP_LINE, 'px-2 text-muted-foreground')}>{fmt(result.min)}</td>
                  <td className={cn(CELL_LINE, 'px-2 text-muted-foreground')}>{fmt(result.max)}</td>
                  {row.readings.map((value, i) => <td key={i} className={cn(i === 0 ? GROUP_LINE : CELL_LINE, 'px-2', (value < result.min || value > result.max) && 'font-bold text-red-600')}>{fmt(value)}</td>)}
                  <td className={cn(CELL_LINE, 'px-2')}>{fmt(result.low)}</td>
                  <td className={cn(CELL_LINE, 'px-2')}>{fmt(result.high)}</td>
                  <td className={cn(CELL_LINE, 'px-2 font-semibold')}>{fmt(result.avg)}</td>
                  <td className={cn(GROUP_LINE, 'px-2')}><JudgeBadge judge={result.judge} /></td>
                  <td className={cn(CELL_LINE, 'max-w-40 truncate px-2 text-left text-xs text-muted-foreground')} title={row.note}>{row.note}</td>
                  {editable && firstOfDay ? (
                    <td rowSpan={span} className="border-l px-1 print:hidden">
                      <Button type="button" variant="ghost" size="icon" className="size-7 text-red-500 hover:bg-red-50 hover:text-red-600" aria-label={`${row.date.slice(5).replace('-', '/')} 기록 삭제`} title="이 날 기록 전체 삭제" onClick={() => setPendingDelete(rows.filter((item) => item.date === row.date))}><Trash2 className="size-3.5" /></Button>
                    </td>
                  ) : null}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      <p className="whitespace-pre-line text-xs text-muted-foreground">
        {`특이사항\n1. 측정주기: 1회/1일 (측정기 측면에 유효기간 명시)\n2. 측정값이 관리범위를 벗어난 경우 Calibration 후 2차 측정.\n3. 판정: #1~#${READING_COUNT} 측정값이 모두 관리범위 안이면 PASS`}
      </p>

      {mounted ? createPortal(<GaugeCheckPrintSheet setup={current} rows={rows} signs={signs} floor={floor} month={month} />, document.body) : null}

      {setupOpen ? <SetupDialog floor={floor} value={current} setup={setup} onClose={() => setSetupOpen(false)} onSaved={(next) => { setSetup(next); setSetupOpen(false) }} /> : null}

      <AlertDialog open={pendingDelete != null} onOpenChange={(next) => { if (!next) setPendingDelete(null) }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>기록을 삭제할까요?</AlertDialogTitle>
            <AlertDialogDescription>{pendingDelete ? `${pendingDelete[0].date} 측정 기록 ${pendingDelete.length}줄(${pendingDelete.map(specimenLabel).join(', ')})을 모두 삭제합니다. 되돌릴 수 없습니다.` : null}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>취소</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={() => pendingDelete && void removeDay(pendingDelete)}>삭제</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

/** 층별 설정: 계측기(대장에서 고름) · 머리칸 정보 · 관리범위 · 교정시편 · 결재자 */
function SetupDialog({ floor, value, setup, onClose, onSaved }: {
  floor: CheckFloor
  value: FloorSetup
  setup: CheckSetup
  onClose: () => void
  onSaved: (next: CheckSetup) => void
}) {
  const [draft, setDraft] = useState<FloorSetup>(value)
  const [specimens, setSpecimens] = useState(() => value.specimens.map((item) => ({ element: item.element, value: String(item.value) })))
  const [gauges, setGauges] = useState<Gauge[]>([])
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    fetch('/api/gauges', { cache: 'no-store' })
      .then((response) => response.json())
      .then((body) => setGauges((Array.isArray(body.data) ? body.data as Gauge[] : []).filter((item) => item.name.includes('도금두께') && item.status !== '폐기')))
      .catch(() => undefined)
  }, [])

  function pickGauge(no: string) {
    const gauge = gauges.find((item) => item.no === no)
    setDraft({ ...draft, gaugeNo: no, ...(gauge ? { gaugeName: gauge.name } : {}) })
  }

  async function save() {
    setSaving(true)
    try {
      const next = { ...setup, [floor]: { ...draft, specimens: specimens.map((item) => ({ element: item.element.trim(), value: Number(item.value) })) } }
      const response = await fetch('/api/gauges/internal-checks/setup', { method: 'PUT', headers: JSON_HEADERS, body: JSON.stringify(next) })
      if (!response.ok) throw new Error(await readError(response, '설정을 저장하지 못했습니다.'))
      const { data } = await response.json() as { data: CheckSetup }
      onSaved(normalizeSetup(data))
      toast.success(`${floor}층 설정을 저장했습니다.`)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '설정을 저장하지 못했습니다.')
    } finally {
      setSaving(false)
    }
  }

  const text = (label: string, key: 'gaugeName' | 'place' | 'maker' | 'owner') => (
    <label className="flex flex-col gap-1 text-sm font-medium">
      {label}
      <Input value={draft[key]} autoComplete="off" onChange={(event) => setDraft({ ...draft, [key]: event.target.value })} className="h-9" />
    </label>
  )

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose() }}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader><DialogTitle>{floor}층 사내 검교정 설정</DialogTitle></DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="flex flex-col gap-1 text-sm font-medium">
            계측기 (대장에서 고르기)
            <FilterSelect
              compact
              search
              label="계측기"
              className="h-9 w-full rounded-md"
              value={draft.gaugeNo}
              options={['', ...gauges.map((item) => item.no)]}
              format={(no) => {
                const item = gauges.find((gauge) => gauge.no === no)
                return item ? `${item.no} · ${item.spec.split('\n')[0]}` : '선택 안 함'
              }}
              onChange={pickGauge}
            />
          </label>
          {text('계측기명', 'gaugeName')}
          {text('사용장소', 'place')}
          {text('제작회사', 'maker')}
          {text('검교정 담당자', 'owner')}
          <label className="flex flex-col gap-1 text-sm font-medium">
            관리범위 (± %)
            <Input type="number" min="0" step="0.1" value={draft.tolerancePct} onChange={(event) => setDraft({ ...draft, tolerancePct: Number(event.target.value) })} className="h-9" />
          </label>
        </div>
        <div className="mt-2">
          <p className="text-sm font-medium">교정시편</p>
          <div className="mt-1 flex flex-col gap-1.5">
            {specimens.map((item, index) => (
              <div key={index} className="flex items-center gap-2">
                <Input value={item.element} placeholder="원소 (예: Ni)" autoComplete="off" onChange={(event) => setSpecimens(specimens.map((row, i) => (i === index ? { ...row, element: event.target.value } : row)))} className="h-9 w-32" />
                <Input value={item.value} placeholder="기준 두께 ㎛" inputMode="decimal" autoComplete="off" onChange={(event) => setSpecimens(specimens.map((row, i) => (i === index ? { ...row, value: event.target.value } : row)))} className="h-9 w-36" />
                <Button type="button" variant="ghost" size="icon" className="size-8 text-red-500" aria-label="시편 삭제" onClick={() => setSpecimens(specimens.filter((_, i) => i !== index))}><Trash2 className="size-4" /></Button>
              </div>
            ))}
            <Button type="button" variant="outline" size="sm" className="w-fit" disabled={specimens.length >= 6} onClick={() => setSpecimens([...specimens, { element: '', value: '' }])}><Plus className="size-3.5" /> 시편 추가</Button>
          </div>
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>취소</Button>
          <Button type="button" variant="outline" onClick={() => { const base = emptyFloorSetup(floor); setDraft(base); setSpecimens(base.specimens.map((item) => ({ element: item.element, value: String(item.value) }))) }}>기본값</Button>
          <Button type="button" disabled={saving} onClick={() => void save()}>{saving ? '저장 중…' : '저장'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
