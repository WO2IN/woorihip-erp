'use client'

import { Plus, Trash2 } from 'lucide-react'
import { confirmModal } from '@/components/shared/confirm-modal'
import { BTN_SM, BTN_DANGER, Pick } from '@/components/quality/iatf/ui'
import {
  CATS, CTYPE, IND, MONTHS, STYPE, planDefault, type CsDoc, type CsPlan,
} from '@/lib/customer-satisfaction'
import { cn } from '@/lib/utils'
import { Area, CompanyPick, DocHead, GradeBadge, NumIn, Section, TextIn } from './ui'

export type Update = (recipe: (doc: CsDoc) => void) => void
export const newId = (prefix: string) => `${prefix}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`

/** 그 해 계획서 (없으면 기본 내용으로 만든다) */
export function planOf(doc: CsDoc, year: number): CsPlan {
  doc.plan[year] ??= planDefault()
  return doc.plan[year]
}

/** 고객사를 뺀다. 설문과 직접 입력한 성과지표도 함께 지운다. */
export async function removeCustomer(doc: CsDoc, id: string, update: Update) {
  const customer = doc.customers.find((c) => c.id === id)
  if (!customer) return
  const surveys = doc.surveys.filter((s) => s.cid === id).length
  const ok = await confirmModal({
    title: `${customer.name || '고객사'}를 지울까요?`,
    description: `평가계획서의 고객사에서 빠지고, ${surveys ? `설문 ${surveys}건과 ` : ''}직접 입력한 성과지표도 함께 지워집니다.`,
    confirmLabel: '지우기',
    destructive: true,
  })
  if (!ok) return
  update((d) => {
    d.customers = d.customers.filter((c) => c.id !== id)
    d.surveys = d.surveys.filter((s) => s.cid !== id)
    delete d.kpi[id]
  })
}

