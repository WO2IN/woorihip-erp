'use client'

import { useCallback, useEffect, useState, type FormEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import Link from 'next/link'
import { Check, CircleCheck, ChevronLeft, ChevronRight, ListTodo, Plus, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { useAuth } from '@/components/auth/auth-context'
import { DashboardStats } from '@/lib/dashboard-stats'
import { FloorTask } from '@/lib/my-tasks'
import { MANUAL_TASK_MEMO_MAX, MANUAL_TASK_TITLE_MAX, type ManualTask } from '@/lib/manual-tasks'
import { cn } from '@/lib/utils'
import { confirmModal } from '@/components/shared/confirm-modal'
import { BADGE, CARD, CardHeader, EmptyState, num, type BadgeTone } from '@/components/dashboard/home-board-shared'

type TaskRow = { id: string; label: string; text: string; count: string; href: string; tone: BadgeTone }

function MyTaskBoard({ tasks: initial, readOnly }: { tasks: FloorTask[]; readOnly: boolean }) {
  const [tasks, setTasks] = useState(initial)
  useEffect(() => {
    setTasks(initial)
  }, [initial])
  const doneCount = tasks.filter((task) => task.done).length

  const setDone = (key: string, done: boolean) =>
    setTasks((prev) => prev.map((row) => (row.key === key ? { ...row, done } : row)))

  const toggle = async (task: FloorTask) => {
    if (readOnly) return
    const next = !task.done
    setDone(task.key, next)
    try {
      const res = await fetch('/api/my-tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: task.key, done: next }),
      })
      if (!res.ok) setDone(task.key, !next)
    } catch {
      setDone(task.key, !next)
    }
  }

  return (
    <article aria-label="업무대기" className={CARD}>
      <CardHeader tone="orange" icon={<ListTodo className="h-4 w-4" />} title="업무대기">
        {readOnly ? (
          <span className="text-xs font-semibold text-muted-foreground">지난 날짜 · 읽기 전용</span>
        ) : tasks.length > 0 ? (
          <span className="flex items-center gap-2 text-xs font-semibold tabular-nums text-muted-foreground">
            <span className="h-1.5 w-16 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
              <span
                className={cn('block h-full rounded-full transition-all duration-500', doneCount === tasks.length ? 'bg-emerald-500' : 'bg-orange-400')}
                style={{ width: `${Math.round((doneCount / tasks.length) * 100)}%` }}
              />
            </span>
            완료 {doneCount}/{tasks.length}
          </span>
        ) : null}
      </CardHeader>
      {tasks.length === 0 ? (
        <EmptyState tone="green" icon={<CircleCheck className="h-5 w-5" />} title="오늘 배정된 업무가 없습니다." />
      ) : (
        <PagedList
          items={tasks}
          getKey={(task) => task.key}
          render={(task) => (
            <div className="flex items-center gap-2.5 rounded-md border border-slate-200 bg-slate-50/80 px-3 py-2 text-[13px] dark:border-slate-700 dark:bg-slate-900/40">
              <button
                type="button"
                role="checkbox"
                aria-checked={task.done}
                aria-label={`${task.label} ${task.done ? '대기로 되돌리기' : '완료 처리'}`}
                disabled={readOnly}
                onPointerDown={(event) => event.stopPropagation()}
                onClick={() => toggle(task)}
                className={cn(
                  'flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors',
                  readOnly && 'cursor-default',
                  task.done ? 'border-emerald-500 bg-emerald-500 text-white' : 'border-slate-300 bg-white hover:border-blue-400 dark:border-slate-500 dark:bg-slate-800',
                )}
              >
                {task.done && <Check className="h-3 w-3" strokeWidth={3} />}
              </button>
              <Link
                href={task.href}
                onPointerDown={(event) => event.stopPropagation()}
                className={cn(
                  'min-w-0 flex-1 truncate font-medium',
                  task.done ? 'text-slate-400 line-through dark:text-slate-500' : 'text-slate-800 dark:text-slate-100',
                )}
              >
                {task.label}
              </Link>
              <span className="shrink-0 tabular-nums text-slate-500 dark:text-slate-400">{task.detail}</span>
              <span className={cn('shrink-0 rounded px-1.5 py-0.5 text-[11px] font-semibold ring-1', task.done ? BADGE.green : BADGE.orange)}>
                {task.done ? '완료' : '대기'}
              </span>
            </div>
          )}
        />
      )}
    </article>
  )
}

type TaskItem = { kind: 'manual'; task: ManualTask } | { kind: 'auto'; row: TaskRow }

export function TaskBoard({ data, myTasks, readOnly }: { data: DashboardStats; myTasks?: FloorTask[] | null; readOnly: boolean }) {
  const { user } = useAuth()
  const [manual, setManual] = useState<ManualTask[]>([])
  const [registering, setRegistering] = useState(false)
  const [manualError, setManualError] = useState('')
  const isFloorView = Boolean(myTasks)
  const canRegister = Boolean(user) && user?.role !== 'viewer'

  const loadManual = useCallback(async () => {
    try {
      const response = await fetch('/api/manual-tasks', { cache: 'no-store' })
      if (!response.ok) return
      const body = await response.json()
      setManual(Array.isArray(body?.data) ? body.data : [])
    } catch {
      // 네트워크 오류면 기존 목록을 그대로 둔다.
    }
  }, [])

  useEffect(() => {
    if (!isFloorView) loadManual()
  }, [isFloorView, loadManual])

  async function completeManual(task: ManualTask) {
    setManual((prev) => prev.filter((item) => item.id !== task.id))
    setManualError('')
    try {
      const response = await fetch(`/api/manual-tasks/${task.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ done: true }),
      })
      if (!response.ok) {
        setManualError('업무를 완료 처리하지 못했습니다.')
        loadManual()
      }
    } catch {
      setManualError('업무를 완료 처리하지 못했습니다.')
      loadManual()
    }
  }

  async function removeManual(task: ManualTask) {
    if (!(await confirmModal({ title: '업무를 삭제할까요?', description: `"${task.title}"`, confirmLabel: '삭제', destructive: true }))) return
    setManualError('')
    try {
      const response = await fetch(`/api/manual-tasks/${task.id}`, { method: 'DELETE' })
      if (!response.ok) {
        const body = await response.json().catch(() => null)
        setManualError(body?.error ?? '업무를 삭제하지 못했습니다.')
        return
      }
      setManual((prev) => prev.filter((item) => item.id !== task.id))
    } catch {
      setManualError('업무를 삭제하지 못했습니다.')
    }
  }

  if (myTasks) return <MyTaskBoard tasks={myTasks} readOnly={readOnly} />
  const showQuality = user?.role === 'admin'
  const missing = data.today.missing
  const missingBy = (kind: string) => missing.filter((item) => item.kind === kind).length
  const customerOpen = data.quality.customerNc.not_started + data.quality.customerNc.in_progress
  const processOpen = data.quality.processNc.not_started + data.quality.processNc.in_progress
  const flowOpen = data.process.views.flow.open
  const longStock = data.process.stockLong

  const candidates: (TaskRow & { n: number })[] = [
    { id: 'miss-daily', label: '점검', text: '설비 일상점검 미점검', n: missingBy('설비'), count: '', href: '/checksheets/daily', tone: 'orange' },
    { id: 'miss-5s', label: '점검', text: '3정 5S 미점검', n: missingBy('5S'), count: '', href: '/checksheets/5s', tone: 'orange' },
    { id: 'miss-temp', label: '점검', text: '온·습도 미점검', n: missingBy('온습도'), count: '', href: '/checksheets/temp-humidity', tone: 'orange' },
    { id: 'nc-customer', label: '부적합', text: '고객 부적합 미결', n: customerOpen, count: '', href: '/quality/nonconformity', tone: 'rose' },
    { id: 'nc-process', label: '부적합', text: '공정 부적합 미결', n: processOpen, count: '', href: '/quality/nonconformity', tone: 'rose' },
    { id: 'flow', label: '입출고', text: '진행 중인 입고·이력·출하', n: flowOpen, count: '', href: '/shipment/doc-flow', tone: 'blue' },
    { id: 'stock', label: '재고', text: '장기 재고 품목 (30일+)', n: longStock, count: '', href: '/shipment?tab=stock', tone: 'violet' },
  ]
  const rows = candidates
    .filter((row) => row.n > 0 && (showQuality || !row.id.startsWith('nc-')))
    .map((row) => ({ ...row, count: `${num(row.n)}${row.id === 'stock' ? '종' : '건'}` }))

  const items: TaskItem[] = [
    ...manual.map((task): TaskItem => ({ kind: 'manual', task })),
    ...rows.map((row): TaskItem => ({ kind: 'auto', row })),
  ]

  return (
    <>
      <article aria-label="업무대기" className={CARD}>
        <CardHeader tone="orange" icon={<ListTodo className="h-4 w-4" />} title="업무대기" count={items.length}>
          {canRegister && (
            <button
              type="button"
              onPointerDown={(event) => event.stopPropagation()}
              onClick={() => setRegistering(true)}
              className="inline-flex items-center gap-1 rounded-lg border bg-card px-2.5 py-1 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Plus className="h-3.5 w-3.5" />
              등록
            </button>
          )}
        </CardHeader>
        {items.length === 0 ? (
          <EmptyState tone="green" icon={<CircleCheck className="h-5 w-5" />} title="처리 대기 중인 업무가 없습니다." hint="오늘 할 일을 모두 마쳤어요." />
        ) : (
          <PagedList
            items={items}
            getKey={(item) => (item.kind === 'manual' ? `manual-${item.task.id}` : `auto-${item.row.id}`)}
            render={(item) => {
              if (item.kind === 'manual') {
                const task = item.task
                const canDelete = user?.role === 'admin' || task.createdById === user?.id
                return (
                  <div className="flex items-center gap-2.5 rounded-md border border-slate-200 bg-white px-3 py-2 text-[13px] dark:border-slate-700 dark:bg-slate-900/40">
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={false}
                      aria-label={`${task.title} 완료 처리`}
                      disabled={!canRegister}
                      onPointerDown={(event) => event.stopPropagation()}
                      onClick={() => completeManual(task)}
                      className="flex h-4 w-4 shrink-0 items-center justify-center rounded border border-slate-300 bg-white transition-colors hover:border-blue-400 disabled:cursor-default dark:border-slate-500 dark:bg-slate-800"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium text-slate-800 dark:text-slate-100">{task.title}</p>
                      {task.memo && <p className="truncate text-[11px] text-muted-foreground">{task.memo}</p>}
                    </div>
                    <span className="shrink-0 text-[11px] text-muted-foreground">{task.createdBy}</span>
                    <span className={cn('shrink-0 rounded px-1.5 py-0.5 text-[11px] font-semibold ring-1', BADGE.blue)}>직접</span>
                    {canDelete && (
                      <button
                        type="button"
                        aria-label={`${task.title} 삭제`}
                        onPointerDown={(event) => event.stopPropagation()}
                        onClick={() => removeManual(task)}
                        className="flex h-5 w-5 shrink-0 items-center justify-center rounded text-slate-400 hover:bg-slate-100 hover:text-rose-600 dark:hover:bg-slate-800"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                )
              }
              const row = item.row
              return (
                <Link
                  href={row.href}
                  onPointerDown={(event) => event.stopPropagation()}
                  className="group flex items-center gap-2 rounded-md border border-slate-200 bg-slate-50/80 px-3 py-2 text-[13px] transition-colors hover:border-blue-300 hover:bg-blue-50/60 dark:border-slate-700 dark:bg-slate-900/40 dark:hover:border-blue-500/40 dark:hover:bg-blue-950/30"
                >
                  <span className={cn('shrink-0 rounded px-1.5 py-0.5 text-[11px] font-semibold ring-1', BADGE[row.tone])}>{row.label}</span>
                  <span className="min-w-0 flex-1 truncate text-slate-800 dark:text-slate-100">{row.text}</span>
                  <span className="shrink-0 font-bold tabular-nums text-slate-900 dark:text-white">{row.count}</span>
                  <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-300 transition-transform group-hover:translate-x-0.5 group-hover:text-blue-500 dark:text-slate-600" />
                </Link>
              )
            }}
          />
        )}
        {manualError && <p className="px-3 pb-3 text-xs font-medium text-rose-600 dark:text-rose-300">{manualError}</p>}
      </article>
      <ManualTaskForm
        open={registering}
        onOpenChange={setRegistering}
        onSaved={() => {
          setRegistering(false)
          loadManual()
        }}
      />
    </>
  )
}

function ManualTaskForm({ open, onOpenChange, onSaved }: { open: boolean; onOpenChange: (open: boolean) => void; onSaved: () => void }) {
  const [title, setTitle] = useState('')
  const [memo, setMemo] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  // 열 때마다 입력값을 비운다.
  useEffect(() => {
    if (!open) return
    setTitle('')
    setMemo('')
    setError('')
  }, [open])

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (saving) return
    setSaving(true)
    setError('')
    try {
      const response = await fetch('/api/manual-tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title, memo }),
      })
      const body = await response.json().catch(() => null)
      if (!response.ok) {
        setError(body?.error ?? '업무를 등록하지 못했습니다.')
        return
      }
      onSaved()
    } catch {
      setError('업무를 등록하지 못했습니다.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent overlayClassName="!z-[70]" className="!z-[80] sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-lg font-bold">업무 등록</DialogTitle>
          <DialogDescription>완료 체크 전까지 업무대기에 남아 있습니다.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-muted-foreground">업무 내용</span>
            <Input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={MANUAL_TASK_TITLE_MAX} placeholder="예) 고객사 샘플 발송 확인" autoFocus />
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-muted-foreground">메모 (선택)</span>
            <Input value={memo} onChange={(event) => setMemo(event.target.value)} maxLength={MANUAL_TASK_MEMO_MAX} placeholder="예) 오후 3시까지" />
          </label>
          {error && <p className="text-sm font-medium text-rose-600 dark:text-rose-300">{error}</p>}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>취소</Button>
            <Button type="submit" disabled={saving || !title.trim()}>{saving ? '등록 중…' : '등록'}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}

const TASK_PAGE_SIZE = 5

// 업무대기 목록을 5개씩 나눠 보여주고 이전/다음 페이지로 넘긴다.
function PagedList<T>({ items, getKey, render }: { items: T[]; getKey: (item: T) => string; render: (item: T) => ReactNode }) {
  const [page, setPage] = useState(0)
  const pageCount = Math.max(1, Math.ceil(items.length / TASK_PAGE_SIZE))
  const current = Math.min(page, pageCount - 1)
  const visible = items.slice(current * TASK_PAGE_SIZE, (current + 1) * TASK_PAGE_SIZE)
  const stop = (event: ReactPointerEvent<HTMLButtonElement>) => event.stopPropagation()
  const navClass = 'flex h-6 w-6 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-slate-100 hover:text-slate-900 disabled:opacity-30 disabled:hover:bg-transparent dark:hover:bg-slate-800 dark:hover:text-white'
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <ul className="flex-1 space-y-1.5 p-3">
        {visible.map((item) => (
          <li key={getKey(item)}>{render(item)}</li>
        ))}
      </ul>
      {pageCount > 1 && (
        <div className="flex items-center justify-center gap-2 border-t px-3 py-2">
          <button type="button" aria-label="이전 페이지" disabled={current === 0} onPointerDown={stop} onClick={() => setPage(current - 1)} className={navClass}>
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>
          <span className="text-xs font-semibold tabular-nums text-muted-foreground">{current + 1} / {pageCount}</span>
          <button type="button" aria-label="다음 페이지" disabled={current >= pageCount - 1} onPointerDown={stop} onClick={() => setPage(current + 1)} className={navClass}>
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  )
}
