'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { ArrowDownToLine, ArrowUpFromLine, CheckCircle2, ChevronDown, Inbox, Loader2, LogOut, Monitor, RefreshCw, ScanBarcode, Wrench } from 'lucide-react'
import { toast } from 'sonner'
import { BarcodeScanDialog } from '@/components/shared/barcode-scan-dialog'
import { WorkDialog, type WorkDialogTarget } from '@/components/shipment/work-dialog'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { NotificationBell } from '@/components/layout/notification-bell'
import { useAuth } from '@/components/auth/auth-context'
import { inboundStatus, type BarcodeStatus, type StatusLogEntry, type TraceBarcodeOption } from '@/lib/trace'
import { homeFloor } from '@/lib/access'
import { lineName, linesOf } from '@/lib/production-lines'
import { cleanBarcode } from '@/lib/inbound'
import { suggestLines, type LineHistory } from '@/lib/line-suggest'
import { cn } from '@/lib/utils'
import { seoulIsoDate } from '@/lib/date-nav'

/** 폰 화면의 4단계. 바코드 상태를 이렇게 묶는다. */
const GROUPS = [
  { key: 'in', label: '입고', statuses: ['received'], icon: ArrowDownToLine, tone: 'bg-sky-500', text: 'text-sky-600 dark:text-sky-300', soft: 'bg-sky-50 text-sky-700 ring-sky-200 dark:bg-sky-500/10 dark:text-sky-300 dark:ring-sky-500/30' },
  { key: 'work', label: '작업중', statuses: ['working', 'paused'], icon: Wrench, tone: 'bg-amber-500', text: 'text-amber-600 dark:text-amber-300', soft: 'bg-amber-50 text-amber-700 ring-amber-200 dark:bg-amber-500/10 dark:text-amber-300 dark:ring-amber-500/30' },
  { key: 'done', label: '작업완료', statuses: ['done', 'shipReady'], icon: CheckCircle2, tone: 'bg-emerald-500', text: 'text-emerald-600 dark:text-emerald-300', soft: 'bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-300 dark:ring-emerald-500/30' },
  { key: 'out', label: '출고', statuses: ['shipped'], icon: ArrowUpFromLine, tone: 'bg-violet-500', text: 'text-violet-600 dark:text-violet-300', soft: 'bg-violet-50 text-violet-700 ring-violet-200 dark:bg-violet-500/10 dark:text-violet-300 dark:ring-violet-500/30' },
] as const
type GroupKey = (typeof GROUPS)[number]['key']
/** 전체 목록에서 단계 순서: 지금 손대는 작업중이 맨 위 */
const STAGE_ORDER: GroupKey[] = ['work', 'in', 'done', 'out']

/** 보기: 오늘 들어온 것 · 예전에 들어왔는데 아직 안 끝난 것 · 작업이 끝난 이력. stages 는 그 보기에서 나올 수 있는 단계. */
const VIEWS = [
  { key: 'today', label: '오늘 입고', stages: ['in', 'work', 'done', 'out'] },
  { key: 'old', label: '이전 미완료', stages: ['in', 'work'] },
  { key: 'history', label: '완료 이력', stages: ['done', 'out'] },
] as const
type ViewKey = (typeof VIEWS)[number]['key']
const REFRESH_MS = 30_000
/** 화면 맨 위에서 이만큼(px) 당기면 새로고침 */
const PULL_TRIGGER = 64
/** 라인 버튼의 '미지정': 어느 롤에도 라인을 안 고른 입고 */
const NO_LINE = -1
/** 스캐너는 글자를 매우 빨리 친다. 이 간격(ms)보다 느리면 사람이 친 것으로 보고 모으던 글자를 버린다. */
const SCAN_KEY_GAP_MS = 100
/** 이보다 짧으면 바코드로 보지 않는다. */
const SCAN_MIN_LENGTH = 4

