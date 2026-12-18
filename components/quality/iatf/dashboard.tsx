'use client'

import { AlertTriangle, CalendarDays, CheckCircle2, ListChecks, Plus, Star, type LucideIcon } from 'lucide-react'
import { aTitle, fStat, gradeOf, isCar, newAudit, paScored, paSum, sortAudits, stats, today, typesTxt, yearsOf, type Audit } from '@/lib/iatf/model'
import { cn } from '@/lib/utils'
import { FilterSelect } from '@/components/shared/list-filters'
import { useIatf } from './store'
import { BTN, BTN_DANGER, BTN_PRIMARY, BTN_SM, Card, Chip, Empty, Progress, TABLE, TD, TH, Tag } from './ui'

const CLAUSE_NAME: Record<string, string> = { 4: '4 조직상황', 5: '5 리더십', 6: '6 기획', 7: '7 지원', 8: '8 운영', 9: '9 성과평가', 10: '10 개선' }

export function useOpenAudit() {
  const { go } = useIatf()
  return (id: string, tab: 'info' | 'find' = 'info') => go({ view: 'audit', aid: id, tab, carIdx: null })
}

export function useNewAudit() {
  const { commit, go } = useIatf()
  return () => {
    let id = ''
    commit((S) => {
      const audit = newAudit(S)
      S.audits.push(audit)
      id = audit.id
    }, true)
    go({ view: 'audit', aid: id, tab: 'info', carIdx: null })
  }
}

