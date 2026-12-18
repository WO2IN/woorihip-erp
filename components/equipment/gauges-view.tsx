'use client'

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  AlertTriangle, CalendarClock, CalendarRange, Check, ChevronLeft, ChevronRight, CircleDashed, FileText, Gauge as GaugeIcon,
  List, Microscope, Paperclip, Pencil, Plus, RotateCcw, Search, Trash2, type LucideIcon,
} from 'lucide-react'
import { toast } from 'sonner'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { useAuth } from '@/components/auth/auth-context'
import { GaugeInternalCheckPanel } from '@/components/equipment/gauge-internal-check-panel'
import { LedgerPager } from '@/components/quality/ledger-pager'
import { BAND_BUTTON_PRIMARY, PAGE_SHELL, PageHeader } from '@/components/shared/page-header'
import { JSON_HEADERS } from '@/lib/auth-client'
import { localIsoDate } from '@/lib/date-nav'
import {
  CALIBRATION_RESULTS, CALIBRATION_TYPES, DUE_SOON_DAYS, GAUGE_STATUSES, daysUntilDue, dueState, emptyGaugeInput,
  lastCalibration, nextDueDate, planFulfilled, plannedMonths, type Calibration, type CalibrationResult, type CalibrationType,
  type DueState, type Gauge, type GaugeInput,
} from '@/lib/gauges'
import { cn } from '@/lib/utils'
import { MonthPicker } from '@/components/shared/year-month-picker'

type SummaryKey = 'all' | 'overdue' | 'soon' | 'none'
type Tab = '관리대장' | '연간 계획표' | '사내 검교정'

const SUMMARY: { key: SummaryKey; label: string; hint: string; icon: LucideIcon; iconTone: string; valueTone: string }[] = [
  { key: 'all', label: '등록 계측기', hint: '대장에 등록된 전체 계측기', icon: GaugeIcon, iconTone: 'bg-violet-50 text-violet-600 dark:bg-violet-500/10 dark:text-violet-300', valueTone: 'text-slate-950 dark:text-white' },
  { key: 'overdue', label: '교정 기한 초과', hint: '사용 중인데 예정일이 지남', icon: AlertTriangle, iconTone: 'bg-red-50 text-red-600 dark:bg-red-500/10 dark:text-red-400', valueTone: 'text-red-600 dark:text-red-400' },
  { key: 'soon', label: '교정 임박', hint: `${DUE_SOON_DAYS}일 안에 교정 예정`, icon: CalendarClock, iconTone: 'bg-amber-50 text-amber-600 dark:bg-amber-500/10 dark:text-amber-400', valueTone: 'text-amber-600 dark:text-amber-400' },
  { key: 'none', label: '교정 이력 없음', hint: '사용 중인데 교정 기록이 없음', icon: CircleDashed, iconTone: 'bg-slate-100 text-slate-500 dark:bg-white/10 dark:text-slate-300', valueTone: 'text-slate-700 dark:text-slate-200' },
]

const STATUS_DOT: Record<Gauge['status'], string> = {
  사용: 'bg-emerald-500',
  보류: 'bg-amber-500',
  폐기: 'bg-slate-300 dark:bg-slate-600',
}

const RESULT_TONE: Record<CalibrationResult, string> = {
  합격: 'bg-emerald-50 text-emerald-700 ring-emerald-600/15 dark:bg-emerald-500/10 dark:text-emerald-300',
  불합격: 'bg-red-50 text-red-700 ring-red-600/15 dark:bg-red-500/10 dark:text-red-300',
}

const DUE_ACCENT: Record<DueState, string> = {
  overdue: 'bg-red-500',
  soon: 'bg-amber-400',
  ok: 'bg-transparent',
  none: 'bg-transparent',
  inactive: 'bg-transparent',
}

const FLOORS = ['', '1', '2', '3'] as const
const TABS = ['관리대장', '연간 계획표', '사내 검교정'] as const
const TAB_ICON: Record<Tab, LucideIcon> = { 관리대장: List, '연간 계획표': CalendarRange, '사내 검교정': Microscope }
const MONTHS = Array.from({ length: 12 }, (_, index) => index + 1)
const PAGE_SIZE = 10
const fieldClass = 'h-9 rounded-lg bg-white text-sm dark:bg-background'
const TH = 'px-4 py-3 text-left text-[12px] font-semibold whitespace-nowrap text-muted-foreground'

function emptyCalibration() {
  return { date: localIsoDate(), agency: '', result: '합격' as CalibrationResult, certNo: '', note: '' }
}

async function readError(response: Response, fallback: string) {
  const result = await response.json().catch(() => ({}))
  return typeof result.error === 'string' ? result.error : fallback
}

