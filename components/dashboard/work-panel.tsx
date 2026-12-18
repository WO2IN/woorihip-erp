'use client'

import { useCallback, useEffect, useState, useRef } from 'react'
import { AlertTriangle, Barcode, Check, Play, RotateCcw, FileText } from 'lucide-react'
import Link from 'next/link'
import { toast } from 'sonner'
import { useAuth } from '@/components/auth/auth-context'
import { confirmModal } from '@/components/shared/confirm-modal'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { JSON_HEADERS } from '@/lib/auth-client'
import { lineName, linesOf } from '@/lib/production-lines'
import { suggestLines, type LineHistory } from '@/lib/line-suggest'
import { type BarcodeStatus, type TracePendingRoll } from '@/lib/trace'
import { BarcodePrintButton } from '@/components/shared/barcode-print-button'
import { WORK_DEFECT_TYPES } from '@/lib/work-defect'
import { cn } from '@/lib/utils'
import { FilterSelect } from '@/components/shared/list-filters'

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
  /** 업체·품명 (같은 품목이 전에 작업된 라인을 제안하는 데 쓴다) */
  partner?: string
  product?: string
  spec?: string
  /** 작업한 생산 라인 번호 (0·없음 = 안 고름) */
  workLine?: number
  /** 현장에서 체크한 불량 표시 */
  workDefect?: boolean
  workDefectType?: string
  /** 로트마다 바코드를 따로 만드는 입고: 이 카드가 속한 입고와 그 안의 순번 */
  inventoryId?: string
  rollIndex?: number
  /** 아직 바코드를 만들지 않은 로트 (화면에서만 쓰는 자리 표시) */
  pendingLot?: boolean
  /** 현장 비고 */
  workNote?: string
  /** 도금 후 수량 ('26 EA'). 작업 완료 때 적는다. */
  platedQuantity?: string
}

/** 도금 후 수량 단위. 보통 입고 단위(Kg)를 그대로 쓴다. */
const PLATED_UNITS = ['Kg', 'EA', 'R'] as const
/** 롤 무게에 적힌 단위 (없거나 모르는 단위면 Kg) */
function unitOf(value?: string) {
  const unit = ((value ?? '').match(/[A-Za-z]+/)?.[0] ?? '').toUpperCase()
  return unit === 'EA' || unit === 'R' ? unit : 'Kg'
}

const TIME = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false })
const timeOf = (value?: string) => (value && !Number.isNaN(Date.parse(value)) ? TIME.format(new Date(value)) : '')
const CLOCK = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', hour: '2-digit', minute: '2-digit', hour12: false })
const DAY = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', month: 'numeric', day: 'numeric' })
/** 상태 칸의 짧은 시각: 오늘이면 '12:35', 다른 날이면 '12. 9. 12:35' */
function shortTime(value?: string) {
  if (!value || Number.isNaN(Date.parse(value))) return ''
  const date = new Date(value)
  return DAY.format(date) === DAY.format(new Date()) ? CLOCK.format(date) : timeOf(value)
}

/** '1,515 Kg', '100kg' 처럼 적힌 무게에서 숫자만 읽는다. */
function kgOf(value?: string) {
  const match = (value ?? '').replace(/,/g, '').match(/\d+(?:\.\d+)?/)
  return match ? Number(match[0]) : 0
}

/** 무게 글자. 처음 적은 소수점까지 다 보인다 (합계에서 생기는 부동소수 찌꺼기만 정리). */
const kg = (value: number) => `${value.toLocaleString('ko-KR', { maximumFractionDigits: 3 })} kg`

/**
 * 현장 작업: 이 바코드(입고)의 이력카드(롤) 목록. 롤마다 작업 시작 → 작업 완료를 누르고,
 * 완료한 롤 무게만큼 게이지가 찬다. 모든 롤이 완료되면 서버가 바코드를 출하대기로 넘긴다.
 */
