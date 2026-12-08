'use client'

import { useCallback, useEffect, useState } from 'react'
import { AlertTriangle, Check, Play, RotateCcw } from 'lucide-react'
import { toast } from 'sonner'
import { useAuth } from '@/components/auth/auth-context'
import { confirmModal } from '@/components/shared/confirm-modal'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger } from '@/components/ui/select'
import { JSON_HEADERS } from '@/lib/auth-client'
import { lineName, linesOf } from '@/lib/production-lines'
import { type BarcodeStatus } from '@/lib/trace'
import { cn } from '@/lib/utils'

type WorkCard = {
  id: string
  barcode?: string
  lotNo?: string
  /** 고객(협력업체) 쪽 LOT 번호 */
  customerLot?: string
  rollWeight?: string
  sortOrder?: number
  createdAt?: string
  workStatus?: 'working' | 'done' | ''
  workStartedAt?: string
  workStartedBy?: string
  workDoneAt?: string
  workDoneBy?: string
  floor?: string
  /** 작업한 생산 라인 번호 (0·없음 = 안 고름) */
  workLine?: number
  /** 현장에서 체크한 불량 표시 */
  workDefect?: boolean
  /** 현장 비고 */
  workNote?: string
}

const TIME = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false })
const timeOf = (value?: string) => (value && !Number.isNaN(Date.parse(value)) ? TIME.format(new Date(value)) : '')

/** '1,515 Kg', '100kg' 처럼 적힌 무게에서 숫자만 읽는다. */
function kgOf(value?: string) {
  const match = (value ?? '').replace(/,/g, '').match(/\d+(?:\.\d+)?/)
  return match ? Number(match[0]) : 0
}

const kg = (value: number) => `${value.toLocaleString('ko-KR', { maximumFractionDigits: 1 })} kg`

/**
 * 현장 작업: 이 바코드(입고)의 이력카드(롤) 목록. 롤마다 작업 시작 → 작업 완료를 누르고,
 * 완료한 롤 무게만큼 게이지가 찬다. 모든 롤이 완료되면 서버가 바코드를 출하대기로 넘긴다.
 */
