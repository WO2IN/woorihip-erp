'use client'

import { useRef, useState } from 'react'
import { toast } from 'sonner'
import { ArrowRight, Plus, X } from 'lucide-react'
import { LedgerPager } from '@/components/quality/ledger-pager'
import { CL, CLM } from '@/lib/iatf/data'
import { aTitle, DOCS, sortAudits, type Proc } from '@/lib/iatf/model'
import { cn } from '@/lib/utils'
import { DocToolbar } from './audit-detail'
import { ClauseLibrary, ClauseMatrix } from './clause-views'
import { useOpenAudit } from './dashboard'
import { FormDoc, printDoc, wordDoc } from './form-doc'
import { ProcDialog } from './proc-dialog'
import { ProcFileCell, removeProcFile } from './proc-file'
import { useIatf, type DbTab } from './store'
import { Pick, BTN, BTN_DANGER, BTN_PRIMARY, BTN_SM, Card, Chip, Empty, Field, INPUT, TABLE, TD, TH } from './ui'

/* ===== 대표이사 보고서 ===== */
export function ReportView() {
  const { S, V, go, touch } = useIatf()
  const openAudit = useOpenAudit()
  const docRef = useRef<HTMLDivElement>(null)
  const list = sortAudits(S.audits)
  if (!list.length) return <Card><Empty>내부심사를 먼저 등록하세요.</Empty></Card>
  const a = list.find((x) => x.id === V.aid) ?? list[0]
  return (
    <div className="flex flex-col gap-3">
      <div>
        <h2 className="text-xl font-bold tracking-tight">대표이사 보고서 (자동생성)</h2>
        <p className="mt-1 text-[13px] text-muted-foreground">심사 결과·CAR 진행·공정/제품 점수가 자동 집계됩니다. 노란 칸(특이사항, 첨부자료, 지시사항)만 보완 후 인쇄하세요.</p>
      </div>
      <DocToolbar
        left={(
          <div className="flex flex-wrap items-center gap-2">
            <Pick value={aTitle(a)} options={list.map(aTitle)} onChange={(v) => { const x = list.find((y) => aTitle(y) === v); if (x) go({ aid: x.id }) }} className="h-10 w-auto min-w-64 bg-card font-semibold" menuClass="w-72" />
            <button type="button" className={cn(BTN, 'text-blue-700 hover:bg-blue-50 dark:text-blue-300')} onClick={() => openAudit(a.id, 'find')}>CAR 관리로 이동<ArrowRight className="size-4" /></button>
          </div>
        )}
        onSave={() => { touch(true); toast.success('저장되었습니다') }}
        onPrint={() => printDoc(docRef.current)}
        onWord={() => wordDoc(docRef.current, `대표이사보고서_${aTitle(a).replace(/\s/g, '')}`)}
      />
      <FormDoc key={a.id} audit={a} kind="ceo" docRef={docRef} />
    </div>
  )
}

/* ===== 개정 절차서 ===== */
/** 사내 절차서 표 한 쪽에 보이는 줄 수 */
const PAGE_SIZE = 10
const DB_TABS: [DbTab, string][] = [['proc', '사내 절차서'], ['cl', 'IATF 16949 조항 라이브러리'], ['mx', '조항별 절차서 연결표']]

