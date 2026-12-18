'use client'

import { useEffect, useRef, useState } from 'react'
import { ArrowDown, ArrowUp, Link2, Loader2, MousePointerClick, Pencil, Plus, Printer, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { PlanSheet, PLAN_SHEET_CSS, printPlanSheets } from '@/components/quality/education/plan-sheet'
import { apiRequest, JSON_HEADERS } from '@/lib/auth-client'
import {
  ACT_DONE, ACT_ING, EDU_CATEGORIES, PLAN_MARK, blankMonths, eduStats, planDateValue,
  type EduCategory, type EduMonthMark, type EduPlanItem, type EduPlanMeta,
} from '@/lib/education'
import { cn } from '@/lib/utils'
import { FilterSelect } from '@/components/shared/list-filters'

const EDU_METHODS = ['사내', '온라인', '집합(외부)', '현장(OJT)']

const MONTHS = Array.from({ length: 12 }, (_, index) => index)
const CARD = 'rounded-2xl border bg-card p-5 shadow-sm'

type ItemDraft = Omit<EduPlanItem, 'id' | 'order'> & { id?: string }

/**
 * 계획서 탭 (일반 · 법정 · 안전보건 · 소방). 원본 plan() 과 같다:
 * 문서 정보 · 교육 항목 표(계획 ○ 줄 / 실시 ◐ · ● 줄) · 항목 추가 · 수정 · 순서 · 삭제 · 인쇄.
 * 계획 줄 칸을 누르면 ○ 지정/해제, 실시 줄 칸은 ◐ → ● → 빈칸.
 */
export function PlanTab({ year, cat, items, meta, nowMonth, editable, onItems, onMeta, reload }: {
  year: number
  cat: EduCategory
  /** 이 연도 · 구분의 항목 (순서대로) */
  items: EduPlanItem[]
  meta: EduPlanMeta
  /** 지연 계산용 지금 달 (0~11, 지난 연도면 12) */
  nowMonth: number
  editable: boolean
  onItems: (update: (rows: EduPlanItem[]) => EduPlanItem[]) => void
  onMeta: (meta: EduPlanMeta) => void
  reload: () => void
}) {
  const info = EDU_CATEGORIES.find((item) => item.id === cat)!
  const stats = eduStats(items, nowMonth)
  const [editing, setEditing] = useState<ItemDraft | null>(null)
  const [pendingDelete, setPendingDelete] = useState<EduPlanItem | null>(null)
  const sheetRef = useRef<HTMLDivElement>(null)

  const saveItem = async (item: EduPlanItem, previous: EduPlanItem) => {
    onItems((rows) => rows.map((row) => (row.id === item.id ? item : row)))
    try {
      await apiRequest('/api/education/plans', { method: 'PUT', headers: JSON_HEADERS, body: JSON.stringify(item) }, '저장하지 못했습니다.')
    } catch (error) {
      onItems((rows) => rows.map((row) => (row.id === item.id ? previous : row)))
      toast.error(error instanceof Error ? error.message : '저장하지 못했습니다.')
    }
  }

  const toggle = (item: EduPlanItem, month: number, kind: 'p' | 'a') => {
    const mark = item.m[month]
    const next: EduMonthMark = kind === 'p'
      ? { ...mark, p: mark.p ? '' : PLAN_MARK }
      : { ...mark, a: mark.a === '' ? ACT_ING : mark.a === ACT_ING ? ACT_DONE : '' }
    void saveItem({ ...item, m: item.m.map((value, index) => (index === month ? next : value)) }, item)
  }

  const move = async (item: EduPlanItem, dir: -1 | 1) => {
    try {
      await apiRequest('/api/education/plans', { method: 'PUT', headers: JSON_HEADERS, body: JSON.stringify({ id: item.id, action: 'move', dir }) }, '순서를 바꾸지 못했습니다.')
      reload()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '순서를 바꾸지 못했습니다.')
    }
  }

  const remove = async (item: EduPlanItem) => {
    try {
      await apiRequest(`/api/education/plans?id=${encodeURIComponent(item.id)}`, { method: 'DELETE' }, '삭제하지 못했습니다.')
      onItems((rows) => rows.filter((row) => row.id !== item.id))
      toast.success('교육 항목을 삭제했습니다.')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '삭제하지 못했습니다.')
    }
  }

  return (
    <section className={CARD}>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <h2 className="text-base font-extrabold">{year}년 {info.title}</h2>
        <span className="rounded-full bg-muted px-2.5 py-0.5 text-xs font-bold text-muted-foreground">항목 {items.length}</span>
        <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">이행 {stats.done}/{stats.planned} · {stats.rate}%</span>
        {stats.late > 0 && <span className="rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-bold text-rose-700 dark:bg-rose-500/15 dark:text-rose-300">지연 {stats.late}</span>}
        <div className="ml-auto flex gap-2">
          <Button type="button" variant="outline" className="h-9 gap-1.5" onClick={() => printPlanSheets(sheetRef.current, `${year}년 ${info.title}`)}>
            <Printer className="size-4" />인쇄
          </Button>
          {editable && (
            <Button type="button" className="h-9 gap-1.5 font-bold" onClick={() => setEditing({ year, cat, course: '', subject: '', sector: '', target: '', col3: '', inst: '', hours: '', law: '', note: '', m: blankMonths() })}>
              <Plus className="size-4" />교육 항목 추가
            </Button>
          )}
        </div>
      </div>

      <MetaFields meta={meta} editable={editable} onSaved={onMeta} />

      <div className="mb-3 flex flex-wrap items-center gap-2 text-xs">
        <Legend symbol="○" tone="text-blue-600 dark:text-blue-300" label="계획" />
        <Legend symbol="◐" tone="text-amber-600 dark:text-amber-300" label="진행" />
        <Legend symbol="●" tone="text-emerald-600 dark:text-emerald-300" label="실시" />
        {editable && (
          <span className="ml-1 inline-flex items-center gap-1.5 text-muted-foreground">
            <MousePointerClick className="size-3.5" />칸을 누르면 바뀝니다
            <span className="text-muted-foreground/60">(계획 ○ ↔ 빈칸 · 실시 ◐ → ● → 빈칸)</span>
          </span>
        )}
        <span className="ml-auto inline-flex items-center gap-1.5 text-muted-foreground">
          <Link2 className="size-3.5" />교육일지에 계획을 연결하면 ● 자동 표시
        </span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[78rem] border-collapse text-center text-xs">
          <thead className="text-muted-foreground">
            <tr className="bg-muted/50">
              <th rowSpan={2} className="w-10 border px-1 py-2 font-semibold">No</th>
              <th rowSpan={2} className="w-20 border px-2 font-semibold">교육과정</th>
              <th rowSpan={2} className="border px-2 font-semibold">교육과목</th>
              <th colSpan={3} className="border px-2 py-1 font-semibold">교육대상</th>
              <th rowSpan={2} className="w-32 border px-2 font-semibold">강사(교육기관)</th>
              <th rowSpan={2} className="w-12 border px-1 font-semibold">시간</th>
              <th rowSpan={2} className="w-11 border px-1 font-semibold">구분</th>
              {[1, 2, 3, 4].map((quarter) => <th key={quarter} colSpan={3} className="border px-1 py-1 font-semibold">{quarter}분기</th>)}
              <th rowSpan={2} className="w-40 border px-2 font-semibold">비고</th>
              {editable && <th rowSpan={2} className="w-32 border px-2 font-semibold">관리</th>}
            </tr>
            <tr className="bg-muted/50">
              <th className="w-16 border px-1 py-1 font-semibold">부문</th>
              <th className="w-20 border px-1 font-semibold">대상</th>
              <th className="w-16 border px-1 font-semibold">{info.col3}</th>
              {MONTHS.map((month) => <th key={month} className="w-8 border px-0.5 font-semibold">{month + 1}</th>)}
            </tr>
          </thead>
          <tbody>
            {items.map((item, index) => {
              const cell = 'border px-2 py-1.5'
              return [
                <tr key={`${item.id}p`} className="group">
                  <td rowSpan={2} className={cn(cell, 'tabular-nums text-muted-foreground')}>{index + 1}</td>
                  <td rowSpan={2} className={cell}>{item.course}</td>
                  <td rowSpan={2} className={cn(cell, 'text-left text-sm font-semibold')}>{item.subject}</td>
                  <td rowSpan={2} className={cell}>{item.sector}</td>
                  <td rowSpan={2} className={cell}>{item.target}</td>
                  <td rowSpan={2} className={cell}>{item.col3}</td>
                  <td rowSpan={2} className={cell}>{item.inst}</td>
                  <td rowSpan={2} className={cn(cell, 'tabular-nums')}>{item.hours}</td>
                  <td className="border bg-muted/30 px-1 text-[11px] text-muted-foreground">계획</td>
                  {MONTHS.map((month) => (
                    <MarkCell key={month} value={item.m[month]?.p ?? ''} tone="plan" current={month === nowMonth} disabled={!editable} onClick={() => toggle(item, month, 'p')} />
                  ))}
                  <td rowSpan={2} className={cn(cell, 'text-left text-[11px]')}>
                    {item.note}
                    {item.law && <span className="mt-0.5 block text-muted-foreground">{item.law}</span>}
                  </td>
                  {editable && (
                    <td rowSpan={2} className={cell}>
                      <div className="flex justify-center gap-1">
                        <IconButton label="수정" onClick={() => setEditing({ ...item })}><Pencil className="size-3.5" /></IconButton>
                        <IconButton label="위로" disabled={index === 0} onClick={() => void move(item, -1)}><ArrowUp className="size-3.5" /></IconButton>
                        <IconButton label="아래로" disabled={index === items.length - 1} onClick={() => void move(item, 1)}><ArrowDown className="size-3.5" /></IconButton>
                        <IconButton label="삭제" danger onClick={() => setPendingDelete(item)}><Trash2 className="size-3.5" /></IconButton>
                      </div>
                    </td>
                  )}
                </tr>,
                <tr key={`${item.id}a`}>
                  <td className="border bg-muted/30 px-1 text-[11px] text-muted-foreground">실시</td>
                  {MONTHS.map((month) => (
                    <MarkCell key={month} value={item.m[month]?.a ?? ''} tone="act" current={month === nowMonth} disabled={!editable} onClick={() => toggle(item, month, 'a')} />
                  ))}
                </tr>,
              ]
            })}
            {items.length === 0 && (
              <tr><td colSpan={editable ? 23 : 22} className="border py-14 text-sm text-muted-foreground">등록된 교육 항목이 없습니다.{editable && ' [교육 항목 추가]로 등록하세요.'}</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {/* 인쇄용 양식 (화면에는 숨김) */}
      <div className="hidden">
        <style>{PLAN_SHEET_CSS}</style>
        <div ref={sheetRef}><PlanSheet year={year} cat={cat} items={items} meta={meta} /></div>
      </div>

      {editing && (
        <PlanItemDialog
          initial={editing}
          col3Label={info.col3}
          title={`${info.label} 계획서 — ${editing.id ? '항목 수정' : '항목 추가'}`}
          onClose={() => setEditing(null)}
          onSaved={(saved, isNew) => {
            onItems((rows) => (isNew ? [...rows, saved] : rows.map((row) => (row.id === saved.id ? saved : row))))
            setEditing(null)
          }}
        />
      )}

      <AlertDialog open={pendingDelete != null} onOpenChange={(next) => { if (!next) setPendingDelete(null) }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>교육 항목을 삭제할까요?</AlertDialogTitle>
            <AlertDialogDescription>
              {pendingDelete?.subject} — 월별 표시도 함께 지워지고, 이 항목에 연결된 교육일지는 연결만 풀립니다.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>취소</AlertDialogCancel>
            <AlertDialogAction className="bg-rose-600 text-white hover:bg-rose-700" onClick={() => { if (pendingDelete) void remove(pendingDelete); setPendingDelete(null) }}>삭제</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  )
}

function Legend({ symbol, tone, label }: { symbol: string; tone: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border bg-background px-2.5 py-1 font-semibold">
      <span className={cn('text-sm leading-none', tone)}>{symbol}</span>{label}
    </span>
  )
}

function MarkCell({ value, tone, current, disabled, onClick }: { value: string; tone: 'plan' | 'act'; current: boolean; disabled: boolean; onClick: () => void }) {
  return (
    <td className={cn('border p-0', current && 'bg-blue-50/60 dark:bg-blue-500/10')}>
      <button
        type="button"
        disabled={disabled}
        onClick={onClick}
        className={cn(
          'flex h-7 w-full items-center justify-center text-sm font-bold transition-colors enabled:hover:bg-blue-100/70 dark:enabled:hover:bg-blue-500/20',
          tone === 'plan' ? 'text-blue-600 dark:text-blue-300' : value === ACT_DONE ? 'text-emerald-600 dark:text-emerald-300' : 'text-amber-600 dark:text-amber-300',
          disabled && 'cursor-default',
        )}
      >
        {value}
      </button>
    </td>
  )
}

function IconButton({ label, danger, disabled, onClick, children }: { label: string; danger?: boolean; disabled?: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        'flex size-7 items-center justify-center rounded-md border bg-background text-muted-foreground transition-colors disabled:opacity-30',
        danger ? 'hover:border-rose-300 hover:bg-rose-50 hover:text-rose-600' : 'hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700',
      )}
    >
      {children}
    </button>
  )
}