/**
 * 키 위치(event.code)로 글자를 읽는다. 태블릿이 한글 입력 상태여도 스캐너의 'WR…' 이 'ㅈㄱ…' 으로 바뀌지 않게.
 * 바코드에 쓰는 영문·숫자·'-' 만 읽고, 나머지는 빈 글자.
 */
function scanCharOf(event: KeyboardEvent) {
  const code = event.code
  if (/^Key[A-Z]$/.test(code)) return code.slice(3)
  if (/^(Digit|Numpad)\d$/.test(code)) return code.slice(-1)
  if (code === 'Minus' || code === 'NumpadSubtract') return '-'
  return ''
}

function workTargetOf(row: TraceBarcodeOption): WorkDialogTarget {
  return {
    barcode: row.barcode,
    company: row.company,
    product: row.product,
    floor: row.floor,
    inboundQuantity: row.quantity > 0 ? `${row.quantity} ${row.quantityUnit}` : '',
  }
}

type Inventory = { id: string; issueDate: string; quantity: number; quantityUnit: string; rollLots?: string[]; rollQuantities?: number[] }
type LineCard = LineHistory & { inventoryId?: string; barcode?: string }

function groupOf(status: BarcodeStatus): GroupKey {
  return GROUPS.find((group) => (group.statuses as readonly string[]).includes(status))?.key ?? 'in'
}

function lastLog(row: TraceBarcodeOption): StatusLogEntry | undefined {
  return row.statusLog?.[row.statusLog.length - 1]
}

/** 입고일 표시: 12월 10일 (목). 날짜를 읽지 못하면 적힌 그대로. */
function dayText(value: string) {
  const digits = value.replace(/\D/g, '')
  if (digits.length < 8) return value
  const date = new Date(Number(digits.slice(0, 4)), Number(digits.slice(4, 6)) - 1, Number(digits.slice(6, 8)))
  return `${date.getMonth() + 1}월 ${date.getDate()}일 (${'일월화수목금토'[date.getDay()]})`
}

const inboundKey = (row: TraceBarcodeOption) => row.inventoryId || row.id

/**
 * 폰용 재고·작업 현황 (/m). 메뉴 없이 입고 · 작업중 · 작업완료 · 출고만 본다.
 * 바코드 상태(현장 작업 시작·완료로 바뀜)와 입고 정보를 30초마다 다시 읽는다. 입고 한 줄을 누르면 작업 창이 열린다.
 */