export function WorkPanel({ barcode, status, inboundQuantity, onChanged, embedded = false }: {
  barcode: string
  status: BarcodeStatus
  /** 입고 수량 (예: '300 Kg'). 게이지 100% 기준 */
  inboundQuantity: string
  /** 상태가 바뀐 뒤 제품 이력을 다시 불러온다 */
  onChanged: () => void
  /** 작업 창(모달) 안에 넣을 때: 바깥 테두리와 제목을 뺀다. */
  embedded?: boolean
}) {
  const { user } = useAuth()
  const canWrite = user?.role === 'editor' || user?.role === 'admin'
  const [cards, setCards] = useState<WorkCard[] | null>(null)
  const [busyId, setBusyId] = useState('')
  // 관리자 번호 입력창: 열려 있으면 번호를 받을 함수가 들어 있다.
  const [pinAsk, setPinAsk] = useState<((pin: string | null) => void) | null>(null)
  const [pin, setPin] = useState('')

  const load = useCallback(async () => {
    const response = await fetch(`/api/lot-cards?barcode=${encodeURIComponent(barcode)}`, { cache: 'no-store' })
    const body = await response.json().catch(() => null)
    const rows = Array.isArray(body?.data) ? (body.data as WorkCard[]) : []
    const key = barcode.toUpperCase()
    setCards(rows
      .filter((card) => (card.barcode ?? '').trim().toUpperCase() === key)
      .sort((a, b) => (a.sortOrder ?? 1e9) - (b.sortOrder ?? 1e9) || (a.createdAt ?? '').localeCompare(b.createdAt ?? '')))
  }, [barcode])

  useEffect(() => { void load() }, [load])

  async function chooseLine(card: WorkCard, line: number) {
    setCards((current) => current?.map((item) => (item.id === card.id ? { ...item, workLine: line } : item)) ?? null)
    const response = await fetch('/api/lot-cards/work', { method: 'POST', headers: JSON_HEADERS, body: JSON.stringify({ id: card.id, action: 'line', line }) })
    if (!response.ok) {
      const body = await response.json().catch(() => null)
      toast.error(body?.error ?? '라인을 저장하지 못했습니다.')
      setCards((current) => current?.map((item) => (item.id === card.id ? { ...item, workLine: card.workLine } : item)) ?? null)
    }
  }

  function askPin() {
    return new Promise<string | null>((resolve) => {
      setPin('')
      setPinAsk(() => resolve)
    })
  }

  function closePin(value: string | null) {
    pinAsk?.(value)
    setPinAsk(null)
  }

  /** 작업 API 호출. 서버가 관리자 번호를 달라고 하면(공용 작업자 계정의 지우는 동작) 번호를 받아 한 번 더 보낸다. 취소하면 null. */
  async function post(payload: Record<string, unknown>) {
    const send = (extra: Record<string, unknown> = {}) => fetch('/api/lot-cards/work', { method: 'POST', headers: JSON_HEADERS, body: JSON.stringify({ ...payload, ...extra }) })
    let response = await send()
    let body = await response.json().catch(() => null)
    if (response.status === 403 && body?.needPin) {
      const entered = await askPin()
      if (entered === null) return null
      response = await send({ pin: entered })
      body = await response.json().catch(() => null)
    }
    if (!response.ok) throw new Error(body?.error ?? '작업 상태를 바꾸지 못했습니다.')
    return body
  }

  async function saveMemo(card: WorkCard, memo: { defect?: boolean; note?: string }) {
    if (memo.defect === true) {
      const ok = await confirmModal({ title: '불량으로 체크할까요?', description: `${card.lotNo || '이 롤'}을 불량으로 표시하고 담당자에게 알립니다.`, confirmLabel: '불량 체크', destructive: true })
      if (!ok) return
    }
    setBusyId(card.id)
    try {
      const body = await post({ id: card.id, action: 'memo', ...memo })
      if (!body) return
      setCards((current) => current?.map((item) => (item.id === card.id ? { ...item, ...body.data } : item)) ?? null)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '저장하지 못했습니다.')
    } finally {
      setBusyId('')
    }
  }

  async function act(card: WorkCard, action: 'start' | 'done' | 'reset') {
    if (action === 'start' && !kgOf(card.rollWeight)) {
      const ok = await confirmModal({
        title: '롤 무게가 기입되어 있지 않습니다',
        description: `${card.lotNo || '이 롤'}의 해당 롤 무게가 비어 있어 게이지에 반영되지 않습니다. 작업을 시작하시겠습니까?`,
        confirmLabel: '작업 시작',
      })
      if (!ok) return
    }
    setBusyId(card.id)
    try {
      const body = await post({ id: card.id, action })
      if (!body) return
      setCards((current) => current?.map((item) => (item.id === card.id ? { ...item, ...body.data } : item)) ?? null)
      onChanged()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '작업 상태를 바꾸지 못했습니다.')
    } finally {
      setBusyId('')
    }
  }

  const list = cards ?? []
  const rollTotal = list.reduce((sum, card) => sum + kgOf(card.rollWeight), 0)
  // 입고등록 중량을 100% 로 잡는다. 입고 중량을 읽을 수 없을 때만 롤 무게 합을 쓴다.
  const total = kgOf(inboundQuantity) || rollTotal
  const doneKg = list.filter((card) => card.workStatus === 'done').reduce((sum, card) => sum + kgOf(card.rollWeight), 0)
  const workingKg = list.filter((card) => card.workStatus === 'working').reduce((sum, card) => sum + kgOf(card.rollWeight), 0)
  const doneCount = list.filter((card) => card.workStatus === 'done').length
  const percent = total > 0 ? Math.min(100, (doneKg / total) * 100) : list.length > 0 ? (doneCount / list.length) * 100 : 0
  const workingPercent = total > 0 ? Math.min(100 - percent, (workingKg / total) * 100) : 0
  const allDone = list.length > 0 && doneCount === list.length
  const missingWeight = list.some((card) => !kgOf(card.rollWeight))

  const workingCount = list.filter((card) => card.workStatus === 'working').length
  const stats = [
    { label: '완료', value: doneCount, tone: 'text-emerald-600 dark:text-emerald-400', dot: 'bg-emerald-500' },
    { label: '작업중', value: workingCount, tone: 'text-amber-600 dark:text-amber-400', dot: 'bg-amber-400' },
    { label: '남은 롤', value: list.length - doneCount - workingCount, tone: 'text-slate-700 dark:text-slate-200', dot: 'bg-slate-300 dark:bg-slate-600' },
  ]

  return (
    <section className={cn('min-w-0', !embedded && 'rounded-2xl border bg-card p-4')}>
      {!embedded && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-extrabold text-slate-900 dark:text-white">현장 작업</h3>
            <p className="mt-0.5 text-xs text-muted-foreground">작업할 롤의 이력카드에서 작업 시작 → 작업 완료를 누릅니다.</p>
          </div>
        </div>
      )}

      {/* 요약: 완료 · 작업중 · 남은 롤 + 무게 게이지 */}
      <div className="rounded-2xl border bg-gradient-to-br from-slate-50 to-white p-4 dark:from-white/[0.04] dark:to-transparent">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold text-muted-foreground">진행률</p>
            <p className="mt-0.5 text-3xl font-extrabold tabular-nums text-slate-900 dark:text-white">
              {Math.round(percent)}<span className="ml-0.5 text-lg font-bold text-muted-foreground">%</span>
            </p>
          </div>
          <div className="flex gap-2">
            {stats.map((item) => (
              <div key={item.label} className="min-w-[4.5rem] rounded-xl border bg-white px-3 py-2 text-center dark:bg-white/5">
                <p className="flex items-center justify-center gap-1 text-[11px] font-semibold text-muted-foreground">
                  <span className={cn('h-1.5 w-1.5 rounded-full', item.dot)} />{item.label}
                </p>
                <p className={cn('text-xl font-extrabold tabular-nums', item.tone)}>{item.value}</p>
              </div>
            ))}
          </div>
        </div>
        {/* 게이지: 완료한 롤 무게(초록) + 작업 중인 롤 무게(주황 줄무늬) / 입고 무게 */}
        <div className="mt-3 flex h-3.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
          <div className="h-full bg-emerald-500 transition-all duration-500" style={{ width: `${percent}%` }} />
          <div className="h-full bg-amber-400 bg-[repeating-linear-gradient(45deg,transparent_0_6px,rgba(255,255,255,0.4)_6px_12px)] transition-all duration-500" style={{ width: `${workingPercent}%` }} />
        </div>
        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-semibold tabular-nums text-slate-600 dark:text-slate-300">
            {total > 0 ? <><span className="font-extrabold text-slate-900 dark:text-white">{kg(doneKg)}</span> / {kg(total)}</> : `${doneCount} / ${list.length} 롤`}
          </span>
          {allDone ? (
            <span className="rounded-full bg-violet-600 px-2.5 py-0.5 font-bold text-white">모든 롤 작업 완료 · {status === 'shipped' ? '출하완료' : '출하대기'}</span>
          ) : (
            <span className="text-muted-foreground">완료 {doneCount} / {list.length} 롤</span>
          )}
        </div>
        {missingWeight && list.length > 0 && (
          <p className="mt-2 rounded-lg bg-amber-50 px-2.5 py-1.5 text-[11px] font-medium text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
            롤 무게가 비어 있는 이력카드가 있어 게이지가 정확하지 않을 수 있습니다. (이력카드의 &apos;해당 롤 무게&apos;)
          </p>
        )}
      </div>

      {/* 롤 목록 */}
      <div className="mt-4 space-y-2">
        {cards === null ? (
          <p className="rounded-xl border border-dashed px-3 py-6 text-center text-sm text-muted-foreground">이력카드를 불러오는 중…</p>
        ) : list.length === 0 ? (
          <p className="rounded-xl border border-dashed px-3 py-6 text-center text-sm text-muted-foreground">아직 이력카드가 없습니다. 수입검사 성적서에서 이력카드를 만들면 여기에 롤 목록이 나옵니다.</p>
        ) : (
          list.map((card, index) => {
            const state = card.workStatus
            const busy = busyId === card.id
            const tone = state === 'done'
              ? { bar: 'bg-emerald-500', num: 'bg-emerald-500 text-white', row: 'border-emerald-200 bg-emerald-50/50 dark:border-emerald-500/30 dark:bg-emerald-950/20', text: 'text-emerald-700 dark:text-emerald-300', label: '완료' }
              : state === 'working'
                ? { bar: 'bg-amber-400', num: 'bg-amber-400 text-white', row: 'border-amber-300 bg-amber-50/70 shadow-sm dark:border-amber-500/40 dark:bg-amber-950/25', text: 'text-amber-700 dark:text-amber-300', label: '작업중' }
                : { bar: 'bg-transparent', num: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300', row: 'border-border bg-card', text: 'text-slate-400', label: '작업 전' }
            const floor = Number(card.floor ?? 1)
            const lines = linesOf(floor)
            const current = card.workLine ?? 0
            return (
              <div key={card.id} className={cn('relative flex flex-col gap-3 overflow-hidden rounded-xl border py-3 pl-4 pr-3 md:flex-row md:flex-wrap md:items-center', tone.row, card.workDefect && 'border-red-300 dark:border-red-500/40')}>
                <span className={cn('absolute inset-y-0 left-0 w-1', card.workDefect ? 'bg-red-500' : tone.bar)} />
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <span className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-base font-extrabold', tone.num)}>
                    {state === 'done' ? <Check className="h-5 w-5" /> : index + 1}
                  </span>
                  {/* 칸을 나눠 줄마다 같은 자리에 오게: LOT · 고객 LOT · 무게 · 상태 */}
                  <div className="grid min-w-0 flex-1 grid-cols-2 gap-x-4 gap-y-1.5 sm:grid-cols-[minmax(0,1.1fr)_minmax(0,1.1fr)_4.5rem_minmax(0,1fr)]">
                    <div className="min-w-0">
                      <p className="text-[11px] font-semibold text-muted-foreground">LOT No.</p>
                      <p className="flex items-center gap-1.5 truncate font-mono text-[15px] font-bold tracking-wide text-slate-900 dark:text-white">
                        {card.lotNo || '-'}
                        {card.workDefect && <span className="rounded bg-red-500 px-1.5 py-0.5 font-sans text-[11px] font-bold tracking-normal text-white">불량</span>}
                      </p>
                    </div>
                    <div className="min-w-0">
                      <p className="text-[11px] font-semibold text-muted-foreground">고객 LOT No.</p>
                      <p className="truncate font-mono text-[15px] font-semibold text-slate-700 dark:text-slate-200">{card.customerLot?.trim() || '-'}</p>
                    </div>
                    <div>
                      <p className="text-[11px] font-semibold text-muted-foreground">무게</p>
                      <p className={cn('text-[15px] font-bold tabular-nums', kgOf(card.rollWeight) ? 'text-slate-900 dark:text-white' : 'text-amber-600')}>{kgOf(card.rollWeight) ? kg(kgOf(card.rollWeight)) : '미입력'}</p>
                    </div>
                    <div className="min-w-0">
                      <p className="text-[11px] font-semibold text-muted-foreground">상태</p>
                      <p className={cn('text-sm font-extrabold', tone.text)}>{state ? `● ${tone.label}` : tone.label}</p>
                      {state && (
                        <p className="truncate text-[11px] tabular-nums text-muted-foreground">
                          {state === 'done'
                            ? `${timeOf(card.workDoneAt)}${card.workDoneBy ? ` · ${card.workDoneBy}` : ''}`
                            : `${timeOf(card.workStartedAt)} 시작${card.workStartedBy ? ` · ${card.workStartedBy}` : ''}`}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
                <div className="flex shrink-0 items-center justify-end gap-2 pl-[3.25rem] md:pl-0">
                  {lines.length > 0 && (canWrite ? (
                    <Select value={current ? String(current) : 'none'} onValueChange={(value) => void chooseLine(card, !value || value === 'none' ? 0 : Number(value))}>
                      <SelectTrigger aria-label="라인" className={cn('h-10 w-32 shrink-0 bg-white px-3 dark:bg-background', !current && 'border-dashed')}>
                        <span className={cn('truncate font-semibold', !current && 'font-normal text-muted-foreground')}>{current ? lineName(floor, current) : '라인 선택'}</span>
                      </SelectTrigger>
                      <SelectContent className="max-h-72">
                        <SelectGroup>
                          <SelectItem value="none" className="py-2 text-muted-foreground">선택 안 함</SelectItem>
                          {lines.map((item) => (
                            <SelectItem key={item.no} value={String(item.no)} className="py-2">
                              <span className="font-medium">{lineName(floor, item.no)}</span>
                            </SelectItem>
                          ))}
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                  ) : current ? <span className="shrink-0 text-sm font-semibold text-slate-600 dark:text-slate-300">{lineName(floor, current)}</span> : null)}
                  {canWrite && (
                    <div className="flex w-[8.5rem] shrink-0 items-center justify-end gap-1">
                      {!state && (
                        <Button type="button" disabled={busy} onClick={() => void act(card, 'start')} className="h-10 w-full bg-amber-500 font-bold text-white shadow-sm hover:bg-amber-600">
                          <Play className="h-4 w-4" />작업 시작
                        </Button>
                      )}
                      {state === 'working' && (
                        <>
                          <Button type="button" disabled={busy} onClick={() => void act(card, 'done')} className="h-10 flex-1 bg-emerald-600 font-bold text-white shadow-sm hover:bg-emerald-700">
                            <Check className="h-4 w-4" />완료
                          </Button>
                          <Button type="button" variant="ghost" disabled={busy} onClick={() => void act(card, 'reset')} className="h-10 px-2 text-muted-foreground">취소</Button>
                        </>
                      )}
                      {state === 'done' && status !== 'shipped' && (
                        <Button type="button" variant="ghost" disabled={busy} onClick={() => void act(card, 'reset')} className="h-10 w-full text-muted-foreground">
                          <RotateCcw className="h-3.5 w-3.5" />되돌리기
                        </Button>
                      )}
                    </div>
                  )}
                </div>
                {/* 불량 체크 · 비고 */}
                {canWrite ? (
                  <div className="flex w-full items-center gap-2 pl-[3.25rem] md:basis-full">
                    <Button
                      type="button"
                      variant="outline"
                      disabled={busy}
                      aria-pressed={!!card.workDefect}
                      onClick={() => void saveMemo(card, { defect: !card.workDefect })}
                      className={cn('h-10 shrink-0 font-bold', card.workDefect ? 'border-red-500 bg-red-500 text-white hover:bg-red-600 hover:text-white' : 'text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30')}
                    >
                      <AlertTriangle className="h-4 w-4" />{card.workDefect ? '불량 체크됨' : '불량'}
                    </Button>
                    <Input
                      key={`${card.id}:${card.workNote ?? ''}`}
                      defaultValue={card.workNote ?? ''}
                      placeholder="비고"
                      aria-label="비고"
                      className="h-10 min-w-0 flex-1 bg-white dark:bg-background"
                      onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur() }}
                      onBlur={(event) => {
                        const note = event.currentTarget.value.trim()
                        if (note !== (card.workNote ?? '').trim()) void saveMemo(card, { note })
                      }}
                    />
                  </div>
                ) : (card.workDefect || card.workNote) ? (
                  <p className="w-full pl-[3.25rem] text-sm md:basis-full">
                    {card.workDefect && <b className="mr-2 text-red-600">불량</b>}
                    <span className="text-muted-foreground">{card.workNote}</span>
                  </p>
                ) : null}
              </div>
            )
          })
        )}
      </div>

      {/* 관리자 번호 (공용 작업자 계정이 작업 취소 · 불량 해제할 때) */}
      <Dialog open={!!pinAsk} onOpenChange={(open) => { if (!open) closePin(null) }}>
        <DialogContent className="sm:max-w-xs">
          <DialogHeader>
            <DialogTitle>관리자 번호</DialogTitle>
            <DialogDescription>지우는 작업은 관리자 번호를 넣어야 합니다.</DialogDescription>
          </DialogHeader>
          <form onSubmit={(event) => { event.preventDefault(); closePin(pin) }}>
            <Input
              autoFocus
              type="password"
              inputMode="numeric"
              autoComplete="off"
              value={pin}
              onChange={(event) => setPin(event.target.value)}
              className="h-14 text-center text-2xl tracking-[0.5em]"
            />
            <DialogFooter className="mt-4">
              <Button type="button" variant="outline" className="h-11" onClick={() => closePin(null)}>취소</Button>
              <Button type="submit" className="h-11" disabled={!pin.trim()}>확인</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </section>
  )
}