/** 문서 정보 (계획서 No. · 작성일자 · 페이지 · 비고). 칸을 벗어나면 저장한다. */
function MetaFields({ meta, editable, onSaved }: { meta: EduPlanMeta; editable: boolean; onSaved: (meta: EduPlanMeta) => void }) {
  const [draft, setDraft] = useState(meta)
  useEffect(() => setDraft(meta), [meta])
  const save = async () => {
    if (JSON.stringify(draft) === JSON.stringify(meta)) return
    try {
      const { data } = await apiRequest<{ data: EduPlanMeta }>('/api/education/plans/meta', { method: 'PUT', headers: JSON_HEADERS, body: JSON.stringify(draft) }, '문서 정보를 저장하지 못했습니다.')
      onSaved(data)
    } catch (error) {
      setDraft(meta)
      toast.error(error instanceof Error ? error.message : '문서 정보를 저장하지 못했습니다.')
    }
  }
  // 페이지(1/4 …)는 구분마다 정해져 있어 입력받지 않고 인쇄 양식에 자동으로 넣는다
  const fields: [keyof EduPlanMeta, string][] = [['docNo', '계획서 No.'], ['date', '작성일자'], ['note', '비고']]
  return (
    <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-[14rem_11rem_minmax(0,22rem)]">
      {fields.map(([key, label]) => (
        <label key={key} className="flex flex-col gap-1">
          <span className="text-xs font-semibold text-muted-foreground">{label}</span>
          <Input
            type={key === 'date' ? 'date' : 'text'}
            value={key === 'date' ? planDateValue(draft.date) : draft[key]}
            disabled={!editable}
            onChange={(event) => setDraft({ ...draft, [key]: event.target.value })}
            onBlur={() => void save()}
            className="h-9"
          />
        </label>
      ))}
    </div>
  )
}