export function IatfDashboard() {
  const { S, V, go } = useIatf()
  const openAudit = useOpenAudit()
  const createAudit = useNewAudit()
  const years = yearsOf(S)
  const year = V.year && years.includes(V.year) ? V.year : years[0]
  const A = S.audits.filter((a) => +a.year === year)
  const F = A.flatMap((a) => a.finds)
  const C = F.filter(isCar)
  const closed = C.filter((f) => f.eff === '유효').length
  let y = 0
  let n = 0
  let o = 0
  A.forEach((a) => { const s = stats(a); y += s.y; n += s.n; o += s.o })
  const scored = A.filter(paScored).map((a) => paSum(a))
  const avg = scored.length ? Math.round(scored.reduce((s, x) => s + x, 0) / scored.length) : null
  const byDept: Record<string, number> = {}
  S.settings.depts.forEach((d) => { byDept[d] = 0 })
  C.forEach((f) => { byDept[f.dept] = (byDept[f.dept] || 0) + 1 })
  const byClause: Record<string, number> = { 4: 0, 5: 0, 6: 0, 7: 0, 8: 0, 9: 0, 10: 0 }
  C.forEach((f) => { const c = (f.cl || '').split('.')[0]; if (byClause[c] != null) byClause[c] += 1 })
  const open = S.audits.flatMap((a) => a.finds.filter((f) => isCar(f) && f.eff !== '유효').map((f) => ({ f, a })))
  const limit = new Date(new Date().getFullYear() - 2, 0, 1)
  const coverage = S.procs.map((p) => {
    const last = S.audits.filter((a) => a.procIds.includes(p.id) && a.from).map((a) => a.from).sort().at(-1)
    return { p, ok: !!last && new Date(last) >= limit }
  })
  const covOk = coverage.filter((c) => c.ok).length
  const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0)
  const fitRate = y + n + o ? Math.round((y / (y + n + o)) * 1000) / 10 : null

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold tracking-tight">내부심사 대시보드</h2>
          <p className="mt-1 text-[13px] text-muted-foreground">IATF 16949 9.2.2 내부심사 현황 · {S.settings.company}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <FilterSelect
            compact
            label="연도"
            className="min-w-24 rounded-lg bg-background"
            value={String(year)}
            options={years.map(String)}
            format={(item) => `${item}년`}
            onChange={(item) => go({ year: +item })}
          />
          <button type="button" className={BTN} onClick={() => go({ view: 'db' })}>절차서 등록</button>
          <button type="button" className={BTN} onClick={() => go({ view: 'report' })}>대표이사 보고서</button>
          <button type="button" className={cn(BTN, BTN_PRIMARY)} onClick={createAudit}><Plus className="size-4" />새 내부심사</button>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <Kpi icon={CalendarDays} tone="blue" label={`${year}년 내부심사`} value={A.length} unit="회" sub={A.map((a) => `제${a.round}차`).join(' · ') || '실시 이력 없음'} />
        <Kpi icon={AlertTriangle} tone="red" label="부적합 (중/경)" value={C.length} unit="건" sub={`중 ${C.filter((f) => f.grade === '중부적합').length} · 경 ${C.filter((f) => f.grade === '경부적합').length} · 관찰 ${F.filter((f) => f.grade === '관찰사항').length}`} />
        <Kpi icon={CheckCircle2} tone="green" label="CAR 종결률" value={pct(closed, C.length)} unit="%" sub={`종결 ${closed} / 발행 ${C.length}`} />
        <Kpi icon={ListChecks} tone="violet" label="점검항목 적합률" value={fitRate ?? '—'} unit={fitRate == null ? '' : '%'} sub={`적합 ${y} · 부적합 ${n} · 관찰 ${o}`} />
        <Kpi icon={Star} tone="amber" label="공정·제품 심사 평균" value={avg ?? '—'} unit={avg == null ? '' : '점'} sub={avg != null ? `판정 ${gradeOf(S, avg)} (사내 기준)` : '평가 없음'} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title={<>부서별 부적합 <Tag tone="gray">{year}</Tag></>}><Bars data={byDept} label={(k) => k} tone="blue" /></Card>
        <Card title={<>IATF 조항(장)별 부적합 <Tag tone="gray">{year}</Tag></>}><Bars data={byClause} label={(k) => CLAUSE_NAME[k]} tone="amber" /></Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title={<>미결 CAR <Tag tone={open.length ? 'red' : 'gray'}>{open.length}건</Tag></>}>
          {open.length ? (
            <div className="overflow-x-auto">
              <table className={TABLE}>
                <thead><tr><th className={TH}>CAR No.</th><th className={TH}>부서</th><th className={TH}>조항</th><th className={TH}>회신기한</th><th className={TH}>상태</th></tr></thead>
                <tbody>
                  {open.map(({ f, a }) => {
                    const late = !!f.due && f.due < today()
                    return (
                      <tr key={f.id} className="cursor-pointer hover:bg-muted/40" onClick={() => openAudit(a.id, 'find')}>
                        <td className={cn(TD, 'font-mono font-semibold')}>{f.carNo}</td>
                        <td className={TD}>{f.dept}</td>
                        <td className={TD}>{f.cl}</td>
                        <td className={cn(TD, late && 'font-bold text-red-600')}>{f.due || '—'}{late && ' · 초과'}</td>
                        <td className={TD}><Tag tone={fStat(f) === '발행' ? 'red' : 'amber'}>{fStat(f)}</Tag></td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          ) : <Empty>미결 CAR 없음</Empty>}
        </Card>
        <Card title="3년 주기 심사 커버리지" extra={<span className="text-xs text-muted-foreground">9.2.2.2 · {limit.getFullYear()}년 이후</span>}>
          <div className="flex items-center gap-3.5">
            <Progress value={pct(covOk, S.procs.length)} tone="green" className="h-2.5 flex-1" />
            <b className="text-xl tabular-nums">{covOk}<small className="ml-0.5 text-[13px] font-medium text-muted-foreground"> / {S.procs.length}</small></b>
          </div>
          {coverage.some((c) => !c.ok) ? (
            <>
              <p className="mb-1.5 mt-3 text-xs text-muted-foreground">미심사 절차서</p>
              <div className="flex flex-wrap gap-1.5">{coverage.filter((c) => !c.ok).map((c) => <Chip key={c.p.id} tone="warn">{c.p.no || '번호없음'} {c.p.name}</Chip>)}</div>
            </>
          ) : <p className="mt-3 text-xs text-muted-foreground">모든 등록 절차서가 3년 이내 심사됨</p>}
        </Card>
      </div>

      <Card flush title="최근 내부심사" extra={<button type="button" className="text-[13px] font-semibold text-blue-600 hover:text-blue-700" onClick={() => go({ view: 'audits' })}>전체 보기 →</button>}>
        <AuditTable audits={sortAudits(S.audits).slice(0, 5)} />
      </Card>
    </div>
  )
}

const KPI_TONE = {
  blue: 'bg-blue-100 text-blue-600 dark:bg-blue-500/15 dark:text-blue-300',
  red: 'bg-red-100 text-red-600 dark:bg-red-500/15 dark:text-red-300',
  green: 'bg-emerald-100 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300',
  violet: 'bg-violet-100 text-violet-600 dark:bg-violet-500/15 dark:text-violet-300',
  amber: 'bg-amber-100 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300',
} as const

function Kpi({ icon: Icon, tone, label, value, unit, sub }: { icon: LucideIcon; tone: keyof typeof KPI_TONE; label: string; value: React.ReactNode; unit: string; sub: string }) {
  return (
    <div className="rounded-2xl border bg-card p-4 shadow-xs">
      <div className="flex items-center gap-2">
        <span className={cn('flex size-8 items-center justify-center rounded-lg', KPI_TONE[tone])}><Icon className="size-4" /></span>
        <span className="text-[13px] font-semibold text-muted-foreground">{label}</span>
      </div>
      <div className="mt-3 text-[28px] font-bold leading-none tabular-nums">{value}<small className="ml-1 text-sm font-medium text-muted-foreground">{unit}</small></div>
      <div className="mt-1.5 text-xs text-muted-foreground">{sub}</div>
    </div>
  )
}

function Bars({ data, label, tone }: { data: Record<string, number>; label: (key: string) => string; tone: 'blue' | 'amber' }) {
  const max = Math.max(1, ...Object.values(data))
  return (
    <div className="flex flex-col gap-2.5">
      {Object.entries(data).map(([key, value]) => (
        <div key={key} className="grid grid-cols-[96px_1fr_28px] items-center gap-2.5 text-[13px] text-muted-foreground">
          <span className="truncate">{label(key)}</span>
          <Progress value={value ? Math.max(4, (value / max) * 100) : 0} tone={tone} />
          <em className="text-right font-bold not-italic text-foreground tabular-nums">{value}</em>
        </div>
      ))}
    </div>
  )
}

/** 내부심사 목록 표 (대시보드 · 내부심사 관리) */
export function AuditTable({ audits }: { audits: Audit[] }) {
  const { commit, confirm } = useIatf()
  const openAudit = useOpenAudit()
  if (!audits.length) return <Empty>등록된 내부심사가 없습니다. [새 내부심사]로 시작하세요.</Empty>
  return (
    <div className="overflow-x-auto">
      <table className={cn(TABLE, 'min-w-[980px] table-fixed')}>
        <colgroup><col className="w-[24%]" /><col className="w-[19%]" /><col className="w-[11%]" /><col className="w-[11%]" /><col className="w-[17%]" /><col className="w-[7%]" /><col className="w-[9%]" /><col className="w-[140px]" /></colgroup>
        <thead>
          <tr>
            <th className={cn(TH, 'rounded-tl-lg py-2.5')}>심사명</th><th className={TH}>유형</th><th className={TH}>심사일</th><th className={TH}>심사팀장</th>
            <th className={TH}>진행률</th><th className={cn(TH, 'text-center')}>부적합</th><th className={cn(TH, 'text-center')}>CAR 종결</th><th className={cn(TH, 'rounded-tr-lg')} />
          </tr>
        </thead>
        <tbody>
          {audits.map((a) => {
            const s = stats(a)
            const cars = a.finds.filter(isCar)
            const done = cars.filter((f) => f.eff === '유효').length
            const p = s.tot ? Math.round((s.done / s.tot) * 100) : 0
            return (
              <tr key={a.id} className="cursor-pointer hover:bg-muted/40" onClick={() => openAudit(a.id)}>
                <td className="border-b border-border/60 px-3 py-3.5">
                  <div className="flex flex-wrap items-center gap-1.5 text-sm font-bold">
                    {aTitle(a)}
                    {a.sample === 1 && <Tag tone="blue">예시·첨부PPT</Tag>}
                    {a.sample === 2 && <Tag tone="amber">임시 데이터</Tag>}
                  </div>
                  <div className="mt-0.5 text-xs text-muted-foreground">{a.kind}</div>
                </td>
                <td className="border-b border-border/60 px-3 py-3.5"><div className="flex flex-wrap gap-1">{typesTxt(a).split('·').filter(Boolean).map((t) => <Chip key={t}>{t}</Chip>)}</div></td>
                <td className={cn('border-b border-border/60 px-3 py-3.5 text-sm', !a.from && 'text-muted-foreground')}>{a.from || '미정'}</td>
                <td className={cn('border-b border-border/60 px-3 py-3.5 text-sm', !a.team[0]?.name && 'text-muted-foreground')}>{a.team[0]?.name || '미정'}</td>
                <td className="border-b border-border/60 px-3 py-3.5">
                  <div className="flex items-center gap-2">
                    <Progress value={p} tone={p === 100 ? 'green' : 'blue'} className="flex-1" />
                    <span className="w-10 text-right text-xs font-bold tabular-nums">{s.tot ? `${p}%` : '—'}</span>
                  </div>
                  <div className="mt-0.5 text-xs text-muted-foreground">{s.tot ? `${s.done} / ${s.tot} 항목` : '점검표 미생성'}</div>
                </td>
                <td className="border-b border-border/60 px-3 py-3.5 text-center">{cars.length ? <Tag tone="red" className="min-w-11 justify-center">{cars.length}건</Tag> : <span className="text-muted-foreground">0</span>}</td>
                <td className="border-b border-border/60 px-3 py-3.5 text-center">{cars.length ? <Tag tone={done === cars.length ? 'green' : 'amber'} className="min-w-11 justify-center">{done} / {cars.length}</Tag> : <span className="text-muted-foreground">—</span>}</td>
                <td className="border-b border-border/60 px-3 py-3.5 text-right">
                  <div className="inline-flex gap-1.5">
                    <button type="button" className={BTN_SM} onClick={(event) => { event.stopPropagation(); openAudit(a.id) }}>열기</button>
                    <button
                      type="button"
                      className={cn(BTN_SM, BTN_DANGER)}
                      onClick={(event) => {
                        event.stopPropagation()
                        confirm(`'${aTitle(a)}'를 삭제할까요? 되돌릴 수 없습니다.`, () => commit((S) => { S.audits = S.audits.filter((x) => x.id !== a.id) }, true))
                      }}
                    >
                      삭제
                    </button>
                  </div>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

export function AuditList() {
  const { S } = useIatf()
  const createAudit = useNewAudit()
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold tracking-tight">내부심사 관리</h2>
          <p className="mt-1 text-[13px] text-muted-foreground">심사 생성 → 대상 절차서 선택 → 체크시트·점검표 자동생성 → 평가 → 부적합/CAR → 서식 출력</p>
        </div>
        <button type="button" className={cn(BTN, BTN_PRIMARY)} onClick={createAudit}><Plus className="size-4" />새 내부심사</button>
      </div>
      <Card flush title={<>내부심사 목록 <Tag tone="gray">{S.audits.length}건</Tag></>}>
        <AuditTable audits={sortAudits(S.audits)} />
      </Card>
    </div>
  )
}
