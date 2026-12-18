'use client'

import { Fragment, useMemo, useRef, useState } from 'react'
import { Check, ChevronLeft, ChevronRight, Pencil, Trash2, TriangleAlert, X } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { useAuth } from '@/components/auth/auth-context'
import { JSON_HEADERS } from '@/lib/auth-client'
import { cn } from '@/lib/utils'
import {
  ProcessAnswer,
  ProcessCheckRecord,
  ProcessFieldSpec,
  ProcessFloor,
  countFilled,
  emptyAnswers,
  answersForDisplay,
  isOutOfRange,
  processValuesRevealed,
  mergeAnswers,
  choiceAllowsMultiple,
  joinChoiceAnswer,
  splitChoiceAnswer,
} from '@/lib/process-checklist'
import {
  LineModel,
  formatAnswer,
  nowDate,
  nowTime,
  numberRangeHint,
  recordIssues,
  recordIssuesFromAnswers,
  specText,
} from './model'

export function ResultChips({ out, no }: { out: number; no: number }) {
  if (!out && !no) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:ring-emerald-900">
        <Check className="size-3" /> 정상
      </span>
    )
  }
  return (
    <span className="flex flex-wrap justify-end gap-1">
      {out > 0 && (
        <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 text-xs font-semibold text-rose-700 ring-1 ring-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:ring-rose-900">
          <TriangleAlert className="size-3" /> 이탈 {out}
        </span>
      )}
      {no > 0 && (
        <span className="inline-flex items-center rounded-full bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-700 ring-1 ring-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:ring-amber-900">
          No {no}
        </span>
      )}
    </span>
  )
}