/** 로트마다 바코드를 따로 만드는 입고 한 건. 바코드가 없는 입고는 이 정보로 로트 목록을 보인다. */
export type InventoryLots = {
  id: string
  company: string
  product: string
  issueDate: string
  /** 입고 때 정해 둔 로트번호 */
  lots: string[]
  /** 로트별 무게 (Kg, 모르면 0) */
  weights: number[]
  floor: number
}

export function WorkPanel({ barcode, inventory, status, inboundQuantity, pendingRolls, onOpenCard, onChanged, embedded = false }: {
  barcode: string
  /** 바코드로 열었을 때, 같은 입고에서 아직 카드가 없는 롤 */
  pendingRolls?: TracePendingRoll[]
  /** 이력카드 화면으로 넘어가기 전에 창을 닫는다 */
  onOpenCard?: () => void
  /** 바코드 없이 입고만 있는 건: 로트마다 '바코드 생성'을 누른다 */
  inventory?: InventoryLots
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
  // 바코드를 찍어 연 창에서 작업자가 아닌 사람(검사원·관리자)은 작업 시작 대신 이력카드를 작성한다.
  const writesCard = !embedded && user?.duty !== 'worker'
  const [openedAt] = useState(() => Date.now())
  // 찍은 롤이 아래쪽에 있어도 바로 보이게 한 번 화면을 옮긴다.
  const scrolledRef = useRef(false)
  const showScanned = useCallback((element: HTMLDivElement | null) => {
    if (!element || scrolledRef.current) return
    scrolledRef.current = true
    element.scrollIntoView({ block: 'center' })
  }, [])
  const [cards, setCards] = useState<WorkCard[] | null>(null)
  const [busyId, setBusyId] = useState('')
  // 관리자 번호 입력창: 열려 있으면 번호를 받을 함수가 들어 있다.
  const [pinAsk, setPinAsk] = useState<((pin: string | null) => void) | null>(null)
  const [pin, setPin] = useState('')
  // 불량 종류를 고르는 창: 열려 있으면 대상 카드가 들어 있다.
  const [defectPick, setDefectPick] = useState<WorkCard | null>(null)
  // 작업 완료 창: 열려 있으면 대상 카드와 적고 있는 도금 후 수량이 들어 있다.
  const [doneAsk, setDoneAsk] = useState<WorkCard | null>(null)
  const [platedNum, setPlatedNum] = useState('')
  const [platedUnit, setPlatedUnit] = useState<string>('Kg')

  // 같은 업체·품명이 전에 작업된 라인: 라인을 아직 안 고른 롤에 미리 골라 둔다 (작업 시작 때 저장).
  const [history, setHistory] = useState<LineHistory[]>([])
  useEffect(() => {
    if (!canWrite) return
    void fetch('/api/lot-cards?lines=1', { cache: 'no-store' })
      .then((response) => response.json())
      .then((body) => setHistory(Array.isArray(body?.data) ? body.data : []))
      .catch(() => undefined)
  }, [canWrite])
  const suggestFor = suggestLines(history)
  const suggestedLine = (card: WorkCard) => (card.workLine || card.pendingLot ? 0 : suggestFor(card.floor ?? 1, card.partner ?? inventory?.company, card.product || card.spec || inventory?.product))

  const inventoryId = inventory?.id ?? ''
  const lotKey = inventory?.lots.join('|') ?? ''
  const load = useCallback(async () => {
    const response = await fetch(inventoryId ? `/api/lot-cards?inventoryId=${encodeURIComponent(inventoryId)}` : `/api/lot-cards?barcode=${encodeURIComponent(barcode)}`, { cache: 'no-store' })
    const body = await response.json().catch(() => null)
    const rows = Array.isArray(body?.data) ? (body.data as WorkCard[]) : []
    const key = barcode.toUpperCase()
    const mine = inventoryId ? rows : rows.filter((card) => (card.barcode ?? '').trim().toUpperCase() === key)
    const byOrder = (a: WorkCard, b: WorkCard) => (a.sortOrder ?? 1e9) - (b.sortOrder ?? 1e9) || (a.createdAt ?? '').localeCompare(b.createdAt ?? '')
    const sorted = mine.sort(byOrder)
    if (!inventoryId) {
      // 로트마다 바코드가 따로인 입고는, 찍은 롤 하나가 아니라 그 입고의 롤 전체를 보여 주고 찍은 롤을 강조한다.
      const inbound = sorted.find((card) => card.inventoryId)?.inventoryId
      if (!inbound) { setCards(sorted); return }
      const all = await fetch(`/api/lot-cards?inventoryId=${encodeURIComponent(inbound)}`, { cache: 'no-store' }).then((res) => res.json()).catch(() => null)
      const rolls = Array.isArray(all?.data) ? (all.data as WorkCard[]) : sorted
      const waiting: WorkCard[] = (pendingRolls ?? []).map((roll) => ({
        id: `pending:${roll.index}`, lotNo: roll.lot, sortOrder: roll.index + 1, pendingLot: true, rollWeight: roll.weight ? `${roll.weight} Kg` : '',
      }))
      setCards([...rolls, ...waiting].sort(byOrder))
      return
    }
    // 바코드를 아직 안 만든 로트는 자리 표시로 채워 순서대로 보인다.
    setCards(lotKey.split('|').map((lotNo, index) => sorted.find((card) => card.rollIndex === index) ?? {
      id: `pending:${index}`, lotNo, rollIndex: index, pendingLot: true, inventoryId, floor: String(inventory?.floor ?? 1),
      rollWeight: inventory?.weights[index] ? `${inventory.weights[index]} Kg` : '',
    }))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [barcode, inventoryId, lotKey, pendingRolls])

  async function makeBarcode(card: WorkCard) {
    setBusyId(card.id)
    try {
      const response = await fetch('/api/inventory/lot-barcode', { method: 'POST', headers: JSON_HEADERS, body: JSON.stringify({ inventoryId, index: card.rollIndex }) })
      const body = await response.json().catch(() => null)
      if (!response.ok) throw new Error(body?.error ?? '바코드를 만들지 못했습니다.')
      toast.success(`LOT ${card.lotNo} 바코드 ${body.data.barcode} 를 만들었습니다.`)
      await load()
      onChanged()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '바코드를 만들지 못했습니다.')
    } finally {
      setBusyId('')
    }
  }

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

  async function saveMemo(card: WorkCard, memo: { defect?: boolean; defectType?: string; note?: string }) {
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

  /** 완료 버튼: 도금 후 수량을 적는 창을 연다. 전에 적어 둔 값, 없으면 도금 전 수량을 채워 둔다. */
  function askDone(card: WorkCard) {
    const saved = (card.platedQuantity ?? '').match(/^\s*([\d.,]+)\s*(\S*)/)
    const before = kgOf(card.rollWeight)
    setPlatedNum(saved?.[1] ?? (before > 0 ? String(before) : ''))
    setPlatedUnit(saved?.[2] ? unitOf(saved[2]) : unitOf(card.rollWeight))
    setDoneAsk(card)
  }

  async function act(card: WorkCard, action: 'start' | 'done' | 'reset', extra: Record<string, unknown> = {}) {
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
      // 라인을 안 골랐으면 같은 품목의 전 라인을 같이 저장한다.
      const guess = action === 'start' ? suggestedLine(card) : 0
      if (guess) await chooseLine(card, guess)
      const body = await post({ id: card.id, action, ...extra })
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
  // 여러 롤이 보일 때, 찍은 바코드의 롤이 몇 번인지
  const scanned = (card: WorkCard) => !inventory && !!barcode && (card.barcode ?? '').trim().toUpperCase() === barcode.toUpperCase()
  const scannedNos = list.length > 1 ? list.flatMap((card, index) => (scanned(card) ? [index + 1] : [])) : []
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
  // 완료한 롤의 도금 후 수량 합계. 단위(Kg · EA · R)가 섞이면 단위마다 따로 더한다.
  const platedSums = new Map<string, number>()
  for (const card of list) {
    const match = card.workStatus === 'done' ? (card.platedQuantity ?? '').replace(/,/g, '').match(/^\s*(\d+(?:\.\d+)?)\s*(\S+)/) : null
    if (match) platedSums.set(match[2], (platedSums.get(match[2]) ?? 0) + Number(match[1]))
  }
  const platedText = [...platedSums].map(([unit, sum]) => `${sum.toLocaleString('ko-KR', { maximumFractionDigits: 3 })} ${unit}`).join(' + ')

  const workingCount = list.filter((card) => card.workStatus === 'working').length
  const stats = [
    { label: '완료', value: doneCount, tone: 'text-emerald-600 dark:text-emerald-400', dot: 'bg-emerald-500', tile: 'bg-emerald-50 dark:bg-emerald-500/10' },
    { label: '작업중', value: workingCount, tone: 'text-amber-600 dark:text-amber-400', dot: 'bg-amber-400', tile: 'bg-amber-50 dark:bg-amber-500/10' },
    { label: '남은 롤', value: list.length - doneCount - workingCount, tone: 'text-slate-700 dark:text-slate-200', dot: 'bg-slate-300 dark:bg-slate-600', tile: 'bg-slate-100 dark:bg-white/5' },
  ]

  return (
    <section className={cn('min-w-0', !embedded && 'rounded-2xl border bg-card p-4')}>
      {!embedded && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-extrabold text-slate-900 dark:text-white">현장 작업</h3>
            <p className="mt-0.5 text-xs text-muted-foreground">{writesCard ? '작성할 롤의 ‘작성하기’를 누르면 이력카드로 넘어갑니다.' : '작업할 롤의 이력카드에서 작업 시작 → 작업 완료를 누릅니다.'}</p>
          </div>
        </div>
      )}

      {/* 요약: 진행률 고리(완료한 롤 무게 초록 + 작업 중 주황 / 입고 무게) · 완료 · 작업중 · 남은 롤 */}
      <div className="rounded-2xl bg-card p-4 shadow-sm ring-1 ring-slate-200 dark:ring-white/10">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
          <div
            className="flex h-24 w-24 shrink-0 items-center justify-center rounded-full"
            style={{ background: `conic-gradient(#10b981 0 ${percent}%, #fbbf24 ${percent}% ${percent + workingPercent}%, rgba(148,163,184,0.25) ${percent + workingPercent}% 100%)` }}
          >
            <p className="flex h-[4.75rem] w-[4.75rem] items-center justify-center rounded-full bg-card text-2xl font-extrabold tabular-nums text-slate-900 dark:text-white">
              {Math.round(percent)}<span className="text-sm font-bold text-muted-foreground">%</span>
            </p>
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-muted-foreground">완료 무게</p>
            <p className="text-2xl font-extrabold tabular-nums text-slate-900 dark:text-white">
              {total > 0 ? <>{kg(doneKg)}<span className="ml-1.5 text-base font-bold text-muted-foreground">/ {kg(total)}</span></> : `${doneCount} / ${list.length} 롤`}
            </p>
            {allDone && <span className="mt-1 inline-block rounded-full bg-violet-600 px-2.5 py-0.5 text-xs font-bold text-white">모든 롤 작업 완료 · {status === 'shipped' ? '출하완료' : '출하대기'}</span>}
          </div>
          <div className="grid w-full grid-cols-3 gap-2 sm:ml-auto sm:flex sm:w-auto">
            {stats.map((item) => (
              <div key={item.label} className={cn('rounded-2xl px-2 py-2 text-center sm:min-w-[5.5rem] sm:px-3 sm:py-2.5', item.tile)}>
                <p className="flex items-center justify-center gap-1 text-xs font-bold text-slate-500 dark:text-slate-300">
                  <span className={cn('h-2 w-2 rounded-full', item.dot)} />{item.label}
                </p>
                <p className={cn('text-3xl font-extrabold tabular-nums', item.tone)}>{item.value}</p>
              </div>
            ))}
          </div>
        </div>
        {missingWeight && list.length > 0 && (
          <p className="mt-2 rounded-lg bg-amber-50 px-2.5 py-1.5 text-[11px] font-medium text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
            롤 무게가 비어 있는 이력카드가 있어 게이지가 정확하지 않을 수 있습니다. (이력카드의 &apos;해당 롤 무게&apos;)
          </p>
        )}
      </div>

      {/* 롤 목록 */}
      <div className="mt-4 space-y-3">
        {scannedNos.length > 0 && (
          <p className="text-sm font-extrabold text-blue-700 dark:text-blue-300">롤 {list.length}개 중 지금 찍은 것: {scannedNos.join(', ')}번</p>
        )}
        {cards === null ? (
          <p className="rounded-xl border border-dashed px-3 py-6 text-center text-sm text-muted-foreground">이력카드를 불러오는 중…</p>
        ) : list.length === 0 ? (
          <p className="rounded-xl border border-dashed px-3 py-6 text-center text-sm text-muted-foreground">아직 이력카드가 없습니다. 수입검사 성적서에서 이력카드를 만들면 여기에 롤 목록이 나옵니다.</p>
        ) : (
          list.map((card, index) => {
            const state = card.workStatus
            const busy = busyId === card.id
            const tone = state === 'done'
              ? { bar: 'bg-emerald-500', num: 'bg-emerald-500 text-white', row: 'border-emerald-200 bg-emerald-50/50 dark:border-emerald-500/30 dark:bg-emerald-950/20', text: 'text-emerald-700 dark:text-emerald-300', label: '완료', pill: 'bg-emerald-600 text-white' }
              : state === 'working'
                ? { bar: 'bg-amber-400', num: 'bg-amber-400 text-white', row: 'border-amber-300 bg-amber-50/70 shadow-sm dark:border-amber-500/40 dark:bg-amber-950/25', text: 'text-amber-700 dark:text-amber-300', label: '작업중', pill: 'bg-amber-500 text-white' }
                : { bar: 'bg-transparent', num: 'bg-slate-800 text-white dark:bg-slate-200 dark:text-slate-900', row: 'border-slate-200 bg-card shadow-sm dark:border-white/10', text: 'text-slate-400', label: '작업 전', pill: 'bg-slate-100 text-slate-500 dark:bg-white/10 dark:text-slate-300' }
            const floor = Number(card.floor ?? 1)
            const lines = linesOf(floor)
            const current = card.workLine ?? 0
            const guess = suggestedLine(card)
            return (
              <div key={card.id} ref={scannedNos.includes(index + 1) ? showScanned : undefined} aria-current={scannedNos.includes(index + 1) || undefined} className={cn('relative flex flex-col gap-3 overflow-hidden rounded-2xl border py-3 pl-4 pr-3 md:flex-row md:flex-wrap md:items-center', tone.row, card.workDefect && 'border-red-300 dark:border-red-500/40', scannedNos.includes(index + 1) && 'my-4 border-[3px] border-blue-600 bg-blue-100 shadow-xl shadow-blue-600/30 ring-4 ring-blue-300 dark:border-blue-400 dark:bg-blue-950/60 dark:ring-blue-800', scannedNos.length > 0 && !scannedNos.includes(index + 1) && 'opacity-55 hover:opacity-100')}>
                {scannedNos.includes(index + 1) && (
                  <p className="-ml-4 -mr-3 -mt-3 flex items-center gap-2 bg-blue-600 px-4 py-2 text-base font-black text-white md:basis-[calc(100%+1.75rem)]">
                    <Barcode className="h-5 w-5" />지금 찍은 롤 · {index + 1}번
                  </p>
                )}
                <span className={cn('absolute inset-y-0 left-0 w-1', card.workDefect ? 'bg-red-500' : tone.bar)} />
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <span className={cn('flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-lg font-extrabold shadow-sm', tone.num)}>
                    {state === 'done' ? <Check className="h-5 w-5" /> : index + 1}
                  </span>
                  {/* 칸을 나눠 줄마다 같은 자리에 오게: LOT · 고객 LOT · 수량(작업 전 / 작업 후) · 상태 */}
                  <div className="grid min-w-0 flex-1 grid-cols-2 gap-x-4 gap-y-1.5 sm:grid-cols-[minmax(0,1.1fr)_minmax(0,1.1fr)_7.5rem_minmax(6.5rem,1fr)]">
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
                    <div className="text-center">
                      <p className="text-[11px] font-semibold text-muted-foreground">{card.platedQuantity?.trim() ? '작업 전 → 후' : '무게'}</p>
                      <p className={cn('mx-auto w-fit whitespace-nowrap rounded-md px-2 text-[20px] font-extrabold tabular-nums', kgOf(card.rollWeight) ? 'bg-blue-100 text-blue-700 dark:bg-blue-500/20 dark:text-blue-200' : 'text-amber-600')}>{kgOf(card.rollWeight) ? kg(kgOf(card.rollWeight)) : '미입력'}</p>
                      {/* 작업 완료 때 적은 도금 후 수량 */}
                      {card.platedQuantity?.trim() && (
                        <p className="mx-auto mt-1 w-fit whitespace-nowrap rounded-md bg-emerald-100 px-2 text-[15px] font-extrabold tabular-nums text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-200">→ {card.platedQuantity.trim()}</p>
                      )}
                    </div>
                    <div className="min-w-0 text-center">
                      <p className="text-[11px] font-semibold text-muted-foreground">상태</p>
                      {/* 상태 알약 + 누가 · 언제 (완료면 완료한 사람, 작업중이면 시작한 사람) */}
                      <span className={cn('mt-0.5 inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[13px] font-extrabold', tone.pill)}>
                        {state === 'done' && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
                        {state === 'working' && <span className="h-2 w-2 animate-pulse rounded-full bg-white" />}
                        {tone.label}
                      </span>
                      {state && (
                        <p className="mt-1 whitespace-nowrap text-[12px] tabular-nums text-muted-foreground">
                          <b className="font-bold text-slate-700 dark:text-slate-200">{(state === 'done' ? card.workDoneBy : card.workStartedBy) || '-'}</b>
                          {' · '}{shortTime(state === 'done' ? card.workDoneAt : card.workStartedAt)}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
                <div className="flex w-full flex-wrap items-center justify-end gap-2 md:w-auto md:shrink-0 md:flex-nowrap">
                  {!card.pendingLot && lines.length > 0 && (canWrite ? (
                    <div className={cn('shrink-0', guess > 0 && !current ? 'w-44' : 'w-32')}>
                      <FilterSelect
                        compact
                        label="라인"
                        className={cn('h-10 w-full bg-white px-3 dark:bg-background', !current && 'border-dashed', guess > 0 && 'border-sky-300 text-sky-700 dark:text-sky-300')}
                        value={current || guess ? String(current || guess) : ''}
                        options={['', ...lines.map((item) => String(item.no))]}
                        format={(no) => (no ? `${lineName(floor, Number(no))}${!current && Number(no) === guess ? ' (예상)' : ''}` : '라인 선택')}
                        onChange={(value) => void chooseLine(card, value ? Number(value) : 0)}
                      />
                    </div>
                  ) : current ? <span className="shrink-0 text-sm font-semibold text-slate-600 dark:text-slate-300">{lineName(floor, current)}</span> : null)}
                  {card.pendingLot && canWrite && inventory && (
                    <Button type="button" disabled={busy} onClick={() => void makeBarcode(card)} className="h-10 shrink-0 bg-slate-900 font-bold text-white shadow-sm hover:bg-slate-700 dark:bg-white dark:text-slate-900">
                      <Barcode className="h-4 w-4" />{busy ? '만드는 중…' : '바코드 생성'}
                    </Button>
                  )}
                  {!card.pendingLot && inventoryId && card.barcode && inventory && (
                    <BarcodePrintButton
                      className="h-10 shrink-0 text-sm"
                      label={{ barcode: card.barcode, partner: inventory.company, product: inventory.product, lotNo: card.lotNo ?? '', date: inventory.issueDate }}
                    />
                  )}
                  {writesCard && !card.pendingLot && (
                    <Link
                      href={`/shipment/lot-card?open=${encodeURIComponent(card.id)}&at=${openedAt}`}
                      onClick={onOpenCard}
                      className="inline-flex h-10 w-[8.5rem] shrink-0 items-center justify-center gap-1.5 rounded-lg bg-blue-600 text-sm font-bold text-white shadow-sm hover:bg-blue-700"
                    >
                      <FileText className="h-4 w-4" />{canWrite ? '작성하기' : '이력카드 보기'}
                    </Link>
                  )}
                  {canWrite && !writesCard && (
                    <div className="flex w-[8.5rem] shrink-0 items-center justify-end gap-1">
                      {!state && (

                        <Button type="button" disabled={busy || !!card.pendingLot} onClick={() => void act(card, 'start')} className="h-10 w-full bg-amber-500 font-bold text-white shadow-sm hover:bg-amber-600">
                          <Play className="h-4 w-4" />작업 시작
                        </Button>
                      )}
                      {state === 'working' && (
                        <>
                          <Button type="button" disabled={busy} onClick={() => askDone(card)} className="h-10 flex-1 bg-emerald-600 font-bold text-white shadow-sm hover:bg-emerald-700">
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
                {card.pendingLot ? null : canWrite ? (
                  <div className="-ml-4 -mr-3 flex items-center gap-2 border-t border-slate-200/70 bg-slate-50/80 py-2.5 pl-4 pr-3 last:-mb-3 dark:border-white/10 dark:bg-white/[0.03] md:basis-[calc(100%+1.75rem)]">
                    <Button
                      type="button"
                      variant="outline"
                      disabled={busy}
                      aria-pressed={!!card.workDefect}
                      onClick={() => (card.workDefect ? void saveMemo(card, { defect: false }) : setDefectPick(defectPick?.id === card.id ? null : card))}
                      className={cn('h-10 shrink-0 font-bold', card.workDefect ? 'border-red-500 bg-red-500 text-white hover:bg-red-600 hover:text-white' : 'text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30')}
                    >
                      <AlertTriangle className="h-4 w-4" />{card.workDefect ? `불량${card.workDefectType ? ` · ${card.workDefectType}` : ' 체크됨'}` : '불량'}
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
                  <p className="w-full text-sm md:basis-full">
                    {card.workDefect && <b className="mr-2 text-red-600">불량{card.workDefectType ? ` · ${card.workDefectType}` : ''}</b>}
                    <span className="text-muted-foreground">{card.workNote}</span>
                  </p>
                ) : null}
                {canWrite && defectPick?.id === card.id && (
                  <div className="flex w-full flex-wrap items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-2 dark:border-red-500/30 dark:bg-red-500/10 md:basis-full">
                    <span className="px-1 text-sm font-bold text-red-700 dark:text-red-300">무슨 불량인가요?</span>
                    {WORK_DEFECT_TYPES.map((type) => (
                      <Button
                        key={type}
                        type="button"
                        variant="outline"
                        disabled={busy}
                        className="h-10 bg-white px-4 text-sm font-bold text-red-600 hover:bg-red-100"
                        onClick={() => { setDefectPick(null); void saveMemo(card, { defect: true, defectType: type }) }}
                      >
                        {type}
                      </Button>
                    ))}
                    <Button type="button" variant="ghost" className="h-10 px-3 text-muted-foreground" onClick={() => setDefectPick(null)}>취소</Button>
                  </div>
                )}
              </div>
            )
          })
        )}
      </div>

      {/* 완료 합계: 목록을 내려도 창 아래에 붙어 따라다닌다. */}
      {list.length > 0 && (
        <div className="sticky bottom-0 z-10 mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl bg-slate-900 px-4 py-2.5 text-white shadow-lg ring-1 ring-black/10 dark:bg-slate-800 sm:gap-x-6 sm:px-5 sm:py-3">
          <div>
            <p className="text-[11px] font-semibold text-slate-400">완료한 롤</p>
            <p className="text-xl font-extrabold tabular-nums">{doneCount}<span className="ml-1 text-sm font-bold text-slate-400">/ {list.length} 롤</span></p>
          </div>
          <div>
            <p className="text-[11px] font-semibold text-slate-400">작업 전 합계</p>
            <p className="text-xl font-extrabold tabular-nums text-sky-300">{kg(doneKg)}</p>
          </div>
          <span className="text-xl font-bold text-slate-500">→</span>
          <div>
            <p className="text-[11px] font-semibold text-slate-400">작업 후 합계</p>
            <p className="text-xl font-extrabold tabular-nums text-emerald-300">{platedText || '-'}</p>
          </div>
          {workingCount > 0 && (
            <span className="ml-auto rounded-full bg-amber-500 px-3 py-1 text-sm font-extrabold">작업중 {workingCount}</span>
          )}
        </div>
      )}

      {/* 작업 완료: 도금 후 수량을 적고 확인하면 완료된다. */}
      <Dialog open={!!doneAsk} onOpenChange={(open) => { if (!open) setDoneAsk(null) }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-xl font-extrabold">작업 완료</DialogTitle>
            <DialogDescription>LOT {doneAsk?.lotNo || '-'} · 도금 후 수량을 적고 확인을 누릅니다.</DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(event) => {
              event.preventDefault()
              if (!doneAsk || !(Number(platedNum.replace(/,/g, '')) > 0)) return
              const card = doneAsk
              setDoneAsk(null)
              void act(card, 'done', { platedQuantity: `${platedNum.replace(/,/g, '').trim()} ${platedUnit}` })
            }}
            className="space-y-4"
          >
            <div className="flex items-center justify-between rounded-xl bg-slate-100 px-4 py-3 dark:bg-white/5">
              <span className="text-sm font-bold text-muted-foreground">도금 전 수량</span>
              <span className="text-2xl font-extrabold tabular-nums text-blue-700 dark:text-blue-200">{kgOf(doneAsk?.rollWeight) ? kg(kgOf(doneAsk?.rollWeight)) : '미입력'}</span>
            </div>
            <div>
              <p className="mb-1.5 text-sm font-bold">도금 후 수량</p>
              <div className="flex gap-2">
                <Input
                  autoFocus
                  onFocus={(e) => e.currentTarget.select()}
                  inputMode="decimal"
                  autoComplete="off"
                  aria-label="도금 후 수량"
                  value={platedNum}
                  onChange={(event) => setPlatedNum(event.target.value)}
                  className="h-14 min-w-0 flex-1 text-right text-2xl font-extrabold tabular-nums"
                />
                <div className="flex shrink-0 gap-1 rounded-xl bg-slate-100 p-1 dark:bg-white/5" role="group" aria-label="단위">
                  {PLATED_UNITS.map((unit) => (
                    <button
                      key={unit}
                      type="button"
                      aria-pressed={platedUnit === unit}
                      onClick={() => setPlatedUnit(unit)}
                      className={cn('h-12 w-14 rounded-lg text-base font-bold', platedUnit === unit ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-white' : 'text-muted-foreground')}
                    >
                      {unit}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" className="h-11" onClick={() => setDoneAsk(null)}>취소</Button>
              <Button type="submit" className="h-11 bg-emerald-600 px-6 font-bold text-white hover:bg-emerald-700" disabled={!(Number(platedNum.replace(/,/g, '')) > 0)}>
                <Check className="h-4 w-4" />확인
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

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