export function MobileStatusBoard() {
  const { user, logout } = useAuth()
  const [rows, setRows] = useState<TraceBarcodeOption[] | null>(null)
  const [inventories, setInventories] = useState<Inventory[]>([])
  // 'all' = 처음 화면: 모든 단계를 한 목록에. 단계 탭을 누르면 그 단계만.
  const [group, setGroup] = useState<GroupKey | 'all'>('all')
  // 담당 층이 정해진 계정은 처음에 그 층을 보여 준다 (다른 층·전체도 눌러 볼 수 있다). 관리자와 담당 없는 계정은 전체.
  const [floor, setFloor] = useState<'all' | '1' | '2' | '3'>(() => {
    const mine = String(homeFloor(user) ?? '')
    return mine === '1' || mine === '2' || mine === '3' ? mine : 'all'
  })
  // 라인 고르기 (0 = 전체, NO_LINE = 미지정). 라인 번호는 층마다 달라서 층을 골랐을 때만 나온다.
  const [line, setLine] = useState(0)
  const [lineCards, setLineCards] = useState<LineCard[]>([])
  const [refreshing, setRefreshing] = useState(false)
  const [updatedAt, setUpdatedAt] = useState('')
  // 편집 권한이 있으면 작업 창에서 롤별 작업 시작·완료를 한다 (PC 작업 창과 같은 창).
  const canWork = user?.role === 'editor' || user?.role === 'admin'
  const [workTarget, setWorkTarget] = useState<WorkDialogTarget | null>(null)
  const [scanOpen, setScanOpen] = useState(false)
  const [openKey, setOpenKey] = useState('')
  const [view, setView] = useState<ViewKey>('today')
  // 아래에서 올라오는 창: 층·라인 고르기, 내 메뉴(PC 화면 · 로그아웃)
  const [placeOpen, setPlaceOpen] = useState(false)
  // 업체 고르기: '' = 전체 업체
  const [company, setCompany] = useState('')
  const [menuOpen, setMenuOpen] = useState(false)
  // 맨 위에서 아래로 당겨 새로고침
  const pullStart = useRef<number | null>(null)
  const [pull, setPull] = useState(0)

  const load = useCallback(async () => {
    setRefreshing(true)
    try {
      const [barcodes, inventory, cards] = await Promise.all([
        fetch('/api/trace-barcodes', { cache: 'no-store' }).then((response) => response.json()),
        fetch('/api/inventory', { cache: 'no-store' }).then((response) => response.json()),
        fetch('/api/lot-cards?lines=1', { cache: 'no-store' }).then((response) => response.json()),
      ])
      const nextRows: TraceBarcodeOption[] = Array.isArray(barcodes?.data) ? barcodes.data : []
      setRows(nextRows)
      setInventories(Array.isArray(inventory?.data) ? inventory.data : [])
      setLineCards(Array.isArray(cards?.data) ? cards.data : [])
      setUpdatedAt(new Date().toISOString())
      return nextRows
    } catch {
      setRows((current) => current ?? [])
      return null
    } finally {
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    void load()
    const timer = window.setInterval(() => void load(), REFRESH_MS)
    const onFocus = () => void load()
    window.addEventListener('focus', onFocus)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('focus', onFocus)
    }
  }, [load])

  /** 읽은 바코드의 작업 창을 연다. 목록에 없으면 방금 등록된 것일 수 있어 한 번 새로 읽는다. */
  const openByBarcode = useCallback(async (raw: string) => {
    const code = cleanBarcode(raw)
    if (!code) return
    setScanOpen(false)
    const match = (list: TraceBarcodeOption[] | null) => list?.find((row) => row.barcode.toUpperCase() === code)
    const found = match(rows) ?? match(await load())
    if (!found) {
      toast.error(`등록되지 않은 바코드입니다: ${code}`)
      return
    }
    if (found.status === 'shipped') {
      toast.info(`이미 출고된 제품입니다: ${found.company} ${found.product}`)
      return
    }
    if (!canWork) {
      toast.error('작업 시작·완료 권한이 없는 계정입니다.')
      return
    }
    navigator.vibrate?.(80)
    setWorkTarget(workTargetOf(found))
  }, [rows, load, canWork])

  // 스캐너(키보드처럼 입력)로 찍으면 입력칸을 누르지 않아도 바로 작업 창을 연다. 다른 제품 창이 열려 있으면 그 제품으로 바뀐다.
  const openRef = useRef(openByBarcode)
  openRef.current = openByBarcode
  useEffect(() => {
    let buffer = ''
    let last = 0
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      if (target && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))) return
      if (event.ctrlKey || event.metaKey || event.altKey) return
      const now = Date.now()
      if (now - last > SCAN_KEY_GAP_MS) buffer = ''
      last = now
      if (event.key === 'Enter') {
        if (buffer.length >= SCAN_MIN_LENGTH) {
          // 스캐너 끝의 Enter 가 작업 창의 [작업 시작] 같은 버튼을 누르지 않게 막는다.
          event.preventDefault()
          event.stopPropagation()
          void openRef.current(buffer)
        }
        buffer = ''
        return
      }
      buffer += scanCharOf(event)
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [])

  // 입고 한 건 = 한 줄 = 한 단계. 롤 상태가 섞여 있어도 탭 하나에만 나온다:
  // 아무 롤도 시작 안 했으면 입고, 하나라도 시작했고 다 끝나지 않았으면 작업중, 모두 끝났으면 작업완료, 모두 나갔으면 출고.
  const suggestFor = useMemo(() => suggestLines(lineCards), [lineCards])
  const allBundles = useMemo(() => {
    const groups = new Map<string, TraceBarcodeOption[]>()
    for (const row of rows ?? []) groups.set(inboundKey(row), [...(groups.get(inboundKey(row)) ?? []), row])
    return [...groups.entries()].map(([key, items]) => {
      const all = items.sort((a, b) => a.barcode.localeCompare(b.barcode))
      // 이 입고의 롤들을 작업한(작업하기로 고른) 라인 번호
      const lines = [...new Set(lineCards
        .filter((card) => card.inventoryId === key || all.some((row) => row.barcode === card.barcode))
        .map((card) => card.workLine))].sort((a, b) => a - b)
      // 라인을 아직 안 골랐으면, 같은 업체·품명이 전에 작업된 라인을 '예상'으로 본다.
      const guess = lines.length === 0 ? suggestFor(all[0].floor, all[0].company, all[0].product) : 0
      return {
        key,
        all,
        lines: guess ? [guess] : lines,
        expected: guess > 0,
        total: Math.round(all.reduce((sum, row) => sum + (row.quantity || 0), 0) * 100) / 100,
        stage: groupOf(inboundStatus(all.map((row) => row.status))),
        updatedAt: all.map((row) => lastLog(row)?.at ?? row.createdAt).sort().at(-1) ?? '',
      }
    })
  }, [rows, lineCards, suggestFor])

  // 보기별 목록 (층·라인을 고른 뒤). 완료 = 모든 롤 작업이 끝난 것(작업완료·출고).
  const byView = useMemo(() => {
    const today = seoulIsoDate().replace(/-/g, '')
    const result: Record<ViewKey, typeof allBundles> = { today: [], old: [], history: [] }
    for (const bundle of allBundles) {
      if (floor !== 'all' && String(bundle.all[0].floor) !== floor) continue
      if (line && !(line === NO_LINE ? bundle.lines.length === 0 : bundle.lines.includes(line))) continue
      const received = bundle.all[0].receivedAt.replace(/\D/g, '').slice(0, 8)
      const finished = bundle.stage === 'done' || bundle.stage === 'out'
      if (received === today) result.today.push(bundle)
      else if (!finished) result.old.push(bundle)
      if (finished) result.history.push(bundle)
    }
    return result
  }, [allBundles, floor, line])
  const visible = byView[view]

  // 지금 보기(층·라인·날짜 조건)에 들어 있는 업체와 건수. 고른 업체가 이 보기에 없으면 전체로 본다.
  const companies = useMemo(() => {
    const map = new Map<string, number>()
    for (const bundle of visible) map.set(bundle.all[0].company, (map.get(bundle.all[0].company) ?? 0) + 1)
    return [...map.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'ko'))
  }, [visible])
  const pickedCompany = companies.some(([name]) => name === company) ? company : ''
  const inCompany = useMemo(() => (pickedCompany ? visible.filter((bundle) => bundle.all[0].company === pickedCompany) : visible), [visible, pickedCompany])

  const counts = useMemo(() => {
    const result = { in: 0, work: 0, done: 0, out: 0 } as Record<GroupKey, number>
    for (const bundle of inCompany) result[bundle.stage] += 1
    return result
  }, [inCompany])

  // 오늘·이전 미완료는 작업중 → 입고 → 작업완료 → 출고 순, 완료 이력은 최근에 끝난 것부터.
  const bundles = useMemo(
    () => inCompany
      .filter((bundle) => group === 'all' || bundle.stage === group)
      .sort((a, b) => (view === 'history' ? 0 : STAGE_ORDER.indexOf(a.stage) - STAGE_ORDER.indexOf(b.stage)) || b.updatedAt.localeCompare(a.updatedAt)),
    [inCompany, group, view],
  )
  const stageTabs = GROUPS.filter((item) => (VIEWS.find((entry) => entry.key === view)!.stages as readonly string[]).includes(item.key))

  // 누른 입고의 작업 창. 롤마다 바코드를 만든 입고는 모든 롤을, 바코드 하나짜리(예전·직접 등록)는 그 바코드를 연다.
  const opened = allBundles.find((bundle) => bundle.key === openKey)
  const inventory = inventories.find((item) => item.id === openKey)
  const bundleTarget: WorkDialogTarget | null = !opened ? null : !inventory?.rollLots?.length ? workTargetOf(opened.all[0]) : {
    barcode: '',
    status: inboundStatus(opened.all.map((row) => row.status)),
    company: opened.all[0].company,
    product: opened.all[0].product,
    floor: opened.all[0].floor,
    inboundQuantity: `${inventory.quantity} ${inventory.quantityUnit}`,
    inventory: {
      id: inventory.id,
      company: opened.all[0].company,
      product: opened.all[0].product,
      issueDate: inventory.issueDate,
      floor: opened.all[0].floor,
      lots: inventory.rollLots,
      weights: inventory.rollLots.map((_, index) => (inventory.quantityUnit === 'Kg' ? inventory.rollQuantities?.[index] ?? (inventory.rollLots?.length === 1 ? inventory.quantity : 0) : 0)),
    },
  }

  const active = GROUPS.find((item) => item.key === group)

  const updatedText = updatedAt ? new Date(updatedAt).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' }) : ''
  const placeText = floor === 'all' ? '전체 층' : `${floor}층 · ${line === NO_LINE ? '라인 미지정' : line ? lineName(Number(floor), line) : '전체 라인'}`
  const chip = (selected: boolean) => cn(
    'inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-sm font-bold transition-colors',
    selected ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900' : 'bg-white text-slate-600 ring-1 ring-slate-200 active:bg-slate-50 dark:bg-card dark:text-slate-300 dark:ring-white/10',
  )
  const choice = (selected: boolean) => cn(
    'h-11 rounded-xl text-sm font-bold transition-colors',
    selected ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900' : 'bg-slate-100 text-slate-600 active:bg-slate-200 dark:bg-white/5 dark:text-slate-300',
  )

  return (
    <div
      className="flex min-h-dvh w-full flex-col bg-slate-50 dark:bg-background"
      // 창(작업 창 · 고르기 창) 안에서 끄는 것은 새로고침으로 보지 않는다 (포털이라 화면 밖 DOM).
      onTouchStart={(event) => { pullStart.current = window.scrollY <= 0 && event.currentTarget.contains(event.target as Node) ? event.touches[0].clientY : null }}
      onTouchMove={(event) => { if (pullStart.current != null) setPull(Math.max(0, Math.min(96, (event.touches[0].clientY - pullStart.current) * 0.5))) }}
      onTouchEnd={() => { if (pull >= PULL_TRIGGER) void load(); pullStart.current = null; setPull(0) }}
    >
      {/* 머리: 제목 · 스캔 · 알림 · 내 메뉴 */}
      <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/95 px-4 pb-2.5 pt-[max(env(safe-area-inset-top),0.625rem)] backdrop-blur dark:border-white/10 dark:bg-card/95 sm:px-6">
        <div className="mx-auto flex w-full max-w-6xl items-center gap-2">
          <div className="min-w-0 flex-1">
            <h1 className="text-xl font-extrabold leading-tight text-slate-900 dark:text-white">작업 현황</h1>
            <p className="flex items-center gap-1 text-xs tabular-nums text-slate-400">
              {refreshing ? <><Loader2 className="h-3 w-3 animate-spin" />새로 읽는 중</> : updatedText ? `${updatedText} 기준 · 당겨서 새로고침` : ''}
            </p>
          </div>
          {/* 작업자는 아래 목록에서 고른다. 바코드 스캔은 검사원·관리자만. */}
          {user?.duty !== 'worker' && (
            <button type="button" onClick={() => setScanOpen(true)} className="inline-flex h-10 items-center gap-1.5 rounded-full bg-amber-500 px-4 text-sm font-bold text-white shadow-sm active:bg-amber-600">
              <ScanBarcode className="h-5 w-5" />
              <span className="hidden sm:inline">바코드 스캔</span>
            </button>
          )}
          {/* 알림: 작업 시작·완료·취소가 생기면 소리 + 화면 알림 (앱을 켜 둔 동안) */}
          <NotificationBell triggerClassName="h-10 w-10 rounded-full text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/10" />
          <button type="button" onClick={() => setMenuOpen(true)} aria-label="내 메뉴" className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-900 text-sm font-bold text-white dark:bg-white dark:text-slate-900">
            {user?.displayName?.slice(0, 1) ?? '나'}
          </button>
        </div>
      </header>

      {/* 당겨서 새로고침 표시 */}
      <div className="flex items-end justify-center overflow-hidden text-slate-400" style={{ height: pull }}>
        <RefreshCw className="mb-2 h-5 w-5" style={{ transform: `rotate(${pull * 4}deg)`, opacity: pull / PULL_TRIGGER }} />
      </div>

      {/* 고르기: 보기 한 줄 + (층·라인, 단계) 한 줄 */}
      <nav className="mx-auto w-full max-w-6xl space-y-2.5 px-4 pt-3 sm:px-6 sm:pt-5">
        <div className="grid grid-cols-3 rounded-xl bg-slate-200/70 p-1 dark:bg-white/5" role="group" aria-label="보기">
          {VIEWS.map((item) => {
            const selected = view === item.key
            const count = rows ? byView[item.key].length : null
            return (
              <button
                key={item.key}
                type="button"
                aria-pressed={selected}
                onClick={() => { setView(item.key); setGroup('all') }}
                className={cn('flex h-9 items-center justify-center gap-1.5 rounded-lg text-sm font-bold transition-colors', selected ? 'bg-white text-slate-900 shadow-sm dark:bg-card dark:text-white' : 'text-slate-500 dark:text-slate-400')}
              >
                {item.label}
                <span className={cn('tabular-nums', item.key === 'old' && (count ?? 0) > 0 ? 'text-rose-500' : selected ? 'text-slate-400' : 'text-slate-400/80')}>{count ?? '–'}</span>
              </button>
            )
          })}
        </div>
        {/* 업체 탭: 지금 보기에 들어 있는 업체만, 건수 많은 순. 업체가 하나뿐이면 감춘다. */}
        {companies.length > 1 && (
          <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-0.5 [scrollbar-width:none] sm:mx-0 sm:px-0" role="tablist" aria-label="업체">
            {[['', visible.length] as const, ...companies].map(([name, count]) => {
              const selected = pickedCompany === name
              return (
                <button
                  key={name || 'all'}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setCompany(name)}
                  className={cn(
                    'inline-flex h-11 shrink-0 items-center gap-2 rounded-xl px-4 text-[15px] font-bold transition-colors',
                    selected ? 'bg-blue-600 text-white shadow-sm' : 'bg-white text-slate-700 ring-1 ring-slate-200 active:bg-slate-100 dark:bg-card dark:text-slate-200 dark:ring-white/10',
                  )}
                >
                  {name || '전체 업체'}
                  <span className={cn('rounded-full px-2 text-sm tabular-nums', selected ? 'bg-white/25' : 'bg-slate-100 text-slate-500 dark:bg-white/10')}>{count}</span>
                </button>
              )
            })}
          </div>
        )}
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-0.5 [scrollbar-width:none] sm:mx-0 sm:px-0" role="group" aria-label="층 · 단계">
          <button type="button" onClick={() => setPlaceOpen(true)} className={cn(chip(floor !== 'all'), 'pr-2.5')}>
            {placeText}
            <ChevronDown className="h-4 w-4 opacity-60" />
          </button>
          <span className="my-1.5 w-px shrink-0 bg-slate-200 dark:bg-white/10" />
          {([{ key: 'all', label: '전체', tone: '' }, ...stageTabs] as const).map((item) => {
            const selected = group === item.key
            const count = item.key === 'all' ? inCompany.length : counts[item.key]
            return (
              <button key={item.key} type="button" aria-pressed={selected} onClick={() => setGroup(item.key)} className={chip(selected)}>
                {item.tone && <span className={cn('h-2 w-2 rounded-full', item.tone)} />}
                {item.label}
                <span className={cn('tabular-nums', selected ? 'opacity-70' : 'text-slate-400')}>{rows ? count : '–'}</span>
              </button>
            )
          })}
        </div>
      </nav>

      {/* 목록 */}
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-24 pt-3 sm:px-6 sm:pt-4">
        {rows === null ? (
          <div className="flex justify-center py-16 text-slate-400"><Loader2 className="h-6 w-6 animate-spin" /></div>
        ) : bundles.length === 0 ? (
          <div className="flex flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-slate-200 py-16 text-slate-400 dark:border-white/10">
            <Inbox className="h-8 w-8" />
            <p className="px-6 text-center text-sm font-semibold">{view === 'today' ? '오늘 입고된 ' : view === 'old' ? '이전 날짜의 ' : '완료된 '}{line === NO_LINE ? '라인 미지정 ' : line ? `${lineName(Number(floor), line)} ` : ''}{active ? `${active.label} ` : ''}제품이 없습니다.</p>
          </div>
        ) : (
          <ul className="grid gap-2.5 lg:grid-cols-2">
            {bundles.map(({ key, all, total, stage, lines, expected }) => {
              const current = GROUPS.find((item) => item.key === stage)!
              const doneCount = all.filter((row) => groupOf(row.status) === 'done' || groupOf(row.status) === 'out').length
              const meta = [
                `${all[0].floor}층`,
                ...lines.map((no) => `${lineName(Number(all[0].floor), no)}${expected ? ' (예상)' : ''}`),
                dayText(all[0].receivedAt),
                `${all.length}롤${total > 0 ? ` · ${total.toLocaleString('ko-KR')} ${all[0].quantityUnit}` : ''}`,
              ]
              return (
                <li key={key}>
                  <button
                    type="button"
                    onClick={() => setOpenKey(key)}
                    className="w-full rounded-2xl bg-white p-4 text-left shadow-sm ring-1 ring-slate-200 transition active:scale-[0.99] active:bg-slate-50 dark:bg-card dark:ring-white/10"
                  >
                    <span className="flex items-start gap-3">
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13px] font-semibold text-slate-500 dark:text-slate-400">{all[0].company}</span>
                        <b className="block break-words text-lg font-extrabold leading-snug tabular-nums text-slate-900 dark:text-white">{all[0].product.replace(/\*/g, ' × ')}</b>
                      </span>
                      <span className={cn('shrink-0 rounded-full px-2.5 py-1 text-xs font-bold ring-1', current.soft)}>{current.label}</span>
                    </span>
                    <span className="mt-1 block text-[13px] tabular-nums text-slate-500 dark:text-slate-400">{meta.join(' · ')}</span>
                    <span className="mt-3 flex items-center gap-2.5">
                      <span className="flex h-1.5 flex-1 gap-0.5" aria-hidden>
                        {all.map((row) => (
                          <span key={row.id} className={cn('h-full flex-1 rounded-full', groupOf(row.status) === 'in' ? 'bg-slate-200 dark:bg-white/10' : GROUPS.find((item) => item.key === groupOf(row.status))?.tone)} />
                        ))}
                      </span>
                      <span className="text-xs font-semibold tabular-nums text-slate-500">완료 {doneCount}/{all.length}</span>
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </main>

      {/* 층 · 라인 고르기 */}
      <Sheet open={placeOpen} onOpenChange={setPlaceOpen}>
        <SheetContent side="bottom" className="rounded-t-2xl pb-[max(env(safe-area-inset-bottom),1rem)]">
          <SheetHeader>
            <SheetTitle>층 · 라인</SheetTitle>
            <SheetDescription>보고 싶은 층과 라인을 고르세요.</SheetDescription>
          </SheetHeader>
          <div className="space-y-4 px-4">
            <div className="grid grid-cols-4 gap-2">
              {(['all', '1', '2', '3'] as const).map((item) => (
                <button key={item} type="button" aria-pressed={floor === item} onClick={() => { setFloor(item); setLine(0); if (item === 'all') setPlaceOpen(false) }} className={choice(floor === item)}>
                  {item === 'all' ? '전체' : `${item}층`}
                </button>
              ))}
            </div>
            {floor !== 'all' && (
              <div>
                <p className="mb-2 text-xs font-bold text-slate-500">라인</p>
                <div className="grid grid-cols-3 gap-2">
                  {[{ no: 0 }, ...linesOf(Number(floor)), { no: NO_LINE }].map((item) => (
                    <button key={item.no} type="button" aria-pressed={line === item.no} onClick={() => { setLine(item.no); setPlaceOpen(false) }} className={choice(line === item.no)}>
                      {item.no === NO_LINE ? '미지정' : item.no ? lineName(Number(floor), item.no) : '전체 라인'}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </SheetContent>
      </Sheet>

      {/* 내 메뉴 */}
      <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
        <SheetContent side="bottom" className="rounded-t-2xl pb-[max(env(safe-area-inset-bottom),1rem)]">
          <SheetHeader>
            <SheetTitle>{user?.displayName ?? '내 메뉴'}</SheetTitle>
            <SheetDescription>{updatedText ? `${updatedText} 기준 현황` : 'WOORI-HIP'}</SheetDescription>
          </SheetHeader>
          <div className="grid gap-2 px-4">
            <button type="button" onClick={() => { setMenuOpen(false); void load() }} className="flex h-12 items-center gap-3 rounded-xl bg-slate-100 px-4 text-sm font-bold text-slate-700 active:bg-slate-200 dark:bg-white/5 dark:text-slate-200"><RefreshCw className="h-5 w-5" />지금 새로고침</button>
            {/* PC 화면(/)으로 바꾸기. PC 위쪽의 [모바일] 로 다시 온다. */}
            <Link href="/" className="flex h-12 items-center gap-3 rounded-xl bg-slate-100 px-4 text-sm font-bold text-slate-700 active:bg-slate-200 dark:bg-white/5 dark:text-slate-200"><Monitor className="h-5 w-5" />PC 화면으로 보기</Link>
            <button type="button" onClick={logout} className="flex h-12 items-center gap-3 rounded-xl bg-rose-50 px-4 text-sm font-bold text-rose-600 active:bg-rose-100 dark:bg-rose-500/10 dark:text-rose-300"><LogOut className="h-5 w-5" />로그아웃</button>
          </div>
        </SheetContent>
      </Sheet>

      <WorkDialog target={workTarget ?? bundleTarget} onClose={() => { setWorkTarget(null); setOpenKey(''); void load() }} onChanged={() => void load()} />
      <BarcodeScanDialog
        open={scanOpen}
        onOpenChange={setScanOpen}
        onDetect={(code) => void openByBarcode(code)}
        title="바코드 스캔"
        description="제품에 붙은 바코드 라벨을 비추거나 스캐너로 찍으면 작업 창이 열립니다."
      />
    </div>
  )
}