export function GaugesView() {
  const { user } = useAuth()
  const editable = user != null && user.role !== 'viewer'
  const today = localIsoDate()
  const [rows, setRows] = useState<Gauge[]>([])
  const [ready, setReady] = useState(false)
  const [summary, setSummary] = useState<SummaryKey>('all')
  const [floor, setFloor] = useState('')
  const [status, setStatus] = useState<Gauge['status'] | '전체'>('전체')
  const [query, setQuery] = useState('')
  const [formOpen, setFormOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [form, setForm] = useState<GaugeInput>(emptyGaugeInput)
  const [saving, setSaving] = useState(false)
  const [pendingDelete, setPendingDelete] = useState<Gauge | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [tab, setTab] = useState<Tab>('관리대장')
  const [year, setYear] = useState(() => Number(today.slice(0, 4)))
  const [page, setPage] = useState(0)

  useEffect(() => {
    let stop = false
    fetch('/api/gauges', { cache: 'no-store' })
      .then((response) => response.json())
      .then((result) => {
        if (!stop) setRows(Array.isArray(result.data) ? result.data : [])
      })
      .catch(() => {
        if (!stop) toast.error('계측기 대장을 불러오지 못했습니다.')
      })
      .finally(() => {
        if (!stop) setReady(true)
      })
    return () => { stop = true }
  }, [])

  const states = useMemo(() => new Map(rows.map((row) => [row.id, dueState(row, today)])), [rows, today])

  const scoped = useMemo(() => {
    const keyword = query.trim().toLowerCase()
    return rows.filter((row) => {
      if (floor && row.floor !== floor) return false
      if (status !== '전체' && row.status !== status) return false
      if (!keyword) return true
      return [row.no, row.name, row.spec, row.serial, row.location, row.owner].some((value) => value.toLowerCase().includes(keyword))
    })
  }, [rows, floor, status, query])

  const counts: Record<SummaryKey, number> = {
    all: scoped.length,
    overdue: scoped.filter((row) => states.get(row.id) === 'overdue').length,
    soon: scoped.filter((row) => states.get(row.id) === 'soon').length,
    none: scoped.filter((row) => states.get(row.id) === 'none').length,
  }
  const visible = summary === 'all' ? scoped : scoped.filter((row) => states.get(row.id) === summary)
  const pageCount = Math.max(1, Math.ceil(visible.length / PAGE_SIZE))
  const currentPage = Math.min(page, pageCount - 1)
  const pageStart = currentPage * PAGE_SIZE
  const pageRows = visible.slice(pageStart, pageStart + PAGE_SIZE)
  const selected = rows.find((row) => row.id === selectedId) ?? null

  useEffect(() => {
    setPage(0)
  }, [summary, floor, status, query, tab])
  const filtered = summary !== 'all' || floor !== '' || status !== '전체' || query !== ''

  function replaceRow(next: Gauge) {
    setRows((current) => current.map((row) => (row.id === next.id ? next : row)))
  }

  function resetFilters() {
    setSummary('all')
    setFloor('')
    setStatus('전체')
    setQuery('')
  }

  function openRegister() {
    setEditingId(null)
    setForm(emptyGaugeInput())
    setFormOpen(true)
  }

  function openEdit(row: Gauge) {
    const { id: _id, calibrations: _calibrations, createdAt: _createdAt, updatedAt: _updatedAt, ...input } = row
    setEditingId(row.id)
    setForm(input)
    setFormOpen(true)
  }

  async function save() {
    setSaving(true)
    try {
      const response = await fetch(editingId ? `/api/gauges/${editingId}` : '/api/gauges', {
        method: editingId ? 'PUT' : 'POST',
        headers: JSON_HEADERS,
        body: JSON.stringify(form),
      })
      if (!response.ok) throw new Error(await readError(response, '저장하지 못했습니다.'))
      const { data } = await response.json() as { data: Gauge }
      if (editingId) replaceRow(data)
      else setRows((current) => [...current, data].sort((a, b) => a.no.localeCompare(b.no, 'ko', { numeric: true })))
      toast.success(editingId ? '계측기 정보를 수정했습니다.' : '계측기를 등록했습니다.')
      setFormOpen(false)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '저장하지 못했습니다.')
    } finally {
      setSaving(false)
    }
  }

  async function remove(row: Gauge) {
    const response = await fetch(`/api/gauges/${row.id}`, { method: 'DELETE' })
    if (!response.ok) {
      toast.error(await readError(response, '삭제하지 못했습니다.'))
      return
    }
    setRows((current) => current.filter((item) => item.id !== row.id))
    if (selectedId === row.id) setSelectedId(null)
    setPendingDelete(null)
    toast.success('계측기를 삭제했습니다.')
  }

  return (
    <main className={PAGE_SHELL}>
      <PageHeader
        tone="violet"
        icon={GaugeIcon}
        eyebrow="설비관리 / 계측기 이력관리"
        title="계측기 이력관리"
        actions={editable ? (
          <Button type="button" className={cn('h-9', BAND_BUTTON_PRIMARY)} onClick={openRegister}>
            <Plus className="size-4" /> 계측기 등록
          </Button>
        ) : null}
      />

      {tab !== '사내 검교정' ? (
      <>
      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {SUMMARY.map((item) => {
          const active = summary === item.key
          const Icon = item.icon
          return (
            <button
              key={item.key}
              type="button"
              aria-pressed={active}
              onClick={() => setSummary(active ? 'all' : item.key)}
              className={cn(
                'flex min-w-0 items-center gap-3.5 rounded-2xl border bg-card px-4 py-3.5 text-left shadow-sm transition',
                active ? 'border-slate-800 ring-1 ring-slate-800 dark:border-slate-200 dark:ring-slate-200' : 'hover:-translate-y-px hover:shadow-md',
              )}
            >
              <span className={cn('flex size-11 shrink-0 items-center justify-center rounded-full', item.iconTone)}>
                <Icon className="size-5" />
              </span>
              <span className="min-w-0">
                <span className="block truncate text-[12px] font-medium text-muted-foreground">{item.label}</span>
                <span className={cn('block text-2xl leading-tight font-black tabular-nums', item.valueTone)}>
                  {ready ? counts[item.key] : '–'}
                  <span className="ml-1 text-sm font-bold text-slate-400">대</span>
                </span>
                <span className="block truncate text-[11px] text-slate-400">{item.hint}</span>
              </span>
            </button>
          )
        })}
      </section>

      <section className="rounded-2xl border bg-card shadow-sm">
        <div className="flex flex-wrap items-center gap-3 px-4 py-3">
          <Segmented value={floor} options={FLOORS} label={(value) => (value ? `${value}층` : '전체 층')} onChange={setFloor} />
          <Segmented value={status} options={['전체', ...GAUGE_STATUSES] as const} label={(value) => (value === '전체' ? '전체 상태' : value)} onChange={setStatus} />
          <div className="relative min-w-60 flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="관리번호 · 계측기명 · 규격 · 제조번호 · 위치 · 관리자" className={cn(fieldClass, 'pl-9')} />
          </div>
          {filtered ? (
            <Button type="button" variant="ghost" className="h-9 text-muted-foreground" onClick={resetFilters}>
              <RotateCcw className="size-4" /> 초기화
            </Button>
          ) : null}
        </div>
      </section>
      </>
      ) : null}

      <section className="overflow-hidden rounded-2xl border bg-card shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3">
          <div className="flex items-center gap-3">
            <Segmented
              value={tab}
              options={TABS}
              label={(value) => {
                const Icon = TAB_ICON[value]
                return <><Icon className="size-4" />{value}</>
              }}
              onChange={setTab}
            />
            {tab !== '사내 검교정' ? (
              <span className="text-sm text-muted-foreground">
                <b className="font-bold text-foreground tabular-nums">{visible.length}</b>대
              </span>
            ) : null}
          </div>
          {tab === '사내 검교정' ? (
            <p className="text-xs text-muted-foreground">층마다 도금두께측정기를 매일 교정시편으로 5번 재서 기록합니다 · 기준값 ±범위 안이면 PASS</p>
          ) : tab === '연간 계획표' ? (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <PlanLegend />
              <div className="flex items-center rounded-xl bg-slate-100 p-1 dark:bg-white/5">
                <Button type="button" variant="ghost" size="icon" className="size-7 rounded-lg" aria-label="이전 연도" onClick={() => setYear(year - 1)}>
                  <ChevronLeft className="size-4" />
                </Button>
                <span className="w-16 text-center text-sm font-bold tabular-nums">{year}년</span>
                <Button type="button" variant="ghost" size="icon" className="size-7 rounded-lg" aria-label="다음 연도" onClick={() => setYear(year + 1)}>
                  <ChevronRight className="size-4" />
                </Button>
              </div>
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">행을 누르면 교정 이력을 보고 기록을 남길 수 있습니다 · 다음 교정 = 최근 교정일 + 주기</p>
          )}
        </div>

        {tab === '사내 검교정' ? (
          <GaugeInternalCheckPanel editable={editable} />
        ) : !ready ? (
          <p className="py-20 text-center text-sm text-muted-foreground">불러오는 중…</p>
        ) : visible.length === 0 ? (
          <div className="m-4 flex flex-col items-center rounded-2xl border border-dashed border-slate-300 bg-slate-50/50 px-6 py-14 text-center dark:border-white/10 dark:bg-white/[0.02]">
            <span className="flex size-14 items-center justify-center rounded-full bg-violet-50 text-violet-600 dark:bg-violet-500/10 dark:text-violet-300">
              <GaugeIcon className="size-6" />
            </span>
            <p className="mt-3 text-base font-semibold text-foreground">{rows.length === 0 ? '등록된 계측기가 없습니다' : '조건에 맞는 계측기가 없습니다'}</p>
            <p className="mt-1 text-sm text-muted-foreground">
              {rows.length === 0 ? '계측기를 등록하고 교정 주기와 계획월을 정하면 연간 계획표가 만들어집니다.' : '필터나 검색어를 바꿔 보세요.'}
            </p>
            {rows.length === 0 && editable ? (
              <Button type="button" className={cn('mt-4', BAND_BUTTON_PRIMARY)} onClick={openRegister}>
                <Plus className="size-4" /> 첫 계측기 등록
              </Button>
            ) : rows.length > 0 ? (
              <Button type="button" variant="outline" className="mt-4" onClick={resetFilters}>
                <RotateCcw className="size-4" /> 필터 초기화
              </Button>
            ) : null}
          </div>
        ) : tab === '연간 계획표' ? (
          <PlanTable rows={visible} start={pageStart} year={year} today={today} onSelect={setSelectedId} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1080px] border-collapse text-sm">
              <thead>
                <tr className="border-b bg-muted/40">
                  {['관리번호', '계측기', '제조번호', '위치 · 관리자', '교정 주기', '최근 교정', '다음 교정 예정', '상태'].map((head) => (
                    <th key={head} className={TH}>{head}</th>
                  ))}
                  {editable ? <th className={cn(TH, 'w-20')}><span className="sr-only">관리</span></th> : null}
                </tr>
              </thead>
              <tbody className="divide-y">
                {pageRows.map((row) => {
                  const last = lastCalibration(row)
                  const state = states.get(row.id) ?? 'none'
                  return (
                    <tr key={row.id} className={cn('group cursor-pointer transition-colors hover:bg-slate-50/80 dark:hover:bg-white/[0.03]', row.status === '폐기' && 'opacity-60')} onClick={() => setSelectedId(row.id)}>
                      <td className="relative px-4 py-3 whitespace-nowrap">
                        <span className={cn('absolute inset-y-2 left-0 w-[3px] rounded-r-full', DUE_ACCENT[state])} />
                        <NoChip no={row.no} />
                      </td>
                      <td className="px-4 py-3">
                        <span className="block font-semibold text-foreground">{row.name}</span>
                        {row.spec ? <span className="mt-0.5 block text-xs whitespace-pre-line text-muted-foreground">{row.spec}</span> : null}
                      </td>
                      <td className="px-4 py-3 text-[13px] whitespace-pre-line text-slate-600 tabular-nums dark:text-slate-300">{row.serial || <Dash />}</td>
                      <td className="px-4 py-3 text-[13px] whitespace-nowrap text-slate-600 dark:text-slate-300">
                        {[row.floor && `${row.floor}층`, row.location].filter(Boolean).join(' · ') || <Dash />}
                        {row.owner ? <span className="block text-xs text-muted-foreground">{row.owner}</span> : null}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className="block font-medium tabular-nums">{row.cycleMonths}개월</span>
                        <TypeBadge type={row.calibrationType} className="mt-1" />
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap tabular-nums">
                        {last ? (
                          <>
                            <span className="block text-[13px]">{last.date}</span>
                            <ResultBadge result={last.result} className="mt-1" />
                          </>
                        ) : <Dash />}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap tabular-nums">
                        {nextDueDate(row) ? <span className="block text-[13px] font-medium">{nextDueDate(row)}</span> : null}
                        <DueBadge state={state} days={daysUntilDue(row, today)} className={nextDueDate(row) ? 'mt-1' : undefined} />
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-slate-700 dark:text-slate-200">
                          <span className={cn('size-2 rounded-full', STATUS_DOT[row.status])} />
                          {row.status}
                        </span>
                      </td>
                      {editable ? (
                        <td className="px-2 py-2 whitespace-nowrap" onClick={(event) => event.stopPropagation()}>
                          <div className="flex items-center justify-end">
                            <Button type="button" variant="ghost" size="icon" className="size-8 text-slate-800 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-white/10" title="수정" aria-label="수정" onClick={() => openEdit(row)}>
                              <Pencil className="size-4" />
                            </Button>
                            <Button type="button" variant="ghost" size="icon" className="size-8 text-red-500 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-500/10" title="삭제" aria-label="삭제" onClick={() => setPendingDelete(row)}>
                              <Trash2 className="size-4" />
                            </Button>
                          </div>
                        </td>
                      ) : null}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
        {tab !== '사내 검교정' && ready && visible.length > 0 ? (
          <LedgerPager page={currentPage} pageCount={pageCount} total={visible.length} pageSize={PAGE_SIZE} onPage={setPage} />
        ) : null}
      </section>

      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{editingId ? '계측기 수정' : '계측기 등록'}</DialogTitle>
          </DialogHeader>
          <div className="flex flex-col gap-5">
            <FormGroup title="기본 정보">
              <TextField label="관리번호" required value={form.no} onChange={(no) => setForm({ ...form, no })} placeholder="예: WR-QM-01" />
              <TextField label="계측기명" required value={form.name} onChange={(name) => setForm({ ...form, name })} placeholder="예: 전자저울" />
              <TextField className="sm:col-span-2" label="형식 및 규격" value={form.spec} onChange={(spec) => setForm({ ...form, spec })} placeholder="예: 디지털 / 0~25mm 0.001mm" />
              <TextField label="제조번호" value={form.serial} onChange={(serial) => setForm({ ...form, serial })} />
              <TextField label="관리자" value={form.owner} onChange={(owner) => setForm({ ...form, owner })} />
              <Field label="층" group>
                <Segmented value={form.floor} options={FLOORS} label={(value) => (value ? `${value}층` : '없음')} onChange={(value) => setForm({ ...form, floor: value })} />
              </Field>
              <TextField label="설치·보관 위치" value={form.location} onChange={(location) => setForm({ ...form, location })} />
            </FormGroup>
            <FormGroup title="교정 계획">
              <Field label="교정 구분" group>
                <Segmented value={form.calibrationType} options={CALIBRATION_TYPES} label={(value) => <><TypeMark type={value} />{value}</>} onChange={(value) => setForm({ ...form, calibrationType: value })} />
              </Field>
              <Field label="상태" group>
                <Segmented value={form.status} options={GAUGE_STATUSES} onChange={(value) => setForm({ ...form, status: value })} />
              </Field>
              <Field label="교정 주기 (개월)">
                <Input type="number" min={1} max={120} value={form.cycleMonths || ''} onChange={(event) => setForm({ ...form, cycleMonths: Number(event.target.value) })} className={fieldClass} />
              </Field>
              <Field label="교정 계획월" hint="이 달부터 교정 주기마다 연간 계획표에 표시">
                <MonthPicker
                  fill
                  year={/^\d{4}-\d{2}$/.test(form.planStart) ? Number(form.planStart.slice(0, 4)) : null}
                  month={/^\d{4}-\d{2}$/.test(form.planStart) ? Number(form.planStart.slice(5)) : null}
                  onChange={(year, month) => setForm({ ...form, planStart: `${year}-${String(month).padStart(2, '0')}` })}
                />
              </Field>
              <TextField className="sm:col-span-2" label="비고" value={form.note} onChange={(note) => setForm({ ...form, note })} />
            </FormGroup>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setFormOpen(false)}>취소</Button>
            <Button type="button" className={BAND_BUTTON_PRIMARY} disabled={saving} onClick={save}>{editingId ? '저장' : '등록'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={pendingDelete != null} onOpenChange={(next) => { if (!next) setPendingDelete(null) }}>
        <AlertDialogContent className="sm:max-w-xl">
          <AlertDialogHeader className="w-full place-items-stretch text-left">
            <AlertDialogTitle className="text-left">계측기를 삭제할까요?</AlertDialogTitle>
            {pendingDelete ? (
              <dl className="grid grid-cols-[4.25rem_minmax(0,1fr)] gap-x-3 gap-y-1.5 text-sm">
                <dt className="text-muted-foreground">관리번호</dt>
                <dd className="min-w-0">{pendingDelete.no}</dd>
                <dt className="text-muted-foreground">계측기명</dt>
                <dd className="min-w-0 truncate">{pendingDelete.name}</dd>
                <dt className="text-muted-foreground">교정 이력</dt>
                <dd className="min-w-0">{pendingDelete.calibrations.length}건</dd>
              </dl>
            ) : null}
            <AlertDialogDescription className="text-left text-pretty">
              교정 이력과 첨부한 성적서도 함께 삭제되며 되돌릴 수 없습니다. 더 쓰지 않는 계측기는 상태를 &lsquo;폐기&rsquo;로 바꾸면 이력이 남습니다.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>취소</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={() => pendingDelete && remove(pendingDelete)}>삭제</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Sheet open={selected != null} onOpenChange={(next) => { if (!next) setSelectedId(null) }}>
        <SheetContent side="right" className="w-full gap-0 overflow-y-auto p-0 sm:max-w-[560px]">
          {selected ? (
            <HistoryPanel key={selected.id} gauge={selected} today={today} editable={editable} onChange={replaceRow} />
          ) : null}
        </SheetContent>
      </Sheet>
    </main>
  )
}

function HistoryPanel({ gauge, today, editable, onChange }: {
  gauge: Gauge
  today: string
  editable: boolean
  onChange: (next: Gauge) => void
}) {
  const [draft, setDraft] = useState(() => ({ ...emptyCalibration(), agency: lastCalibration(gauge)?.agency ?? '' }))
  const [file, setFile] = useState<File | null>(null)
  const [saving, setSaving] = useState(false)
  const [pendingDelete, setPendingDelete] = useState<Calibration | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const history = [...gauge.calibrations].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))
  const state = dueState(gauge, today)
  const due = nextDueDate(gauge)

  async function addCalibration() {
    setSaving(true)
    try {
      const body = new FormData()
      for (const [key, value] of Object.entries(draft)) body.set(key, value)
      if (file) body.set('file', file)
      const response = await fetch(`/api/gauges/${gauge.id}/calibrations`, { method: 'POST', body })
      if (!response.ok) throw new Error(await readError(response, '교정 이력을 저장하지 못했습니다.'))
      const { data } = await response.json() as { data: Gauge }
      onChange(data)
      setDraft({ ...emptyCalibration(), agency: draft.agency })
      setFile(null)
      if (fileInput.current) fileInput.current.value = ''
      toast.success('교정 이력을 등록했습니다.')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '교정 이력을 저장하지 못했습니다.')
    } finally {
      setSaving(false)
    }
  }

  async function removeCalibration(item: Calibration) {
    const response = await fetch(`/api/gauges/${gauge.id}/calibrations/${item.id}`, { method: 'DELETE' })
    if (!response.ok) {
      toast.error(await readError(response, '삭제하지 못했습니다.'))
      return
    }
    const { data } = await response.json() as { data: Gauge }
    onChange(data)
    setPendingDelete(null)
    toast.success('교정 이력을 삭제했습니다.')
  }

  return (
    <>
      <SheetHeader className="gap-0 border-b bg-gradient-to-b from-violet-50/70 to-transparent px-5 pt-5 pb-4 dark:from-violet-500/[0.06]">
        <div className="flex items-center gap-2">
          <NoChip no={gauge.no} />
          <TypeBadge type={gauge.calibrationType} />
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300">
            <span className={cn('size-2 rounded-full', STATUS_DOT[gauge.status])} />
            {gauge.status}
          </span>
        </div>
        <SheetTitle className="mt-2 text-xl font-extrabold tracking-tight">{gauge.name}</SheetTitle>
        {gauge.spec ? <p className="mt-0.5 text-sm whitespace-pre-line text-muted-foreground">{gauge.spec}</p> : null}

        <div className="mt-4 grid grid-cols-3 divide-x overflow-hidden rounded-xl border bg-card">
          <Stat label="다음 교정">
            <span className="block text-[15px] font-bold tabular-nums">{due || '—'}</span>
            <DueBadge state={state} days={daysUntilDue(gauge, today)} className="mt-1" />
          </Stat>
          <Stat label="교정 주기">
            <span className="block text-[15px] font-bold tabular-nums">{gauge.cycleMonths}개월</span>
            <span className="mt-1 block text-xs text-muted-foreground">{gauge.planStart ? `계획월 ${gauge.planStart}` : '계획월 없음'}</span>
          </Stat>
          <Stat label="제조번호">
            <span className="block text-[13px] font-semibold break-all whitespace-pre-line tabular-nums">{gauge.serial || '—'}</span>
          </Stat>
        </div>
        {[gauge.floor && `${gauge.floor}층`, gauge.location, gauge.owner && `관리자 ${gauge.owner}`].some(Boolean) || gauge.note ? (
          <p className="mt-3 text-xs whitespace-pre-wrap text-muted-foreground">
            {[[gauge.floor && `${gauge.floor}층`, gauge.location].filter(Boolean).join(' '), gauge.owner && `관리자 ${gauge.owner}`, gauge.note].filter(Boolean).join(' · ')}
          </p>
        ) : null}
      </SheetHeader>

      {editable ? (
        <section className="border-b px-5 py-4">
          <div className="rounded-xl border bg-muted/30 p-4">
            <h3 className="flex items-center gap-1.5 text-sm font-bold text-foreground">
              <Plus className="size-4 text-violet-600 dark:text-violet-300" /> 교정 결과 등록
            </h3>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <Field label="교정일">
                <Input type="date" value={draft.date} onChange={(event) => setDraft({ ...draft, date: event.target.value })} className={fieldClass} />
              </Field>
              <Field label="판정" group>
                <Segmented value={draft.result} options={CALIBRATION_RESULTS} onChange={(result) => setDraft({ ...draft, result })} />
              </Field>
              <TextField label="교정 기관" value={draft.agency} onChange={(agency) => setDraft({ ...draft, agency })} placeholder={gauge.calibrationType === '비교정' ? '예: 자체 점검' : '예: KTL'} />
              <TextField label="성적서 번호" value={draft.certNo} onChange={(certNo) => setDraft({ ...draft, certNo })} />
              <TextField className="sm:col-span-2" label="비고" value={draft.note} onChange={(note) => setDraft({ ...draft, note })} />
              <Field label="교정 성적서 (선택)" className="sm:col-span-2">
                <input
                  ref={fileInput}
                  type="file"
                  onChange={(event) => setFile(event.target.files?.[0] ?? null)}
                  className="text-sm text-muted-foreground file:mr-3 file:rounded-lg file:border file:border-border file:bg-card file:px-3 file:py-1.5 file:text-sm file:font-semibold file:text-foreground hover:file:bg-muted"
                />
              </Field>
            </div>
            <div className="mt-4 flex justify-end">
              <Button type="button" className={BAND_BUTTON_PRIMARY} disabled={saving} onClick={addCalibration}>
                <Plus className="size-4" /> 교정 이력 추가
              </Button>
            </div>
          </div>
        </section>
      ) : null}

      <section className="px-5 py-4">
        <h3 className="text-sm font-bold text-foreground">
          교정 이력 <span className="ml-1 font-semibold text-muted-foreground tabular-nums">{history.length}건</span>
        </h3>
        {history.length === 0 ? (
          <div className="mt-3 flex flex-col items-center rounded-xl border border-dashed px-4 py-10 text-center">
            <CircleDashed className="size-6 text-slate-300 dark:text-slate-600" />
            <p className="mt-2 text-sm text-muted-foreground">아직 교정 이력이 없습니다.</p>
          </div>
        ) : (
          <ol className="relative mt-4 ml-1.5 flex flex-col gap-3 border-l-2 border-slate-100 pl-5 dark:border-white/10">
            {history.map((item) => (
              <li key={item.id} className="relative">
                <span className={cn('absolute top-4 -left-[27px] size-3 rounded-full ring-4 ring-background', item.result === '합격' ? 'bg-emerald-500' : 'bg-red-500')} />
                <div className="rounded-xl border bg-card px-4 py-3 shadow-xs">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-bold tabular-nums">{item.date}</span>
                      <ResultBadge result={item.result} />
                    </div>
                    {editable ? (
                      <Button type="button" variant="ghost" size="icon" className="size-7 text-red-500 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-500/10" title="삭제" aria-label="교정 이력 삭제" onClick={() => setPendingDelete(item)}>
                        <Trash2 className="size-3.5" />
                      </Button>
                    ) : null}
                  </div>
                  <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                    {[item.agency, item.certNo && `성적서 ${item.certNo}`].filter(Boolean).join(' · ') || '기관·성적서 정보 없음'}
                  </p>
                  {item.note ? <p className="mt-1 text-sm whitespace-pre-wrap text-muted-foreground">{item.note}</p> : null}
                  <div className="mt-2.5 flex items-center justify-between gap-2 border-t pt-2.5 text-xs text-muted-foreground">
                    {item.fileId ? (
                      <a href={`/api/files/${item.fileId}`} target="_blank" rel="noreferrer" className="inline-flex min-w-0 items-center gap-1.5 rounded-md bg-violet-50 px-2 py-1 font-semibold text-violet-700 hover:bg-violet-100 dark:bg-violet-500/10 dark:text-violet-300">
                        <Paperclip className="size-3.5 shrink-0" />
                        <span className="truncate">{item.fileName}</span>
                      </a>
                    ) : (
                      <span className="inline-flex items-center gap-1"><FileText className="size-3.5" /> 첨부 없음</span>
                    )}
                    <span className="shrink-0">{item.createdBy} 등록</span>
                  </div>
                </div>
              </li>
            ))}
          </ol>
        )}
      </section>

      <AlertDialog open={pendingDelete != null} onOpenChange={(next) => { if (!next) setPendingDelete(null) }}>
        <AlertDialogContent className="sm:max-w-xl">
          <AlertDialogHeader className="w-full place-items-stretch text-left">
            <AlertDialogTitle className="text-left">교정 이력을 삭제할까요?</AlertDialogTitle>
            <AlertDialogDescription className="text-left text-pretty">
              {pendingDelete ? `${pendingDelete.date} ${pendingDelete.result} 기록${pendingDelete.fileId ? '과 첨부한 성적서' : ''}를 삭제합니다. 되돌릴 수 없습니다.` : null}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>취소</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={() => pendingDelete && removeCalibration(pendingDelete)}>삭제</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}

type PlanCell = 'done' | 'late' | 'planned' | 'extra' | null

/** rows 전체로 월별 합계를 내고, 표에는 start 부터 PAGE_SIZE 행만 그린다. */
function PlanTable({ rows, start, year, today, onSelect }: { rows: Gauge[]; start: number; year: number; today: string; onSelect: (id: string) => void }) {
  const currentIndex = Number(today.slice(0, 4)) * 12 + Number(today.slice(5, 7)) - 1
  const currentMonth = Number(today.slice(0, 4)) === year ? Number(today.slice(5, 7)) : null
  const cells = rows.map((row) => {
    const planned = plannedMonths(row, year)
    return MONTHS.map((month): PlanCell => {
      const prefix = `${year}-${String(month).padStart(2, '0')}`
      if (planned.includes(month)) {
        if (planFulfilled(row, year, month)) return 'done'
        return year * 12 + month - 1 < currentIndex ? 'late' : 'planned'
      }
      return row.calibrations.some((item) => item.date.startsWith(prefix)) ? 'extra' : null
    })
  })
  const totals = MONTHS.map((_, index) => {
    const column = cells.map((row) => row[index])
    return { planned: column.filter((cell) => cell === 'done' || cell === 'late' || cell === 'planned').length, done: column.filter((cell) => cell === 'done').length }
  })

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[1180px] border-collapse text-sm">
        <thead>
          <tr className="border-b bg-muted/40">
            <th className={cn(TH, 'w-12 text-center')}>No</th>
            <th className={TH}>관리번호</th>
            <th className={TH}>설비명</th>
            <th className={TH}>형식 및 규격</th>
            <th className={TH}>제조번호</th>
            {MONTHS.map((month) => (
              <th key={month} className={cn('w-12 px-0 py-3 text-center text-[12px] font-semibold text-muted-foreground', month === currentMonth && 'bg-violet-100/70 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300')}>
                {month}월
              </th>
            ))}
            <th className={TH}>비고</th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {rows.slice(start, start + PAGE_SIZE).map((row, offset) => {
            const rowIndex = start + offset
            return (
            <tr key={row.id} className={cn('cursor-pointer transition-colors hover:bg-slate-50/80 dark:hover:bg-white/[0.03]', row.status === '폐기' && 'opacity-60')} onClick={() => onSelect(row.id)}>
              <td className="px-4 py-2.5 text-center text-xs text-muted-foreground tabular-nums">{rowIndex + 1}</td>
              <td className="px-4 py-2.5 whitespace-nowrap"><NoChip no={row.no} /></td>
              <td className="px-4 py-2.5 font-semibold whitespace-nowrap text-foreground">{row.name}</td>
              <td className="px-4 py-2.5 text-[13px] whitespace-pre-line text-slate-600 dark:text-slate-300">{row.spec || <Dash />}</td>
              <td className="px-4 py-2.5 text-[13px] whitespace-pre-line text-slate-600 tabular-nums dark:text-slate-300">{row.serial || <Dash />}</td>
              {MONTHS.map((month, index) => (
                <td key={month} className={cn('border-l border-slate-100 px-0 py-2.5 text-center dark:border-white/5', month === currentMonth && 'bg-violet-50/60 dark:bg-violet-500/[0.06]')}>
                  <PlanMark cell={cells[rowIndex][index]} type={row.calibrationType} />
                </td>
              ))}
              <td className="px-4 py-2.5 text-[13px] whitespace-pre-line text-muted-foreground">
                {[row.calibrationType === '비교정' ? '비교정' : '', row.note].filter(Boolean).join('\n')}
              </td>
            </tr>
            )
          })}
        </tbody>
        <tfoot>
          <tr className="border-t-2 bg-muted/30">
            <td colSpan={5} className="px-4 py-3 text-right text-[12px] font-semibold text-muted-foreground">월별 실시 / 계획 (전체 {rows.length}대)</td>
            {totals.map((total, index) => (
              <td key={index} className={cn('border-l border-slate-100 px-0 py-3 text-center text-[12px] tabular-nums dark:border-white/5', index + 1 === currentMonth && 'bg-violet-50/60 dark:bg-violet-500/[0.06]')}>
                {total.planned > 0 ? (
                  <span className={cn('font-bold', total.done === total.planned ? 'text-emerald-600 dark:text-emerald-400' : 'text-foreground')}>
                    {total.done}<span className="font-medium text-muted-foreground">/{total.planned}</span>
                  </span>
                ) : <span className="text-slate-300 dark:text-slate-600">·</span>}
              </td>
            ))}
            <td />
          </tr>
        </tfoot>
      </table>
    </div>
  )
}

const PLAN_TITLE: Record<Exclude<PlanCell, null>, string> = {
  done: '계획 · 교정 실시',
  late: '계획월이 지났는데 교정 기록 없음',
  planned: '교정 계획',
  extra: '계획 외 교정 기록',
}

/** 계획표 칸 표시: 모양은 구분(교정 ○ / 비교정 ■), 색은 실시 여부 */
function PlanMark({ cell, type }: { cell: PlanCell; type: CalibrationType }) {
  if (!cell) return null
  const shape = type === '비교정' ? 'rounded-[4px]' : 'rounded-full'
  const tone = {
    done: 'bg-emerald-500 text-white',
    late: 'bg-red-50 text-red-600 ring-2 ring-red-400 ring-inset dark:bg-red-500/10',
    planned: 'ring-2 ring-slate-400 ring-inset dark:ring-slate-500',
    extra: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10',
  }[cell]
  return (
    <span title={PLAN_TITLE[cell]} className={cn('mx-auto flex size-6 items-center justify-center', shape, tone)}>
      {cell === 'done' || cell === 'extra' ? <Check className="size-3.5" strokeWidth={3} /> : cell === 'late' ? <span className="text-[11px] font-black">!</span> : null}
    </span>
  )
}

function PlanLegend() {
  const items: { label: string; node: ReactNode }[] = [
    { label: '교정', node: <span className="size-3.5 rounded-full ring-2 ring-slate-400 ring-inset" /> },
    { label: '비교정', node: <span className="size-3.5 rounded-[3px] ring-2 ring-slate-400 ring-inset" /> },
    { label: '실시', node: <span className="size-3.5 rounded-full bg-emerald-500" /> },
    { label: '지연', node: <span className="size-3.5 rounded-full bg-red-50 ring-2 ring-red-400 ring-inset" /> },
  ]
  return (
    <ul className="flex items-center gap-3 text-xs font-medium text-muted-foreground">
      {items.map((item) => (
        <li key={item.label} className="inline-flex items-center gap-1.5">{item.node}{item.label}</li>
      ))}
    </ul>
  )
}

function DueBadge({ state, days, className }: { state: DueState; days: number | null; className?: string }) {
  if (state === 'inactive') return null
  if (state === 'none' || days === null) {
    return <span className={cn('inline-flex rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-500 dark:bg-white/10 dark:text-slate-300', className)}>미교정</span>
  }
  const tone = state === 'overdue'
    ? 'bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-300'
    : state === 'soon'
      ? 'bg-amber-50 text-amber-800 dark:bg-amber-500/10 dark:text-amber-300'
      : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300'
  const text = days < 0 ? `${-days}일 초과` : days === 0 ? '오늘 예정' : `D-${days}`
  return <span className={cn('inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums', tone, className)}>{text}</span>
}

function ResultBadge({ result, className }: { result: CalibrationResult; className?: string }) {
  return <span className={cn('inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset', RESULT_TONE[result], className)}>{result}</span>
}

function TypeMark({ type }: { type: CalibrationType }) {
  return <span className={cn('size-2.5 shrink-0 border-[1.5px] border-current', type === '비교정' ? 'rounded-[2px] bg-current' : 'rounded-full')} />
}

function TypeBadge({ type, className }: { type: CalibrationType; className?: string }) {
  return (
    <span className={cn(
      'inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-semibold',
      type === '교정' ? 'bg-violet-50 text-violet-700 dark:bg-violet-500/10 dark:text-violet-300' : 'bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-slate-300',
      className,
    )}>
      <TypeMark type={type} />
      {type}
    </span>
  )
}

function NoChip({ no }: { no: string }) {
  return <span className="inline-flex rounded-md bg-slate-100 px-2 py-1 font-mono text-[12px] font-semibold text-slate-700 dark:bg-white/10 dark:text-slate-200">{no}</span>
}

function Dash() {
  return <span className="text-slate-300 dark:text-slate-600">—</span>
}

function Stat({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0 px-3 py-2.5">
      <p className="text-[11px] font-semibold text-muted-foreground">{label}</p>
      <div className="mt-1">{children}</div>
    </div>
  )
}

function FormGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="mb-3 flex w-full items-center gap-2 text-xs font-bold tracking-wide text-muted-foreground">
        {title}
        <span className="h-px flex-1 bg-border" />
      </legend>
      <div className="grid gap-3 sm:grid-cols-2">{children}</div>
    </fieldset>
  )
}

