'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { AlertTriangle, BookOpen, CalendarClock, CalendarDays, CheckCircle2, ChevronRight, Clock, Flame, GraduationCap, LayoutDashboard, Scale, ShieldCheck, Users, type LucideIcon } from 'lucide-react'
import { PAGE_SHELL, PageHeader } from '@/components/shared/page-header'
import { SectionTabs } from '@/components/shared/section-tabs'
import { JournalTab } from '@/components/quality/education/journal-tab'
import { PlanTab } from '@/components/quality/education/plan-tab'
import { StandardTab } from '@/components/quality/education/standard-tab'
import { useAuth } from '@/components/auth/auth-context'
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger } from '@/components/ui/select'
import {
  ACT_DONE, ACT_ING, EDU_CATEGORIES, defaultPlanMeta, eduStats, formatHours,
  type EduCategory, type EduJournal, type EduPlanItem, type EduPlanMeta,
} from '@/lib/education'
import { cn } from '@/lib/utils'

type TabKey = 'dash' | EduCategory | 'journal' | 'standard'

const CAT_ICON: Record<EduCategory, LucideIcon> = { general: Users, legal: Scale, safety: ShieldCheck, fire: Flame }
const MONTHS = Array.from({ length: 12 }, (_, index) => index + 1)

const CARD = 'rounded-2xl border bg-card p-5 shadow-sm'

function Bar({ value, tone = 'bg-blue-600' }: { value: number; tone?: string }) {
  return (
    <div className="h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-white/10">
      <div className={cn('h-full rounded-full transition-all', value >= 100 ? 'bg-emerald-500' : tone)} style={{ width: `${Math.min(100, value)}%` }} />
    </div>
  )
}

function Kpi({ icon: Icon, tone, label, value, unit, foot, children, onClick }: {
  icon: LucideIcon
  tone: string
  label: string
  value: React.ReactNode
  unit?: string
  foot: React.ReactNode
  children?: React.ReactNode
  onClick?: () => void
}) {
  const Box = onClick ? 'button' : 'div'
  return (
    <Box type={onClick ? 'button' : undefined} onClick={onClick} className={cn(CARD, 'flex gap-3 p-4 text-left', onClick && 'transition-colors hover:bg-muted/40')}>
      <span className={cn('flex size-10 shrink-0 items-center justify-center rounded-xl', tone)}><Icon className="size-5" /></span>
      <div className="min-w-0 flex-1">
        <p className="text-xs font-semibold text-muted-foreground">{label}</p>
        <p className="mt-0.5 text-2xl font-extrabold tabular-nums text-foreground">
          {value}{unit && <small className="ml-0.5 text-sm font-semibold text-muted-foreground">{unit}</small>}
        </p>
        {children}
        <p className="mt-1 text-[11px] text-muted-foreground">{foot}</p>
      </div>
    </Box>
  )
}

function Tag({ tone, children }: { tone: 'ok' | 'warn' | 'bad' | 'none' | 'info'; children: React.ReactNode }) {
  const tones = {
    ok: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
    warn: 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300',
    bad: 'bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300',
    info: 'bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300',
    none: 'bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-slate-300',
  }
  return <span className={cn('inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-bold', tones[tone])}>{children}</span>
}

/**
 * 품질관리 › 교육관리. 대시보드 · 계획서 4종 · 교육일지 · 법정기준. 계획은 DB(edu-plans), 일지는 DB(edu-journals).
 * 대시보드 수치는 고른 연도의 계획서(○ 계획 · ● 실시)와 교육일지로 센다 (원본 dash()).
 */
