'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { ArrowDownToLine, ArrowUpFromLine, Barcode, CheckCircle2, Inbox, LayoutGrid, Loader2, LogOut, Monitor, Play, RefreshCw, ScanBarcode, Wrench } from 'lucide-react'
import { toast } from 'sonner'
import { BarcodeScanDialog } from '@/components/shared/barcode-scan-dialog'
import { WorkDialog, type WorkDialogTarget } from '@/components/shipment/work-dialog'
import { NotificationBell } from '@/components/layout/notification-bell'
import { useAuth } from '@/components/auth/auth-context'
import { BARCODE_STATUS_LABEL, type BarcodeStatus, type StatusLogEntry, type TraceBarcodeOption } from '@/lib/trace'
import { cleanBarcode } from '@/lib/inbound'
import { cn } from '@/lib/utils'

/** 폰 화면의 4단계. 바코드 상태를 이렇게 묶는다. */
const GROUPS = [
  { key: 'in', label: '입고', statuses: ['received'], icon: ArrowDownToLine, tone: 'bg-sky-500', text: 'text-sky-600 dark:text-sky-300' },
  { key: 'work', label: '작업중', statuses: ['working', 'paused'], icon: Wrench, tone: 'bg-amber-500', text: 'text-amber-600 dark:text-amber-300' },
  { key: 'done', label: '작업완료', statuses: ['done', 'shipReady'], icon: CheckCircle2, tone: 'bg-emerald-500', text: 'text-emerald-600 dark:text-emerald-300' },
  { key: 'out', label: '출고', statuses: ['shipped'], icon: ArrowUpFromLine, tone: 'bg-violet-500', text: 'text-violet-600 dark:text-violet-300' },
] as const
type GroupKey = (typeof GROUPS)[number]['key']
/** 전체 목록에서 단계 순서: 지금 손대는 작업중이 맨 위 */
const STAGE_ORDER: GroupKey[] = ['work', 'in', 'done', 'out']

const STATUS_BADGE: Record<BarcodeStatus, string> = {
  received: 'bg-sky-100 text-sky-700 dark:bg-sky-500/20 dark:text-sky-300',
  working: 'bg-amber-500 text-white',
  paused: 'bg-sky-600 text-white',
  done: 'bg-emerald-600 text-white',
  shipReady: 'bg-emerald-600 text-white',
  shipped: 'bg-violet-600 text-white',
}

/** 출고는 최근 7일 것만 보여 준다. */
const SHIPPED_DAYS = 7
const REFRESH_MS = 30_000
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

type Card = { barcode?: string; workStatus?: string }

function groupOf(status: BarcodeStatus): GroupKey {
  return GROUPS.find((group) => (group.statuses as readonly string[]).includes(status))?.key ?? 'in'
}

function lastLog(row: TraceBarcodeOption): StatusLogEntry | undefined {
  return row.statusLog?.[row.statusLog.length - 1]
}

function ago(iso?: string) {
  if (!iso) return ''
  const minutes = (Date.now() - new Date(iso).getTime()) / 60_000
  if (minutes < 1) return '방금'
  if (minutes < 60) return `${Math.floor(minutes)}분 전`
  if (minutes < 24 * 60) return `${Math.floor(minutes / 60)}시간 전`
  return new Date(iso).toLocaleDateString('ko-KR', { month: 'numeric', day: 'numeric' })
}

/**
 * 폰용 재고·작업 현황 (/m). 메뉴 없이 입고 · 작업중 · 작업완료 · 출고만 본다.
 * 바코드 상태(현장 작업 시작·완료로 바뀜)와 이력카드(롤) 진행을 30초마다 다시 읽는다.
 */
