'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { ArrowDownToLine, ArrowUpFromLine, CheckCircle2, Loader2, LogOut, Play, RefreshCw, Wrench } from 'lucide-react'
import { WorkDialog, type WorkDialogTarget } from '@/components/shipment/work-dialog'
import { NotificationBell } from '@/components/layout/notification-bell'
import { useAuth } from '@/components/auth/auth-context'
import { getAuthHeaders } from '@/lib/auth-client'
import { BARCODE_STATUS_LABEL, type BarcodeStatus, type StatusLogEntry, type TraceBarcodeOption } from '@/lib/trace'
import { cn } from '@/lib/utils'

/** 폰 화면의 4단계. 바코드 상태를 이렇게 묶는다. */
const GROUPS = [
  { key: 'in', label: '입고', statuses: ['received'], icon: ArrowDownToLine, tone: 'bg-sky-500', soft: 'bg-sky-50 text-sky-700 ring-sky-200 dark:bg-sky-500/10 dark:text-sky-300 dark:ring-sky-500/30' },
  { key: 'work', label: '작업중', statuses: ['working', 'paused'], icon: Wrench, tone: 'bg-amber-500', soft: 'bg-amber-50 text-amber-700 ring-amber-200 dark:bg-amber-500/10 dark:text-amber-300 dark:ring-amber-500/30' },
  { key: 'done', label: '작업완료', statuses: ['done', 'shipReady'], icon: CheckCircle2, tone: 'bg-emerald-500', soft: 'bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-300 dark:ring-emerald-500/30' },
  { key: 'out', label: '출고', statuses: ['shipped'], icon: ArrowUpFromLine, tone: 'bg-violet-500', soft: 'bg-violet-50 text-violet-700 ring-violet-200 dark:bg-violet-500/10 dark:text-violet-300 dark:ring-violet-500/30' },
] as const
type GroupKey = (typeof GROUPS)[number]['key']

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
  const [group, setGroup] = useState<GroupKey>('work')
  const [floor, setFloor] = useState<'all' | '1' | '2' | '3'>('all')
  const [refreshing, setRefreshing] = useState(false)
  const [updatedAt, setUpdatedAt] = useState('')
  // 편집 권한이 있으면 카드에서 [작업하기]로 롤별 작업 시작·완료를 한다 (PC 작업 창과 같은 창).
  const canWork = user?.role === 'editor' || user?.role === 'admin'
  const [workTarget, setWorkTarget] = useState<WorkDialogTarget | null>(null)

  const load = useCallback(async () => {
    setRefreshing(true)
    try {
      const headers = getAuthHeaders()
      const [barcodes, lotCards] = await Promise.all([
        fetch('/api/trace-barcodes', { cache: 'no-store', headers }).then((response) => response.json()),
        fetch('/api/lot-cards', { cache: 'no-store', headers }).then((response) => response.json()),
      ])
      setRows(Array.isArray(barcodes?.data) ? barcodes.data : [])
      setCards(Array.isArray(lotCards?.data) ? lotCards.data : [])
      setUpdatedAt(new Date().toISOString())
    } catch {
      setRows((current) => current ?? [])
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

  const list = useMemo(
    () => visible
      .filter((row) => groupOf(row.status) === group)
      .sort((a, b) => (lastLog(b)?.at ?? b.createdAt).localeCompare(lastLog(a)?.at ?? a.createdAt)),
    [visible, group],
  )

  const active = GROUPS.find((item) => item.key === group) ?? GROUPS[0]

  return (
    <div className="mx-auto flex min-h-dvh max-w-lg flex-col bg-slate-100 dark:bg-background">
      {/* 머리 */}
      <header className="sticky top-0 z-10 bg-slate-900 px-4 pb-3 pt-[max(env(safe-area-inset-top),0.75rem)] text-white">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-[11px] font-semibold tracking-[0.18em] text-white/60">WOORI-HIP</p>
            <h1 className="text-lg font-extrabold">작업 현황</h1>
          </div>
          <div className="flex items-center gap-1">
            {/* 알림: 작업 시작·완료·취소가 생기면 소리 + 화면 알림 (앱을 켜 둔 동안) */}
            <NotificationBell triggerClassName="h-9 w-9 rounded-full text-white/80 hover:bg-white/10 hover:text-white" />
            <button type="button" onClick={() => void load()} aria-label="새로고침" className="rounded-full p-2 text-white/80 active:bg-white/10">
              <RefreshCw className={cn('h-5 w-5', refreshing && 'animate-spin')} />
            </button>
            <button type="button" onClick={logout} aria-label="로그아웃" className="rounded-full p-2 text-white/80 active:bg-white/10">
              <LogOut className="h-5 w-5" />
            </button>
          </div>
        </div>
        <div className="mt-3 flex gap-1 rounded-xl bg-white/10 p-1">
          {(['all', '1', '2', '3'] as const).map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => setFloor(item)}
              className={cn('flex-1 rounded-lg py-1.5 text-sm font-bold transition-colors', floor === item ? 'bg-white text-slate-900' : 'text-white/70')}
            >
              {item === 'all' ? '전체' : `${item}층`}
            </button>
          ))}
        </div>
      </header>

      {/* 4단계 요약 = 탭 */}
      <div className="grid grid-cols-4 gap-2 px-3 pt-3">
        {GROUPS.map((item) => {
          const Icon = item.icon
          const selected = group === item.key
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => setGroup(item.key)}
              className={cn(
                'flex flex-col items-center rounded-2xl bg-white px-1 py-2.5 shadow-sm ring-1 transition-all dark:bg-card',
                selected ? cn('ring-2', item.soft) : 'ring-slate-200 dark:ring-white/10',
              )}
            >
              <span className={cn('flex h-8 w-8 items-center justify-center rounded-full text-white', item.tone)}>
                <Icon className="h-4 w-4" />
              </span>
              <span className="mt-1 text-2xl font-extrabold tabular-nums text-slate-900 dark:text-white">{rows ? counts[item.key] : '–'}</span>
              <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">{item.label}</span>
            </button>
          )
        })}
      </div>

      {/* 목록 */}
      <main className="flex-1 px-3 pb-24 pt-3">
        <p className="mb-2 flex items-center justify-between px-1 text-xs text-slate-500">
          <span className="font-bold text-slate-700 dark:text-slate-200">{active.label} {list.length}건{group === 'out' ? ` · 최근 ${SHIPPED_DAYS}일` : ''}</span>
          {updatedAt && <span>{new Date(updatedAt).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' })} 기준</span>}
        </p>
        {rows === null ? (
          <div className="flex justify-center py-16 text-slate-400"><Loader2 className="h-6 w-6 animate-spin" /></div>
        ) : list.length === 0 ? (
          <p className="rounded-2xl bg-white py-14 text-center text-sm text-slate-400 dark:bg-card">{active.label} 중인 제품이 없습니다.</p>
        ) : (
          <ul className="space-y-2">
            {list.map((row) => {
              const roll = rolls.get(row.barcode.toUpperCase())
              const log = lastLog(row)
              const percent = roll && roll.total ? Math.round((roll.done / roll.total) * 100) : 0
              return (
                <li key={row.id} className="rounded-2xl bg-white p-3.5 shadow-sm ring-1 ring-slate-200 dark:bg-card dark:ring-white/10">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-[15px] font-extrabold text-slate-900 dark:text-white">{row.company}</p>
                      <p className="truncate text-sm text-slate-500 dark:text-slate-400">{row.product}</p>
                    </div>
                    <span className={cn('shrink-0 rounded-full px-2.5 py-0.5 text-xs font-bold', STATUS_BADGE[row.status])}>{BARCODE_STATUS_LABEL[row.status]}</span>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-semibold text-slate-700 dark:text-slate-200">{row.floor}층</span>
                    {row.quantity > 0 && <span>{row.quantity.toLocaleString('ko-KR')} {row.quantityUnit}</span>}
                    <span className="font-mono">{row.barcode}</span>
                  </div>
                  {roll && roll.total > 0 && (group === 'work' || group === 'done') && (
                    <div className="mt-2.5">
                      <div className="flex justify-between text-[11px] font-semibold text-slate-500">
                        <span>롤 진행</span>
                        <span className="tabular-nums"><b className="text-slate-900 dark:text-white">{roll.done}</b> / {roll.total}</span>
                      </div>
                      <div className="relative mt-1 h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-white/10">
                        <div className="absolute inset-y-0 left-0 rounded-full bg-emerald-500" style={{ width: `${percent}%` }} />
                        {roll.working > 0 && (
                          <div className="absolute inset-y-0 animate-pulse rounded-full bg-amber-400" style={{ left: `${percent}%`, width: `${(roll.working / roll.total) * 100}%` }} />
                        )}
                      </div>
                    </div>
                  )}
                  {(log || (canWork && row.status !== 'shipped')) && (
                    <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5 dark:border-white/10">
                      <p className="min-w-0 truncate text-[11px] text-slate-400">
                        {log ? `${BARCODE_STATUS_LABEL[log.status]} · ${log.by} · ${ago(log.at)}` : ''}
                      </p>
                      {canWork && row.status !== 'shipped' && (
                        <button
                          type="button"
                          onClick={() => setWorkTarget({
                            barcode: row.barcode,
                            company: row.company,
                            product: row.product,
                            floor: row.floor,
                            inboundQuantity: row.quantity > 0 ? `${row.quantity} ${row.quantityUnit}` : '',
                          })}
                          className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-sm font-bold text-white shadow-sm active:bg-amber-600"
                        >
                          <Play className="h-4 w-4" />작업하기
                        </button>
                      )}
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        )}
        {user && <p className="mt-6 text-center text-[11px] text-slate-400">{user.displayName} 로그인</p>}
      </main>

      <WorkDialog target={workTarget} onClose={() => setWorkTarget(null)} onChanged={() => void load()} />
    </div>
  )
}