export function EducationView() {
  const [tab, setTab] = useState<TabKey>('dash')
  const now = new Date()
  const thisYear = now.getFullYear()
  const [year, setYear] = useState(thisYear)
  // 지연 · 예정 계산용 지금 달 (0~11). 지난 연도는 12(모두 지남), 다음 연도는 0(아직 없음)
  const nowMonth = year === thisYear ? now.getMonth() : year < thisYear ? 12 : 0
  const isCur = year === thisYear
  const { user } = useAuth()
  const editable = Boolean(user && user.role !== 'viewer')
  const [journals, setJournals] = useState<EduJournal[] | null>(null)
  const [allPlans, setAllPlans] = useState<EduPlanItem[] | null>(null)
  const [metas, setMetas] = useState<EduPlanMeta[]>([])

  useEffect(() => {
    let stop = false
    fetch('/api/education/journals', { cache: 'no-store' })
      .then((response) => response.json())
      .then((body) => { if (!stop) setJournals(Array.isArray(body?.data) ? body.data : []) })
      .catch(() => { if (!stop) setJournals([]) })
    return () => { stop = true }
  }, [])

  const loadPlans = useCallback(() => {
    fetch('/api/education/plans', { cache: 'no-store' })
      .then((response) => response.json())
      .then((body) => {
        setAllPlans(Array.isArray(body?.data) ? body.data : [])
        setMetas(Array.isArray(body?.meta) ? body.meta : [])
      })
      .catch(() => setAllPlans([]))
  }, [])
  useEffect(() => { loadPlans() }, [loadPlans])
  // 교육일지를 저장하면 연결 계획에 ● 가 찍히므로 계획도 다시 읽는다
  const onJournals = (rows: EduJournal[]) => { setJournals(rows); loadPlans() }

  const plans = useMemo(() => (allPlans ?? []).filter((item) => item.year === year).sort((a, b) => a.order - b.order), [allPlans, year])
  const years = useMemo(() => {
    const set = new Set([thisYear, thisYear + 1, ...(allPlans ?? []).map((item) => item.year), ...(journals ?? []).map((row) => Number(row.date.slice(0, 4))).filter(Boolean)])
    return [...set].sort((a, b) => b - a)
  }, [allPlans, journals, thisYear])

  const byCat = useMemo(
    () => EDU_CATEGORIES.map((cat) => {
      const items = plans.filter((item) => item.cat === cat.id)
      return { ...cat, items, stats: eduStats(items, nowMonth) }
    }),
    [plans, nowMonth],
  )
  const total = eduStats(plans, nowMonth)
  const due = isCur ? plans.filter((item) => item.m[nowMonth]?.p && item.m[nowMonth].a !== ACT_DONE) : []
  const late = plans.flatMap((item) => item.m.flatMap((mark, index) => (mark.p && mark.a !== ACT_DONE && index < nowMonth ? [{ item, month: index + 1 }] : [])))
  const allJournals = journals ?? []
  const yearJournals = allJournals.filter((row) => row.date.startsWith(String(year)))
  const journalHours = yearJournals.reduce((sum, row) => sum + (row.hours ?? 0), 0)
  const recent = allJournals.slice(0, 6)
  const catLabel = (id: EduCategory) => EDU_CATEGORIES.find((cat) => cat.id === id)?.label ?? ''
  const metaOf = (cat: EduCategory) => metas.find((item) => item.id === `${year}-${cat}`) ?? defaultPlanMeta(year, cat)

  const tabs = [
    { key: 'dash' as const, label: '대시보드', icon: LayoutDashboard },
    ...byCat.map((cat) => ({ key: cat.id, label: cat.label, icon: CAT_ICON[cat.id], count: cat.items.length })),
    { key: 'journal' as const, label: '교육일지', icon: BookOpen, count: journals?.length },
    { key: 'standard' as const, label: '법정기준', icon: Scale },
  ]
  const planCat = EDU_CATEGORIES.find((cat) => cat.id === tab)?.id

  return (
    <div className={PAGE_SHELL}>
      <PageHeader
        tone="indigo"
        icon={GraduationCap}
        eyebrow="QUALITY · 품질관리"
        title={`${year}년 교육관리`}
        actions={(
          <Select value={String(year)} onValueChange={(value) => { if (value) setYear(Number(value)) }}>
            <SelectTrigger aria-label="관리 연도" className="h-9 w-32 bg-background px-3">
              <span className="flex items-center gap-2 font-semibold"><CalendarDays className="size-4 text-muted-foreground" />{year}년</span>
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                {years.map((item) => <SelectItem key={item} value={String(item)} className="py-2">{item}년</SelectItem>)}
              </SelectGroup>
            </SelectContent>
          </Select>
        )}
      />
      <SectionTabs label="교육관리 메뉴" items={tabs} value={tab} onChange={setTab} />

      {tab === 'journal' ? (
        <JournalTab journals={journals} onChange={onJournals} />
      ) : tab === 'standard' ? (
        <StandardTab editable={editable} />
      ) : planCat ? (
        allPlans === null ? (
          <div className={cn(CARD, 'py-16 text-center text-sm text-muted-foreground')}>불러오는 중…</div>
        ) : (
          <PlanTab
            year={year}
            cat={planCat}
            items={plans.filter((item) => item.cat === planCat)}
            meta={metaOf(planCat)}
            nowMonth={nowMonth}
            editable={editable}
            onItems={(update) => setAllPlans((rows) => {
              const list = rows ?? []
              const mine = list.filter((item) => item.year === year && item.cat === planCat)
              return [...list.filter((item) => !(item.year === year && item.cat === planCat)), ...update(mine)]
            })}
            onMeta={(meta) => setMetas((rows) => [...rows.filter((item) => item.id !== meta.id), meta])}
            reload={loadPlans}
          />
        )
      ) : (
        <>
          {/* KPI */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
            <Kpi icon={CheckCircle2} tone="bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300" label={`${year}년 계획 이행률`} value={total.rate} unit="%" foot={`실시 ${total.done} / 계획 ${total.planned}회`}>
              <div className="mt-2"><Bar value={total.rate} /></div>
            </Kpi>
            <Kpi icon={Clock} tone="bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300" label="교육시간 (실시 / 계획)" value={formatHours(total.doneHours)} unit={`/ ${formatHours(total.hours)} h`} foot={`계획 항목 ${plans.length}개 기준`} />
            <Kpi icon={CalendarClock} tone="bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300" label={isCur ? `이번 달(${nowMonth + 1}월) 예정` : '이번 달 예정'} value={due.length} unit="건" foot={isCur ? '미실시 계획 기준' : '현재 연도가 아님'} />
            <Kpi icon={AlertTriangle} tone="bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300" label="지연 (계획월 경과·미실시)" value={late.length} unit="건" foot={late.length ? '조치 필요' : '지연 없음'} />
            <Kpi icon={BookOpen} tone="bg-violet-50 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300" label={`교육일지 (${year}년)`} value={journals ? yearJournals.length : '–'} unit="건" foot={`${formatHours(journalHours)}h · 누적 ${allJournals.length}건`} onClick={() => setTab('journal')} />
          </div>

          {/* 계획서별 이행 현황 */}
          <section className={CARD}>
            <h2 className="mb-3 flex items-baseline gap-2 text-base font-extrabold">계획서별 이행 현황 <span className="text-xs font-medium text-muted-foreground">행을 누르면 해당 계획서로 이동</span></h2>
            <div className="grid grid-cols-[minmax(8rem,1.2fr)_3.5rem_5.5rem_minmax(6rem,2fr)_3.5rem_5rem] items-center gap-x-4 border-b px-3 pb-2 text-xs font-semibold text-muted-foreground">
              <span>구분</span><span className="text-right">항목</span><span className="text-right">실시/계획</span><span>진척</span><span className="text-right">이행률</span><span>상태</span>
            </div>
            {byCat.map((cat) => {
              const Icon = CAT_ICON[cat.id]
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setTab(cat.id)}
                  className="grid w-full grid-cols-[minmax(8rem,1.2fr)_3.5rem_5.5rem_minmax(6rem,2fr)_3.5rem_5rem] items-center gap-x-4 rounded-lg px-3 py-3 text-left text-sm hover:bg-muted/50"
                >
                  <span className="flex items-center gap-2 font-bold"><Icon className="size-4 text-muted-foreground" />{cat.label}</span>
                  <span className="text-right tabular-nums">{cat.items.length}</span>
                  <span className="text-right tabular-nums">{cat.stats.done} / {cat.stats.planned}</span>
                  <Bar value={cat.stats.rate} />
                  <span className="text-right font-bold tabular-nums">{cat.stats.rate}%</span>
                  <span>{cat.stats.late ? <Tag tone="bad">지연 {cat.stats.late}</Tag> : cat.stats.planned ? <Tag tone="ok">정상</Tag> : <Tag tone="none">미계획</Tag>}</span>
                </button>
              )
            })}
          </section>

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            {/* 월별 실시 현황 */}
            <section className={CARD}>
              <h2 className="mb-3 flex items-baseline gap-2 text-base font-extrabold">월별 실시 현황 <span className="text-xs font-medium text-muted-foreground">실시 / 계획 (회)</span></h2>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[40rem] border-collapse text-center text-xs">
                  <thead>
                    <tr className="text-muted-foreground">
                      <th className="w-24 px-2 py-2 text-left font-semibold">구분</th>
                      {MONTHS.map((m) => <th key={m} className="px-1 py-2 font-semibold">{m}월</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {byCat.map((cat) => (
                      <tr key={cat.id} className="border-t">
                        <td className="whitespace-nowrap px-2 py-2 text-left font-semibold">{cat.label}</td>
                        {MONTHS.map((m) => {
                          const planned = cat.items.filter((item) => item.m[m - 1]?.p).length
                          const done = cat.items.filter((item) => item.m[m - 1]?.a === ACT_DONE).length
                          const tone = !planned && !done ? ''
                            : done >= planned ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                              : m - 1 < nowMonth ? 'bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300'
                                : done ? 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300'
                                  : 'bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300'
                          return (
                            <td key={m} className="p-0.5">
                              <span className={cn('flex h-8 items-center justify-center rounded-md font-semibold tabular-nums', tone, isCur && m - 1 === nowMonth && 'ring-2 ring-blue-500')}>
                                {planned || done ? `${done}/${planned}` : ''}
                              </span>
                            </td>
                          )
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                <Tag tone="ok">완료</Tag><Tag tone="warn">일부 실시</Tag><Tag tone="bad">지연</Tag><Tag tone="info">계획</Tag>
                {isCur && <span>파란 테두리: 이번 달</span>}
              </div>
            </section>

            {/* 이번 달 예정 · 지연 */}
            <section className={CARD}>
              <h2 className="mb-2 flex items-center gap-2 text-base font-extrabold">{isCur ? `${nowMonth + 1}월 예정 교육` : '예정 교육'} <Tag tone="warn">{due.length}</Tag></h2>
              <PlanTable rows={due.map((item) => ({ item, cell: item.m[nowMonth]?.a === ACT_ING ? <Tag tone="warn">진행</Tag> : <Tag tone="info">계획</Tag> }))} catLabel={catLabel} last="상태" empty="예정된 교육이 없습니다. 계획서에서 계획 월(○)을 지정하면 표시됩니다." />
              <h2 className="mb-2 mt-5 flex items-center gap-2 text-base font-extrabold">지연 항목 <Tag tone="bad">{late.length}</Tag></h2>
              <PlanTable rows={late.slice(0, 8).map(({ item, month: m }) => ({ item, cell: `${m}월` }))} catLabel={catLabel} last="계획월" empty="지연 항목이 없습니다." />
              {late.length > 8 && <p className="mt-1 text-xs text-muted-foreground">외 {late.length - 8}건</p>}
            </section>
          </div>

          {/* 최근 교육일지 */}
          <section className={CARD}>
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="flex items-baseline gap-2 text-base font-extrabold">최근 교육일지 <span className="text-xs font-medium text-muted-foreground">최신 {recent.length}건</span></h2>
              <button type="button" onClick={() => setTab('journal')} className="inline-flex items-center gap-0.5 text-xs font-semibold text-muted-foreground hover:text-foreground">
                전체 보기<ChevronRight className="size-3.5" />
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[40rem] text-sm">
                <thead>
                  <tr className="border-b text-left text-xs text-muted-foreground">
                    <th className="px-2 py-2 font-semibold">교육일자</th>
                    <th className="px-2 py-2 font-semibold">교육구분</th>
                    <th className="px-2 py-2 font-semibold">교육과목</th>
                    <th className="px-2 py-2 font-semibold">강사</th>
                    <th className="px-2 py-2 font-semibold">교육대상</th>
                    <th className="px-2 py-2 text-right font-semibold">시간</th>
                  </tr>
                </thead>
                <tbody>
                  {recent.map((row) => (
                    <tr key={row.id} className="border-b last:border-0">
                      <td className="whitespace-nowrap px-2 py-2 tabular-nums">{row.date}</td>
                      <td className="px-2 py-2"><Tag tone="none">{row.type}</Tag></td>
                      <td className="px-2 py-2 font-medium">{row.subject}</td>
                      <td className="px-2 py-2 text-muted-foreground">{row.inst}</td>
                      <td className="px-2 py-2 text-muted-foreground">{row.target}</td>
                      <td className="px-2 py-2 text-right tabular-nums">{row.hours != null ? formatHours(row.hours) : '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  )
}

function PlanTable({ rows, catLabel, last, empty }: {
  rows: { item: EduPlanItem; cell: React.ReactNode }[]
  catLabel: (id: EduCategory) => string
  last: string
  empty: string
}) {
  if (!rows.length) return <p className="rounded-xl border border-dashed py-6 text-center text-sm text-muted-foreground">{empty}</p>
  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="border-b text-left text-xs text-muted-foreground">
          <th className="px-2 py-1.5 font-semibold">구분</th>
          <th className="px-2 py-1.5 font-semibold">교육과목</th>
          <th className="px-2 py-1.5 font-semibold">대상</th>
          <th className="px-2 py-1.5 font-semibold">{last}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map(({ item, cell }, index) => (
          <tr key={`${item.id}-${index}`} className="border-b last:border-0">
            <td className="whitespace-nowrap px-2 py-1.5 text-muted-foreground">{catLabel(item.cat)}</td>
            <td className="px-2 py-1.5 font-medium">{item.subject}</td>
            <td className="px-2 py-1.5 text-muted-foreground">{item.target}</td>
            <td className="whitespace-nowrap px-2 py-1.5">{cell}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