export function MobileStatusBoard() {
  const { user, logout } = useAuth()
  const [rows, setRows] = useState<TraceBarcodeOption[] | null>(null)
  const [cards, setCards] = useState<Card[]>([])
  // 'all' = 처음 화면: 모든 단계를 한 목록에. 단계 탭을 누르면 그 단계만.
  const [group, setGroup] = useState<GroupKey | 'all'>('all')
  const [floor, setFloor] = useState<'all' | '1' | '2' | '3'>('all')
  const [refreshing, setRefreshing] = useState(false)
  const [updatedAt, setUpdatedAt] = useState('')
  // 편집 권한이 있으면 카드에서 [작업하기]로 롤별 작업 시작·완료를 한다 (PC 작업 창과 같은 창).
  const canWork = user?.role === 'editor' || user?.role === 'admin'
  const [workTarget, setWorkTarget] = useState<WorkDialogTarget | null>(null)
  const [scanOpen, setScanOpen] = useState(false)

  const load = useCallback(async () => {
    setRefreshing(true)
    try {
      const [barcodes, lotCards] = await Promise.all([
        fetch('/api/trace-barcodes', { cache: 'no-store' }).then((response) => response.json()),
        fetch('/api/lot-cards', { cache: 'no-store' }).then((response) => response.json()),
      ])
      const nextRows: TraceBarcodeOption[] = Array.isArray(barcodes?.data) ? barcodes.data : []
      setRows(nextRows)
      setCards(Array.isArray(lotCards?.data) ? lotCards.data : [])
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

  // 바코드별 롤 진행 (완료 / 전체)
  const rolls = useMemo(() => {
    const map = new Map<string, { done: number; working: number; total: number }>()
    for (const card of cards) {
      const key = (card.barcode ?? '').trim().toUpperCase()
      if (!key) continue
      const item = map.get(key) ?? { done: 0, working: 0, total: 0 }
      item.total += 1
      if (card.workStatus === 'done') item.done += 1
      if (card.workStatus === 'working') item.working += 1
      map.set(key, item)
    }
    return map
  }, [cards])

  const visible = useMemo(() => {
    const cutoff = Date.now() - SHIPPED_DAYS * 86_400_000
    return (rows ?? []).filter((row) => {
      if (floor !== 'all' && String(row.floor) !== floor) return false
      if (row.status === 'shipped') return new Date(lastLog(row)?.at ?? row.createdAt).getTime() >= cutoff
      return true
    })
  }, [rows, floor])

  const counts = useMemo(() => {
    const result = { in: 0, work: 0, done: 0, out: 0 } as Record<GroupKey, number>
    for (const row of visible) result[groupOf(row.status)] += 1
    return result
  }, [visible])

  // 전체로 볼 때는 작업중 → 입고 → 작업완료 → 출고 순, 같은 단계 안에서는 최근 것부터.
  const list = useMemo(
    () => visible
      .filter((row) => group === 'all' || groupOf(row.status) === group)
      .sort((a, b) => STAGE_ORDER.indexOf(groupOf(a.status)) - STAGE_ORDER.indexOf(groupOf(b.status))
        || (lastLog(b)?.at ?? b.createdAt).localeCompare(lastLog(a)?.at ?? a.createdAt)),
    [visible, group],
  )

  const active = GROUPS.find((item) => item.key === group)

  const updatedText = updatedAt ? new Date(updatedAt).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' }) : ''

  return (
    <div className="flex min-h-dvh w-full flex-col bg-slate-100 dark:bg-background">
      {/* 머리: 제목 · 층 고르기 · 알림/새로고침/로그아웃 */}
      <header className="sticky top-0 z-10 bg-slate-900 px-4 pb-3 pt-[max(env(safe-area-inset-top),0.75rem)] text-white sm:px-6 sm:pb-4">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center gap-x-6 gap-y-3">
          <div className="min-w-0 flex-1 sm:flex-none">
            <p className="text-[11px] font-semibold tracking-[0.18em] text-white/50">WOORI-HIP</p>
            <h1 className="text-lg font-extrabold leading-tight sm:text-xl">작업 현황</h1>
          </div>
          <div className="order-last flex w-full gap-1 rounded-xl bg-white/10 p-1 sm:order-none sm:w-auto">
            {(['all', '1', '2', '3'] as const).map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => setFloor(item)}
                className={cn(
                  'flex-1 rounded-lg px-5 py-1.5 text-sm font-bold transition-colors sm:flex-none',
                  floor === item ? 'bg-white text-slate-900 shadow-sm' : 'text-white/60 active:bg-white/10',
                )}
              >
                {item === 'all' ? '전체' : `${item}층`}
              </button>
            ))}
          </div>
          <div className="ml-auto flex items-center gap-1">
            {updatedText && <span className="mr-1 hidden text-xs tabular-nums text-white/50 sm:inline">{updatedText} 기준</span>}
            <button
              type="button"
              onClick={() => setScanOpen(true)}
              className="mr-1 inline-flex h-10 items-center gap-1.5 rounded-full bg-amber-500 px-4 text-sm font-bold text-white shadow-sm active:bg-amber-600"
            >
              <ScanBarcode className="h-5 w-5" />
              <span className="hidden sm:inline">바코드 스캔</span>
            </button>
            {/* PC 화면(/)으로 바꾸기. PC 위쪽의 [모바일] 로 다시 온다. */}
            <Link
              href="/"
              title="PC 화면으로 보기"
              className="inline-flex h-10 items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-white/80 active:bg-white/10"
            >
              <Monitor className="h-5 w-5" />
              <span className="hidden sm:inline">PC</span>
            </Link>
            {/* 알림: 작업 시작·완료·취소가 생기면 소리 + 화면 알림 (앱을 켜 둔 동안) */}
            <NotificationBell triggerClassName="h-10 w-10 rounded-full text-white/80 hover:bg-white/10 hover:text-white" />
            <button type="button" onClick={() => void load()} aria-label="새로고침" className="flex h-10 w-10 items-center justify-center rounded-full text-white/80 active:bg-white/10">
              <RefreshCw className={cn('h-5 w-5', refreshing && 'animate-spin')} />
            </button>
            <button type="button" onClick={logout} aria-label="로그아웃" className="flex h-10 w-10 items-center justify-center rounded-full text-white/80 active:bg-white/10">
              <LogOut className="h-5 w-5" />
            </button>
          </div>
        </div>
      </header>

      {/* 단계 탭: 전체 · 입고 · 작업중 · 작업완료 · 출고 (숫자 = 건수) */}
      <nav className="mx-auto w-full max-w-6xl px-3 pt-3 sm:px-6 sm:pt-5">
        <div className="grid grid-cols-5 gap-1 rounded-2xl bg-white p-1.5 shadow-sm ring-1 ring-slate-200 dark:bg-card dark:ring-white/10">
          {([{ key: 'all', label: '전체', icon: LayoutGrid, text: 'text-slate-700 dark:text-slate-200' }, ...GROUPS] as const).map((item) => {
            const Icon = item.icon
            const selected = group === item.key
            const count = item.key === 'all' ? visible.length : counts[item.key]
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setGroup(item.key)}
                aria-pressed={selected}
                className={cn(
                  'flex min-w-0 flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-2 transition-colors sm:flex-row sm:gap-2 sm:py-2.5',
                  selected ? 'bg-slate-900 text-white shadow-sm dark:bg-white dark:text-slate-900' : 'text-slate-500 active:bg-slate-100 dark:text-slate-400 dark:active:bg-white/5',
                )}
              >
                <span className="flex items-center gap-1.5">
                  <Icon className={cn('hidden h-4 w-4 shrink-0 sm:block', !selected && item.text)} />
                  <span className="truncate text-xs font-bold sm:text-sm">{item.label}</span>
                </span>
                <span
                  className={cn(
                    'min-w-[1.75rem] rounded-full px-1.5 text-center text-sm font-extrabold tabular-nums sm:text-[13px]',
                    selected ? 'bg-white/20 dark:bg-slate-900/10' : cn('bg-slate-100 dark:bg-white/10', count > 0 ? item.text : 'text-slate-400'),
                  )}
                >
                  {rows ? count : '–'}
                </span>
              </button>
            )
          })}
        </div>
      </nav>

      {/* 목록 */}
      <main className="mx-auto w-full max-w-6xl flex-1 px-3 pb-24 pt-3 sm:px-6 sm:pt-4">
        <p className="mb-2 flex justify-end gap-2 px-1 text-xs tabular-nums text-slate-400">
          {(group === 'out' || group === 'all') && <span>출고는 최근 {SHIPPED_DAYS}일</span>}
          {updatedText && <span className="sm:hidden">{updatedText} 기준</span>}
        </p>
        {rows === null ? (
          <div className="flex justify-center py-16 text-slate-400"><Loader2 className="h-6 w-6 animate-spin" /></div>
        ) : list.length === 0 ? (
          <div className="flex flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-slate-200 py-16 text-slate-400 dark:border-white/10">
            <Inbox className="h-8 w-8" />
            <p className="text-sm font-semibold">{active ? `${active.label} 중인 제품이 없습니다.` : '제품이 없습니다.'}</p>
          </div>
        ) : (
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {list.map((row) => {
              const roll = rolls.get(row.barcode.toUpperCase())
              const log = lastLog(row)
              const showRolls = !!roll && roll.total > 0 && (groupOf(row.status) === 'work' || groupOf(row.status) === 'done')
              const canOpen = canWork && row.status !== 'shipped'
              return (
                <li key={row.id} className="relative flex flex-col overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-200 dark:bg-card dark:ring-white/10">
                  <span className={cn('absolute inset-y-0 left-0 w-1.5', GROUPS.find((item) => item.key === groupOf(row.status))?.tone)} />
                  <div className="flex flex-1 flex-col p-4 pl-5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-base font-extrabold text-slate-900 dark:text-white">{row.company}</p>
                        <p className="truncate text-sm text-slate-500 dark:text-slate-400">{row.product}</p>
                      </div>
                      <span className={cn('shrink-0 rounded-full px-2.5 py-1 text-xs font-bold', STATUS_BADGE[row.status])}>{BARCODE_STATUS_LABEL[row.status]}</span>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-1.5 text-xs">
                      <span className="rounded-md bg-slate-900 px-2 py-0.5 font-bold text-white dark:bg-white dark:text-slate-900">{row.floor}층</span>
                      {row.quantity > 0 && (
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 font-semibold tabular-nums text-slate-700 dark:bg-white/10 dark:text-slate-200">
                          {row.quantity.toLocaleString('ko-KR')} {row.quantityUnit}
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 font-mono text-slate-500 dark:bg-white/10 dark:text-slate-400">
                        <Barcode className="h-3 w-3" />{row.barcode}
                      </span>
                    </div>

                    {/* 롤 진행: 롤 한 개 = 한 칸 (완료 초록 · 작업중 주황 · 남은 롤 회색) */}
                    {showRolls && roll && (
                      <div className="mt-4">
                        <div className="flex items-baseline justify-between text-xs font-semibold text-slate-500">
                          <span>롤 진행</span>
                          <span className="tabular-nums">
                            <b className="text-base text-slate-900 dark:text-white">{roll.done}</b> / {roll.total}
                            {roll.working > 0 && <span className="ml-1.5 text-amber-600 dark:text-amber-400">· 작업중 {roll.working}</span>}
                          </span>
                        </div>
                        <div className="mt-1.5 flex h-2.5 gap-1">
                          {Array.from({ length: roll.total }, (_, index) => (
                            <span
                              key={index}
                              className={cn(
                                'h-full flex-1 rounded-full',
                                index < roll.done ? 'bg-emerald-500'
                                  : index < roll.done + roll.working ? 'animate-pulse bg-amber-400'
                                    : 'bg-slate-200 dark:bg-white/10',
                              )}
                            />
                          ))}
                        </div>
                      </div>
                    )}

                    {(log || canOpen) && (
                      <div className="mt-auto flex items-center justify-between gap-2 pt-4">
                        {log ? (
                          <p className="flex min-w-0 items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[11px] font-bold text-slate-600 dark:bg-white/10 dark:text-slate-300">
                              {log.by?.slice(0, 1) || '·'}
                            </span>
                            <span className="min-w-0 truncate">
                              <b className="font-semibold text-slate-700 dark:text-slate-200">{log.by}</b> · {BARCODE_STATUS_LABEL[log.status]} · {ago(log.at)}
                            </span>
                          </p>
                        ) : <span />}
                        {canOpen && (
                          <button
                            type="button"
                            onClick={() => setWorkTarget(workTargetOf(row))}
                            className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-xl bg-amber-500 px-5 text-sm font-bold text-white shadow-sm shadow-amber-500/30 transition-colors active:bg-amber-600"
                          >
                            <Play className="h-4 w-4 fill-current" />작업하기
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
        )}
        {user && <p className="mt-8 text-center text-[11px] text-slate-400">{user.displayName} 로그인</p>}
      </main>

      <WorkDialog target={workTarget} onClose={() => setWorkTarget(null)} onChanged={() => void load()} />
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
