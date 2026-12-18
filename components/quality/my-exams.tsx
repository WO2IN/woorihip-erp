'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowLeft, ChevronRight } from 'lucide-react'
import { toast } from 'sonner'
import { confirmModal } from '@/components/shared/confirm-modal'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { JSON_HEADERS } from '@/lib/auth-client'
import { EXAM_STATUS_LABEL, assignPaper, type MyExam, type MyExamPaper } from '@/lib/exam-assignment'
import { cn } from '@/lib/utils'

const API = '/api/quality/my-exams'
const CHOICE_MARKS = ['①', '②', '③', '④']
/** 입력 중인 답. 시험 종류마다 쓰는 칸이 다르다. */
type Draft = { choice?: number; value?: string; t?: 'OK' | 'NG'; d?: string }

const draftKey = (exam: MyExam) => `my-exam:${exam.id}:${exam.stage}`
function readDraft(exam: MyExam, count: number): Draft[] {
  try {
    const saved = JSON.parse(localStorage.getItem(draftKey(exam)) ?? 'null')
    if (Array.isArray(saved) && saved.length === count) return saved
  } catch { /* 못 읽으면 빈 답안 */ }
  return Array.from({ length: count }, () => ({}))
}
function writeDraft(exam: MyExam, draft: Draft[] | null) {
  try {
    if (draft) localStorage.setItem(draftKey(exam), JSON.stringify(draft))
    else localStorage.removeItem(draftKey(exam))
  } catch { /* 저장 공간을 못 쓰면 그냥 둔다 */ }
}

const countOf = (paper: MyExamPaper) => (paper.kind === 'measure' ? paper.count : paper.questions.length)
function answered(paper: MyExamPaper, item: Draft) {
  if (paper.kind === 'choice') return item.choice !== undefined
  if (paper.kind === 'measure') return Number(item.value) > 0
  return item.t === 'OK' || (item.t === 'NG' && !!item.d)
}

async function call(body?: unknown) {
  const response = await fetch(API, body ? { method: 'POST', headers: JSON_HEADERS, body: JSON.stringify(body) } : { cache: 'no-store' })
  const json = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(typeof json.error === 'string' ? json.error : '처리하지 못했습니다.')
  return json
}

