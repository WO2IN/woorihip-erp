'use client'

import { useCallback, useEffect, useRef, useState, useTransition, type PointerEvent as ReactPointerEvent, type ReactNode, type WheelEvent as ReactWheelEvent } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { AlertTriangle, Boxes, CalendarDays, CircleCheck, ChevronLeft, ChevronRight, ClipboardList, Factory, FileText, Hammer, Hourglass, Inbox, Info, LayoutDashboard, Megaphone, MoreHorizontal, PackageCheck, RefreshCw, Sparkles, Stamp, Thermometer, Truck, Workflow, Wrench } from 'lucide-react'
import { ExternalLinks } from '@/components/dashboard/external-links'
import { MenuQuickAccess } from '@/components/dashboard/menu-quick-access'
import { MovementTrend } from '@/components/dashboard/movement-trend'
import { useAuth } from '@/components/auth/auth-context'
import { approvalDocNoOf, pendingFor, type ApprovalRequest } from '@/lib/approval'
import { DashboardStats } from '@/lib/dashboard-stats'
import { FloorTask } from '@/lib/my-tasks'
import { PAGE_INSET, PageHeader } from '@/components/shared/page-header'
import { cn } from '@/lib/utils'
import { shiftIsoDate } from '@/lib/date-nav'
import { AbsenceBoard } from '@/components/dashboard/absence-board'
import { TaskBoard } from '@/components/dashboard/task-board'
import { BADGE, CARD, CardHeader, EmptyState, WEEKDAY, num, shortDate, type CardTone } from '@/components/dashboard/home-board-shared'


