'use client'

import { useEffect, useMemo, useState } from 'react'
import {
  ArrowDown,
  ArrowUp,
  CalendarCheck,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  History,
  Plus,
  Search,
  ShieldCheck,
  TrendingUp,
  X,
  type LucideIcon,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { useDragScroll } from '@/hooks/use-drag-scroll'
import { cn } from '@/lib/utils'
import { ProcessTrend } from '@/components/process-check/process-trend'
import { PlatingTrend } from '@/components/process-check/plating-trend'
import { ProcessCheckRecord, ProcessFieldSpec, countFilled } from '@/lib/process-checklist'
import { HANBIT_PLATING_FIELD, hanbitDemoRecords } from '@/lib/hanbit-plating'
import {
  ACTIVITY_DAYS,
  ActivityDay,
  KPI_TONE,
  LineModel,
  RECORDS_PER_PAGE,
  WEEKDAYS,
  nowDate,
  passRateColor,
  recordIssues,
  shiftDate,
  sortDesc,
  weekdayOf,
} from './model'
import { RecordDialog, ResultChips } from './record-views'

export function BoardKpi({
  icon: Icon,
  label,
  value,
  unit,
  sub,
  tone,
  progress,
  color,
}: {
  icon: LucideIcon
  label: string
  value: string
  unit?: string
  sub: string
  tone: keyof typeof KPI_TONE
  progress?: number
  /** 지정하면 tone 색 대신 이 색을 쓴다. */
  color?: { main: string; soft: string }
}) {
  const style = KPI_TONE[tone]
  return (
    <div className="flex flex-col gap-3 rounded-2xl border bg-card p-4 shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-semibold text-muted-foreground">{label}</p>
        <span
          className={cn('grid size-8 shrink-0 place-items-center rounded-lg', !color && style.tile)}
          style={color ? { backgroundColor: color.soft, color: color.main } : undefined}
        >
          <Icon className="size-4" />
        </span>
      </div>
      <div className="min-w-0">
        <p
          className={cn('truncate text-2xl font-extrabold leading-none tracking-tight tabular-nums', !color && style.value)}
          style={color ? { color: color.main } : undefined}
        >
          {value}
          {unit && <span className="ml-0.5 text-sm font-semibold text-muted-foreground">{unit}</span>}
        </p>
        <p className="mt-1.5 truncate text-[11px] text-muted-foreground">{sub}</p>
      </div>
      {progress != null && (
        <div className="h-1.5 overflow-hidden rounded-full bg-muted">
          <div
            className={cn('h-full rounded-full transition-all', !color && style.bar)}
            style={{ width: `${Math.min(100, Math.max(0, progress))}%`, ...(color ? { backgroundColor: color.main } : {}) }}
          />
        </div>
      )}
    </div>
  )
}

export function ActivityStrip({
  days,
  today,
  coverage,
  selected,
  onPick,
}: {
  days: ActivityDay[]
  today: string
  coverage: number
  selected: string
  onPick: (date: string) => void
}) {
  return (
    <section className="rounded-2xl border bg-card p-4 shadow-sm">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          <span className="grid size-6 place-items-center rounded-md bg-amber-500/15 text-amber-600 dark:text-amber-400">
            <CalendarCheck className="size-3.5" />
          </span>
          최근 30일 점검 현황
          <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-semibold text-muted-foreground tabular-nums">평일 기록률 {coverage}%</span>
        </h2>
        <div className="flex flex-wrap items-center gap-3 text-[11px] text-muted-foreground">
          <span className="flex items-center gap-1"><span className="size-2.5 rounded-sm bg-emerald-500" /> 정상</span>
          <span className="flex items-center gap-1"><span className="size-2.5 rounded-sm bg-amber-400" /> No 포함</span>
          <span className="flex items-center gap-1"><span className="size-2.5 rounded-sm bg-rose-500" /> 이탈 포함</span>
          <span className="flex items-center gap-1"><span className="size-2.5 rounded-sm bg-muted ring-1 ring-inset ring-border" /> 미기록</span>
        </div>
      </div>
      <div className="flex gap-[3px] sm:gap-1">
        {days.map((day) => {
          const color = day.count === 0
            ? day.weekend ? 'bg-muted/40' : 'bg-muted ring-1 ring-inset ring-border'
            : day.out > 0 ? 'bg-rose-500' : day.no > 0 ? 'bg-amber-400' : 'bg-emerald-500'
          return (
            <button
              key={day.date}
              type="button"
              disabled={day.count === 0}
              title={`${day.date} (${WEEKDAYS[weekdayOf(day.date)]}) · ${day.count ? `기록 ${day.count}건` : day.weekend ? '주말' : '기록 없음'}`}
              onClick={() => onPick(selected === day.date ? '' : day.date)}
              className="group flex min-w-0 flex-1 flex-col items-center gap-1 disabled:cursor-default"
            >
              <span
                className={cn(
                  'h-8 w-full rounded-[5px] transition-transform group-enabled:group-hover:scale-y-110 sm:h-10',
                  color,
                  day.date === today && 'outline-2 outline-offset-2 outline-amber-500',
                  selected === day.date && 'ring-2 ring-foreground/70 ring-offset-1 ring-offset-card',
                )}
              />
              <span
                className={cn(
                  'hidden text-[10px] leading-none tabular-nums sm:block',
                  day.date === today ? 'font-bold text-amber-600 dark:text-amber-400' : day.weekend ? 'text-muted-foreground/50' : 'text-muted-foreground',
                )}
              >
                {Number(day.date.slice(8))}
              </span>
            </button>
          )
        })}
      </div>
      <div className="mt-1.5 flex justify-between text-[10px] text-muted-foreground tabular-nums sm:hidden">
        <span>{days[0]?.date.slice(5).replace('-', '.')}</span>
        <span className="font-semibold text-amber-600 dark:text-amber-400">오늘</span>
      </div>
    </section>
  )
}

export function RecordListPagination({
  page,
  totalPages,
  total,
  onPage,
}: {
  page: number
  totalPages: number
  total: number
  onPage: (page: number) => void
}) {
  if (totalPages <= 1) return null
  const from = (page - 1) * RECORDS_PER_PAGE + 1
  const to = Math.min(page * RECORDS_PER_PAGE, total)
  const pages = useMemo(() => {
    if (totalPages <= 7) return Array.from({ length: totalPages }, (_, index) => index + 1)
    const set = new Set<number>([1, totalPages, page, page - 1, page + 1])
    const ordered = [...set].filter((value) => value >= 1 && value <= totalPages).sort((a, b) => a - b)
    const out: (number | 'gap')[] = []
    for (let index = 0; index < ordered.length; index += 1) {
      if (index > 0 && ordered[index] - ordered[index - 1] > 1) out.push('gap')
      out.push(ordered[index])
    }
    return out
  }, [page, totalPages])

  return (
    <div className="flex flex-col gap-2 border-t px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-center text-xs text-muted-foreground tabular-nums sm:text-left">
        {from}–{to}번째 · 전체 {total}건
      </p>
      <nav className="flex items-center justify-center gap-1" aria-label="점검 기록 페이지">
        <Button type="button" variant="outline" size="icon-sm" disabled={page <= 1} aria-label="이전 페이지" onClick={() => onPage(page - 1)}>
          <ChevronLeft className="size-4" />
        </Button>
        {pages.map((item, index) =>
          item === 'gap' ? (
            <span key={`gap-${index}`} className="px-1 text-muted-foreground" aria-hidden>
              …
            </span>
          ) : (
            <Button
              key={item}
              type="button"
              variant={item === page ? 'default' : 'outline'}
              size="sm"
              className="min-w-9 px-2 tabular-nums"
              aria-current={item === page ? 'page' : undefined}
              onClick={() => onPage(item)}
            >
              {item}
            </Button>
          ),
        )}
        <Button type="button" variant="outline" size="icon-sm" disabled={page >= totalPages} aria-label="다음 페이지" onClick={() => onPage(page + 1)}>
          <ChevronRight className="size-4" />
        </Button>
      </nav>
    </div>
  )
}

const PLATING_TAB = '__plating'

/** 한 줄에 최대 max개까지 들어갈 때, 줄 수는 최소로 하되 줄마다 개수가 고르게 되는 열 수 (6개, 최대 4 → 3열 2줄) */
const balancedCols = (count: number, max: number) => Math.max(1, Math.ceil(count / Math.ceil(Math.max(1, count) / max)))
/** 화면 폭별 열 수: 보통 2열, 넓으면 3열, 아주 넓으면 4열까지 */
function trendGridVars(count: number) {
  return { '--c-sm': balancedCols(count, 2), '--c-lg': balancedCols(count, 3), '--c-xl': balancedCols(count, 4) } as React.CSSProperties
}

export function LineBoard({
  loading,
  line,
  records,
  editable,
  secretReveal,
  viewing,
  onCreate,
  onView,
  onEdit,
  onDelete,
}: {
  loading: boolean
  line: LineModel
  records: ProcessCheckRecord[]
  editable: boolean
  secretReveal: boolean
  viewing: ProcessCheckRecord | null
  onCreate: () => void
  onView: (record: ProcessCheckRecord | null) => void
  onEdit: (record: ProcessCheckRecord) => void
  onDelete: (id: string) => void
}) {
  const chartSections = useMemo(
    () => line.sections.filter((section) => section.fields.some((field) => field.type === 'number')),
    [line.sections],
  )
  const [sectionId, setSectionId] = useState(() => chartSections[0]?.id ?? '')
  const [trendTarget, setTrendTarget] = useState<{ title: string; field: ProcessFieldSpec; records?: ProcessCheckRecord[] } | null>(null)
  // 한빛 점검표는 수치 추이 마지막 탭에 도금두께(x1~x5)를 보여 준다. (임시: 엑셀 이력 중 점검 기록이 있는 날짜만)
  const isHanbit = /한빛/.test(`${line.company} ${line.name}`)
  const sectionScroll = useDragScroll<HTMLDivElement>()
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(1)
  const [dateOrder, setDateOrder] = useState<'desc' | 'asc'>('desc')
  useEffect(() => {
    setSectionId((current) => {
      if (current === PLATING_TAB && isHanbit) return current
      if (chartSections.length === 0) return ''
      if (chartSections.some((section) => section.id === current)) return current
      return chartSections[0].id
    })
  }, [line.id, chartSections, isHanbit])
  const platingActive = isHanbit && sectionId === PLATING_TAB
  const platingView = useMemo(
    () => ({ field: HANBIT_PLATING_FIELD, records: hanbitDemoRecords(new Set(records.map((record) => record.writtenDate))) }),
    [records],
  )
  const selectedSection = chartSections.find((section) => section.id === sectionId) ?? chartSections[0]
  const selectedNumbers = selectedSection?.fields.filter((field) => field.type === 'number') ?? []

  const sorted = useMemo(
    () => sortDesc(records).map((record) => ({ record, issues: recordIssues(record, line.fields, secretReveal) })),
    [records, line.fields, secretReveal],
  )
  const today = nowDate()
  const todayRecords = sorted.filter(({ record }) => record.writtenDate === today)
  const issueCount = sorted.filter(({ issues }) => issues.out > 0).length
  // 규격 준수율은 기록 단위가 아니라 "점검한 수치 항목" 단위로 센다. (항목 46개 중 1개 이탈 → 97.8%)
  const { judgedItems, outItems } = useMemo(() => {
    let judged = 0
    for (const { record } of sorted) {
      for (const field of line.fields) {
        const value = record.answers[field.id]
        if (field.type === 'number' && typeof value === 'number' && !Number.isNaN(value)) judged += 1
      }
    }
    return { judgedItems: judged, outItems: sorted.reduce((sum, { issues }) => sum + issues.out, 0) }
  }, [sorted, line.fields])
  const passRate = judgedItems ? Math.round(((judgedItems - outItems) / judgedItems) * 1000) / 10 : 100
  const latest = sorted[0]?.record
  const oldest = sorted.at(-1)?.record
  const latestOutSections = useMemo(
    () => new Set(latest ? line.sections.filter((section) => recordIssues(latest, section.fields, secretReveal).out > 0).map((section) => section.id) : []),
    [latest, line.sections, secretReveal],
  )

  const days = useMemo<ActivityDay[]>(() => {
    const byDate = new Map<string, { count: number; out: number; no: number }>()
    for (const { record, issues } of sorted) {
      const entry = byDate.get(record.writtenDate) ?? { count: 0, out: 0, no: 0 }
      entry.count += 1
      if (issues.out) entry.out += 1
      if (issues.no) entry.no += 1
      byDate.set(record.writtenDate, entry)
    }
    return Array.from({ length: ACTIVITY_DAYS }, (_, index) => {
      const date = shiftDate(today, index - ACTIVITY_DAYS + 1)
      const weekday = weekdayOf(date)
      return { date, weekend: weekday === 0 || weekday === 6, ...(byDate.get(date) ?? { count: 0, out: 0, no: 0 }) }
    })
  }, [sorted, today])
  const workdays = days.filter((day) => !day.weekend)
  const coverage = workdays.length ? Math.round((workdays.filter((day) => day.count > 0).length / workdays.length) * 100) : 0

  const keyword = query.trim().toLowerCase()
  const filtered = sorted.filter(({ record }) => {
    if (!keyword) return true
    return `${record.writtenDate} ${record.writtenTime} ${record.author}`.toLowerCase().includes(keyword)
  })
  const listed = dateOrder === 'desc' ? filtered : [...filtered].reverse()
  const totalPages = Math.max(1, Math.ceil(listed.length / RECORDS_PER_PAGE))
  const pageItems = listed.slice((page - 1) * RECORDS_PER_PAGE, page * RECORDS_PER_PAGE)
  useEffect(() => {
    setPage((current) => Math.min(current, totalPages))
  }, [totalPages])
  const resetQuery = (value: string) => {
    setQuery(value)
    setPage(1)
  }
  const goPage = (next: number) => setPage(Math.min(totalPages, Math.max(1, next)))

  return (
    <div className="flex flex-col gap-4 pb-20 md:pb-0">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <BoardKpi
          icon={CalendarCheck}
          label="오늘 점검"
          value={todayRecords.length ? '점검 완료' : '—'}
          sub={todayRecords[0] ? `${todayRecords[0].record.writtenTime} · ${todayRecords[0].record.author}${todayRecords.length > 1 ? ` 외 ${todayRecords.length - 1}건` : ''}` : '오늘 기록 없음 (생산한 날만 점검)'}
          tone={todayRecords.length ? 'emerald' : 'slate'}
        />
        <BoardKpi
          icon={TrendingUp}
          label="평일 기록률 (30일)"
          value={String(coverage)}
          unit="%"
          sub={`평일 ${workdays.length}일 중 ${workdays.filter((day) => day.count > 0).length}일 기록`}
          tone="violet"
          progress={coverage}
        />
        <BoardKpi
          icon={ShieldCheck}
          label="규격 준수율"
          value={judgedItems ? passRate.toFixed(1) : '-'}
          unit={judgedItems ? '%' : undefined}
          sub={outItems ? `이탈 ${outItems}개 / 점검 항목 ${judgedItems}개 · 이탈 기록 ${issueCount}건` : '수치 이탈 없음'}
          tone="slate"
          color={judgedItems ? passRateColor(passRate) : undefined}
          progress={judgedItems ? passRate : undefined}
        />
        <BoardKpi
          icon={History}
          label="누적 기록"
          value={String(sorted.length)}
          unit="건"
          sub={oldest ? `${oldest.writtenDate.replaceAll('-', '.')}부터` : '기록 없음'}
          tone="slate"
        />
      </div>

      <ActivityStrip days={days} today={today} coverage={coverage} selected={query.trim()} onPick={resetQuery} />

      {((chartSections.length > 0 && selectedSection) || isHanbit) && (
        <section className="overflow-hidden rounded-2xl border bg-card shadow-sm">
          <div className="flex flex-col gap-3 border-b bg-linear-to-b from-muted/50 to-transparent px-4 py-3.5">
            <div>
              <h2 className="flex items-center gap-2 text-sm font-semibold">
                <span className="grid size-6 place-items-center rounded-md bg-violet-500/12 text-violet-600 dark:text-violet-400">
                  <TrendingUp className="size-3.5" />
                </span>
                수치 추이
              </h2>
              <p className="mt-1 text-xs text-muted-foreground">최근 20회 기록 · 초록 띠는 기준 범위, 빨간 점은 범위를 벗어난 값입니다.</p>
            </div>
            <div
              ref={sectionScroll.ref}
              {...sectionScroll.bind}
              className={cn('-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-0.5 md:cursor-grab', sectionScroll.dragging && 'cursor-grabbing select-none')}
            >
              {chartSections.map((section) => {
                const index = line.sections.findIndex((item) => item.id === section.id)
                const active = !platingActive && section.id === selectedSection?.id
                const warn = latestOutSections.has(section.id)
                return (
                  <button
                    key={section.id}
                    type="button"
                    onClick={() => setSectionId(section.id)}
                    className={cn(
                      'flex shrink-0 items-center gap-1.5 rounded-full border py-1 pl-1 pr-3 text-sm font-medium transition-all',
                      active
                        ? 'border-violet-600 bg-violet-600 text-white shadow-sm shadow-violet-600/25 dark:border-violet-500 dark:bg-violet-500'
                        : 'bg-card text-muted-foreground hover:border-violet-300 hover:text-foreground dark:hover:border-violet-700',
                    )}
                  >
                    <span
                      className={cn(
                        'grid size-5 place-items-center rounded-full text-[11px] font-bold tabular-nums',
                        active ? 'bg-white/20 text-white' : 'bg-muted text-muted-foreground',
                      )}
                    >
                      {index + 1}
                    </span>
                    {section.title}
                    {warn && <span className={cn('size-1.5 rounded-full', active ? 'bg-white' : 'bg-rose-500')} aria-label="최근 기록 이탈" />}
                  </button>
                )
              })}
              {isHanbit && (
                <button
                  type="button"
                  onClick={() => setSectionId(PLATING_TAB)}
                  className={cn(
                    'flex shrink-0 items-center gap-1.5 rounded-full border py-1 pl-1 pr-3 text-sm font-medium transition-all',
                    platingActive
                      ? 'border-violet-600 bg-violet-600 text-white shadow-sm shadow-violet-600/25 dark:border-violet-500 dark:bg-violet-500'
                      : 'bg-card text-muted-foreground hover:border-violet-300 hover:text-foreground dark:hover:border-violet-700',
                  )}
                >
                  <span className={cn('grid size-5 place-items-center rounded-full text-[11px] font-bold tabular-nums', platingActive ? 'bg-white/20 text-white' : 'bg-muted text-muted-foreground')}>
                    {line.sections.length + 1}
                  </span>
                  도금두께
                </button>
              )}
            </div>
          </div>
          {/* 카드는 가로 스크롤 없이 줄바꿈한다. 한 줄에 다 못 들어가면 줄마다 개수가 고르도록 나눈다 (6개 → 3×2, 4+2 아님). */}
          <div
            className="grid grid-cols-1 gap-3 p-4 sm:[grid-template-columns:repeat(var(--c-sm),minmax(0,1fr))] lg:[grid-template-columns:repeat(var(--c-lg),minmax(0,1fr))] xl:[grid-template-columns:repeat(var(--c-xl),minmax(0,1fr))]"
            style={trendGridVars(platingActive ? 1 : selectedNumbers.length)}
          >
            {platingActive && (
              <div className="min-w-0 max-w-xl">
                <PlatingTrend
                  field={platingView.field}
                  records={platingView.records}
                  onExpand={() => setTrendTarget({ title: '도금두께', field: platingView.field, records: platingView.records })}
                />
              </div>
            )}
            {!platingActive && selectedNumbers.map((field) => (
              <div key={field.id} className="min-w-0">
                <ProcessTrend
                  title={field.label}
                  field={field}
                  records={records}
                  reveal={secretReveal}
                  onExpand={() => setTrendTarget({ title: `${selectedSection?.title} · ${field.label}`, field })}
                />
              </div>
            ))}
          </div>
        </section>
      )}

      <Dialog open={Boolean(trendTarget)} onOpenChange={(open) => { if (!open) setTrendTarget(null) }}>
        <DialogContent className="flex max-h-[90dvh] flex-col gap-0 overflow-y-auto p-0 sm:max-w-3xl">
          <DialogHeader className="border-b px-5 py-4 text-left">
            <DialogTitle>{trendTarget?.title ?? '수치 추이'}</DialogTitle>
            <DialogDescription>전체 기간 측정값 추이 · 초록 띠는 기준 범위, 빨간 점은 범위를 벗어난 값입니다.</DialogDescription>
          </DialogHeader>
          {trendTarget?.records && (
            <div className="p-4">
              <PlatingTrend field={trendTarget.field} records={trendTarget.records} expanded />
            </div>
          )}
          {trendTarget && !trendTarget.records && (
            <div className="p-4">
              <ProcessTrend
                title={trendTarget.field.label}
                field={trendTarget.field}
                records={records}
                reveal={secretReveal}
                limit={Number.POSITIVE_INFINITY}
                expanded
              />
            </div>
          )}
        </DialogContent>
      </Dialog>

      <section className="overflow-hidden rounded-2xl border bg-card shadow-sm">
        <div className="flex flex-col gap-3 border-b px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            <span className="grid size-6 place-items-center rounded-md bg-sky-500/12 text-sky-600 dark:text-sky-400">
              <History className="size-3.5" />
            </span>
            점검 기록
            <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground tabular-nums">
              {filtered.length === sorted.length ? `${sorted.length}건` : `${filtered.length} / ${sorted.length}건`}
            </span>
          </h2>
          <div className="flex items-center gap-2">
            <div className="relative flex-1 sm:w-60 sm:flex-none">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={query}
                onChange={(event) => resetQuery(event.target.value)}
                placeholder="날짜·작성자 검색"
                className="h-9 pl-8 pr-8"
              />
              {query && (
                <button
                  type="button"
                  aria-label="검색어 지우기"
                  onClick={() => resetQuery('')}
                  className="absolute right-1.5 top-1/2 grid size-6 -translate-y-1/2 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  <X className="size-3.5" />
                </button>
              )}
            </div>
            <Button
              variant="outline"
              size="sm"
              className="h-9 md:hidden"
              onClick={() => { setDateOrder((value) => (value === 'desc' ? 'asc' : 'desc')); setPage(1) }}
            >
              {dateOrder === 'desc' ? <ArrowDown className="size-3.5" /> : <ArrowUp className="size-3.5" />}
              {dateOrder === 'desc' ? '최신순' : '오래된순'}
            </Button>
          </div>
        </div>

        {loading && sorted.length === 0 ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 3 }).map((_, index) => <Skeleton key={index} className="h-14 w-full rounded-xl" />)}
          </div>
        ) : sorted.length === 0 ? (
          <div className="flex flex-col items-center gap-3 px-6 py-14 text-center">
            <span className="grid size-12 place-items-center rounded-2xl bg-amber-500/15 text-amber-600 dark:text-amber-400">
              <ClipboardCheck className="size-6" />
            </span>
            <div>
              <p className="font-semibold">아직 기록이 없습니다.</p>
              <p className="mt-1 text-sm text-muted-foreground">현장에서 휴대폰으로 ‘기록하기’를 눌러 첫 점검을 남겨보세요.</p>
            </div>
            {editable && (
              <Button className="hidden md:inline-flex" onClick={onCreate}>
                <Plus className="mr-1.5 h-4 w-4" /> 첫 기록 남기기
              </Button>
            )}
          </div>
        ) : filtered.length === 0 ? (
          <p className="px-6 py-12 text-center text-sm text-muted-foreground">조건에 맞는 기록이 없습니다.</p>
        ) : (
          <>
            <div className="hidden grid-cols-[minmax(0,15rem)_minmax(0,11rem)_minmax(0,1fr)_8rem] gap-4 border-b bg-muted/40 py-2 pl-6 pr-4 text-xs font-semibold text-muted-foreground md:grid">
              <button
                type="button"
                onClick={() => { setDateOrder((value) => (value === 'desc' ? 'asc' : 'desc')); setPage(1) }}
                className="inline-flex items-center gap-1 whitespace-nowrap text-left text-foreground hover:text-violet-700 dark:hover:text-violet-300"
                aria-label={dateOrder === 'desc' ? '점검 일시 내림차순. 오름차순으로 바꾸기' : '점검 일시 오름차순. 내림차순으로 바꾸기'}
              >
                점검 일시
                {dateOrder === 'desc' ? <ArrowDown className="size-3.5" /> : <ArrowUp className="size-3.5" />}
              </button>
              <span>작성자</span>
              <span>입력 항목</span>
              <span className="text-right">결과</span>
            </div>
            <ul className="divide-y">
              {pageItems.map(({ record, issues }) => {
                const filled = countFilled(record.answers, line.fields)
                const percent = line.fields.length ? (filled / line.fields.length) * 100 : 0
                const isToday = record.writtenDate === today
                return (
                  <li key={record.id}>
                    <button
                      type="button"
                      onClick={() => onView(record)}
                      className="group relative flex w-full items-center gap-3 py-3 pl-6 pr-4 text-left transition-colors hover:bg-muted/40 md:grid md:grid-cols-[minmax(0,15rem)_minmax(0,11rem)_minmax(0,1fr)_8rem] md:gap-4"
                    >
                      <span
                        className={cn(
                          'absolute inset-y-2.5 left-2 w-1 rounded-full',
                          issues.out ? 'bg-rose-500' : issues.no ? 'bg-amber-400' : 'bg-emerald-500',
                        )}
                        aria-hidden
                      />
                      <span className="flex min-w-0 flex-1 items-center gap-3">
                        <span
                          className={cn(
                            'flex size-11 shrink-0 flex-col items-center justify-center rounded-xl border leading-none',
                            isToday ? 'border-amber-300 bg-amber-50 dark:border-amber-500/40 dark:bg-amber-500/10' : 'bg-background',
                          )}
                        >
                          <span className="text-[10px] font-medium text-muted-foreground">{Number(record.writtenDate.slice(5, 7))}월</span>
                          <span className="mt-0.5 text-base font-bold tabular-nums">{Number(record.writtenDate.slice(8))}</span>
                        </span>
                        <span className="min-w-0">
                          <span className="flex items-center gap-1.5 text-sm font-semibold">
                            {WEEKDAYS[weekdayOf(record.writtenDate)]}요일
                            <span className="font-normal text-muted-foreground tabular-nums">{record.writtenTime}</span>
                            {isToday && <span className="rounded-full bg-amber-500/15 px-1.5 py-px text-[10px] font-bold text-amber-700 dark:text-amber-300">오늘</span>}
                          </span>
                          <span className="block truncate text-xs text-muted-foreground md:hidden">
                            {record.author} · 입력 {filled}/{line.fields.length}
                          </span>
                          <span className="hidden text-xs text-muted-foreground tabular-nums md:block">{record.writtenDate.replaceAll('-', '.')}</span>
                        </span>
                      </span>
                      <span className="hidden min-w-0 items-center gap-2 md:flex">
                        <span className="grid size-7 shrink-0 place-items-center rounded-full bg-violet-500/12 text-xs font-bold text-violet-700 dark:text-violet-300">
                          {record.author.trim().slice(0, 1) || '?'}
                        </span>
                        <span className="truncate text-sm">{record.author}</span>
                      </span>
                      <span className="hidden items-center gap-2 md:flex">
                        <span className="h-1.5 w-28 overflow-hidden rounded-full bg-muted">
                          <span
                            className={cn('block h-full rounded-full', percent >= 100 ? 'bg-emerald-500' : 'bg-violet-500')}
                            style={{ width: `${percent}%` }}
                          />
                        </span>
                        <span className="text-xs text-muted-foreground tabular-nums">{filled}/{line.fields.length}</span>
                      </span>
                      <span className="shrink-0 md:flex md:justify-end">
                        <ResultChips {...issues} />
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
            <RecordListPagination page={page} totalPages={totalPages} total={listed.length} onPage={goPage} />
          </>
        )}
      </section>

      <RecordDialog
        record={viewing}
        line={line}
        list={listed.map(({ record }) => record)}
        editable={editable}
        secretReveal={secretReveal}
        onView={onView}
        onEdit={onEdit}
        onDelete={onDelete}
      />

      {editable && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t bg-background/95 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur md:hidden">
          <Button className="h-12 w-full rounded-xl text-base shadow-sm" onClick={onCreate}>
            <Plus className="mr-2 h-5 w-5" /> {todayRecords.length ? '추가 기록하기' : '오늘 점검 기록하기'}
          </Button>
        </div>
      )}
    </div>
  )
}