/** 응시자 화면: 나에게 배정된 시험 목록 → 단계별 응시 → 결과 */
export function MyExams() {
  const [exams, setExams] = useState<MyExam[] | null>(null)
  const [active, setActive] = useState<{ exam: MyExam; paper: MyExamPaper } | null>(null)
  const [done, setDone] = useState<MyExam | null>(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(() => {
    call().then((json) => setExams(json.data)).catch((error: Error) => { toast.error(error.message); setExams((prev) => prev ?? []) })
  }, [])
  useEffect(load, [load])

  const open = async (exam: MyExam) => {
    setBusy(true)
    try {
      const json = await call({ id: exam.id })
      setDone(null)
      setActive({ exam: json.data, paper: json.paper })
    } catch (error) {
      toast.error((error as Error).message)
      load()
    } finally {
      setBusy(false)
    }
  }
  const submit = async (answers: unknown[]) => {
    if (!active) return
    setBusy(true)
    try {
      const json = await call({ id: active.exam.id, stage: active.exam.stage, answers })
      writeDraft(active.exam, null)
      if (json.paper) {
        setActive({ exam: json.data, paper: json.paper })
        toast.success('제출했습니다. 다음 단계를 진행해 주세요.')
      } else {
        setActive(null)
        setDone(json.data)
        load()
      }
    } catch (error) {
      toast.error((error as Error).message)
    } finally {
      setBusy(false)
    }
  }

  if (active) {
    return <ExamStage key={`${active.exam.id}:${active.exam.stage}`} {...active} busy={busy} onBack={() => { setActive(null); load() }} onSubmit={submit} />
  }
  if (!exams) return <p className="py-16 text-center text-sm text-muted-foreground">불러오는 중</p>

  const todo = exams.filter((exam) => exam.status !== 'submitted')
  const finished = exams.filter((exam) => exam.status === 'submitted').sort((a, b) => b.submittedAt.localeCompare(a.submittedAt))
  return (
    <div className="space-y-6">
      {done?.result && (
        <section className={cn('rounded-2xl border p-6 text-center', done.result.passed ? 'border-emerald-300 bg-emerald-50 dark:bg-emerald-500/10' : 'border-rose-300 bg-rose-50 dark:bg-rose-500/10')}>
          <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">{assignPaper(done.paperId)?.title} 제출 완료</p>
          <p className={cn('mt-2 text-3xl font-black', done.result.passed ? 'text-emerald-700 dark:text-emerald-300' : 'text-rose-700 dark:text-rose-300')}>{done.result.verdict}</p>
          <p className="mt-1 text-lg font-bold tabular-nums">{done.result.headline}</p>
          <Button type="button" variant="outline" className="mt-4 h-10" onClick={() => setDone(null)}>확인</Button>
        </section>
      )}
      <section>
        <h2 className="text-base font-bold">봐야 할 시험 <span className="text-sky-700 dark:text-sky-300">{todo.length}</span></h2>
        {todo.length === 0 && <p className="mt-2 rounded-2xl border border-dashed py-12 text-center text-sm text-muted-foreground">배정된 시험이 없습니다.</p>}
        <ul className="mt-2 space-y-2">
          {todo.map((exam) => {
            const paper = assignPaper(exam.paperId)!
            const expired = exam.status === 'expired'
            return (
              <li key={exam.id}>
                <button type="button" disabled={busy || expired} onClick={() => void open(exam)}
                  className="flex w-full items-center gap-3 rounded-2xl border bg-card p-4 text-left shadow-sm hover:border-sky-400 disabled:cursor-not-allowed disabled:opacity-60">
                  <span className="min-w-0 flex-1">
                    <b className="block text-base">{paper.title}</b>
                    <span className="mt-0.5 block text-sm text-muted-foreground">감독 {exam.supervisor}{exam.dueDate && ` · ${exam.dueDate}까지`}</span>
                  </span>
                  <span className={cn('shrink-0 rounded-full px-3 py-1 text-xs font-bold', expired ? 'bg-rose-100 text-rose-700' : exam.status === 'working' ? 'bg-amber-100 text-amber-800' : 'bg-sky-100 text-sky-800')}>
                    {EXAM_STATUS_LABEL[exam.status]}{exam.status === 'working' && paper.stages.length > 1 ? ` ${exam.stage}/${paper.stages.length}` : ''}
                  </span>
                  {!expired && <ChevronRight className="size-5 shrink-0 text-muted-foreground" />}
                </button>
              </li>
            )
          })}
        </ul>
      </section>
      {finished.length > 0 && (
        <section>
          <h2 className="text-base font-bold">본 시험</h2>
          <ul className="mt-2 divide-y rounded-2xl border bg-card">
            {finished.map((exam) => (
              <li key={exam.id} className="flex items-center gap-3 px-4 py-3">
                <span className="min-w-0 flex-1">
                  <b className="block text-sm">{assignPaper(exam.paperId)?.title}</b>
                  <span className="text-xs text-muted-foreground">{new Date(exam.submittedAt).toLocaleDateString('ko-KR')} · {exam.result?.headline}</span>
                </span>
                <span className={cn('shrink-0 text-sm font-bold', exam.result?.passed ? 'text-emerald-700 dark:text-emerald-300' : 'text-rose-700 dark:text-rose-300')}>{exam.result?.verdict}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}

const GUIDE: Record<MyExamPaper['kind'], string> = {
  choice: '알맞은 답을 하나씩 고르세요.',
  measure: '시료 10개를 순서대로 재고 값을 적으세요. 제출하면 이 회차 값은 다시 볼 수 없습니다.',
  visual: '상태를 읽고 OK(양품) / NG(불량)를 고르세요. NG이면 결함 유형도 고릅니다.',
}

function ExamStage({ exam, paper, busy, onBack, onSubmit }: { exam: MyExam; paper: MyExamPaper; busy: boolean; onBack: () => void; onSubmit: (answers: unknown[]) => Promise<void> }) {
  const meta = assignPaper(exam.paperId)!
  const total = countOf(paper)
  const [draft, setDraft] = useState<Draft[]>(() => readDraft(exam, total))
  const items = useRef<(HTMLElement | null)[]>([])
  const topRef = useRef<HTMLDivElement>(null)
  // 다음 단계로 넘어오면 맨 위부터 보인다
  useEffect(() => { topRef.current?.scrollIntoView({ block: 'start' }) }, [])

  const done = draft.filter((item) => answered(paper, item)).length
  const last = exam.stage === meta.stages.length - 1
  const update = (index: number, patch: Draft) => {
    const next = draft.map((item, i) => (i === index ? { ...item, ...patch } : item))
    setDraft(next)
    writeDraft(exam, next)
  }
  const submit = async () => {
    const missing = draft.findIndex((item) => !answered(paper, item))
    if (missing >= 0) {
      items.current[missing]?.scrollIntoView({ block: 'center', behavior: 'smooth' })
      return toast.error(`${missing + 1}번이 비어 있습니다.`)
    }
    const ok = await confirmModal({
      title: `${meta.stages.length > 1 ? meta.stages[exam.stage] : '답안'}을 제출할까요?`,
      description: last ? '제출하면 고칠 수 없고 바로 채점됩니다.' : `제출하면 고칠 수 없고 ${meta.stages[exam.stage + 1]}으로 넘어갑니다.`,
      confirmLabel: '제출',
    })
    if (!ok) return
    await onSubmit(draft.map((item) => (paper.kind === 'choice' ? item.choice : paper.kind === 'measure' ? Number(item.value) : { t: item.t, d: item.t === 'NG' ? item.d : '' })))
  }
  const info = paper.kind === 'choice' ? [] : paper.info
  const cardClass = 'scroll-mt-28 rounded-2xl border bg-card p-4 shadow-sm'

  return (
    <div ref={topRef} className="scroll-mt-4 space-y-3 pb-6">
      <div className="sticky top-0 z-20 rounded-2xl border bg-card p-3 shadow-sm">
        <div className="flex items-center gap-2">
          <Button type="button" variant="ghost" className="size-10 p-0" aria-label="목록으로" onClick={onBack}><ArrowLeft className="size-5" /></Button>
          <p className="min-w-0 flex-1 truncate text-base font-bold">{meta.title}{meta.stages.length > 1 && <span className="ml-2 text-sm font-semibold text-sky-700 dark:text-sky-300">{meta.stages[exam.stage]} ({exam.stage + 1}/{meta.stages.length})</span>}</p>
          <span className="shrink-0 text-sm tabular-nums"><b className="text-sky-700 dark:text-sky-300">{done}</b> / {total}</span>
        </div>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-white/10"><div className="h-full rounded-full bg-sky-600 transition-[width]" style={{ width: `${(done / total) * 100}%` }} /></div>
      </div>

      <div className="rounded-2xl bg-slate-100 px-4 py-3 text-sm break-keep dark:bg-white/5">
        <p>{GUIDE[paper.kind]}</p>
        {info.length > 0 && (
          <dl className="mt-2 grid grid-cols-[5.5rem_minmax(0,1fr)] gap-x-2 gap-y-1">
            {info.map(([label, value]) => <div key={label} className="contents"><dt className="text-muted-foreground">{label}</dt><dd className="font-semibold">{value}</dd></div>)}
          </dl>
        )}
      </div>

      {paper.kind === 'choice' && paper.questions.map((question, index) => (
        <section key={index} ref={(node) => { items.current[index] = node }} className={cardClass}>
          <p className="text-base font-bold break-keep">{index + 1}. {question.prompt}</p>
          <div className="mt-3 space-y-2">
            {question.options.map((option, choice) => {
              const on = draft[index].choice === choice
              return (
                <button key={choice} type="button" aria-pressed={on} onClick={() => update(index, { choice })}
                  className={cn('flex min-h-12 w-full items-center gap-2 rounded-xl border px-3 py-2 text-left text-[15px] break-keep', on ? 'border-sky-600 bg-sky-50 font-bold text-sky-900 dark:bg-sky-500/15 dark:text-sky-100' : 'hover:bg-muted/50')}>
                  <span>{CHOICE_MARKS[choice]}</span><span>{option}</span>
                </button>
              )
            })}
          </div>
        </section>
      ))}

      {paper.kind === 'measure' && (
        <section className={cn(cardClass, 'grid gap-3 sm:grid-cols-2')}>
          {draft.map((item, index) => (
            <label key={index} className="flex items-center gap-3 text-base font-bold">
              <span className="w-16 shrink-0">시료 {index + 1}</span>
              <Input ref={(node) => { items.current[index] = node }} inputMode="decimal" autoComplete="off" className="h-12 bg-background text-right text-lg tabular-nums" value={item.value ?? ''}
                onChange={(event) => { if (/^\d*\.?\d*$/.test(event.target.value)) update(index, { value: event.target.value }) }}
                onKeyDown={(event) => { if (event.key === 'Enter') items.current[index + 1]?.focus() }} />
              <span className="text-sm font-normal text-muted-foreground">μm</span>
            </label>
          ))}
        </section>
      )}

      {paper.kind === 'visual' && paper.questions.map((question, index) => {
        const item = draft[index]
        return (
          <section key={index} ref={(node) => { items.current[index] = node }} className={cardClass}>
            <p className="text-base font-bold break-keep">{index + 1}. {question}</p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              {(['OK', 'NG'] as const).map((judge) => (
                <button key={judge} type="button" aria-pressed={item.t === judge} onClick={() => update(index, { t: judge, ...(judge === 'OK' ? { d: '' } : {}) })}
                  className={cn('h-12 rounded-xl border text-base font-bold', item.t !== judge ? 'hover:bg-muted/50' : judge === 'OK' ? 'border-emerald-600 bg-emerald-600 text-white' : 'border-rose-600 bg-rose-600 text-white')}>
                  {judge}
                </button>
              ))}
            </div>
            {item.t === 'NG' && (
              <div className="mt-3">
                <p className="text-sm font-semibold">결함 유형</p>
                <div className="mt-1.5 grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                  {paper.defects.map((defect) => (
                    <button key={defect.name} type="button" aria-pressed={item.d === defect.name} onClick={() => update(index, { d: defect.name })}
                      className={cn('min-h-12 rounded-xl border px-2.5 py-1.5 text-left break-keep', item.d === defect.name ? 'border-sky-600 bg-sky-50 dark:bg-sky-500/15' : 'hover:bg-muted/50')}>
                      <b className="block text-sm">{defect.name}</b>
                      <span className="block text-xs leading-snug text-muted-foreground">{defect.desc}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </section>
        )
      })}

      <Button type="button" className="h-12 w-full bg-sky-700 text-base font-bold text-white hover:bg-sky-800" disabled={busy} onClick={() => void submit()}>{busy ? '제출 중' : last ? '제출' : `제출하고 ${meta.stages[exam.stage + 1]}으로`}</Button>
    </div>
  )
}
