'use client'

import { useState } from 'react'
import {
  CATS, IND, MON, MONTHS, actionFor, avg, emptyMonths, f1, grade, kpiData, kpiMonth, kpiYear, sum, companyKey,
  type CsDoc, type CsKpiYear, type CsLinked, type IndKey, type MonKey, type Val,
} from '@/lib/customer-satisfaction'
import { Pick } from '@/components/quality/iatf/ui'
import { cn } from '@/lib/utils'
import type { Update } from './plan-sheet'
import { DocHead, GradeBadge, NumIn, Section } from './ui'

function kpiYearOf(doc: CsDoc, customerId: string, year: number): CsKpiYear {
  doc.kpi[customerId] ??= {}
  doc.kpi[customerId][year] ??= { ind: {}, mon: {} }
  return doc.kpi[customerId][year]
}

/** WR-COP-0302-05 고객만족 월 성과지표 + 월간 보고 */
export function KpiSheet({ doc, year, linked, update, canEdit, customerId, onCustomer }: {
  doc: CsDoc
  year: number
  linked: CsLinked
  update: Update
  canEdit: boolean
  customerId: string | null
  onCustomer: (id: string) => void
}) {
  const [reportMonth, setReportMonth] = useState<number | null>(null)
  if (!doc.customers.length) return <div className="paper"><p className="small">평가계획서에 고객사를 먼저 등록하세요.</p></div>
  const customer = doc.customers.find((c) => c.id === customerId) ?? doc.customers[0]
  const data = kpiData(doc, linked, customer, year)
  const yr = kpiYear(doc.cfg, data)
  const auto = linked[companyKey(customer.name)]
  const notes = auto?.note ?? {}
  const lastMonth = yr.months.reduce((last, x, m) => (x.tot != null ? m : last), -1)
  const month = reportMonth ?? Math.max(0, lastMonth)
  const off = !canEdit
  const monthly = avg(yr.months.map((x) => x.tot))
  const target = Number(customer.target)

  const setInd = (k: IndKey, m: number, v: Val) => update((d) => {
    const row = kpiYearOf(d, customer.id, year)
    row.ind[k] ??= emptyMonths()
    row.ind[k]![m] = v
  })
  const setMon = (k: MonKey, m: number, v: Val) => update((d) => {
    const row = kpiYearOf(d, customer.id, year)
    row.mon[k] ??= emptyMonths()
    row.mon[k]![m] = v
  })

  const issues: [number, string, number][] = []
  for (let m = 0; m < 12; m += 1) for (const x of IND) {
    const v = data.ind[x.k][m]
    if (v != null && grade(v) !== 'A') issues.push([m, x.n, v])
  }

  return (
    <>
      <div className="cs-noprint mb-3 flex flex-wrap items-center gap-1.5 rounded-xl border bg-card p-2">
        <span className="px-1 text-sm font-bold">고객사</span>
        {doc.customers.map((c) => (
          <button key={c.id} type="button" onClick={() => onCustomer(c.id)} className={cn('rounded-lg px-3 py-1.5 text-sm font-semibold transition', c.id === customer.id ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900' : 'hover:bg-muted')}>
            {c.name || '(이름 없음)'}
          </button>
        ))}
      </div>

      <div className="paper land one">
        <DocHead company={doc.cfg.company} code="WR-COP-0302-05" title="고객만족 월 성과지표" signs={['작성', '검토', '승인']} sub={<>업체명 <b>{customer.name}</b> · {year}년 · 목표 종합점수 {customer.target}</>} />
        <Section title={<>1. 월별 성과지표 실적</>}>
        <p className="hint cs-noprint"><span className="link">ERP</span> 표시 지표는 ERP 기록으로 매달 자동 계산됩니다 (파란 숫자 · 마우스를 올리면 근거 건수). ERP 기록이 없는 달과 나머지 지표는 직접 입력하고, 칸을 벗어나면 등급·점수가 다시 계산됩니다.</p>
        <div className="scroll">
          <table className="f kpi-t" style={{ minWidth: 1120 }}>
            <colgroup><col style={{ width: 64 }} /><col style={{ width: 152 }} /><col style={{ width: 40 }} />{MONTHS.map((m) => <col key={m} />)}<col style={{ width: 72 }} /><col style={{ width: 50 }} /></colgroup>
            <thead><tr><th>구분</th><th>지표</th><th>단위</th>{MONTHS.map((m) => <th key={m}>{m}</th>)}<th>평균</th><th>목표</th></tr></thead>
            <tbody>
              {CATS.map((cat) => {
                const rows = IND.filter((x) => x.c === cat.k)
                return rows.map((x, j) => (
                  <tr key={x.k} className={cn(x.link && 'auto')}>
                    {j === 0 && <td className="c" style={{ whiteSpace: 'nowrap' }} rowSpan={rows.length}><b>{cat.n}</b></td>}
                    <td style={{ whiteSpace: 'nowrap' }} title={x.link ? `ERP 연동: ${x.link}` : undefined}>{x.n}{x.link && <span className="link">ERP</span>}</td>
                    <td className="c">%</td>
                    {MONTHS.map((_, m) => {
                      const v = data.ind[x.k][m]
                      const fromErp = x.link ? auto?.ind[x.k]?.[m] ?? null : null
                      return (
                        <td key={m} title={fromErp != null ? `ERP: ${notes[x.k]?.[m] || ''}` : undefined}>
                          <div className="cs-cell">
                            {fromErp != null
                              ? <span className={cn('cs-val', v != null && v < Number(doc.cfg.indT[x.k]) ? 'bad' : 'text-blue-600 dark:text-blue-300')}>{f1(v)}</span>
                              : <NumIn digits={1} disabled={off} label={`${x.n} ${m + 1}월`} value={v} onChange={(next) => setInd(x.k, m, next)} />}
                            <GradeBadge v={v} />
                          </div>
                        </td>
                      )
                    })}
                    <td><div className="cs-cell"><b className="tabular-nums">{f1(avg(data.ind[x.k]))}</b><GradeBadge v={avg(data.ind[x.k])} /></div></td>
                    <td className="tabular-nums">{doc.cfg.indT[x.k]}</td>
                  </tr>
                ))
              })}
              {CATS.map((cat) => (
                <tr key={cat.k} className="sum">
                  <td className="c lab" colSpan={3}>{cat.n} 부문점수 ({doc.cfg.cw[cat.k]}%)</td>
                  {yr.months.map((x, m) => <td key={m}>{f1(x.cat[cat.k])}</td>)}
                  <td><b>{f1(yr.cat[cat.k])}</b></td><td />
                </tr>
              ))}
              <tr className="sum">
                <td className="c" colSpan={3}><b>월 종합점수 / 등급</b></td>
                {[...yr.months.map((x) => x.tot), monthly].map((v, m) => (
                  <td key={m}>{v == null ? '' : <div className="cs-cell"><b className={cn('tabular-nums', v < target && 'bad')}>{f1(v)}</b><GradeBadge v={v} /></div>}</td>
                ))}
                <td className="tabular-nums">{customer.target}</td>
              </tr>
            </tbody>
          </table>
        </div>

        </Section>
        <Section title={<>2. 고객 모니터링 항목</>}>
        <p className="hint">등급 산정에는 포함하지 않으며, 발생 시 불만 관리 및 원인 분석 대상으로 관리한다.</p>
        <div className="scroll">
          <table className="f kpi-t" style={{ minWidth: 1120 }}>
            <colgroup><col style={{ width: 216 }} /><col style={{ width: 40 }} />{MONTHS.map((m) => <col key={m} />)}<col style={{ width: 122 }} /></colgroup>
            <thead><tr><th>항목</th><th>단위</th>{MONTHS.map((m) => <th key={m}>{m}</th>)}<th>누계/평균</th></tr></thead>
            <tbody>
              {MON.map((x) => {
                const values = data.mon[x.k]
                const total = x.k === 'portal' ? f1(avg(values.map((v) => v || null))) : sum(values)
                return (
                  <tr key={x.k} className={cn(x.link && 'auto')}>
                    <td style={{ whiteSpace: 'nowrap' }} title={x.link ? `ERP 연동: ${x.link}` : undefined}>{x.n}{x.link && <span className="link">ERP</span>}</td>
                    <td className="c">{x.u}</td>
                    {MONTHS.map((_, m) => (
                      <td key={m}>
                        {x.link && auto?.mon[x.k]?.[m] != null
                          ? <span className={cn('cs-val', (values[m] ?? 0) > 0 ? 'bad' : 'text-blue-600 dark:text-blue-300')}>{values[m]}</span>
                          : <NumIn disabled={off} label={`${x.n} ${m + 1}월`} className={x.k !== 'portal' && (values[m] ?? 0) > 0 ? 'bad' : ''} value={values[m]} onChange={(next) => setMon(x.k, m, next)} />}
                      </td>
                    ))}
                    <td className={cn('tabular-nums', x.k !== 'portal' && Number(total) > 0 && 'bad')}><b>{total}</b></td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>

        </Section>
        <Section title={<>3. 등급 미달 지표 및 조치 구분</>}>
        <div className="scroll">
          <table className="f">
            <thead><tr><th>월</th><th>지표</th><th>실적</th><th>등급</th><th>조치 구분</th></tr></thead>
            <tbody>
              {issues.length ? issues.map(([m, name, v], i) => (
                <tr key={i}><td className="c">{MONTHS[m]}</td><td>{name}</td><td className="r">{f1(v)}</td><td className="c"><GradeBadge v={v} /></td><td className="small">{actionFor(grade(v))}</td></tr>
              )) : <tr><td colSpan={5} className="c small">전 지표 A등급 유지</td></tr>}
            </tbody>
          </table>
        </div>

        </Section>
        <Section title={<>4. 지표 산출 기준</>}>
        <table className="f">
          <thead><tr><th>지표</th><th>산출식</th><th>근거 기록</th><th>ERP 연동</th></tr></thead>
          <tbody>
            {IND.map((x) => <tr key={x.k}><td style={{ whiteSpace: 'nowrap' }}>{x.n}</td><td>{x.def}</td><td className="small">{x.src}</td><td className="small">{x.link ?? '직접 입력'}</td></tr>)}
          </tbody>
        </table>
        <p className="hint">등급: A 95 이상 · B 90~94 · C 85~89 · D 80~84 · E 70~79 · F 70 미만 / 조치: A 유지 관리 · B 불만사항 관리 및 관련부서 대책 접수 · C~F 시정조치 요구 및 개선대책 요청</p>
        </Section>
      </div>

      <div className="paper land one">
        <DocHead
          company={doc.cfg.company}
          code="WR-COP-0302-05"
          title="월간 고객만족 성과 보고"
          signs={['작성', '승인']}
          sub={<>{year}년 <Pick className="cs-pick !inline-flex !w-24" menuClass="max-h-60 w-28 overflow-y-auto" value={MONTHS[month]} options={MONTHS} onChange={(v) => setReportMonth(MONTHS.indexOf(v))} /> 전 고객사 종합 · 대표이사 보고용</>}
        />
        <Section title="전 고객사 종합">
        <div className="scroll">
          <table className="f">
            <thead><tr><th>고객사</th>{IND.map((x) => <th key={x.k}>{x.n}</th>)}<th>종합</th><th>등급</th><th>불만(건)</th><th>조치 구분</th></tr></thead>
            <tbody>
              {doc.customers.map((c) => {
                const d = kpiData(doc, linked, c, year)
                const mm = kpiMonth(doc.cfg, d, month)
                return (
                  <tr key={c.id}>
                    <td>{c.name}</td>
                    {IND.map((x) => { const v = d.ind[x.k][month]; return <td key={x.k} className="c">{v == null ? '-' : <>{f1(v)} <GradeBadge v={v} /></>}</td> })}
                    <td className="r"><b>{f1(mm.tot)}</b></td>
                    <td className="c"><GradeBadge v={mm.tot} /></td>
                    <td className="r">{d.mon.claim[month] ?? '-'}</td>
                    <td className="small">{actionFor(grade(mm.tot))}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        <p className="hint">미달 고객사·지표는 해당팀에 통보하여 시정조치 계획을 수립하고, 조치 결과를 다음 월 보고에 포함한다.</p>
        </Section>
      </div>
    </>
  )
}
