'use client'

import { Plus, Trash2 } from 'lucide-react'
import { BTN_DANGER, BTN_SM, Pick } from '@/components/quality/iatf/ui'
import {
  ACTION_STATES, CATS, IND, MON, STYPE, actionFor, avg, blankReport, composite, f1, grade, sum,
  type CsDoc, type CsLinked, type CsReport,
} from '@/lib/customer-satisfaction'
import { cn } from '@/lib/utils'
import type { Update } from './plan-sheet'
import { Area, DocHead, GradeBadge, Section, TextIn } from './ui'

function reportOf(doc: CsDoc, year: number): CsReport {
  doc.report[year] ??= blankReport()
  return doc.report[year]
}

/** WR-COP-0302-03 고객만족평가보고서 */
export function ReportSheet({ doc, year, linked, update, canEdit }: { doc: CsDoc; year: number; linked: CsLinked; update: Update; canEdit: boolean }) {
  const report = doc.report[year] ?? blankReport()
  const off = !canEdit
  const setReport = (recipe: (r: CsReport) => void) => update((d) => recipe(reportOf(d, year)))
  const rows = doc.customers.map((c) => ({ c, ...composite(doc, linked, c, year) }))
  const all = avg(rows.map((r) => r.t))
  const hit = rows.filter((r) => r.t != null && r.t >= Number(r.c.target)).length
  const yearSurveys = doc.surveys.filter((s) => s.yr === year)
  const gaps: [string, string, number, number][] = []
  for (const r of rows) {
    const t = Number(r.c.target)
    for (const c of CATS) {
      const k = r.k.cat[c.k]
      const s = r.s.cat[c.k]
      if (k != null && k < t) gaps.push([r.c.name, `${c.n} (성과지표)`, k, t])
      if (s != null && s < t) gaps.push([r.c.name, `${c.n} (설문)`, s, t])
    }
    for (const x of IND) {
      const v = avg(r.data.ind[x.k])
      if (v != null && v < Number(doc.cfg.indT[x.k])) gaps.push([r.c.name, x.n, v, Number(doc.cfg.indT[x.k])])
    }
  }

  return (
    <div className="paper one">
      <DocHead
        company={doc.cfg.company}
        code="WR-COP-0302-03"
        title="고객만족평가보고서"
        signs={['작성', '검토', '승인']}
        sub={<>평가기간 {year}.01 ~ {year}.12 · 보고일 <input type="date" data-empty={report.date ? undefined : true} disabled={off} value={report.date} onChange={(e) => setReport((r) => { r.date = e.target.value })} style={{ width: 150, display: 'inline-block' }} /></>}
      />
      <Section title={<>1. 평가 결과 요약</>}>
      <div className="kp">
        <div><b>{f1(all)}</b><span>전체 고객 종합점수 평균 · 목표 {doc.cfg.target}</span></div>
        <div><b>{grade(all) || '-'}</b><span>종합 등급 · {actionFor(grade(all)) || '-'}</span></div>
        <div><b>{hit} / {rows.length}</b><span>목표 달성 고객사</span></div>
        <div><b>{gaps.length}</b><span>목표 미달 부문·지표</span></div>
      </div>
      <p className="hint">
        평가 방법: 설문조사 {yearSurveys.length}건(고객 응답 {yearSurveys.filter((s) => s.type !== 'self').length} · 품질팀 자체점검 {yearSurveys.filter((s) => s.type === 'self').length}, 반영 {doc.cfg.ws}%)
        {' '}+ 월 성과지표 연평균(반영 {doc.cfg.wk}%, ERP 연동) 통합 · 부문 가중치 품질 {doc.cfg.cw.Q} / 납기 {doc.cfg.cw.D} / 서비스 {doc.cfg.cw.S} / 기타 {doc.cfg.cw.E}
      </p>
      {rows.map((r) => (
        <div key={r.c.id} className="bar">
          <span>{r.c.name}</span>
          <div className="tr"><i style={{ width: `${Math.max(0, Math.min(100, r.t ?? 0))}%` }} /><div className="tg" style={{ left: `${Math.min(100, Number(r.c.target) || 0)}%` }} /></div>
          <b className={cn(r.t != null && r.t < Number(r.c.target) && 'bad')}>{f1(r.t)}</b>
        </div>
      ))}
      <p className="small">막대: 종합점수 · 빨간 선: 고객사별 목표</p>

      </Section>
      <Section title={<>2. 고객사별 종합 평가</>}>
      <div className="scroll">
        <table className="f">
          <thead><tr><th>고객사</th><th>설문 구분</th><th>설문 점수</th><th>성과지표 연평균</th><th>종합점수</th><th>등급</th><th>목표</th><th>달성</th><th>조치 구분</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.c.id}>
                <td>{r.c.name}</td>
                <td className="c">{STYPE[r.c.stype]}{r.c.ctype && r.c.ctype !== '기타' ? ` (${r.c.ctype})` : ''}</td>
                <td className="r">{f1(r.s.tot)}</td>
                <td className="r">{f1(r.k.tot)}</td>
                <td className="r"><b>{f1(r.t)}</b></td>
                <td className="c"><GradeBadge v={r.t} /></td>
                <td className="r">{r.c.target}</td>
                <td className={cn('c', r.t != null && (r.t >= Number(r.c.target) ? 'ok' : 'bad'))}>{r.t == null ? '-' : r.t >= Number(r.c.target) ? '달성' : '미달'}</td>
                <td className="small">{actionFor(grade(r.t))}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      </Section>
      <Section title={<>3. 부문별 분석 (설문 / 성과지표)</>}>
      <div className="scroll">
        <table className="f">
          <thead><tr><th>고객사</th>{CATS.map((c) => <th key={c.k}>{c.n}</th>)}<th>동종업체 대비 ‘미흡’ 응답</th></tr></thead>
          <tbody>
            {rows.map((r) => {
              const weak = [...new Set(yearSurveys.filter((s) => s.cid === r.c.id).flatMap((s) => CATS.filter((c) => s.cmp[c.k] === '미흡').map((c) => c.n)))]
              const t = Number(r.c.target)
              return (
                <tr key={r.c.id}>
                  <td>{r.c.name}</td>
                  {CATS.map((c) => {
                    const a = r.s.cat[c.k]
                    const b = r.k.cat[c.k]
                    return <td key={c.k} className="c"><span className={cn(a != null && a < t && 'bad')}>{f1(a)}</span> / <span className={cn(b != null && b < t && 'bad')}>{f1(b)}</span></td>
                  })}
                  <td className={cn('c', weak.length && 'bad')}>{weak.length ? weak.join(', ') : '-'}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <p className="small">빨간 수치는 고객사 목표 미달</p>

      </Section>
      <Section title={<>4. 성과지표 항목별 연간 실적</>}>
      <div className="scroll">
        <table className="f">
          <thead><tr><th>고객사</th>{IND.map((x) => <th key={x.k}>{x.n}<br /><span className="small">목표 {doc.cfg.indT[x.k]}</span></th>)}</tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.c.id}>
                <td>{r.c.name}</td>
                {IND.map((x) => { const v = avg(r.data.ind[x.k]); return <td key={x.k} className="c"><span className={cn(v != null && v < Number(doc.cfg.indT[x.k]) && 'bad')}>{f1(v)}</span> <GradeBadge v={v} /></td> })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      </Section>
      <Section title={<>5. 고객불만 및 고객 통지 현황 (연간 누계)</>}>
      <div className="scroll">
        <table className="f">
          <thead><tr><th>고객사</th>{MON.filter((x) => x.k !== 'portal').map((x) => <th key={x.k}>{x.n}({x.u})</th>)}<th>포털·스코어카드 평균</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.c.id}>
                <td>{r.c.name}</td>
                {MON.filter((x) => x.k !== 'portal').map((x) => { const v = sum(r.data.mon[x.k]); return <td key={x.k} className={cn('r', v > 0 && 'bad')}>{v}</td> })}
                <td className="r">{f1(avg(r.data.mon.portal.map((v) => v || null)))}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      </Section>
      <Section title={<>6. 목표 미달 부문 (자동 추출)</>}>
      <div className="scroll">
        <table className="f">
          <thead><tr><th>고객사</th><th>부문 / 지표</th><th>실적</th><th>목표</th><th>차이</th></tr></thead>
          <tbody>
            {gaps.length ? gaps.map((g, i) => (
              <tr key={i}><td>{g[0]}</td><td>{g[1]}</td><td className="r bad">{f1(g[2])}</td><td className="r">{g[3]}</td><td className="r">{f1(g[2] - g[3])}</td></tr>
            )) : <tr><td colSpan={5} className="c small">미달 부문 없음</td></tr>}
          </tbody>
        </table>
      </div>

      </Section>
      <Section title={<>7. 시정조치 요구 및 결과</>}>
      <div className="scroll">
        <table className="f">
          <thead><tr><th>대상(고객사·부문)</th><th>원인</th><th>시정·개선 조치</th><th>해당팀</th><th>완료 기한</th><th>상태</th>{canEdit && <th className="cs-noprint" />}</tr></thead>
          <tbody>
            {report.actions.map((a, i) => (
              <tr key={i}>
                <td style={{ minWidth: 170 }}><Area disabled={off} minHeight={40} value={a.area} onChange={(v) => setReport((r) => { r.actions[i].area = v })} /></td>
                <td style={{ minWidth: 170 }}><Area disabled={off} minHeight={40} value={a.cause} onChange={(v) => setReport((r) => { r.actions[i].cause = v })} /></td>
                <td style={{ minWidth: 220 }}><Area disabled={off} minHeight={40} value={a.action} onChange={(v) => setReport((r) => { r.actions[i].action = v })} /></td>
                <td style={{ minWidth: 110 }}><TextIn disabled={off} value={a.team} onChange={(v) => setReport((r) => { r.actions[i].team = v })} /></td>
                <td style={{ minWidth: 140 }}><input type="date" disabled={off} value={a.due} onChange={(e) => setReport((r) => { r.actions[i].due = e.target.value })} /></td>
                <td style={{ minWidth: 100 }}>
                  <Pick className="cs-pick" value={a.st} options={ACTION_STATES} onChange={(v) => setReport((r) => { r.actions[i].st = v })} />
                </td>
                {canEdit && <td className="cs-noprint"><button type="button" className={cn(BTN_SM, BTN_DANGER)} aria-label="시정조치 삭제" onClick={() => setReport((r) => { r.actions.splice(i, 1) })}><Trash2 className="size-3.5" /></button></td>}
              </tr>
            ))}
            {!report.actions.length && <tr><td colSpan={7} className="c small">등록된 시정조치가 없습니다.</td></tr>}
          </tbody>
        </table>
      </div>
      {canEdit && (
        <div className="cs-noprint mt-2 flex flex-wrap items-center gap-2">
          <button type="button" className={BTN_SM} onClick={() => setReport((r) => { r.actions.push({ area: '', cause: '', action: '', team: '', due: '', st: '요구' }) })}><Plus className="size-3.5" />시정조치 항목 추가</button>
          <span className="small">세부 시정조치는 시정 및 예방조치 절차의 보고서로 관리한다.</span>
        </div>
      )}
      </Section>
      <Section title={<>8. 종합 의견</>}>
      <Area disabled={off} minHeight={80} value={report.opinion} onChange={(v) => setReport((r) => { r.opinion = v })} />
      </Section>
      <Section title={<>9. 경영검토 및 차년도 반영 사항</>}>
      <Area disabled={off} minHeight={100} value={report.next} onChange={(v) => setReport((r) => { r.next = v })} />
      </Section>
    </div>
  )
}