export function RecordDialog({
  record,
  line,
  list,
  editable,
  secretReveal,
  onView,
  onEdit,
  onDelete,
}: {
  record: ProcessCheckRecord | null
  line: LineModel
  list: ProcessCheckRecord[]
  editable: boolean
  secretReveal: boolean
  onView: (record: ProcessCheckRecord | null) => void
  onEdit: (record: ProcessCheckRecord) => void
  onDelete: (id: string) => void
}) {
  const isAdmin = useAuth().user?.role === 'admin'
  const index = record ? list.findIndex((item) => item.id === record.id) : -1
  const stamp = (item: ProcessCheckRecord) => `${item.writtenDate} ${item.writtenTime}`
  const newer = record
    ? list.filter((item) => stamp(item) > stamp(record)).sort((a, b) => stamp(a).localeCompare(stamp(b)))[0] ?? null
    : null
  const older = record
    ? list.filter((item) => stamp(item) < stamp(record)).sort((a, b) => stamp(b).localeCompare(stamp(a)))[0] ?? null
    : null
  const issues = record ? recordIssues(record, line.fields, secretReveal) : null
  const filled = record ? countFilled(record.answers, line.fields) : 0

  return (
    <Dialog open={Boolean(record)} onOpenChange={(open) => { if (!open) onView(null) }}>
      <DialogContent className="flex max-h-[90dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-4xl">
        {record && (
          <>
            <DialogHeader className="border-b px-5 py-4 pr-12">
              <DialogTitle className="flex flex-wrap items-center gap-2 text-base">
                <span className="tabular-nums">{record.writtenDate} {record.writtenTime}</span>
                {issues && <ResultChips {...issues} />}
              </DialogTitle>
              <DialogDescription>
                {line.name} · 작성자 {record.author} · 입력 {filled}/{line.fields.length}
              </DialogDescription>
            </DialogHeader>
            <div className="min-h-0 flex-1 overflow-y-auto p-4">
              <RecordDetail record={record} line={line} secretReveal={secretReveal} />
            </div>
            <div className="flex flex-wrap items-center gap-2 border-t bg-muted/30 px-4 py-3">
              <Button variant="outline" size="sm" disabled={!older} onClick={() => older && onView(older)}>
                <ChevronLeft className="mr-1 h-4 w-4" /> 이전 기록
              </Button>
              <Button variant="outline" size="sm" disabled={!newer} onClick={() => newer && onView(newer)}>
                다음 기록 <ChevronRight className="ml-1 h-4 w-4" />
              </Button>
              <span className="text-xs text-muted-foreground tabular-nums">{index + 1} / {list.length}</span>
              {editable && (
                <div className="ml-auto flex gap-2">
                  {isAdmin && (
                    <Button variant="outline" size="sm" className="text-destructive" onClick={() => onDelete(record.id)}>
                      <Trash2 className="mr-1 h-3.5 w-3.5" /> 삭제
                    </Button>
                  )}
                  <Button size="sm" onClick={() => onEdit(record)}>
                    <Pencil className="mr-1 h-3.5 w-3.5" /> 수정
                  </Button>
                </div>
              )}
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}

export function RecordDetail({
  record,
  line,
  secretReveal = false,
}: {
  record: ProcessCheckRecord
  line: LineModel
  secretReveal?: boolean
}) {
  const answers = useMemo(() => answersForDisplay(record, line.fields, secretReveal), [record, line.fields, secretReveal])
  const stored = useMemo(() => mergeAnswers(record.answers, line.fields), [record, line.fields])

  return (
      <div className="overflow-hidden rounded-xl border bg-card">
        <table className="w-full border-collapse text-sm">
          <thead className="bg-muted/60 text-xs font-semibold text-muted-foreground">
            <tr className="border-b">
              <th className="hidden w-40 border-r px-3 py-2 text-left md:table-cell">공정</th>
              <th className="w-12 px-3 py-2 text-left">No</th>
              <th className="px-3 py-2 text-left">점검 항목</th>
              <th className="hidden w-44 px-3 py-2 text-left md:table-cell">기준</th>
              <th className="w-28 px-3 py-2 text-right">결과</th>
            </tr>
          </thead>
          <tbody>
            {line.sections.map((section, sectionIndex) => (
              <Fragment key={section.id}>
                <tr className="border-b bg-violet-50/70 md:hidden dark:bg-violet-950/20">
                  <td colSpan={3} className="px-3 py-1.5 text-xs font-bold text-violet-800 dark:text-violet-300">
                    {sectionIndex + 1}. {section.title}
                  </td>
                </tr>
                {section.fields.map((field, fieldIndex) => {
                  const value = answers[field.id]
                  const out = processValuesRevealed(record, secretReveal) && isOutOfRange(field, stored[field.id], true)
                  const spec = specText(field)
                  return (
                    <tr
                      key={field.id}
                      className={cn(
                        'border-b last:border-b-0 hover:bg-violet-50/60 dark:hover:bg-violet-950/20',
                        fieldIndex % 2 === 1 && 'bg-muted/25',
                        fieldIndex === 0 && sectionIndex > 0 && 'md:border-t-2 md:border-t-muted-foreground/20',
                        out && 'bg-rose-50/70 dark:bg-rose-950/20',
                      )}
                    >
                      {fieldIndex === 0 && (
                        <td
                          rowSpan={section.fields.length}
                          className="hidden border-r bg-muted/30 px-3 py-2 align-top md:table-cell"
                        >
                          <span className="flex items-center gap-2 font-bold">
                            <span className="flex size-5 shrink-0 items-center justify-center rounded bg-violet-600 text-[11px] text-white dark:bg-violet-500">
                              {sectionIndex + 1}
                            </span>
                            {section.title}
                          </span>
                        </td>
                      )}
                      <td className="px-3 py-2 text-xs font-semibold text-muted-foreground tabular-nums">{field.no}</td>
                      <td className="px-3 py-2">
                        <span className="font-medium">{field.label}</span>
                        {spec && <span className="block text-[11px] text-muted-foreground md:hidden">기준 {spec}</span>}
                      </td>
                      <td className="hidden px-3 py-2 text-xs text-muted-foreground tabular-nums md:table-cell">{spec || '-'}</td>
                      <td className="px-3 py-1.5 text-right">
                        <span
                          className={cn(
                            'inline-flex min-w-12 justify-center rounded-md px-2 py-0.5 font-bold tabular-nums',
                            value === 'yes' && 'text-emerald-700 dark:text-emerald-400',
                            value === 'no' && 'bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300',
                            out && 'bg-rose-100 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300',
                          )}
                        >
                          {formatAnswer(field, value)}
                        </span>
                      </td>
                    </tr>
                  )
                })}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
  )
}

export function RecordForm({
  floor,
  line,
  editable,
  secretReveal,
  editing,
  onCancel,
  onDone,
}: {
  floor: ProcessFloor
  line: LineModel
  editable: boolean
  secretReveal: boolean
  editing: ProcessCheckRecord | null
  onCancel: () => void
  onDone: () => void
}) {
  const { user } = useAuth()
  const [writtenDate, setWrittenDate] = useState(editing?.writtenDate ?? nowDate())
  const [writtenTime, setWrittenTime] = useState(editing?.writtenTime ?? nowTime())
  const [author, setAuthor] = useState(editing?.author ?? user?.displayName ?? '')
  const [answers, setAnswers] = useState<Record<string, ProcessAnswer>>(editing ? mergeAnswers(editing.answers, line.fields) : emptyAnswers(line.fields))
  const [sectionId, setSectionId] = useState(line.sections[0]?.id ?? '')
  const [saving, setSaving] = useState(false)
  const topRef = useRef<HTMLElement>(null)
  const sectionIndex = Math.max(0, line.sections.findIndex((item) => item.id === sectionId))
  const section = line.sections[sectionIndex]
  const filled = countFilled(answers, line.fields)
  const total = line.fields.length
  const persisted = useMemo(
    () => (editing ? mergeAnswers(editing.answers, line.fields) : emptyAnswers(line.fields)),
    [editing, line.fields],
  )
  const showDeviation = Boolean(editing && secretReveal)
  const issues = recordIssuesFromAnswers(answers, line.fields, showDeviation)
  const isLast = sectionIndex >= line.sections.length - 1

  const goSection = (index: number) => {
    const next = line.sections[index]
    if (!next) return
    setSectionId(next.id)
    topRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' })
  }

  const save = async () => {
    if (!writtenDate || !writtenTime || !author.trim()) {
      toast.error('작성일자, 시간, 작성자를 입력해주세요.')
      return
    }
    setSaving(true)
    try {
      const response = await fetch('/api/process-checks', {
        method: editing ? 'PATCH' : 'POST',
        headers: JSON_HEADERS,
        body: JSON.stringify({
          id: editing?.id,
          floor,
          lineId: line.id,
          writtenDate,
          writtenTime,
          author: author.trim(),
          answers,
        }),
      })
      const result = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(result.error || '저장에 실패했습니다.')
      toast.success(editing ? '공정 점검 기록을 수정했습니다.' : '공정 점검 기록을 저장했습니다.')
      onDone()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '저장에 실패했습니다.')
    } finally {
      setSaving(false)
    }
  }

  if (!section) return <p className="text-sm text-muted-foreground">등록된 항목이 없습니다. 항목을 먼저 추가해주세요.</p>

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
      <section className="rounded-2xl border bg-card p-4 shadow-sm">
        <div className="mb-4 flex items-center gap-3">
          <ProgressRing value={total ? filled / total : 0} />
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-1.5 text-[11px] font-semibold text-muted-foreground">
              <span className="rounded bg-amber-500/15 px-1.5 py-px text-amber-700 dark:text-amber-300">{floor}층</span>
              {editing ? '기록 수정' : '새 기록'}
            </p>
            <h2 className="mt-0.5 truncate text-base font-bold">{line.name}</h2>
            <p className="text-xs text-muted-foreground tabular-nums">입력 {filled} / {total}개</p>
          </div>
          <ResultChips {...issues} />
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <label className="space-y-1.5 text-xs font-medium text-muted-foreground">작성일자
            <Input type="date" className="h-11 text-base text-foreground sm:h-10 sm:text-sm" value={writtenDate} onChange={(event) => setWrittenDate(event.target.value)} />
          </label>
          <label className="space-y-1.5 text-xs font-medium text-muted-foreground">시간
            <Input type="time" className="h-11 text-base text-foreground sm:h-10 sm:text-sm" value={writtenTime} onChange={(event) => setWrittenTime(event.target.value)} />
          </label>
          <label className="col-span-2 space-y-1.5 text-xs font-medium text-muted-foreground sm:col-span-1">작성자
            <Input className="h-11 text-base text-foreground sm:h-10 sm:text-sm" value={author} onChange={(event) => setAuthor(event.target.value)} placeholder="이름을 입력해주세요." />
          </label>
        </div>
      </section>

      <section ref={topRef} className="scroll-mt-2 overflow-clip rounded-2xl border bg-card shadow-sm">
        <div className="sticky top-0 z-10 flex gap-1.5 overflow-x-auto border-b bg-card/95 p-2 backdrop-blur">
          {line.sections.map((item, index) => {
            const sectionFilled = countFilled(answers, item.fields)
            const sectionIssues = recordIssuesFromAnswers(answers, item.fields, showDeviation)
            const done = sectionFilled === item.fields.length
            const active = item.id === section.id
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => goSection(index)}
                className={cn(
                  'flex min-h-9 shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-medium transition-colors',
                  active
                    ? 'border-violet-600 bg-violet-600 text-white shadow-sm shadow-violet-600/25 dark:border-violet-500 dark:bg-violet-500'
                    : done
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-300'
                      : 'bg-background text-muted-foreground hover:text-foreground',
                )}
              >
                {sectionIssues.out > 0 ? (
                  <span className={cn('size-2 rounded-full', active ? 'bg-white' : 'bg-rose-500')} />
                ) : done ? (
                  <Check className={cn('size-3.5', active ? 'text-white' : 'text-emerald-600')} />
                ) : null}
                {index + 1}. {item.title}
                <span className={cn('text-[11px] tabular-nums', active ? 'text-white/80' : 'text-muted-foreground')}>
                  {sectionFilled}/{item.fields.length}
                </span>
              </button>
            )
          })}
        </div>
        <div className="border-b bg-linear-to-r from-violet-50 to-transparent px-4 py-3 dark:from-violet-950/30">
          <div className="flex items-center justify-between gap-3">
            <p className="flex min-w-0 items-center gap-2 text-[15px] font-bold">
              <span className="grid size-6 shrink-0 place-items-center rounded-md bg-violet-600 text-xs text-white tabular-nums dark:bg-violet-500">
                {sectionIndex + 1}
              </span>
              <span className="truncate">{section.title}</span>
            </p>
            <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
              {sectionIndex + 1} / {line.sections.length} 단계 · {countFilled(answers, section.fields)}/{section.fields.length}
            </span>
          </div>
          <div className="mt-2.5 flex gap-1">
            {line.sections.map((item, index) => (
              <span
                key={item.id}
                className={cn(
                  'h-1 flex-1 rounded-full',
                  index === sectionIndex
                    ? 'bg-violet-600 dark:bg-violet-500'
                    : countFilled(answers, item.fields) === item.fields.length
                      ? 'bg-emerald-400'
                      : 'bg-muted-foreground/15',
                )}
              />
            ))}
          </div>
        </div>
        <div className="divide-y">
          {section.fields.map((field) => (
            <FieldRow
              key={field.id}
              field={field}
              value={answers[field.id]}
              disabled={!editable}
              showDeviation={showDeviation}
              originalValue={persisted[field.id]}
              onChange={(value) => setAnswers((current) => ({ ...current, [field.id]: value }))}
            />
          ))}
        </div>
      </section>

      <div className="-mx-4 border-t bg-background px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:mx-0 md:rounded-2xl md:border md:pb-3 md:shadow-sm">
        <div className="flex items-center gap-2">
          <Button variant="outline" className="h-11" disabled={sectionIndex === 0} onClick={() => goSection(sectionIndex - 1)}>
            <ChevronLeft className="h-4 w-4" />
            <span className="hidden sm:inline">이전</span>
          </Button>
          {!isLast && (
            <Button variant="outline" className="h-11 flex-1" onClick={() => goSection(sectionIndex + 1)}>
              다음: {line.sections[sectionIndex + 1]?.title} <ChevronRight className="ml-1 h-4 w-4" />
            </Button>
          )}
          <Button variant="ghost" className="hidden h-11 md:inline-flex" onClick={onCancel}>취소</Button>
          {editable && (
            <Button className={cn('h-11', isLast ? 'flex-1' : 'sm:min-w-36')} disabled={saving} onClick={() => void save()}>
              {saving ? '저장 중...' : editing ? '수정 저장' : '저장'}
            </Button>
          )}
        </div>
      </div>
    </div>
  )
}

export function ProgressRing({ value }: { value: number }) {
  const radius = 20
  const circumference = 2 * Math.PI * radius
  const done = value >= 1
  return (
    <span className="relative grid size-14 shrink-0 place-items-center">
      <svg viewBox="0 0 48 48" className="absolute inset-0 -rotate-90">
        <circle cx="24" cy="24" r={radius} fill="none" strokeWidth="5" className="stroke-muted" />
        <circle
          cx="24"
          cy="24"
          r={radius}
          fill="none"
          strokeWidth="5"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - Math.min(1, value))}
          className={cn('transition-[stroke-dashoffset] duration-500', done ? 'stroke-emerald-500' : 'stroke-violet-500')}
        />
      </svg>
      <span className={cn('text-xs font-bold tabular-nums', done && 'text-emerald-600 dark:text-emerald-400')}>
        {done ? <Check className="size-5" /> : `${Math.round(value * 100)}%`}
      </span>
    </span>
  )
}

