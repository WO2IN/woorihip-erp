'use client'

import { useEffect, useState, useTransition, type FormEvent } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { CalendarDays, CalendarRange, ChevronRight, MapPin, MessageSquareText, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { useAuth } from '@/components/auth/auth-context'
import { DashboardStats } from '@/lib/dashboard-stats'
import { cn } from '@/lib/utils'
import { confirmModal } from '@/components/shared/confirm-modal'
import { CARD, CardHeader, EmptyState } from '@/components/dashboard/home-board-shared'

type AbsenceKind = '연차' | '반차' | '출장'

type AbsenceRow = {
  id: string
  name: string
  start: string
  end: string
  kind: AbsenceKind
  place?: string
  reason?: string
  manual?: boolean
}

function temporaryAbsences(): AbsenceRow[] {
  const day = (offset: number) => {
    const date = new Date()
    date.setDate(date.getDate() + offset)
    const month = String(date.getMonth() + 1).padStart(2, '0')
    const dateOfMonth = String(date.getDate()).padStart(2, '0')
    return `${date.getFullYear()}-${month}-${dateOfMonth}`
  }
  return [
    { id: 'temp-leave-1', name: '홍길동', start: day(0), end: day(2), kind: '연차' },
    { id: 'temp-trip-1', name: '김민준', start: day(1), end: day(3), kind: '출장', place: '부산', reason: '고객사 품질 회의' },
    { id: 'temp-leave-2', name: '이서연', start: day(4), end: day(4), kind: '반차' },
    { id: 'temp-trip-2', name: '박서준', start: day(6), end: day(8), kind: '출장', place: '창원', reason: '설비 점검 지원' },
  ]
}

/** 목록용 짧은 기간. 2026-11-24 ~ 2026-11-27 → 11.24~11.27 */
function shortPeriod(start: string, end: string) {
  const label = (value: string) => {
    const digits = String(value ?? '').replace(/\D/g, '')
    if (digits.length < 8) return value
    return `${digits.slice(4, 6)}.${digits.slice(6, 8)}`
  }
  return start === end ? label(start) : `${label(start)}~${label(end)}`
}

function daysInclusive(start: string, end: string) {
  const toDate = (value: string) => {
    const digits = String(value ?? '').replace(/\D/g, '')
    return new Date(Number(digits.slice(0, 4)), Number(digits.slice(4, 6)) - 1, Number(digits.slice(6, 8)))
  }
  const diff = Math.round((toDate(end).getTime() - toDate(start).getTime()) / 86_400_000)
  return Math.max(1, diff + 1)
}

function leavePeriod(start: string, end: string) {
  const label = (value: string) => {
    const digits = String(value ?? '').replace(/\D/g, '')
    if (digits.length < 8) return value
    return `${Number(digits.slice(4, 6))}월 ${Number(digits.slice(6, 8))}일`
  }
  return start === end ? label(start) : `${label(start)} – ${label(end)}`
}


export function AbsenceBoard({ leaves, today }: { leaves: DashboardStats['absence']['leaves']; today: string }) {
  const { user } = useAuth()
  const isAdmin = user?.role === 'admin'
  const router = useRouter()
  const [, startTransition] = useTransition()
  const [detail, setDetail] = useState<AbsenceRow | null>(null)
  const [registering, setRegistering] = useState(false)
  const [removeError, setRemoveError] = useState('')
  const [removing, setRemoving] = useState(false)
  const rows: AbsenceRow[] = [
    ...temporaryAbsences(),
    ...leaves.map((row) => ({ ...row, kind: row.leaveType })),
  ]
  const todayKey = today.replace(/\D/g, '')
  const dayKey = (value: string) => String(value ?? '').replace(/\D/g, '').slice(0, 8)
  const ongoing = (row: AbsenceRow) => dayKey(row.start) <= todayKey && todayKey <= dayKey(row.end)
  const refresh = () => startTransition(() => router.refresh())

  async function removeManual(row: AbsenceRow) {
    if (!(await confirmModal({ title: '기록을 삭제할까요?', description: `${row.name} ${row.kind}`, confirmLabel: '삭제', destructive: true }))) return
    setRemoving(true)
    setRemoveError('')
    try {
      const response = await fetch(`/api/absences/${row.id}`, { method: 'DELETE' })
      if (!response.ok) {
        const body = await response.json().catch(() => null)
        setRemoveError(body?.error ?? '기록을 삭제하지 못했습니다.')
        return
      }
      setDetail(null)
      refresh()
    } finally {
      setRemoving(false)
    }
  }

  return (
    <article aria-label="출장/휴가" className={CARD}>
      <CardHeader tone="blue" icon={<CalendarDays className="h-4 w-4" />} title="출장/휴가" count={rows.length}>
        {isAdmin && (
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
        <Link href="/approvals" className="flex items-center gap-0.5 text-xs font-semibold text-white/90 hover:text-white hover:underline">
          결재<ChevronRight className="h-3.5 w-3.5" />
        </Link>
      </CardHeader>
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto p-3 [scrollbar-width:none] [&::-webkit-scrollbar]:!hidden">
        {rows.length === 0 ? (
          <EmptyState tone="blue" icon={<CalendarDays className="h-5 w-5" />} title="등록된 출장·휴가가 없습니다." />
        ) : (
          <ul className="space-y-1.5">
            {rows.map((row) => {
              const isTrip = row.kind === '출장'
              const clickable = isTrip || row.manual === true
              return (
                <li key={row.id}>
                  <button
                    type="button"
                    onPointerDown={(event) => event.stopPropagation()}
                    onClick={() => clickable && setDetail(row)}
                    className={cn(
                      'flex w-full min-w-0 items-center gap-2 rounded-md border border-sky-200 bg-sky-50/80 px-3 py-2 text-left text-[13px] text-slate-800 dark:border-sky-500/25 dark:bg-sky-950/30 dark:text-slate-100',
                      clickable ? 'cursor-pointer hover:bg-sky-100/80 dark:hover:bg-sky-900/40' : 'cursor-default',
                    )}
                  >
                    <span className={cn('shrink-0 font-semibold', isTrip ? 'text-orange-700 dark:text-orange-300' : 'text-emerald-700 dark:text-emerald-300')}>
                      {isTrip ? '[출장]' : '[휴가]'}
                    </span>
                    <span className="shrink-0 font-medium">{row.name}</span>
                    <span className="shrink-0 tabular-nums text-slate-500 dark:text-slate-400">{shortPeriod(row.start, row.end)}</span>
                    <span className="min-w-0 flex-1 truncate text-slate-600 dark:text-slate-300">{isTrip ? row.place : row.kind}</span>
                    {ongoing(row) && (
                      <span className="flex shrink-0 items-center gap-1 text-[11px] font-semibold text-blue-600 dark:text-blue-300">
                        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-blue-500" />
                        진행 중
                      </span>
                    )}
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </div>

      <Dialog open={detail != null} onOpenChange={(open) => { if (!open) { setDetail(null); setRemoveError('') } }}>
        <DialogContent overlayClassName="!z-[70]" className="!z-[80] sm:max-w-md">
          {detail && (() => {
            const isTripDetail = detail.kind === '출장'
            const days = daysInclusive(detail.start, detail.end)
            const live = ongoing(detail)
            const accent = isTripDetail
              ? { band: 'from-orange-50 via-white to-white dark:from-orange-500/15 dark:via-slate-900 dark:to-slate-900', chip: 'bg-orange-100 text-orange-700 ring-orange-200 dark:bg-orange-500/20 dark:text-orange-200 dark:ring-orange-500/40', icon: 'bg-orange-100 text-orange-600 dark:bg-orange-500/20 dark:text-orange-300' }
              : { band: 'from-emerald-50 via-white to-white dark:from-emerald-500/15 dark:via-slate-900 dark:to-slate-900', chip: 'bg-emerald-100 text-emerald-700 ring-emerald-200 dark:bg-emerald-500/20 dark:text-emerald-200 dark:ring-emerald-500/40', icon: 'bg-emerald-100 text-emerald-600 dark:bg-emerald-500/20 dark:text-emerald-300' }
            return (
              <>
                <DialogHeader className="sr-only">
                  <DialogTitle>{detail.name} {detail.kind}</DialogTitle>
                  <DialogDescription>{detail.manual ? '관리자가 직접 등록한 기록입니다.' : '출장 상세 내용입니다.'}</DialogDescription>
                </DialogHeader>
                <div className={cn('mt-6 rounded-2xl bg-gradient-to-b p-4 ring-1 ring-slate-200/70 dark:ring-slate-700', accent.band)}>
                  <div className="flex items-center gap-2">
                    <span className={cn('rounded-md px-2 py-0.5 text-[11px] font-bold ring-1', accent.chip)}>{detail.kind}</span>
                    {detail.manual && <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600 ring-1 ring-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-600">직접 등록</span>}
                    {live && (
                      <span className="ml-auto flex items-center gap-1 text-[11px] font-semibold text-blue-600 dark:text-blue-300">
                        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-blue-500" />
                        진행 중
                      </span>
                    )}
                  </div>
                  <p className="mt-3 text-xl font-bold tracking-tight text-slate-900 dark:text-white">{detail.name}</p>
                  <p className="mt-0.5 text-sm text-muted-foreground">
                    {isTripDetail ? '출장' : '휴가'} · 총 <span className="font-semibold text-slate-700 dark:text-slate-200">{days}일</span>
                  </p>
                </div>
                <dl className="mt-4 space-y-2.5">
                  <div className="flex items-start gap-3 rounded-xl border px-3.5 py-3">
                    <span className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-lg', accent.icon)}><CalendarRange className="h-4 w-4" /></span>
                    <div className="min-w-0">
                      <dt className="text-xs font-semibold text-muted-foreground">기간</dt>
                      <dd className="mt-0.5 text-sm font-semibold tabular-nums text-slate-900 dark:text-white">{leavePeriod(detail.start, detail.end)}</dd>
                    </div>
                  </div>
                  {isTripDetail && (
                    <div className="flex items-start gap-3 rounded-xl border px-3.5 py-3">
                      <span className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-lg', accent.icon)}><MapPin className="h-4 w-4" /></span>
                      <div className="min-w-0">
                        <dt className="text-xs font-semibold text-muted-foreground">출장지</dt>
                        <dd className="mt-0.5 text-sm font-semibold text-slate-900 dark:text-white">{detail.place || '미정'}</dd>
                      </div>
                    </div>
                  )}
                  <div className="flex items-start gap-3 rounded-xl border px-3.5 py-3">
                    <span className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-lg', accent.icon)}><MessageSquareText className="h-4 w-4" /></span>
                    <div className="min-w-0">
                      <dt className="text-xs font-semibold text-muted-foreground">사유</dt>
                      <dd className={cn('mt-0.5 text-sm font-medium', detail.reason ? 'text-slate-900 dark:text-white' : 'text-muted-foreground')}>{detail.reason || '등록된 사유가 없습니다.'}</dd>
                    </div>
                  </div>
                </dl>
              {removeError && <p className="mt-3 text-sm font-medium text-rose-600 dark:text-rose-300">{removeError}</p>}
              {isAdmin && detail.manual && (
                <div className="mt-4 flex justify-end border-t pt-4">
                  <Button type="button" variant="destructive" disabled={removing} onClick={() => removeManual(detail)}>
                    {removing ? '삭제 중…' : '기록 삭제'}
                  </Button>
                </div>
              )}
              </>
            )
          })()}
        </DialogContent>
      </Dialog>

      <AbsenceForm
        open={registering}
        today={today}
        onOpenChange={setRegistering}
        onSaved={() => { setRegistering(false); refresh() }}
      />
    </article>
  )
}

const ABSENCE_KINDS = ['출장', '연차', '반차'] as const

function AbsenceForm({ open, today, onOpenChange, onSaved }: { open: boolean; today: string; onOpenChange: (open: boolean) => void; onSaved: () => void }) {
  const [kind, setKind] = useState<(typeof ABSENCE_KINDS)[number]>('출장')
  const [name, setName] = useState('')
  const [start, setStart] = useState(today)
  const [end, setEnd] = useState(today)
  const [place, setPlace] = useState('')
  const [reason, setReason] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  // 열 때마다 입력값을 초기화하고 기준 날짜를 오늘로 맞춘다.
  useEffect(() => {
    if (!open) return
    setKind('출장')
    setName('')
    setStart(today)
    setEnd(today)
    setPlace('')
    setReason('')
    setError('')
  }, [open, today])

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (saving) return
    setSaving(true)
    setError('')
    try {
      const response = await fetch('/api/absences', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind, name, start, end, place, reason }),
      })
      const body = await response.json().catch(() => null)
      if (!response.ok) {
        setError(body?.error ?? '기록을 등록하지 못했습니다.')
        return
      }
      onSaved()
    } catch {
      setError('기록을 등록하지 못했습니다.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent overlayClassName="!z-[70]" className="!z-[80] sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-lg font-bold">출장/휴가 등록</DialogTitle>
          <DialogDescription>결재 없이 바로 등록됩니다.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-1.5">
            <span className="text-xs font-semibold text-muted-foreground">구분</span>
            <div className="grid grid-cols-3 gap-2">
              {ABSENCE_KINDS.map((item) => (
                <button
                  key={item}
                  type="button"
                  aria-pressed={kind === item}
                  onClick={() => setKind(item)}
                  className={cn(
                    'rounded-lg border px-3 py-2 text-sm font-semibold transition-colors',
                    kind === item ? 'border-blue-500 bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-200' : 'text-muted-foreground hover:bg-slate-50 dark:hover:bg-slate-800',
                  )}
                >
                  {item}
                </button>
              ))}
            </div>
          </div>
          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-muted-foreground">이름</span>
            <Input value={name} onChange={(event) => setName(event.target.value)} maxLength={20} placeholder="예) 홍길동" autoFocus />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-muted-foreground">시작일</span>
              <Input type="date" value={start} onChange={(event) => { setStart(event.target.value); if (event.target.value > end) setEnd(event.target.value) }} />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-muted-foreground">종료일</span>
              <Input type="date" value={end} min={start} onChange={(event) => setEnd(event.target.value)} />
            </label>
          </div>
          {kind === '출장' && (
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-muted-foreground">출장지</span>
              <Input value={place} onChange={(event) => setPlace(event.target.value)} maxLength={40} placeholder="예) 부산" />
            </label>
          )}
          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-muted-foreground">사유 (선택)</span>
            <Input value={reason} onChange={(event) => setReason(event.target.value)} maxLength={200} placeholder="예) 고객사 방문" />
          </label>
          {error && <p className="text-sm font-medium text-rose-600 dark:text-rose-300">{error}</p>}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>취소</Button>
            <Button type="submit" disabled={saving || !name.trim()}>{saving ? '등록 중…' : '등록'}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