export function DbView() {
  const { S, V, go, commit, confirm } = useIatf()
  const [editing, setEditing] = useState<Proc | 'new' | null>(null)
  const q = V.dbQ.toLowerCase()
  const procs = S.procs.filter((p) => !q || `${p.no}${p.name}${p.dept}${p.cls.join(' ')}`.toLowerCase().includes(q))
  const [page, setPage] = useState(0)
  const pageCount = Math.max(1, Math.ceil(procs.length / PAGE_SIZE))
  const current = Math.min(page, pageCount - 1)
  const shown = procs.slice(current * PAGE_SIZE, (current + 1) * PAGE_SIZE)
  const counts: Record<DbTab, string> = { proc: ` (${S.procs.length})`, cl: ` (${CL.length})`, mx: '' }
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold tracking-tight">개정 절차서</h2>
          <p className="mt-1 text-[13px] text-muted-foreground">사내 절차서와 IATF 16949 조항을 연결해 두면 내부심사 시 체크시트·점검표가 자동 생성됩니다.</p>
        </div>
        <button type="button" className={cn(BTN, BTN_PRIMARY)} onClick={() => setEditing('new')}><Plus className="size-4" />절차서 등록</button>
      </div>
      <nav className="flex gap-7 overflow-x-auto overflow-y-hidden border-b">
        {DB_TABS.map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => go({ dbTab: key })}
            className={cn('-mb-px whitespace-nowrap border-b-[3px] px-0.5 pb-3 pt-1 text-base font-semibold outline-none transition focus-visible:text-blue-700', V.dbTab === key ? 'border-blue-600 text-blue-700 dark:border-blue-400 dark:text-blue-300' : 'border-transparent text-muted-foreground hover:text-foreground')}
          >
            {label}<span className="ml-1.5 text-sm font-medium tabular-nums opacity-60">{counts[key].replace(/[() ]/g, '')}</span>
          </button>
        ))}
      </nav>

      {V.dbTab === 'proc' && (
        <Card flush>
          <div className="px-3 pb-3">
            <input value={V.dbQ} onChange={(event) => { go({ dbQ: event.target.value }); setPage(0) }} placeholder="문서번호·절차서명·부서·조항 검색" className={cn(INPUT, 'max-w-md')} />
          </div>
          <div className="overflow-x-auto">
            <table className={cn(TABLE, 'min-w-[1240px] table-fixed')}>
              <colgroup>
                <col className="w-[120px]" /><col className="w-[220px]" /><col className="w-[150px]" /><col className="w-[56px]" /><col className="w-[72px]" />
                <col /><col className="w-[104px]" /><col className="w-[136px]" />
              </colgroup>
              <thead>
                <tr>
                  {['문서번호', '절차서명', '절차서 파일', '구분', '주관부서', '관련 IATF 조항', '점검항목', ''].map((h) => <th key={h} className={cn(TH, 'py-2.5')}>{h}</th>)}
                </tr>
              </thead>
              <tbody>
                {shown.map((p) => {
                  const std = p.cls.filter((x) => CLM[x] && !p.items.some((i) => i.cl === x)).reduce((s, x) => s + CLM[x].q.length, 0)
                  return (
                    <tr key={p.id} className="hover:bg-muted/30">
                      <td className={cn(TD, 'truncate whitespace-nowrap py-2.5 font-mono text-[13px]')}>{p.no || <Chip tone="warn">미등록</Chip>}</td>
                      <td className={cn(TD, 'truncate whitespace-nowrap py-2.5 font-bold')} title={p.note ? `${p.name} — ${p.note}` : p.name}>{p.name}</td>
                      <td className={cn(TD, 'py-2.5')}><ProcFileCell proc={p} /></td>
                      <td className={cn(TD, 'whitespace-nowrap py-2.5')}>{p.grp}</td>
                      <td className={cn(TD, 'truncate whitespace-nowrap py-2.5')}>{p.dept}</td>
                      <td className={cn(TD, 'py-2.5')}>
                        <div className="flex items-center gap-1 whitespace-nowrap" title={p.cls.map((x) => `${x} ${CLM[x]?.t ?? ''}`).join('\n')}>
                          {p.cls.map((x) => <Chip key={x} tone="blue">{x}</Chip>)}
                          {!p.cls.length && <span className="text-muted-foreground">—</span>}
                        </div>
                      </td>
                      <td className={cn(TD, 'whitespace-nowrap py-2.5 tabular-nums')}>
                        {/* 자릿수가 달라도 줄이 맞도록 숫자 칸 폭을 고정한다 */}
                        <span className="inline-grid grid-cols-[2.25ch_auto] items-baseline gap-1.5">
                          <span className="text-right font-semibold">{p.items.length}</span>
                          <span className="text-[13px] text-muted-foreground">+표준 {std}</span>
                        </span>
                      </td>
                      <td className={cn(TD, 'py-2.5')}>
                        <div className="flex justify-end gap-1.5">
                          <button type="button" className={BTN_SM} onClick={() => setEditing(p)}>수정</button>
                          <button
                            type="button"
                            className={cn(BTN_SM, BTN_DANGER)}
                            onClick={() => confirm(`'${p.name}' 절차서를 삭제할까요?`, () => {
                              commit((state) => {
                                state.procs = state.procs.filter((x) => x !== p)
                                state.audits.forEach((x) => { x.procIds = x.procIds.filter((id) => id !== p.id) })
                              }, true)
                              if (p.file) void removeProcFile(p.file.id)
                            })}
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
          {!procs.length && <Empty>검색 결과가 없습니다.</Empty>}
          {procs.length > PAGE_SIZE && <LedgerPager page={current} pageCount={pageCount} total={procs.length} pageSize={PAGE_SIZE} onPage={setPage} />}
        </Card>
      )}

      {V.dbTab === 'cl' && <ClauseLibrary />}

      {V.dbTab === 'mx' && <ClauseMatrix />}

      {editing && <ProcDialog proc={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </div>
  )
}

/* ===== 환경설정 ===== */
export function SettingsView() {
  const { S, commit } = useIatf()
  const s = S.settings
  const g = s.grade
  const scale: [string, string, string][] = [
    ['A', `${g[0]}점 이상`, 'bg-emerald-50 text-emerald-700 [&>b]:bg-emerald-500 dark:bg-emerald-500/10 dark:text-emerald-300'],
    ['B', `${g[1]} ~ ${g[0] - 1}점`, 'bg-blue-50 text-blue-700 [&>b]:bg-blue-500 dark:bg-blue-500/10 dark:text-blue-300'],
    ['C', `${g[2]} ~ ${g[1] - 1}점`, 'bg-amber-50 text-amber-700 [&>b]:bg-amber-500 dark:bg-amber-500/10 dark:text-amber-300'],
    ['D', `${g[2]}점 미만`, 'bg-red-50 text-red-700 [&>b]:bg-red-500 dark:bg-red-500/10 dark:text-red-300'],
  ]
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold tracking-tight">환경설정</h2>
          <p className="mt-1 text-[13px] text-muted-foreground">회사 정보 · 서식번호 · 심사 판정기준</p>
        </div>
        <span className="rounded-full border bg-card px-2.5 py-1 text-xs text-muted-foreground">입력하면 자동 저장됩니다</span>
      </div>
      <SettingSection no={1} title="기본 정보" desc="서식 머리말·꼬리말에 들어가는 회사명과 개정 번호, 심사에 쓰는 부서 목록">
        <div className="grid gap-3.5 sm:grid-cols-2">
          <Field label="회사명"><input value={s.company} onChange={(event) => commit(() => { s.company = event.target.value })} className={INPUT} /></Field>
          <Field label="서식 개정"><input value={s.rev} placeholder="Rev.0" onChange={(event) => commit(() => { s.rev = event.target.value })} className={INPUT} /></Field>
        </div>
        <DeptField />
      </SettingSection>
      <SettingSection no={2} title="서식번호" desc="각 서식 오른쪽 위·아래에 찍히는 문서 번호">
        <div className="mb-3.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-[13px] leading-relaxed text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
          <b className="mr-1.5 rounded bg-amber-200 px-1.5 text-xs dark:bg-amber-500/30">확인 필요</b>
          첨부 워드(WR-MP-1001)에서 확인된 번호는 -01 계획서, -04 결과보고서, -05 CAR, -06 참석자명단입니다. 나머지(-02, -03, -07, -08)는 임의로 붙인 번호라 사내 서식번호를 확인해 주세요.
        </div>
        <div className="grid gap-2 md:grid-cols-2">
          {DOCS.map(([key, title], i) => (
            <label key={key} className="grid grid-cols-[24px_minmax(0,1fr)_160px] items-center gap-2.5 rounded-lg border border-border/60 bg-muted/40 py-1.5 pl-2.5 pr-1.5">
              <span className="text-center text-xs font-bold text-muted-foreground">{i + 1}</span>
              <span className="text-sm font-semibold">{title}</span>
              <input value={s.forms[key]} onChange={(event) => commit(() => { s.forms[key] = event.target.value })} className={cn(INPUT, 'h-8 font-mono text-[13px]')} />
            </label>
          ))}
        </div>
      </SettingSection>
      <SettingSection no={3} title="공정·제품 심사 판정기준" desc="공정·제품 심사 점검표 총점(100점)으로 등급을 매기는 사내 기준 — 확인 필요">
        <div className="grid gap-3.5 sm:grid-cols-3">
          {['A', 'B', 'C'].map((grade, i) => (
            <Field key={grade} label={`${grade} 등급 최저 점수`}>
              <input type="number" min={0} max={100} value={g[i]} onChange={(event) => commit(() => { g[i] = +event.target.value })} className={INPUT} />
            </Field>
          ))}
        </div>
        <div className="mt-3.5 grid grid-cols-2 gap-2 lg:grid-cols-4">
          {scale.map(([grade, range, tone]) => (
            <div key={grade} className={cn('flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-[13px]', tone)}>
              <b className="flex size-7 items-center justify-center rounded-md text-sm text-white">{grade}</b>
              <span>{range}</span>
            </div>
          ))}
        </div>
      </SettingSection>
    </div>
  )
}

/** 부서 목록. [+ 부서 추가]로 칸을 늘리고 × 로 뺀다. 빈 칸은 저장하지 않는다. */
function DeptField() {
  const { S, commit } = useIatf()
  // 입력 중인 빈 칸도 보이도록 화면용 목록을 따로 둔다.
  const [list, setList] = useState<string[]>(() => S.settings.depts.slice())
  const [focusLast, setFocusLast] = useState(false)
  const apply = (next: string[]) => {
    setList(next)
    commit(() => { S.settings.depts = next.map((x) => x.trim()).filter(Boolean) })
  }
  const add = () => { setList((current) => [...current, '']); setFocusLast(true) }
  return (
    <div className="mt-3.5">
      <span className="text-xs font-semibold text-muted-foreground">부서 <span className="ml-1 font-medium text-muted-foreground/70">{list.filter((x) => x.trim()).length}개</span></span>
      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
        {list.map((dept, i) => (
          <div key={i} className="flex h-7 items-center rounded-md border bg-background pl-2 focus-within:border-blue-500 focus-within:ring-2 focus-within:ring-blue-100 dark:focus-within:ring-blue-500/20">
            <input
              value={dept}
              placeholder="부서 이름"
              autoFocus={focusLast && i === list.length - 1}
              onChange={(event) => apply(list.map((x, j) => (j === i ? event.target.value : x)))}
              onKeyDown={(event) => { if (event.key === 'Enter' && !event.nativeEvent.isComposing) { event.preventDefault(); add() } }}
              size={Math.max(4, dept.length * 2)}
              className="w-auto min-w-0 bg-transparent text-[13px] outline-none placeholder:text-muted-foreground/60"
            />
            <button type="button" aria-label={`${dept || '빈'} 부서 빼기`} onClick={() => apply(list.filter((_, j) => j !== i))} className="flex size-6 items-center justify-center rounded text-muted-foreground hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-500/10">
              <X className="size-3" />
            </button>
          </div>
        ))}
        <button type="button" onClick={add} className="flex h-7 items-center gap-0.5 rounded-md border border-dashed px-2 text-xs font-semibold text-blue-600 hover:border-blue-300 hover:bg-blue-50 dark:text-blue-300 dark:hover:bg-blue-500/10">
          <Plus className="size-3.5" />추가
        </button>
      </div>
      <p className="mt-1.5 text-xs text-muted-foreground">이름 칸에서 Enter 를 누르면 새 칸이 생깁니다.</p>
    </div>
  )
}

function SettingSection({ no, title, desc, children }: { no: number; title: string; desc: string; children: React.ReactNode }) {
  return (
    <section className="grid gap-4 rounded-2xl border bg-card p-5 shadow-xs lg:grid-cols-[260px_minmax(0,1fr)] lg:gap-7 lg:px-6">
      <div>
        <span className="inline-flex size-6 items-center justify-center rounded-md bg-blue-50 text-xs font-bold text-blue-700 dark:bg-blue-500/15 dark:text-blue-300">{no}</span>
        <h3 className="mb-1 mt-2 text-[15px] font-bold">{title}</h3>
        <p className="text-[13px] leading-relaxed text-muted-foreground">{desc}</p>
      </div>
      <div>{children}</div>
    </section>
  )
}