export function FieldRow({
  field,
  value,
  onChange,
  disabled,
  originalValue,
  showDeviation = false,
}: {
  field: ProcessFieldSpec
  value: ProcessAnswer
  onChange: (value: ProcessAnswer) => void
  disabled?: boolean
  originalValue?: ProcessAnswer
  showDeviation?: boolean
}) {
  const rangeHint = numberRangeHint(field)
  const out = showDeviation && isOutOfRange(field, value, true)
  const answered = countFilled({ [field.id]: value }, [field]) > 0
  const showOriginal =
    showDeviation
    && field.type === 'number'
    && typeof originalValue === 'number'
    && !Number.isNaN(originalValue)
    && (originalValue !== value || isOutOfRange(field, originalValue, true))

  return (
    <div className={cn('px-4 py-4', out && 'bg-rose-50/60 dark:bg-rose-950/20')}>
      <div className="mb-3 flex items-start gap-2">
        <span
          className={cn(
            'mt-0.5 flex h-5 min-w-7 shrink-0 items-center justify-center gap-0.5 rounded-md px-1 text-[11px] font-bold tabular-nums',
            answered ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-400' : 'bg-muted text-muted-foreground',
          )}
        >
          {answered && <Check className="size-3" />}
          {field.no}
        </span>
        <div className="min-w-0">
          <p className="text-[15px] font-semibold leading-snug">{field.label}</p>
          {rangeHint && <p className="mt-0.5 text-xs text-muted-foreground">{rangeHint}</p>}
          {field.hint && <p className="mt-0.5 text-xs text-muted-foreground">{field.hint}</p>}
        </div>
      </div>

      {field.type === 'choice' ? (
        <>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {(field.options ?? []).map((choice) => {
            const multiple = choiceAllowsMultiple(field)
            const picked = multiple ? splitChoiceAnswer(value).includes(choice) : value === choice
            return (
            <button
              key={choice}
              type="button"
              disabled={disabled}
              onClick={() => {
                if (!multiple) {
                  onChange(choice)
                  return
                }
                const current = splitChoiceAnswer(value)
                const next = current.includes(choice) ? current.filter((item) => item !== choice) : [...current, choice]
                const ordered = (field.options ?? []).filter((option) => next.includes(option))
                onChange(joinChoiceAnswer(ordered))
              }}
              className={cn(
                'h-12 truncate rounded-xl border px-3 text-sm font-semibold transition-colors',
                picked
                  ? 'border-violet-600 bg-violet-600 text-white shadow-sm dark:border-violet-500 dark:bg-violet-500'
                  : 'bg-background hover:bg-muted/50',
              )}
            >
              {choice}
            </button>
            )
          })}
        </div>
        {choiceAllowsMultiple(field) ? (
          <p className="mt-2 text-xs text-muted-foreground">여러 품목을 고를 수 있습니다. 다시 누르면 해제됩니다.</p>
        ) : null}
        </>
      ) : field.type === 'yesno' ? (
        <div className="grid grid-cols-2 gap-2 sm:max-w-sm">
          {(['yes', 'no'] as const).map((choice) => (
            <button
              key={choice}
              type="button"
              disabled={disabled}
              onClick={() => onChange(choice)}
              className={cn(
                'flex h-12 items-center justify-center gap-1.5 rounded-xl border text-sm font-bold transition-colors',
                value === choice
                  ? choice === 'yes'
                    ? 'border-emerald-600 bg-emerald-600 text-white shadow-sm'
                    : 'border-rose-600 bg-rose-600 text-white shadow-sm'
                  : 'bg-background text-muted-foreground hover:bg-muted/50',
              )}
            >
              {choice === 'yes' ? <><Check className="size-4" /> Yes</> : <><X className="size-4" /> No</>}
            </button>
          ))}
        </div>
      ) : (
        <div className="flex items-center gap-2 sm:max-w-sm">
          <Input
            type="number"
            step="any"
            inputMode="decimal"
            disabled={disabled}
            aria-invalid={out || undefined}
            className={cn('h-12 text-lg font-semibold tabular-nums', out && 'border-rose-400 focus-visible:ring-rose-300')}
            value={value === '' ? '' : typeof value === 'number' ? value : ''}
            onChange={(event) => onChange(event.target.value === '' ? '' : Number(event.target.value))}
            placeholder={field.target != null ? String(field.target) : '값 입력'}
          />
          {field.unit && <span className="w-10 shrink-0 text-sm font-semibold text-muted-foreground">{field.unit}</span>}
        </div>
      )}
      {showOriginal && (
        <p className="mt-2 text-xs text-muted-foreground tabular-nums">
          원본 {originalValue}{field.unit ? ` ${field.unit}` : ''}
        </p>
      )}
      {out && (
        <p className="mt-2 flex items-center gap-1 text-xs font-semibold text-rose-600 dark:text-rose-400">
          <TriangleAlert className="size-3.5" /> 기준 범위를 벗어났습니다. 값을 다시 확인해주세요.
        </p>
      )}
    </div>
  )
}
