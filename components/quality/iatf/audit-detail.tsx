'use client'

import { useRef, useState } from 'react'
import { toast } from 'sonner'
import { ArrowLeft, ChevronDown, FileDown, Plus, Printer, Save } from 'lucide-react'
import { CL, CLM, PA_T } from '@/lib/iatf/data'
import {
  aTitle, buildChecks, deptsOf, DOCS, fStat, genSched, gradeOf, GRADES, isCar, mkFind, nextCarNo, openCarCount, paMax, paScored, paSum,
  setP, stats, syncFind, typesTxt, type Audit, type SchedRow,
} from '@/lib/iatf/model'
import { cn } from '@/lib/utils'
import { FormDoc, printDoc, wordDoc } from './form-doc'
import { useIatf, type AuditTab } from './store'
import { Pick, BTN, BTN_BLUE, BTN_DANGER, BTN_PRIMARY, BTN_SM, Card, Check, Chip, Empty, Field, INPUT, SubTitle, TABLE, TD, TEXTAREA, TH, Tag } from './ui'
import { FilterSelect } from '@/components/shared/list-filters'

const TABS: [AuditTab, string][] = [['info', '① 기본정보·심사팀'], ['target', '② 대상·일정'], ['eval', '③ 점검표 평가'], ['pa', '④ 공정·제품 심사'], ['find', '⑤ 부적합·CAR'], ['docs', '⑥ 서식 작성·인쇄']]

export function AuditDetail() {
  const { S, V, go, commit, confirm } = useIatf()
  const a = S.audits.find((x) => x.id === V.aid)
  if (!a) return <Empty>심사를 찾을 수 없습니다. <button type="button" className="text-blue-600" onClick={() => go({ view: 'audits' })}>목록으로</button></Empty>
  const s = stats(a)
  const open = openCarCount(a)
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className={BTN_SM} onClick={() => go({ view: 'audits' })}><ArrowLeft className="size-3.5" />목록</button>
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
          <h2 className="text-xl font-bold tracking-tight">{aTitle(a)}</h2>
          <Tag tone="blue">{typesTxt(a) || '유형 미선택'}</Tag>
        </div>
        <div className="flex items-center gap-2">
          <span className="rounded-lg border bg-card px-2.5 py-1 text-[13px] text-muted-foreground">점검 <b className="text-foreground tabular-nums">{s.done}/{s.tot}</b></span>
          <span className="rounded-lg border bg-card px-2.5 py-1 text-[13px] text-muted-foreground">적합률 <b className="text-foreground tabular-nums">{s.rate ?? '-'}%</b></span>
          <button
            type="button"
            className={cn(BTN_SM, BTN_DANGER)}
            onClick={() => confirm(`'${aTitle(a)}'를 삭제할까요? 되돌릴 수 없습니다.`, () => { commit((state) => { state.audits = state.audits.filter((x) => x !== a) }, true); go({ view: 'audits' }) })}
          >
            심사 삭제
          </button>
        </div>
      </div>
      <nav className="flex gap-1 overflow-x-auto rounded-xl border bg-card p-1 shadow-xs" aria-label="심사 단계">
        {TABS.map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => go({ tab: key, carIdx: null })}
            className={cn(
              'inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3.5 py-2 text-sm font-medium transition',
              V.tab === key ? 'bg-blue-50 font-bold text-blue-700 dark:bg-blue-500/15 dark:text-blue-300' : 'text-muted-foreground hover:bg-muted hover:text-foreground',
            )}
          >
            {label}
            {key === 'find' && open > 0 && <span className="rounded-full bg-red-500 px-1.5 text-[11px] font-bold text-white">{open}</span>}
          </button>
        ))}
      </nav>
      {V.tab === 'info' && <TabInfo a={a} />}
      {V.tab === 'target' && <TabTarget a={a} />}
      {V.tab === 'eval' && <TabEval a={a} />}
      {V.tab === 'pa' && <TabPa a={a} />}
      {V.tab === 'find' && <TabFind a={a} />}
      {V.tab === 'docs' && <TabDocs a={a} />}
    </div>
  )
}

/** 심사 데이터 한 칸을 고치는 손잡이 */
function useField(a: Audit) {
  const { commit } = useIatf()
  return (path: string, value: unknown, now?: boolean) => commit(() => setP(a, path, value), now)
}