/** WR-COP-0302-01 고객만족도 평가계획서 */
export function PlanSheet({ doc, year, update, canEdit, companies, onCompanies }: { doc: CsDoc; year: number; update: Update; canEdit: boolean; companies: string[]; onCompanies: (companies: string[]) => void }) {
  const plan = doc.plan[year] ?? planDefault()
  const off = !canEdit
  const setPlan = (recipe: (plan: CsPlan) => void) => update((d) => recipe(planOf(d, year)))
  const cwTotal = CATS.reduce((sum, c) => sum + (Number(doc.cfg.cw[c.k]) || 0), 0)

  return (
    <div className="paper one">
      <DocHead
        company={doc.cfg.company}
        code="WR-COP-0302-01"
        title="고객만족도 평가계획서"
        signs={['작성', '검토', '승인']}
        sub={<>평가기간 {year}년 1월 ~ {year}년 12월 · 수립일 <input type="date" data-empty={plan.date ? undefined : true} disabled={off} value={plan.date} onChange={(e) => setPlan((p) => { p.date = e.target.value })} style={{ width: 150, display: 'inline-block' }} /></>}
      />
      <Section title={<>1. 목적</>}>
      <Area disabled={off} value={plan.purpose} onChange={(v) => setPlan((p) => { p.purpose = v })} />
      </Section>
      <Section title={<>2. 적용범위</>}>
      <Area disabled={off} value={plan.scope} onChange={(v) => setPlan((p) => { p.scope = v })} />

      </Section>
      <Section title={<>3. 조사 대상 고객 및 목표</>}>
      <div className="scroll">
        <table className="f">
          <thead><tr><th>No</th><th>고객사</th><th>공급 제품</th><th>응답 대상</th><th>설문 구분</th><th>고객 구분</th><th>목표 종합점수</th><th>목표 등급</th>{canEdit && <th className="cs-noprint" />}</tr></thead>
          <tbody>
            {doc.customers.map((c, i) => (
              <tr key={c.id}>
                <td className="c">{i + 1}</td>
                <td style={{ minWidth: 150 }}>
                  <CompanyPick disabled={off} value={c.name} companies={companies} onCompanies={onCompanies} onChange={(v) => update((d) => { d.customers[i].name = v })} />
                  {c.name && !companies.includes(c.name) && <div className="small cs-noprint" style={{ color: '#b45309' }}>업체 목록에 없는 이름 · 연동 안 됨</div>}
                </td>
                <td style={{ minWidth: 140 }}><TextIn disabled={off} value={c.prod} onChange={(v) => update((d) => { d.customers[i].prod = v })} /></td>
                <td style={{ minWidth: 120 }}><TextIn disabled={off} value={c.who} onChange={(v) => update((d) => { d.customers[i].who = v })} /></td>
                <td style={{ minWidth: 110 }}>
                  <Pick className="cs-pick" value={STYPE[c.stype]} options={[STYPE.send, STYPE.self]} onChange={(v) => { if (canEdit) update((d) => { d.customers[i].stype = v === STYPE.self ? 'self' : 'send' }) }} />
                </td>
                <td style={{ minWidth: 90 }}>
                  <Pick className="cs-pick" value={c.ctype} options={CTYPE} onChange={(v) => { if (canEdit) update((d) => { d.customers[i].ctype = v }) }} />
                </td>
                <td style={{ width: 96 }}><NumIn disabled={off} label="목표 종합점수" value={c.target} onChange={(v) => update((d) => { d.customers[i].target = v ?? 0 })} /></td>
                <td className="c"><GradeBadge v={c.target} /></td>
                {canEdit && <td className="c cs-noprint"><button type="button" className={cn(BTN_SM, BTN_DANGER)} onClick={() => void removeCustomer(doc, c.id, update)}><Trash2 className="size-3.5" />삭제</button></td>}
              </tr>
            ))}
            {!doc.customers.length && <tr><td colSpan={9} className="c small">아직 고객사가 없습니다. 아래 ‘고객사 추가’로 업체 목록에서 골라 넣으세요.</td></tr>}
          </tbody>
        </table>
      </div>
      {canEdit && (
        <div className="cs-noprint mt-2 flex flex-wrap items-center gap-2">
          <button type="button" className={BTN_SM} onClick={() => update((d) => { d.customers.push({ id: newId('c'), name: '', prod: '', who: '', stype: 'send', ctype: '기타', target: d.cfg.target }) })}><Plus className="size-3.5" />고객사 추가</button>
          <span className="small">고객사는 설문조사서 · 월 성과지표 · 평가보고서에 함께 쓰입니다. 업체 목록의 이름과 같아야 ERP 기록이 성과지표에 연동됩니다.</span>
        </div>
      )}

      </Section>
      <Section title={<>4. 평가 방법</>}>
      <table className="f">
        <thead><tr><th>구분</th><th>평가 수단</th><th>주기</th><th>근거 데이터</th><th>반영 비율(%)</th></tr></thead>
        <tbody>
          <tr><td className="c">고객 인식 평가</td><td>고객만족 설문조사서(5점 척도, 14문항 + 동종업체 비교) · 고객 발송 또는 품질팀 자체점검</td><td className="c">연 1회</td><td>고객 응답 설문지</td><td style={{ width: 110 }}><NumIn disabled={off} label="설문 반영 비율" value={doc.cfg.ws} onChange={(v) => update((d) => { d.cfg.ws = v ?? 0 })} /></td></tr>
          <tr><td className="c">객관적 실적 평가</td><td>고객만족 월 성과지표(6개 지표 + 모니터링 항목)</td><td className="c">매월</td><td>검사·출하·4M·고객 통지 기록 (ERP 연동)</td><td><NumIn disabled={off} label="성과지표 반영 비율" value={doc.cfg.wk} onChange={(v) => update((d) => { d.cfg.wk = v ?? 0 })} /></td></tr>
        </tbody>
      </table>
      <p className="hint">설문 구분이 ‘자체점검’인 고객사는 설문 회신이 어려운 원청·1차사로서, 품질팀이 월 성과지표와 고객 제공 자료를 근거로 고객 관점에서 점검한 결과를 설문 점수로 반영한다.</p>
      <p className="hint">종합점수 = 설문 환산점수 × {doc.cfg.ws}% + 성과지표 연평균 점수 × {doc.cfg.wk}% (비율 합계 {(Number(doc.cfg.ws) || 0) + (Number(doc.cfg.wk) || 0)}%) · 설문 환산: 1점=20 · 2점=40 · 3점=60 · 4점=80 · 5점=100</p>
      <table className="f" style={{ marginTop: 8 }}>
        <thead><tr><th>부문</th>{CATS.map((c) => <th key={c.k}>{c.n}</th>)}<th>합계</th></tr></thead>
        <tbody>
          <tr><td className="c">부문 가중치(%)</td>{CATS.map((c) => <td key={c.k}><NumIn disabled={off} label={`${c.n} 가중치`} value={doc.cfg.cw[c.k]} onChange={(v) => update((d) => { d.cfg.cw[c.k] = v ?? 0 })} /></td>)}<td className={cn('r', cwTotal !== 100 && 'bad')}>{cwTotal}</td></tr>
          <tr><td className="c">평가 범위</td><td className="small">제품 품질, 문제 대응, 시정조치 유효성, 품질 증빙</td><td className="small">납기 준수, 납품 정확성, 긴급 대응</td><td className="small">의사소통, 4M 변경 통보, 요구사항 반영</td><td className="small">가격, 기술 대응, 종합 만족, 거래 의향, 고객라인 영향</td><td /></tr>
        </tbody>
      </table>

      </Section>
      <Section title={<>5. 목표</>}>
      <div className="scroll">
        <table className="f">
          <thead><tr><th>구분</th><th>전사 종합점수</th>{IND.map((x) => <th key={x.k}>{x.n}</th>)}</tr></thead>
          <tbody>
            <tr><td className="c">목표(%)</td><td><NumIn disabled={off} label="전사 목표" value={doc.cfg.target} onChange={(v) => update((d) => { d.cfg.target = v ?? 0 })} /></td>{IND.map((x) => <td key={x.k}><NumIn disabled={off} label={`${x.n} 목표`} value={doc.cfg.indT[x.k]} onChange={(v) => update((d) => { d.cfg.indT[x.k] = v ?? 0 })} /></td>)}</tr>
            <tr><td className="c">목표 등급</td><td className="c"><GradeBadge v={doc.cfg.target} /></td>{IND.map((x) => <td key={x.k} className="c"><GradeBadge v={doc.cfg.indT[x.k]} /></td>)}</tr>
          </tbody>
        </table>
      </div>

      </Section>
      <Section title={<>6. 추진 일정</>}>
      {canEdit && <p className="hint cs-noprint">월 칸을 누르면 일정이 표시·해제됩니다.</p>}
      <div className="scroll">
        <table className="f gantt">
          <thead><tr><th>추진 항목</th><th>담당</th>{MONTHS.map((m) => <th key={m}>{m}</th>)}{canEdit && <th className="cs-noprint" />}</tr></thead>
          <tbody>
            {plan.sched.map((s, i) => (
              <tr key={i}>
                <td style={{ minWidth: 230 }}><TextIn disabled={off} value={s.t} onChange={(v) => setPlan((p) => { p.sched[i].t = v })} /></td>
                <td style={{ minWidth: 120 }}><TextIn disabled={off} value={s.o} onChange={(v) => setPlan((p) => { p.sched[i].o = v })} /></td>
                {s.m.map((on, m) => (
                  <td key={m} className={cn('m', on && 'on')} onClick={off ? undefined : () => setPlan((p) => { p.sched[i].m[m] = !p.sched[i].m[m] })}><span /></td>
                ))}
                {canEdit && <td className="cs-noprint"><button type="button" className={cn(BTN_SM, BTN_DANGER)} aria-label="일정 삭제" onClick={() => setPlan((p) => { p.sched.splice(i, 1) })}><Trash2 className="size-3.5" /></button></td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {canEdit && <div className="cs-noprint mt-2"><button type="button" className={BTN_SM} onClick={() => setPlan((p) => { p.sched.push({ t: '', o: '', m: Array(12).fill(false) }) })}><Plus className="size-3.5" />일정 추가</button></div>}

      </Section>
      <Section title={<>7. 설문 배포·회수 방법</>}>
      <TextIn disabled={off} value={plan.method} onChange={(v) => setPlan((p) => { p.method = v })} />
      </Section>
      <Section title={<>8. 역할 및 책임</>}>
      <table className="f">
        <thead><tr><th style={{ width: 150 }}>구분</th><th>역할</th></tr></thead>
        <tbody>
          {plan.roles.map((r, i) => (
            <tr key={i}>
              <td><TextIn disabled={off} value={r.r} onChange={(v) => setPlan((p) => { p.roles[i].r = v })} /></td>
              <td><TextIn disabled={off} value={r.d} onChange={(v) => setPlan((p) => { p.roles[i].d = v })} /></td>
            </tr>
          ))}
        </tbody>
      </table>
      </Section>
      <Section title={<>9. 등급 기준 및 조치 기준</>}>
      <p className="hint" style={{ fontWeight: 600 }}>※ WR-COP-0302 부표1. 고객 만족 성과지표에 준함</p>
      <div className="scroll">
        <table className="f">
          <thead><tr><th>등급</th><th>A</th><th>B</th><th>C</th><th>D</th><th>E</th><th>F</th></tr></thead>
          <tbody>
            <tr><td className="c">점수(%)</td><td className="c">95 이상</td><td className="c">90~94</td><td className="c">85~89</td><td className="c">80~84</td><td className="c">70~79</td><td className="c">70 미만</td></tr>
            <tr><td className="c">조치</td><td className="small">유지 관리</td><td className="small">불만사항 관리 및 관련부서 대책 접수</td><td className="small" colSpan={4}>불만사항 대책 수립, 고객 이탈 방지 대책, 해당·관련 부서 시정조치 요구 및 개선대책 요청</td></tr>
          </tbody>
        </table>
      </div>
      </Section>
    </div>
  )
}