/** 교육 항목 추가 · 수정 창 (원본 openForm) */
function PlanItemDialog({ initial, col3Label, title, onClose, onSaved }: {
  initial: ItemDraft
  col3Label: string
  title: string
  onClose: () => void
  onSaved: (item: EduPlanItem, isNew: boolean) => void
}) {
  const [draft, setDraft] = useState(initial)
  const [saving, setSaving] = useState(false)
  const set = (patch: Partial<ItemDraft>) => setDraft((prev) => ({ ...prev, ...patch }))

  const save = async () => {
    if (!draft.subject.trim()) return toast.error('교육과목을 입력하세요.')
    setSaving(true)
    try {
      const { data } = await apiRequest<{ data: EduPlanItem }>('/api/education/plans', {
        method: draft.id ? 'PUT' : 'POST',
        headers: JSON_HEADERS,
        body: JSON.stringify(draft),
      }, '저장하지 못했습니다.')
      toast.success(draft.id ? '교육 항목을 수정했습니다.' : '교육 항목을 추가했습니다.')
      onSaved(data, !draft.id)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '저장하지 못했습니다.')
    } finally {
      setSaving(false)
    }
  }

  const field = (key: 'course' | 'subject' | 'sector' | 'target' | 'col3' | 'inst' | 'hours' | 'law', label: string, extra?: { type?: string }) => (
    <label className="flex flex-col gap-1">
      <span className="text-xs font-semibold text-muted-foreground">{label}</span>
      <Input value={draft[key]} onChange={(event) => set({ [key]: event.target.value })} type={extra?.type} step={extra?.type === 'number' ? '0.5' : undefined} min={extra?.type === 'number' ? '0' : undefined} />
    </label>
  )

  return (
    <Dialog open onOpenChange={(next) => { if (!next && !saving) onClose() }}>
      <DialogContent className="max-h-[94vh] gap-0 overflow-hidden p-0 sm:max-w-[40rem]">
        <div className="flex max-h-[94vh] flex-col">
          <DialogHeader className="shrink-0 border-b px-6 py-4 text-left">
            <DialogTitle className="text-lg font-extrabold">{title}</DialogTitle>
            <DialogDescription className="text-xs">계획 월을 고르면 계획서에 ○ 로 표시됩니다.</DialogDescription>
          </DialogHeader>
          <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 overflow-y-auto px-6 py-5 sm:grid-cols-2">
            {field('course', '교육과정')}
            {field('subject', '교육과목')}
            {field('sector', '부문')}
            {field('target', '대상')}
            {col3Label === '방법' ? (
              <div className="flex flex-col gap-1">
                <span className="text-xs font-semibold text-muted-foreground">{col3Label}</span>
                <FilterSelect
                  compact
                  label="방법"
                  className="h-10 rounded-md"
                  value={draft.col3}
                  options={['', ...EDU_METHODS, ...(draft.col3 && !EDU_METHODS.includes(draft.col3) ? [draft.col3] : [])]}
                  format={(method) => method || '선택'}
                  onChange={(col3) => set({ col3 })}
                />
              </div>
            ) : (
              field('col3', col3Label)
            )}
            {field('inst', '강사(교육기관)')}
            {field('hours', '시간(Hr)', { type: 'number' })}
            {field('law', '근거법령')}
            <div className="flex flex-col gap-1.5 sm:col-span-2">
              <span className="text-xs font-semibold text-muted-foreground">계획 월</span>
              <div className="grid grid-cols-6 gap-1.5 sm:grid-cols-12">
                {MONTHS.map((month) => {
                  const on = !!draft.m[month].p
                  return (
                    <button
                      key={month}
                      type="button"
                      aria-pressed={on}
                      onClick={() => set({ m: draft.m.map((mark, index) => (index === month ? { ...mark, p: on ? '' : PLAN_MARK } : mark)) })}
                      className={cn('h-9 rounded-lg border text-sm font-semibold tabular-nums transition-colors', on ? 'border-primary bg-primary text-primary-foreground' : 'hover:bg-muted')}
                    >
                      {month + 1}월
                    </button>
                  )
                })}
              </div>
            </div>
            <label className="flex flex-col gap-1 sm:col-span-2">
              <span className="text-xs font-semibold text-muted-foreground">비고</span>
              <Textarea rows={2} value={draft.note} onChange={(event) => set({ note: event.target.value })} />
            </label>
          </div>
          <DialogFooter className="m-0 shrink-0 rounded-none border-t px-6 py-3">
            <Button type="button" variant="outline" className="h-10 px-5" disabled={saving} onClick={onClose}>취소</Button>
            <Button type="button" className="h-10 px-6 font-bold" disabled={saving} onClick={() => void save()}>
              {saving && <Loader2 className="size-4 animate-spin" />}저장
            </Button>
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  )
}