export function HomeBoard({ data, myTasks, today }: { data: DashboardStats; myTasks?: FloorTask[] | null; today: string }) {
  const { user } = useAuth()
  const isAdmin = user?.role === 'admin'
  // 관리자는 전 층을 보고, 층이 지정된 담당자는 자기 층을 맨 앞에 강조한다.
  const homeFloor = !isAdmin && user?.floor ? user.floor : null
  const scope = isAdmin
    ? '관리자 · 전체 현황'
    : user?.role === 'editor'
      ? (homeFloor ? `${homeFloor}층 편집자 · 내 층 중심` : '편집자')
      : '조회 전용'
  const viewportRef = useRef<HTMLDivElement>(null)
  const dragRef = useRef({ x: 0, y: 0, id: -1, active: false, moved: false })
  const wheelAt = useRef(0)
  const [page, setPage] = useState(0)
  const [dragX, setDragX] = useState(0)
  const [dragging, setDragging] = useState(false)
  const pageCount = 2

  useEffect(() => {
    const el = viewportRef.current
    if (!el) return
    const blockSelect = (event: Event) => {
      const target = event.target
      if (target instanceof Element && target.closest('input, textarea, select, option')) return
      event.preventDefault()
    }
    el.addEventListener('selectstart', blockSelect)
    return () => el.removeEventListener('selectstart', blockSelect)
  }, [])

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return
    dragRef.current = { x: event.clientX, y: event.clientY, id: event.pointerId, active: false, moved: false }
  }

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current
    if (drag.id !== event.pointerId) return
    const dx = event.clientX - drag.x
    const dy = event.clientY - drag.y
    if (!drag.active) {
      if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return
      if (Math.abs(dy) > Math.abs(dx)) {
        drag.id = -1
        return
      }
      drag.active = true
      drag.moved = true
      setDragging(true)
      window.getSelection()?.removeAllRanges()
      viewportRef.current?.setPointerCapture(event.pointerId)
    }
    const blocked = (page === 0 && dx > 0) || (page === pageCount - 1 && dx < 0)
    setDragX(blocked ? 0 : dx)
  }

  const onPointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current
    if (drag.id !== event.pointerId) return
    const dx = event.clientX - drag.x
    if (drag.active) {
      const width = viewportRef.current?.clientWidth || 1
      const threshold = Math.min(140, width * 0.18)
      if (dx <= -threshold) setPage((current) => Math.min(pageCount - 1, current + 1))
      else if (dx >= threshold) setPage((current) => Math.max(0, current - 1))
    }
    drag.id = -1
    drag.active = false
    setDragging(false)
    setDragX(0)
    window.setTimeout(() => {
      dragRef.current.moved = false
    }, 0)
  }

  const onClickCapture = (event: React.MouseEvent<HTMLDivElement>) => {
    if (!dragRef.current.moved) return
    event.preventDefault()
    event.stopPropagation()
    dragRef.current.moved = false
  }

  const onWheel = (event: ReactWheelEvent<HTMLDivElement>) => {
    if (Math.abs(event.deltaX) < 30 || Math.abs(event.deltaX) <= Math.abs(event.deltaY)) return
    const now = performance.now()
    if (now - wheelAt.current < 650) return
    if (event.deltaX > 0 && page < pageCount - 1) {
      wheelAt.current = now
      setPage(page + 1)
    } else if (event.deltaX < 0 && page > 0) {
      wheelAt.current = now
      setPage(page - 1)
    }
  }

  const positive = data.process.stockPositive
  const zero = data.process.stockZero
  const long = data.process.stockLong

  return (
    <div
      ref={viewportRef}
      className="absolute inset-0 select-none overflow-hidden [&_*]:select-none"
      onDragStart={(event) => event.preventDefault()}
      style={{ touchAction: 'pan-y' }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onClickCapture={onClickCapture}
      onWheel={onWheel}
    >
      <div
        className="flex h-full w-full"
        style={{
          transform: `translate3d(calc(${-page * 100}% + ${dragX}px), 0, 0)`,
          transition: dragging ? 'none' : 'transform 460ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
      >
        <section className="h-full w-full shrink-0 overflow-y-auto overscroll-y-contain [scrollbar-width:none] [&::-webkit-scrollbar]:!hidden" aria-label="운영 현황">
    <div className={cn(PAGE_INSET, 'space-y-6 pb-16')}>
      <BoardHeader date={data.today.date} maxDate={today} />

      <MenuQuickAccess />

      <TodayFlow data={data} scope={scope} />

      <section className="grid gap-5 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <BarcodeStatusPanel barcode={data.process.views.barcodeStatus} initialFloor={homeFloor} />
        <FloorCheckPanel data={data} />
      </section>

      <section className={cn('grid gap-5', isAdmin ? 'xl:grid-cols-[minmax(0,1.35fr)_minmax(0,0.95fr)_minmax(0,1fr)]' : 'xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]')}>
        <MovementTrend week={data.process.views.trend.week} month={data.process.views.trend.month} />

        {isAdmin && (
          <Panel icon={<AlertTriangle className="h-4 w-4" />} title="품질 불량 현황" tone="rose" href="/quality/nonconformity" linkLabel="상세보기">
            <DefectStatus customer={data.quality.customerNc} process={data.quality.processNc} open={data.quality.openNc} />
          </Panel>
        )}

        <Panel icon={<Boxes className="h-4 w-4" />} title="재고 현황" tone="orange" href="/shipment?tab=stock" linkLabel="상세보기">
          <StockDonut total={data.process.stockItems} positive={positive} zero={zero} long={long} />
          {long > 0 && (
            <div className="mt-auto pt-4">
              <div className="flex items-start gap-2.5 rounded-xl border border-blue-100 bg-blue-50/70 px-3.5 py-3 dark:border-blue-500/25 dark:bg-blue-950/40">
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" />
                <div className="text-xs">
                  <p className="font-semibold text-slate-800 dark:text-slate-100">30일 넘게 움직임이 없는 재고가 {num(long)}종입니다.</p>
                  <p className="mt-0.5 text-muted-foreground">작업·출고 계획을 확인해 주세요.</p>
                </div>
              </div>
            </div>
          )}
        </Panel>
      </section>
    </div>
        </section>
        <section className="h-full w-full shrink-0 overflow-y-auto overscroll-y-contain [scrollbar-width:none] [&::-webkit-scrollbar]:!hidden" aria-label="추가 화면">
          <DetailBoard data={data} myTasks={myTasks} maxDate={today} />
        </section>
      </div>
      {page > 0 && (
        <button
          type="button"
          aria-label="이전 페이지"
          onClick={() => setPage((current) => Math.max(0, current - 1))}
          className="absolute left-3 top-1/2 z-10 hidden h-10 w-10 -translate-y-1/2 md:flex items-center justify-center rounded-full border bg-card/95 text-slate-700 shadow-md hover:bg-card dark:text-slate-100"
        >
          <ChevronLeft className="h-5 w-5" />
        </button>
      )}
      {page < pageCount - 1 && (
        <button
          type="button"
          aria-label="다음 페이지"
          onClick={() => setPage((current) => Math.min(pageCount - 1, current + 1))}
          className="absolute right-3 top-1/2 z-10 hidden h-10 w-10 -translate-y-1/2 md:flex items-center justify-center rounded-full border bg-card/95 text-slate-700 shadow-md hover:bg-card dark:text-slate-100"
        >
          <ChevronRight className="h-5 w-5" />
        </button>
      )}
      <div className="no-print absolute bottom-3 left-1/2 z-20 flex -translate-x-1/2 items-center gap-2 rounded-full border bg-card/95 px-3 py-2 shadow-sm">
        {['운영 현황', '추가 화면'].map((label, index) => (
          <button
            key={label}
            type="button"
            aria-label={label}
            aria-current={index === page ? 'page' : undefined}
            onClick={() => setPage(index)}
            className={cn('h-2 rounded-full transition-all', index === page ? 'w-6 bg-blue-600' : 'w-2 bg-slate-300 hover:bg-slate-400 dark:bg-slate-600')}
          />
        ))}
      </div>
    </div>
  )
}

function BoardHeader({ date, maxDate }: { date: string; maxDate: string }) {
  const weekday = WEEKDAY[new Date(`${date}T00:00:00`).getDay()]
  const isToday = date === maxDate
  const stop = (event: ReactPointerEvent<HTMLAnchorElement>) => event.stopPropagation()
  const navClass = 'flex h-10 w-10 items-center justify-center text-muted-foreground transition-colors hover:text-blue-600'
  return (
    <PageHeader
      tone="blue"
      icon={LayoutDashboard}
      eyebrow="HOME · 대시보드"
      title="대시보드"
      actions={
      <div className="flex items-center gap-2">
        <div className="inline-flex h-10 items-center overflow-hidden rounded-xl border bg-card shadow-sm">
          <Link href={`/?date=${shiftIsoDate(date, -1)}`} aria-label="이전 날짜" onPointerDown={stop} className={navClass}>
            <ChevronLeft className="h-4 w-4" />
          </Link>
          <span className="inline-flex h-10 items-center gap-2 px-2 text-sm font-medium tabular-nums">
            <CalendarDays className="h-4 w-4 text-muted-foreground" />
            {date.replace(/-/g, '.')} ({weekday}) 기준
          </span>
          {isToday ? (
            <span aria-hidden className="flex h-10 w-10 items-center justify-center text-muted-foreground/30">
              <ChevronRight className="h-4 w-4" />
            </span>
          ) : (
            <Link href={`/?date=${shiftIsoDate(date, 1)}`} aria-label="다음 날짜" onPointerDown={stop} className={navClass}>
              <ChevronRight className="h-4 w-4" />
            </Link>
          )}
        </div>
        {!isToday && (
          <Link
            href="/"
            onPointerDown={stop}
            className="inline-flex h-10 items-center rounded-xl border bg-card px-3 text-sm font-semibold text-blue-700 shadow-sm transition-colors hover:bg-blue-50 dark:text-blue-300 dark:hover:bg-slate-800"
          >
            오늘
          </Link>
        )}
      </div>
      }
    />
  )
}

function DetailBoard({ data, myTasks, maxDate }: { data: DashboardStats; myTasks?: FloorTask[] | null; maxDate: string }) {
  return (
    <div className={cn(PAGE_INSET, 'flex min-h-full flex-col gap-5 pb-16')}>
      <BoardHeader date={data.today.date} maxDate={maxDate} />
      <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 md:grid-cols-2 md:grid-rows-2 md:gap-5">
        <BoardShell title="공지사항" tone="sky" icon={<Megaphone className="h-4 w-4" />} refreshable />
        <AbsenceBoard leaves={data.absence.leaves} today={data.today.date} />
        <ApprovalBoard />
        <TaskBoard data={data} myTasks={myTasks} readOnly={data.today.date !== maxDate} />
      </div>
      <ExternalLinks />
    </div>
  )
}

function ApprovalBoard() {
  const { user } = useAuth()
  const [items, setItems] = useState<ApprovalRequest[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [loading, setLoading] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const response = await fetch('/api/approvals', { cache: 'no-store' })
      if (!response.ok) throw new Error('approvals')
      const body = await response.json()
      setItems(Array.isArray(body?.data) ? body.data : [])
      setFailed(false)
    } catch {
      setFailed(true)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const userId = user?.id ?? ''
  const waiting = (items ?? [])
    .filter((item) => pendingFor(item, userId))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  const stop = (event: ReactPointerEvent) => event.stopPropagation()

  return (
    <article aria-label="결재대기" className={CARD}>
      <CardHeader tone="rose" icon={<Stamp className="h-4 w-4" />} title="결재대기" count={waiting.length}>
        <Link
          href="/approvals"
          aria-label="결재 전체보기"
          onPointerDown={stop}
          className="flex h-7 w-7 items-center justify-center rounded-full bg-white text-blue-600 shadow-sm hover:bg-blue-50"
        >
          <MoreHorizontal className="h-4 w-4" />
        </Link>
        <button
          type="button"
          aria-label="새로고침"
          onPointerDown={stop}
          onClick={() => void load()}
          disabled={loading}
          className="flex h-7 w-7 items-center justify-center rounded-full bg-white text-blue-600 shadow-sm hover:bg-blue-50 disabled:opacity-60"
        >
          <RefreshCw className={cn('h-4 w-4', loading && 'animate-spin')} />
        </button>
      </CardHeader>
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto p-3 [scrollbar-width:none] [&::-webkit-scrollbar]:!hidden">
        {failed ? (
          <p className="py-6 text-center text-sm text-muted-foreground">결재 정보를 불러오지 못했습니다.</p>
        ) : items === null ? (
          <p className="py-6 text-center text-sm text-muted-foreground">불러오는 중…</p>
        ) : waiting.length === 0 ? (
          <EmptyState tone="green" icon={<CircleCheck className="h-5 w-5" />} title="결재 대기 중인 문서가 없습니다." hint="새 결재가 도착하면 이곳에 표시됩니다." />
        ) : (
          <ul className="space-y-2">
            {waiting.map((item) => (
              <li key={item.id}>
                <Link
                  href="/approvals"
                  onPointerDown={stop}
                  className="flex items-center gap-3 rounded-xl border bg-slate-50/70 px-3 py-2.5 hover:border-blue-300 hover:bg-blue-50/60 dark:bg-slate-900/40 dark:hover:border-blue-500/40 dark:hover:bg-blue-950/30"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-slate-800 dark:text-slate-100">{item.title}</span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {approvalDocNoOf(item) || '번호 없음'} · {item.requesterName} · {shortDate(item.createdAt)}
                    </span>
                  </span>
                  <span className={cn('shrink-0 rounded-md px-2 py-1 text-[11px] font-semibold ring-1', BADGE.rose)}>내 차례</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </article>
  )
}

function BoardShell({ title, tone, icon, refreshable = false }: { title: string; tone: CardTone; icon: ReactNode; refreshable?: boolean }) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  return (
    <section aria-label={title} className={CARD}>
      <CardHeader tone={tone} icon={icon} title={title}>
        {refreshable && (
          <button
            type="button"
            aria-label="새로고침"
            onPointerDown={(event) => event.stopPropagation()}
            onClick={() => startTransition(() => router.refresh())}
            disabled={pending}
            className="flex h-7 w-7 items-center justify-center rounded-full bg-white text-blue-600 shadow-sm hover:bg-blue-50 disabled:opacity-60"
          >
            <RefreshCw className={cn('h-4 w-4', pending && 'animate-spin')} />
          </button>
        )}
      </CardHeader>
      <EmptyState tone={tone} icon={icon} title={`${title} 준비 중`} hint="곧 이곳에서 확인할 수 있습니다." />
    </section>
  )
}

function TodayFlow({ data, scope }: { data: DashboardStats; scope: string }) {
  const thisMonth = (rows: { count: number }[]) => rows.at(-1)?.count ?? 0
  const steps = [
    { label: '입고', value: data.process.todayIn, hint: `이번 달 ${num(thisMonth(data.process.views.inbound.monthly))}건`, href: '/shipment?tab=in', icon: Inbox, tone: 'bg-sky-100 text-sky-600 dark:bg-sky-500/20 dark:text-sky-300' },
    { label: '작업', value: data.process.todayWork, hint: `이번 달 작업일보 ${num(thisMonth(data.process.views.work.monthly))}건`, href: '/shipment?tab=work', icon: Hammer, tone: 'bg-amber-100 text-amber-600 dark:bg-amber-500/20 dark:text-amber-300' },
    { label: '성적서 발행', value: data.quality.todayCertificates, hint: `이번 달 ${num(data.quality.monthCertificates)}건`, href: '/explorer', icon: FileText, tone: 'bg-violet-100 text-violet-600 dark:bg-violet-500/20 dark:text-violet-300' },
    { label: '출고', value: data.process.todayOut, hint: `이번 달 ${num(thisMonth(data.process.views.outbound.monthly))}건`, href: '/shipment?tab=out', icon: Truck, tone: 'bg-emerald-100 text-emerald-600 dark:bg-emerald-500/20 dark:text-emerald-300' },
  ]
  return (
    <section aria-label="오늘의 업무 흐름" className={cn(CARD, 'min-h-0')}>
      <CardHeader tone="blue" icon={<Workflow className="h-4 w-4" />} title="오늘의 업무 흐름" solid>
        <span className={cn('rounded-full px-2.5 py-1 text-xs font-semibold ring-1', BADGE.slate)}>{scope}</span>
      </CardHeader>
      <div className="flex flex-1 flex-col p-4 sm:p-5">
      <ol className="grid grid-cols-2 gap-2.5 sm:gap-3 xl:grid-cols-4">
        {steps.map(({ label, value, hint, href, icon: Icon, tone }, index) => (
          <li key={label} className="relative">
            <Link
              href={href}
              className="flex items-center gap-3 rounded-xl border bg-slate-50/60 px-3 py-3 transition sm:gap-4 sm:px-4 sm:py-4 hover:border-blue-300 hover:bg-blue-50/50 dark:bg-slate-900/40 dark:hover:border-blue-500/40 dark:hover:bg-blue-950/30"
            >
              <span className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-full sm:h-12 sm:w-12', tone)}>
                <Icon className="h-5 w-5 sm:h-6 sm:w-6" />
              </span>
              <span className="min-w-0">
                <span className="block text-xs font-semibold text-muted-foreground">
                  <span className="tabular-nums">{index + 1}</span>. {label}
                </span>
                <span className="mt-1 block text-[22px] font-bold leading-none tabular-nums text-slate-900 dark:text-white sm:text-[26px]">
                  {num(value)}<span className="ml-1 text-sm font-semibold">건</span>
                </span>
                <span className="mt-1.5 block truncate text-xs text-muted-foreground">{hint}</span>
              </span>
            </Link>
            {index < steps.length - 1 && (
              <span className="pointer-events-none absolute -right-[18px] top-1/2 z-10 hidden h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full border bg-card text-slate-400 shadow-sm xl:flex">
                <ChevronRight className="h-4 w-4" />
              </span>
            )}
          </li>
        ))}
      </ol>
      </div>
    </section>
  )
}

type BarcodeStage = DashboardStats['process']['views']['barcodeStatus']['stages'][number]['key']

const BARCODE_STAGE_STYLE: Record<BarcodeStage, { icon: typeof Inbox; bar: string; chip: string; text: string; hint: string }> = {
  received: { icon: Inbox, bar: 'bg-sky-500', chip: 'bg-sky-100 text-sky-600 dark:bg-sky-500/20 dark:text-sky-300', text: 'text-sky-700 dark:text-sky-300', hint: '입고등록' },
  working: { icon: Hammer, bar: 'bg-amber-500', chip: 'bg-amber-100 text-amber-600 dark:bg-amber-500/20 dark:text-amber-300', text: 'text-amber-700 dark:text-amber-300', hint: '공정 진행' },
  paused: { icon: Hourglass, bar: 'bg-orange-400', chip: 'bg-orange-100 text-orange-600 dark:bg-orange-500/20 dark:text-orange-300', text: 'text-orange-700 dark:text-orange-300', hint: '다음 롤 대기' },
  done: { icon: CircleCheck, bar: 'bg-blue-500', chip: 'bg-blue-100 text-blue-600 dark:bg-blue-500/20 dark:text-blue-300', text: 'text-blue-700 dark:text-blue-300', hint: '공정 종료' },
  shipReady: { icon: PackageCheck, bar: 'bg-violet-500', chip: 'bg-violet-100 text-violet-600 dark:bg-violet-500/20 dark:text-violet-300', text: 'text-violet-700 dark:text-violet-300', hint: '출하성적서 발행' },
  shipped: { icon: Truck, bar: 'bg-emerald-500', chip: 'bg-emerald-100 text-emerald-600 dark:bg-emerald-500/20 dark:text-emerald-300', text: 'text-emerald-700 dark:text-emerald-300', hint: '출하 완료' },
}

function BarcodeStatusPanel({ barcode, initialFloor }: { barcode: DashboardStats['process']['views']['barcodeStatus']; initialFloor: number | null }) {
  // 담당 층이 정해진 계정은 처음에 그 층을 보여 준다.
  const [floor, setFloor] = useState(initialFloor ? String(initialFloor) : 'all')
  const view = floor === 'all' ? barcode : barcode.floors[floor]
  const total = view.total
  const shipped = view.stages.find((stage) => stage.key === 'shipped')?.count ?? 0

  return (
    <article className={cn(CARD, 'h-full min-h-0')}>
      <CardHeader tone="violet" icon={<Workflow className="h-4 w-4" />} title="작업 진행 현황" solid>
        <p className="text-xs text-white/75">
          입고 <span className="font-semibold tabular-nums text-white">{num(total)}</span>건 · 출하 완료 <span className="font-semibold tabular-nums text-white">{num(shipped)}</span>건
        </p>
        <div className="flex gap-0.5 rounded-lg bg-white/15 p-0.5" role="group" aria-label="층 선택">
          {['all', '1', '2', '3'].map((key) => (
            <button
              key={key}
              type="button"
              aria-pressed={floor === key}
              onClick={() => setFloor(key)}
              className={cn('rounded-md px-2.5 py-1 text-xs font-semibold transition', floor === key ? 'bg-white text-slate-800 shadow-sm' : 'text-white/80 hover:bg-white/15 hover:text-white')}
            >
              {key === 'all' ? '전체' : `${key}층`}
            </button>
          ))}
        </div>
      </CardHeader>
      <div className="flex flex-1 flex-col p-4">

      {total === 0 ? (
        <p className="flex flex-1 items-center justify-center rounded-xl border border-dashed py-10 text-sm text-muted-foreground">{floor === 'all' ? '' : `${floor}층 `}입고 내역이 아직 없습니다.</p>
      ) : (
        <>
          <div className="mb-4 flex h-2.5 shrink-0 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800" aria-hidden>
            {view.stages.map((stage) => (
              <div
                key={stage.key}
                title={`${stage.label} ${stage.count}건`}
                className={cn('h-full transition-[width] duration-500', BARCODE_STAGE_STYLE[stage.key].bar)}
                style={{ width: `${(stage.count / total) * 100}%` }}
              />
            ))}
          </div>

          <div className="grid flex-1 auto-rows-fr grid-cols-2 gap-3 lg:grid-cols-6">
            {view.stages.map((stage, index) => {
              const style = BARCODE_STAGE_STYLE[stage.key]
              const Icon = style.icon
              const pct = Math.round((stage.count / total) * 100)
              const isLast = index === view.stages.length - 1
              return (
                <div key={stage.key} className="relative flex min-w-0 flex-col justify-between rounded-xl border bg-slate-50/60 p-3 dark:bg-slate-900/40">
                  <span className={cn('absolute inset-x-0 top-0 h-1 rounded-t-[11px]', style.bar)} />
                  {!isLast && (
                    <span className="absolute -right-[14px] top-1/2 z-10 hidden h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full border bg-card text-slate-400 shadow-sm lg:flex">
                      <ChevronRight className="h-3.5 w-3.5" />
                    </span>
                  )}
                  <div className="flex items-center gap-2 pt-1.5">
                    <span className={cn('hidden h-8 w-8 shrink-0 items-center justify-center rounded-full sm:flex', style.chip)}>
                      <Icon className="h-4 w-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-xs font-semibold text-slate-700 dark:text-slate-200">{stage.label}</span>
                      <span className="block truncate text-[11px] text-muted-foreground">{style.hint}</span>
                    </span>
                  </div>
                  <div className="mt-3 flex items-baseline justify-between">
                    <span className={cn('text-3xl font-bold tabular-nums', style.text)}>{num(stage.count)}</span>
                    <span className="text-xs font-semibold tabular-nums text-muted-foreground">{pct}%</span>
                  </div>
                  <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200/70 dark:bg-slate-700/60" aria-hidden>
                    <div className={cn('h-full rounded-full transition-[width] duration-500', style.bar)} style={{ width: `${pct}%` }} />
                  </div>
                </div>
              )
            })}
          </div>
        </>
      )}
      </div>
    </article>
  )
}

const CHECK_KINDS: Record<string, { label: string; icon: typeof Wrench }> = {
  '설비 일상점검': { label: '설비', icon: Wrench },
  '3정 5S': { label: '5S', icon: Sparkles },
  '온 · 습도': { label: '온습도', icon: Thermometer },
  '공정 점검': { label: '공정', icon: Factory },
}

const rateOf = (done: number, due: number) => (due > 0 ? Math.round((done / due) * 100) : null)

function rateTone(rate: number | null) {
  if (rate == null) return { stroke: 'stroke-slate-300 dark:stroke-slate-600', bar: 'bg-slate-300 dark:bg-slate-600', text: 'text-slate-400' }
  if (rate === 100) return { stroke: 'stroke-emerald-500', bar: 'bg-emerald-500', text: 'text-emerald-600 dark:text-emerald-400' }
  if (rate >= 50) return { stroke: 'stroke-amber-500', bar: 'bg-amber-500', text: 'text-amber-600 dark:text-amber-400' }
  return { stroke: 'stroke-rose-500', bar: 'bg-rose-500', text: 'text-rose-600 dark:text-rose-400' }
}

function ProgressRing({ rate, size, stroke, children }: { rate: number | null; size: number; stroke: number; children: ReactNode }) {
  const radius = (size - stroke) / 2
  const length = 2 * Math.PI * radius
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" strokeWidth={stroke} className="stroke-slate-200 dark:stroke-slate-700" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={length}
          strokeDashoffset={length * (1 - (rate ?? 0) / 100)}
          className={cn('transition-[stroke-dashoffset] duration-700', rateTone(rate).stroke)}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">{children}</div>
    </div>
  )
}

function KindBar({ kind, done, due, compact }: { kind: string; done: number; due: number; compact?: boolean }) {
  const meta = CHECK_KINDS[kind] ?? { label: kind, icon: ClipboardList }
  const Icon = meta.icon
  const rate = rateOf(done, due)
  return (
    <div className={cn(compact && 'rounded-lg bg-white/90 px-2 py-1.5 ring-1 ring-slate-200/80 dark:bg-slate-950/50 dark:ring-slate-700/60')}>
      <div className="flex items-center justify-between gap-1 text-[11px]">
        <span className="flex min-w-0 items-center gap-1 font-semibold text-slate-600 dark:text-slate-300">
          <Icon className="h-3 w-3 shrink-0" />
          <span className="truncate">{meta.label}</span>
        </span>
        <span className={cn('shrink-0 font-bold tabular-nums', rateTone(rate).text)}>{due === 0 ? '-' : `${done}/${due}`}</span>
      </div>
      <div className="mt-1 h-1 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
        <div className={cn('h-full rounded-full transition-[width] duration-700', rateTone(rate).bar)} style={{ width: `${rate ?? 0}%` }} />
      </div>
    </div>
  )
}

function FloorCheckPanel({ data }: { data: DashboardStats }) {
  const done = data.today.progress.reduce((sum, item) => sum + item.done, 0)
  const due = data.today.progress.reduce((sum, item) => sum + item.due, 0)
  const total = rateOf(done, due)

  return (
    <Panel icon={<ClipboardList className="h-4 w-4" />} title="층별 점검 현황" tone="green" href="/checksheets" linkLabel="전체보기">
      <div className="mb-4 flex items-center gap-5 rounded-xl border bg-gradient-to-br from-slate-50 to-blue-50/60 p-4 dark:from-slate-900/60 dark:to-blue-950/30">
        <ProgressRing rate={total} size={92} stroke={9}>
          <span className={cn('text-xl font-bold leading-none tabular-nums', total == null ? 'text-slate-400' : 'text-slate-900 dark:text-white')}>
            {total == null ? '-' : `${total}%`}
          </span>
          <span className="mt-1 text-[10px] font-semibold tabular-nums text-muted-foreground">{num(done)}/{num(due)}</span>
        </ProgressRing>
        <div className="min-w-0 flex-1 space-y-2">
          {data.today.progress.map((item) => (
            <KindBar key={item.kind} kind={item.kind} done={item.done} due={item.due} />
          ))}
        </div>
      </div>
    </Panel>
  )
}

function Panel({ icon, title, tone = 'orange', href, linkLabel, children }: { icon: ReactNode; title: string; tone?: CardTone; href?: string; linkLabel?: string; children: ReactNode }) {
  return (
    <article className={cn(CARD, 'h-full min-h-0')}>
      <CardHeader tone={tone} icon={icon} title={title} solid>
        {href && linkLabel && (
          <Link href={href} className="flex items-center gap-0.5 text-xs font-semibold text-white/90 hover:text-white hover:underline">
            {linkLabel}<ChevronRight className="h-3.5 w-3.5" />
          </Link>
        )}
      </CardHeader>
      <div className="flex flex-1 flex-col p-4">{children}</div>
    </article>
  )
}

function StockDonut({ total, positive, zero, long }: { total: number; positive: number; zero: number; long: number }) {
  const base = Math.max(1, positive + zero + long)
  const slices = [
    { label: '재고 있음', value: positive, color: '#3b82f6' },
    { label: '장기 재고', value: long, color: '#f59e0b' },
    { label: '재고 없음', value: zero, color: '#94a3b8' },
  ]
  let cursor = 0
  const gradient = slices
    .map((slice) => {
      const start = cursor
      cursor += (slice.value / base) * 100
      return `${slice.color} ${start}% ${cursor}%`
    })
    .join(', ')
  return (
    <div className="flex items-center gap-5">
      <div className="relative h-40 w-40 shrink-0 rounded-full" style={{ background: `conic-gradient(${gradient})` }}>
        <div className="absolute inset-[22px] flex flex-col items-center justify-center rounded-full bg-card text-center ring-1 ring-black/[0.04] dark:ring-white/10">
          <p className="text-[11px] text-muted-foreground">총 품목</p>
          <p className="text-xl font-bold tabular-nums">{num(total)}<span className="text-sm">종</span></p>
        </div>
      </div>
      <ul className="min-w-0 flex-1 space-y-3 text-[13px]">
        {slices.map((slice) => (
          <li key={slice.label} className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: slice.color }} />
            <span className="flex-1">{slice.label}</span>
            <span className="font-semibold tabular-nums">{num(slice.value)}종</span>
            <span className="w-11 text-right text-xs tabular-nums text-muted-foreground">{(Math.round((slice.value / base) * 1000) / 10).toFixed(1)}%</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

const DEFECT_STATUS = [
  { key: 'done', label: '완료', color: '#10b981' },
  { key: 'in_progress', label: '진행중', color: '#f59e0b' },
  { key: 'not_started', label: '미진행', color: '#f43f5e' },
] as const

function DefectStatus({ customer, process, open }: { customer: DashboardStats['quality']['customerNc']; process: DashboardStats['quality']['processNc']; open: number }) {
  return (
    <div className="flex flex-1 flex-col">
      <div className="space-y-4">
        <DefectBlock title="고객 부적합" href="/quality/nonconformity?tab=customer" counts={customer} />
        <DefectBlock title="공정 부적합" href="/quality/nonconformity?tab=process" counts={process} />
      </div>
      <div className="mt-auto pt-4">
        <div className={cn(
          'flex items-start gap-2.5 rounded-xl border px-3.5 py-3',
          open > 0
            ? 'border-rose-100 bg-rose-50/80 dark:border-rose-500/30 dark:bg-rose-950/45'
            : 'border-emerald-100 bg-emerald-50/80 dark:border-emerald-500/30 dark:bg-emerald-950/40',
        )}>
          <AlertTriangle className={cn('mt-0.5 h-4 w-4 shrink-0', open > 0 ? 'text-rose-500 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400')} />
          <div className="text-xs">
            <p className="font-semibold text-slate-800 dark:text-slate-100">
              {open > 0 ? `미결 부적합이 ${num(open)}건입니다.` : '미결 부적합이 없습니다.'}
            </p>
            <p className="mt-0.5 text-muted-foreground">고객 부적합과 공정 부적합을 합친 미진행·진행중 건수입니다.</p>
          </div>
        </div>
      </div>
    </div>
  )
}

function DefectBlock({ title, href, counts }: { title: string; href: string; counts: DashboardStats['quality']['customerNc'] }) {
  const total = counts.done + counts.in_progress + counts.not_started
  const base = Math.max(1, total)
  return (
    <div>
      <div className="mb-2 flex items-center justify-between gap-2 text-[13px]">
        <Link href={href} className="font-semibold text-slate-800 hover:text-blue-600 hover:underline dark:text-slate-100 dark:hover:text-blue-400">{title}</Link>
        <span className="text-xs text-muted-foreground">총 {num(total)}건</span>
      </div>
      <div className="flex h-2.5 overflow-hidden rounded-full bg-muted">
        {DEFECT_STATUS.map((status) => counts[status.key] > 0 && (
          <div key={status.key} style={{ width: `${(counts[status.key] / base) * 100}%`, background: status.color }} />
        ))}
      </div>
      <ul className="mt-2 grid grid-cols-3 text-center">
        {DEFECT_STATUS.map((status) => (
          <li key={status.key}>
            <p className="text-lg font-bold leading-none tabular-nums text-slate-900 dark:text-white">{num(counts[status.key])}</p>
            <p className="mt-1 flex items-center justify-center gap-1 text-[11px] text-muted-foreground">
              <span className="h-1.5 w-1.5 rounded-full" style={{ background: status.color }} />
              {status.label}
            </p>
          </li>
        ))}
      </ul>
    </div>
  )
}