/** group: 버튼 묶음을 감쌀 때. label 로 감싸면 라벨 글자를 눌렀을 때 첫 버튼이 눌린다. */
function Field({ label, hint, required, group, className, children }: { label: string; hint?: string; required?: boolean; group?: boolean; className?: string; children: ReactNode }) {
  const Tag = group ? 'div' : 'label'
  return (
    <Tag className={cn('flex flex-col gap-1.5', className)}>
      <span className="text-xs font-semibold text-muted-foreground">
        {label}
        {required ? <span className="ml-0.5 text-destructive">*</span> : null}
      </span>
      {children}
      {hint ? <span className="text-[11px] text-muted-foreground">{hint}</span> : null}
    </Tag>
  )
}

function TextField({ label, value, onChange, placeholder, required, className }: {
  label: string
  value: string
  onChange: (value: string) => void
  placeholder?: string
  required?: boolean
  className?: string
}) {
  return (
    <Field label={label} required={required} className={className}>
      <Input value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} className={fieldClass} />
    </Field>
  )
}

function Segmented<T extends string>({ value, options, onChange, label }: {
  value: T
  options: readonly T[]
  onChange: (value: T) => void
  label?: (value: T) => ReactNode
}) {
  return (
    <div className="inline-flex h-9 w-fit items-center gap-0.5 rounded-xl bg-slate-100 p-1 dark:bg-white/5">
      {options.map((option) => (
        <button
          key={option}
          type="button"
          aria-pressed={option === value}
          onClick={() => onChange(option)}
          className={cn(
            'inline-flex h-full items-center gap-1.5 rounded-lg px-3 text-sm font-semibold whitespace-nowrap transition-colors',
            option === value
              ? 'bg-slate-800 text-white shadow-sm dark:bg-slate-100 dark:text-slate-900'
              : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white',
          )}
        >
          {label ? label(option) : option}
        </button>
      ))}
    </div>
  )
}