function NextButton({ tab, label }: { tab: AuditTab; label: string }) {
  const { go } = useIatf()
  return <div><button type="button" className={cn(BTN, BTN_PRIMARY)} onClick={() => go({ tab })}>다음: {label} →</button></div>
}

/* ===== ① 기본정보 · 심사팀 ===== */
function TabInfo({ a }: { a: Audit }) {
  const { S, commit } = useIatf()
  const set = useField(a)
  const text = (path: string, label: string, value: string | number, type = 'text', hint?: string) => (
    <Field label={label} hint={hint}>
      <input type={type} value={value} onChange={(event) => set(path, type === 'number' ? (event.target.value === '' ? '' : +event.target.value) : event.target.value)} className={INPUT} />
    </Field>
  )
  const check = (path: string, label: string, value: number) => <Check checked={!!value} onChange={(checked) => set(path, checked ? 1 : 0)}>{label}</Check>
  const named = a.team.filter((t) => t.name).length
  return (
    <>
      <Card title="심사 기본정보" extra={<span className="text-xs text-muted-foreground">WR-MP-1001-01 내부심사 계획서 연동</span>}>
        <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
          {text('year', '연도', a.year, 'number')}
          {text('round', '차수', a.round, 'number')}
          <Field label="심사구분">
            <Pick value={a.kind} options={['정기', '특별']} onChange={(v) => set('kind', v)} />
          </Field>
          {text('reason', '특별심사 사유', a.reason)}
          {text('from', '심사 시작일', a.from, 'date')}
          {text('to', '심사 종료일', a.to, 'date')}
          {text('planDate', '계획 수립일', a.planDate, 'date', '심사 2주 전')}
          {text('place', '심사장소', a.place)}
        </div>
        <SubTitle>심사유형 (IATF 16949 9.2.2.2 / 9.2.2.3 / 9.2.2.4)</SubTitle>
        <div className="flex flex-wrap gap-x-5">{check('types.sys', '시스템심사(9.2.2.2)', a.types.sys)}{check('types.proc', '제조공정심사(9.2.2.3)', a.types.proc)}{check('types.prod', '제품심사(9.2.2.4)', a.types.prod)}</div>
        <SubTitle>심사기준</SubTitle>
        <div className="flex flex-wrap gap-x-5">
          {check('crit.iatf', 'IATF 16949:2016', a.crit.iatf)}{check('crit.iso9001', 'ISO 9001:2015', a.crit.iso9001)}{check('crit.iso14001', 'ISO 14001:2015', a.crit.iso14001)}
          {check('crit.csr', '고객지정요구사항(CSR)', a.crit.csr)}{check('crit.manual', '품질매뉴얼·절차서', a.crit.manual)}{check('crit.std', '관리계획서·작업표준서·공정체크시트·검사기준서', a.crit.std)}
        </div>
        <div className="mt-2 grid gap-3.5 sm:grid-cols-3">
          {text('crit.csrName', 'CSR 고객명', a.crit.csrName)}
          {text('scopeProc', '심사범위 - 대상 프로세스', a.scopeProc)}
          {text('product', '대상 제품군', a.product)}
        </div>
        <SubTitle>대상 교대조 · 우선 반영사항(부표1)</SubTitle>
        <div className="flex flex-wrap gap-x-5">
          {check('shift.day', '주간', a.shift.day)}{check('shift.night', '야간', a.shift.night)}
          <span className="mx-1 self-center text-border">|</span>
          {check('prio.prev', '전년도 내부·외부 심사 지적', a.prio.prev)}{check('prio.claim', '고객불만', a.prio.claim)}{check('prio.kpi', 'KPI 미달(WR-MP-0101)', a.prio.kpi)}{check('prio.risk', '리스크 A등급(WR-MP-0104)', a.prio.risk)}
        </div>
        <div className="mt-3 grid gap-3.5 lg:grid-cols-2">
          <Field label="우선 반영 내용"><textarea value={a.prio.txt} onChange={(event) => set('prio.txt', event.target.value)} className={TEXTAREA} /></Field>
          <Field label="심사목적"><textarea value={a.purpose} onChange={(event) => set('purpose', event.target.value)} className={TEXTAREA} /></Field>
        </div>
      </Card>

      <Card title="심사팀 편성" extra={<span className="text-xs text-muted-foreground">팀장 포함 2인 이상, 자기 부서 업무 심사 불가 (7.2.3 / 9.2.2.1)</span>}>
        <div className="overflow-x-auto">
          <table className={cn(TABLE, 'min-w-[860px]')}>
            <thead><tr><th className={cn(TH, 'w-32')}>구분</th><th className={TH}>성명</th><th className={cn(TH, 'w-28')}>소속부서</th><th className={cn(TH, 'w-32')}>자격유형</th><th className={TH}>담당 심사 부서·프로세스</th><th className={cn(TH, 'w-20')}>독립성</th><th className={cn(TH, 'w-16')} /></tr></thead>
            <tbody>
              {a.team.map((t, i) => (
                <tr key={i}>
                  <td className={TD}><Pick value={t.role} options={['심사팀장', '심사원']} onChange={(v) => set(`team.${i}.role`, v)} /></td>
                  <td className={TD}><input value={t.name} onChange={(event) => set(`team.${i}.name`, event.target.value)} className={INPUT} /></td>
                  <td className={TD}><Pick value={t.dept} options={S.settings.depts} onChange={(v) => set(`team.${i}.dept`, v)} /></td>
                  <td className={TD}><Pick multi value={t.qual} options={['시스템', '제품', '공정']} onChange={(v) => set(`team.${i}.qual`, v)} /></td>
                  <td className={TD}><input value={t.scope} onChange={(event) => set(`team.${i}.scope`, event.target.value)} className={INPUT} /></td>
                  <td className={TD}><Check checked={!!t.ind} onChange={(checked) => set(`team.${i}.ind`, checked ? 1 : 0)}>확인</Check></td>
                  <td className={TD}><button type="button" className={cn(BTN_SM, BTN_DANGER)} onClick={() => commit(() => { a.team.splice(i, 1) })}>삭제</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <button type="button" className={BTN_SM} onClick={() => commit(() => { a.team.push({ role: '심사원', name: '', dept: '', qual: '', scope: '', ind: 0 }) })}><Plus className="size-3.5" />심사원 추가</button>
          {named < 2 && <span className="text-[13px] font-semibold text-red-600">심사원은 팀장 포함 2인 이상 편성해야 합니다.</span>}
        </div>
      </Card>
      <NextButton tab="target" label="대상·일정" />
    </>
  )
}

/* ===== ② 대상 · 일정 ===== */
const GROUP_NAME: Record<string, string> = { COP: '고객지향 프로세스(COP)', SP: '지원 프로세스(SP)', MP: '경영 프로세스(MP)' }
const SCHED_KEYS: (keyof SchedRow)[] = ['date', 'time', 'dept', 'item', 'cl', 'shift', 'aud', 'note']

function TabTarget({ a }: { a: Audit }) {
  const { S, commit } = useIatf()
  const set = useField(a)
  const groups: Record<string, typeof S.procs> = { COP: [], SP: [], MP: [] }
  S.procs.forEach((p) => { (groups[p.grp] ||= []).push(p) })
  const conflict = a.sched.filter((r) => r.aud && a.team.some((t) => t.name === r.aud && t.dept && r.dept.split('/').includes(t.dept)))
  const s = stats(a)
  function generate() {
    if (!a.procIds.length) { toast.error('절차서를 1개 이상 선택하세요'); return }
    commit((state) => {
      a.procIds.sort((x, y) => state.procs.findIndex((p) => p.id === x) - state.procs.findIndex((p) => p.id === y))
      buildChecks(state, a)
      if (!a.sched.length) genSched(state, a)
    }, true)
    toast.success(`체크시트·점검표 생성 완료: ${a.checks.length}개 절차서, ${stats(a).tot}개 항목`)
  }
  return (
    <>
      <Card
        title="심사 대상 절차서 선택"
        extra={(
          <>
            <button type="button" className={BTN_SM} onClick={() => commit(() => { a.procIds = S.procs.map((p) => p.id) })}>전체 선택</button>
            <button type="button" className={BTN_SM} onClick={() => commit(() => { a.procIds = [] })}>선택 해제</button>
            {S.settings.depts.map((d) => (
              <button key={d} type="button" className={BTN_SM} onClick={() => commit(() => { S.procs.filter((p) => deptsOf(p).includes(d)).forEach((p) => { if (!a.procIds.includes(p.id)) a.procIds.push(p.id) }) })}>{d}</button>
            ))}
          </>
        )}
      >
        <p className="text-[13px] text-muted-foreground">선택한 절차서의 등록 점검항목 + 관련 IATF 조항 표준질문으로 체크시트(WR-MP-1001-02)·내부심사 점검표(-03)가 자동 생성됩니다.</p>
        {Object.entries(groups).map(([g, list]) => (
          <div key={g}>
            <SubTitle>{GROUP_NAME[g] || g}</SubTitle>
            <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
              {list.map((p) => {
                const on = a.procIds.includes(p.id)
                return (
                  <label key={p.id} className={cn('flex cursor-pointer items-start gap-2.5 rounded-xl border px-3 py-2.5 transition', on ? 'border-blue-300 bg-blue-50 dark:border-blue-500/40 dark:bg-blue-500/10' : 'hover:bg-muted/50')}>
                    <input type="checkbox" checked={on} className="mt-0.5 size-4 accent-blue-600" onChange={(event) => commit(() => { a.procIds = event.target.checked ? [...a.procIds, p.id] : a.procIds.filter((x) => x !== p.id) })} />
                    <span className="min-w-0">
                      <b className="block text-sm">{p.name}</b>
                      <span className="text-xs text-muted-foreground">{p.no || '번호 미등록'} · {p.dept} · 항목 {p.items.length} · 조항 {p.cls.length}</span>
                    </span>
                  </label>
                )
              })}
            </div>
          </div>
        ))}
        <div className="mt-4 flex flex-wrap items-center gap-3 border-t pt-4">
          <Check checked={!!a.useStd} onChange={(checked) => set('useStd', checked ? 1 : 0)}>절차서 관련 IATF 조항 표준질문 자동 추가</Check>
          <button type="button" className={cn(BTN, BTN_BLUE)} onClick={generate}>체크시트·점검표 자동생성 ({a.procIds.length}개 절차서)</button>
          {a.checks.length > 0 && <span className="text-[13px] text-muted-foreground">현재 {a.checks.length}개 절차서 · {s.tot}개 항목 생성됨 (기존 평가 결과는 유지)</span>}
        </div>
      </Card>

      <Card
        title="심사 일정"
        extra={(
          <>
            <button type="button" className={cn(BTN_SM, BTN_BLUE)} onClick={() => commit((state) => genSched(state, a))}>일정 자동생성</button>
            <button type="button" className={BTN_SM} onClick={() => commit(() => { a.sched.push({ date: a.from, time: '', dept: '', item: '', cl: '', shift: '주간', aud: '', note: '' }) })}><Plus className="size-3.5" />행 추가</button>
          </>
        )}
      >
        <p className="text-[13px] text-muted-foreground">자동생성 시 시작회의 → COP → SP → MP → 공정·제품 심사 → 종료회의 순, 30분 단위(점심 12~13시 제외), 심사원은 피심사 부서와 다른 부서 인원으로 배정됩니다.</p>
        {conflict.length > 0 && <p className="mt-2 text-[13px] font-semibold text-red-600">독립성 경고: {conflict.map((r) => `${r.aud}→${r.dept}`).join(', ')} (자기 부서 심사)</p>}
        <div className="mt-3 overflow-x-auto">
          <table className={cn(TABLE, 'min-w-[1100px]')}>
            <thead><tr>{['일자', '시간', '피심사부서', '프로세스/심사항목', 'IATF 조항', '교대조', '심사원', '비고', ''].map((h) => <th key={h} className={TH}>{h}</th>)}</tr></thead>
            <tbody>
              {a.sched.map((r, i) => (
                <tr key={i}>
                  {SCHED_KEYS.map((key) => (
                    <td key={key} className={cn(TD, key === 'item' && 'min-w-[220px]', key === 'date' && 'w-40')}>
                      <input type={key === 'date' ? 'date' : 'text'} value={r[key]} onChange={(event) => set(`sched.${i}.${key}`, event.target.value)} className={INPUT} />
                    </td>
                  ))}
                  <td className={TD}><button type="button" className={cn(BTN_SM, BTN_DANGER)} onClick={() => commit(() => { a.sched.splice(i, 1) })}>×</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
      <NextButton tab="eval" label="점검표 평가" />
    </>
  )
}

/* ===== ③ 점검표 평가 ===== */
const EV_TONE: Record<string, string> = {
  YES: 'border-emerald-500 bg-emerald-500 text-white', NO: 'border-red-500 bg-red-500 text-white', '#': 'border-amber-500 bg-amber-500 text-white', 'N/A': 'border-slate-400 bg-slate-400 text-white',
}

function TabEval({ a }: { a: Audit }) {
  const { commit, go } = useIatf()
  const [opened, setOpened] = useState<Set<string>>(new Set())
  const toggle = (pid: string) => setOpened((prev) => { const next = new Set(prev); if (next.has(pid)) next.delete(pid); else next.add(pid); return next })
  if (!a.checks.length) {
    return (
      <Card>
        <Empty>
          아직 점검표가 없습니다. ② 대상·일정 탭에서 절차서를 선택하고 [체크시트·점검표 자동생성]을 누르세요.
          <div className="mt-4"><button type="button" className={cn(BTN, BTN_PRIMARY)} onClick={() => go({ tab: 'target' })}>대상 선택으로</button></div>
        </Empty>
      </Card>
    )
  }
  const s = stats(a)
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-card px-4 py-3 shadow-xs">
        <div className="flex flex-wrap items-center gap-2">
          <Tag tone="green">YES 적합 {s.y}</Tag><Tag tone="red">NO 부적합 {s.n}</Tag><Tag tone="amber"># 관찰 {s.o}</Tag><Tag tone="gray">N/A {s.na}</Tag>
          <span className="text-[13px] text-muted-foreground">미평가 {s.blank}</span>
        </div>
        <span className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
          NO → 부적합(CAR) 자동 등록, # → 관찰사항 자동 등록 · <Chip tone="blue">조항</Chip> 절차서 항목 <Chip tone="warn">조항</Chip> IATF 표준질문
        </span>
      </div>
      {a.checks.map((g, gi) => {
        const done = g.items.filter((i) => i.ev).length
        const isOpen = opened.has(g.pid)
        return (
          <section key={g.pid} className="overflow-hidden rounded-2xl border bg-card shadow-xs">
            <div className={cn('flex flex-wrap items-center justify-between gap-2 bg-muted/30 px-4 py-3', isOpen && 'border-b')}>
              <button type="button" onClick={() => toggle(g.pid)} aria-expanded={isOpen} className="flex min-w-0 flex-1 flex-wrap items-center gap-2 text-left">
                <ChevronDown className={cn('size-4 shrink-0 text-muted-foreground transition', !isOpen && '-rotate-90')} />
                <b className="text-sm">{g.name}</b>
                <span className="text-xs text-muted-foreground">{g.no || '번호 미등록'} · 주관 {g.dept}</span>
                <Tag tone={done === g.items.length ? 'green' : 'gray'}>{done}/{g.items.length}</Tag>
              </button>
              <div className="flex gap-2">
                <button type="button" className={BTN_SM} onClick={() => commit(() => { g.items.forEach((i, ii) => { if (!i.ev) { i.ev = 'YES'; syncFind(a, gi, ii) } }) })}>미평가 → YES</button>
                <button type="button" className={BTN_SM} onClick={() => commit(() => { g.items.push({ q: '(추가 항목 입력)', cl: '', src: 'u', ev: '', res: '' }) })}><Plus className="size-3.5" />항목</button>
              </div>
            </div>
            {isOpen && g.items.map((item, ii) => (
              <div key={ii} className="grid gap-x-3 gap-y-2 border-t border-border/60 px-4 py-3 first:border-t-0 md:grid-cols-[84px_minmax(0,1fr)_auto] md:items-center">
                <span title={CLM[item.cl]?.t || ''}><Chip tone={item.src === 'c' ? 'warn' : 'blue'}>{item.cl || '-'}</Chip></span>
                <div className="text-sm leading-relaxed">
                  {item.src === 'u'
                    ? <input value={item.q} onChange={(event) => commit(() => { item.q = event.target.value })} className={INPUT} />
                    : item.q}
                </div>
                <div className="flex gap-1">
                  {['YES', 'NO', '#', 'N/A'].map((v) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => commit(() => { item.ev = item.ev === v ? '' : v; syncFind(a, gi, ii) })}
                      className={cn('min-w-[46px] rounded-md border px-2 py-1 text-xs font-bold transition', item.ev === v ? EV_TONE[v] : 'border-border text-muted-foreground hover:bg-muted')}
                    >
                      {v}
                    </button>
                  ))}
                </div>
                <textarea
                  value={item.res}
                  placeholder="점검내용 / 객관적 증거 입력"
                  rows={1}
                  onChange={(event) => commit(() => { item.res = event.target.value; if (item.ev === 'NO' || item.ev === '#') syncFind(a, gi, ii) })}
                  className={cn(TEXTAREA, 'min-h-9 bg-muted/30 py-1.5 md:col-span-2 md:col-start-2 [field-sizing:content]')}
                />
              </div>
            ))}
          </section>
        )
      })}
      <NextButton tab="pa" label="공정·제품 심사" />
    </>
  )
}

/* ===== ④ 공정 · 제품 심사 ===== */
function TabPa({ a }: { a: Audit }) {
  const { S, commit } = useIatf()
  const set = useField(a)
  const sections = PA_T.map((x) => x[0])
  const total = paSum(a)
  return (
    <>
      <Card title="공정·제품 심사 점검표" extra={<span className="text-xs text-muted-foreground">표준관리 30 / 단위공정평가 30 / 제품평가 40 = 100점</span>}>
        <div className="grid gap-3.5 sm:grid-cols-2">
          <Field label="심사공정 (9.2.2.3)"><input value={a.pa.line} onChange={(event) => set('pa.line', event.target.value)} className={INPUT} /></Field>
          <Field label="심사제품 (9.2.2.4)"><input value={a.pa.product} onChange={(event) => set('pa.product', event.target.value)} className={INPUT} /></Field>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {sections.map((sec) => (
            <div key={sec} className="rounded-xl border p-3.5">
              <span className="text-xs font-semibold text-muted-foreground">{sec}</span>
              <div className="mt-1 text-2xl font-bold tabular-nums">{paSum(a, sec)}<small className="ml-1 text-sm font-medium text-muted-foreground">/ {paMax(a, sec)}</small></div>
            </div>
          ))}
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 dark:border-amber-500/30 dark:bg-amber-500/10">
            <span className="text-xs font-semibold text-amber-700 dark:text-amber-300">총점 · 판정(사내 기준)</span>
            <div className="mt-1 text-2xl font-bold tabular-nums text-amber-700 dark:text-amber-300">{total}<small className="ml-1 text-sm font-medium">/ {paMax(a)} · {paScored(a) ? gradeOf(S, total) : '-'}</small></div>
          </div>
        </div>
      </Card>
      {sections.map((sec) => (
        <Card key={sec} flush title={<>{sec} <Tag tone="gray">{paMax(a, sec)}점</Tag></>}>
          <div className="overflow-x-auto">
            <table className={cn(TABLE, 'min-w-[900px]')}>
              <thead><tr><th className={cn(TH, 'w-12')}>No</th><th className={TH}>점검항목</th><th className={cn(TH, 'w-16 text-right')}>배점</th><th className={cn(TH, 'w-24')}>득점</th><th className={TH}>현상 및 문제점</th><th className={cn(TH, 'w-28')} /></tr></thead>
              <tbody>
                {a.pa.items.map((item, k) => (item.sec !== sec ? null : (
                  <tr key={k}>
                    <td className={TD}>{a.pa.items.filter((x, j) => x.sec === sec && j <= k).length}</td>
                    <td className={TD}>{item.q}</td>
                    <td className={cn(TD, 'text-right tabular-nums')}>{item.max}</td>
                    <td className={TD}>
                      <input
                        type="number"
                        min={0}
                        max={item.max}
                        value={item.sc}
                        onChange={(event) => {
                          const raw = event.target.value
                          const value = raw === '' ? '' : Math.max(0, Math.min(item.max, +raw))
                          commit(() => { item.sc = value })
                        }}
                        className={cn(INPUT, 'w-20')}
                      />
                    </td>
                    <td className={TD}><textarea value={item.note} rows={1} onChange={(event) => commit(() => { item.note = event.target.value })} className={cn(TEXTAREA, 'min-h-9 py-1.5 [field-sizing:content]')} /></td>
                    <td className={TD}>
                      <button
                        type="button"
                        className={BTN_SM}
                        onClick={() => {
                          commit(() => {
                            const product = item.sec === '제품평가'
                            a.finds.push(mkFind(a, { dept: '생산', cl: product ? '9.2.2.4' : '9.2.2.3', req: `${item.q} (${product ? '제품' : '공정'}심사)`, txt: item.note, txtEd: 1, carNo: nextCarNo(a), proc: product ? `제품심사 ${a.pa.product}` : `공정심사 ${a.pa.line}` }))
                          })
                          toast.success('부적합으로 등록했습니다 (⑤ 부적합·CAR)')
                        }}
                      >
                        부적합 등록
                      </button>
                    </td>
                  </tr>
                )))}
              </tbody>
            </table>
          </div>
        </Card>
      ))}
      <NextButton tab="find" label="부적합·CAR" />
    </>
  )
}

/* ===== ⑤ 부적합 · CAR ===== */
function TabFind({ a }: { a: Audit }) {
  const { S, commit, confirm, go } = useIatf()
  const set = useField(a)
  const L = a.finds
  return (
    <>
    <Card
      title={<>부적합·관찰사항 <Tag tone="gray">{L.length}건</Tag></>}
      extra={<button type="button" className={cn(BTN_SM, BTN_PRIMARY)} onClick={() => commit((state) => { a.finds.push(mkFind(a, { carNo: nextCarNo(a), dept: state.settings.depts[0] })) })}><Plus className="size-3.5" />수동 등록</button>}
    >
      <p className="text-[13px] text-muted-foreground">중부적합·경부적합은 CAR(WR-MP-1001-05)이 발행됩니다. 원인·대책·유효성은 ⑥ 서식의 CAR 양식에서 바로 작성할 수 있습니다.</p>
      {L.length ? (
        <div className="mt-3 overflow-x-auto">
          <table className={cn(TABLE, 'min-w-[1200px]')}>
            <thead><tr>{['No', '등급', '피심사부서', '조항', '요구사항 / 지적내용(객관적 증거)', 'CAR No.', '회신기한', '상태', ''].map((h) => <th key={h} className={TH}>{h}</th>)}</tr></thead>
            <tbody>
              {L.map((f, i) => {
                const status = fStat(f)
                return (
                  <tr key={f.id} className="align-top">
                    <td className={TD}>{i + 1}</td>
                    <td className={cn(TD, 'w-36')}>
                      <Pick value={f.grade} options={[...GRADES]} onChange={(v) => commit(() => { f.grade = v; if (isCar(f) && !f.carNo) f.carNo = nextCarNo(a) })} />
                    </td>
                    <td className={cn(TD, 'w-28')}>
                      <Pick value={f.dept} options={S.settings.depts} onChange={(v) => set(`finds.${i}.dept`, v)} />
                    </td>
                    <td className={cn(TD, 'w-28')}><FilterSelect compact search label="조항" className={cn(INPUT, 'gap-1')} value={f.cl} options={['', ...new Set([...CL.map((x) => x[0]), ...(f.cl ? [f.cl] : [])])]} format={(cl) => (cl ? [cl, CL.find((x) => x[0] === cl)?.[1]].filter(Boolean).join(' ') : '선택')} onChange={(cl) => set(`finds.${i}.cl`, cl)} /></td>
                    <td className={cn(TD, 'min-w-[300px]')}>
                      {f.proc && <div className="text-xs text-muted-foreground">{f.proc}</div>}
                      <div className="mt-1 text-xs font-semibold text-muted-foreground">요구사항</div>
                      <textarea value={f.req} rows={2} placeholder="위반한 요구사항 (조항·절차서 내용)" onChange={(event) => set(`finds.${i}.req`, event.target.value)} className={cn(TEXTAREA, 'mt-1 min-h-14 [field-sizing:content]')} />
                      <div className="mt-2 text-xs font-semibold text-muted-foreground">지적 내용 (객관적 증거)</div>
                      <textarea value={f.txt} rows={2} placeholder="지적 내용(객관적 증거)" onChange={(event) => commit(() => { f.txt = event.target.value; f.txtEd = 1 })} className={cn(TEXTAREA, 'mt-1 min-h-14 [field-sizing:content]')} />
                    </td>
                    <td className={cn(TD, 'w-36')}>{isCar(f) ? <input value={f.carNo} onChange={(event) => set(`finds.${i}.carNo`, event.target.value)} className={cn(INPUT, 'font-mono')} /> : '—'}</td>
                    <td className={cn(TD, 'w-40')}>{isCar(f) && <input type="date" value={f.due} onChange={(event) => set(`finds.${i}.due`, event.target.value)} className={INPUT} />}</td>
                    <td className={TD}><Tag tone={status === '종결' ? 'green' : status === '조치중' ? 'amber' : status === '발행' ? 'red' : 'gray'}>{status}</Tag></td>
                    <td className={TD}>
                      <div className="flex gap-1.5">
                        {isCar(f) && <button type="button" className={BTN_SM} onClick={() => go({ tab: 'docs', doc: 'car', carIdx: i })}>CAR 작성</button>}
                        <button
                          type="button"
                          className={cn(BTN_SM, BTN_DANGER)}
                          onClick={() => confirm('이 부적합을 삭제할까요?', () => commit(() => {
                            a.finds = a.finds.filter((x) => x !== f)
                            if (f.key) a.checks.forEach((g) => g.items.forEach((item) => { if (`${g.pid}|${item.q}` === f.key) item.ev = '' }))
                          }))}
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
      ) : <Empty>등록된 부적합이 없습니다. 점검표에서 NO / # 평가 시 자동 등록됩니다.</Empty>}
    </Card>
    <NextButton tab="docs" label="서식 작성·인쇄" />
    </>
  )
}

/* ===== ⑥ 서식 작성 · 인쇄 ===== */
function TabDocs({ a }: { a: Audit }) {
  const { V, go, touch } = useIatf()
  const docRef = useRef<HTMLDivElement>(null)
  const label = DOCS.find((x) => x[0] === V.doc)?.[1] ?? '서식'
  return (
    <>
      <DocToolbar
        left={(
          <div className="flex gap-1 overflow-x-auto rounded-xl border border-border bg-card p-1 shadow-xs">
            {DOCS.map(([key, title]) => (
              <button
                key={key} type="button" onClick={() => go({ doc: key, carIdx: null })}
                className={cn('h-9 shrink-0 whitespace-nowrap rounded-lg px-3.5 text-sm font-medium text-muted-foreground transition hover:bg-muted hover:text-foreground',
                  V.doc === key && 'bg-blue-600 font-semibold text-white shadow-sm hover:bg-blue-600 hover:text-white')}
              >{title}</button>
            ))}
          </div>
        )}
        onSave={() => { touch(true); toast.success('저장되었습니다') }}
        onPrint={() => printDoc(docRef.current)}
        onWord={() => wordDoc(docRef.current, `${label}_${aTitle(a).replace(/\s/g, '')}`)}
      />
      <FormDoc key={`${a.id}-${V.doc}-${V.carIdx}`} audit={a} kind={V.doc} carIdx={V.doc === 'car' ? V.carIdx : null} docRef={docRef} />
    </>
  )
}

export function DocToolbar({ left, onSave, onPrint, onWord }: { left?: React.ReactNode; onSave: () => void; onPrint: () => void; onWord: () => void }) {
  return (
    <div className="sticky top-0 z-10 -mx-1 flex flex-col gap-2.5 bg-background/95 px-1 py-2 backdrop-blur">
      {left}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border bg-card px-3 py-2 shadow-xs">
        <span className="text-xs leading-5 text-muted-foreground">
          <span className="mr-1 inline-block size-2.5 rounded-sm bg-yellow-200 align-[-1px] ring-1 ring-yellow-400/60" />노란 칸은 서식에서 바로 입력 · 입력 즉시 자동저장 · 인쇄 시 노란색은 출력되지 않음
        </span>
        <div className="ml-auto flex items-center gap-2">
          <button type="button" className={BTN} onClick={onWord}><FileDown className="size-4" />Word 저장</button>
          <button type="button" className={cn(BTN, BTN_PRIMARY)} onClick={onSave}><Save className="size-4" />저장</button>
          <button type="button" className={cn(BTN, BTN_BLUE)} onClick={onPrint}><Printer className="size-4" />인쇄 / PDF</button>
        </div>
      </div>
    </div>
  )
}
