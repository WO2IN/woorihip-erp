'use client'

import { createContext, Fragment, useContext, useLayoutEffect, useRef, type ReactNode } from 'react'
import { CLM, PA_T } from '@/lib/iatf/data'
import { autoOFI, autoOpinion, deptRows } from '@/lib/iatf/forms'
import { IATF_LOGO } from '@/lib/iatf/logo'
import {
  aTitle, fd, fStat, gradeOf, isCar, paMax, paScored, paSum, stats, typesTxt,
  type Audit, type DocKey, type IatfState,
} from '@/lib/iatf/model'

/**
 * 내부심사 서식(A4) 8종. 노란 칸(.ce)은 contentEditable, □/■(.ck)는 눌러서 바꾸는 칸이다.
 * 입력·클릭이 어디에 저장되는지(심사 기준 경로)는 form-doc.tsx 가 handlers 로 넘겨 준다.
 */
export type FormHandlers = {
  onText: (path: string, text: string) => void
  onCheck: (path: string) => void
  onRadio: (path: string, value: string) => void
  onImage: (path: string) => void
}

const HandlersContext = createContext<FormHandlers | null>(null)

function useHandlers() {
  const value = useContext(HandlersContext)
  if (!value) throw new Error('FormBody 안에서만 쓸 수 있습니다.')
  return value
}

/**
 * 글자를 직접 치는 칸. 입력 중에 다시 그리면 커서가 튀므로, 칸에 커서가 있을 때는 화면 글자를 건드리지 않고
 * 다른 곳에서 값이 바뀌었을 때(칸 밖)만 새 값으로 맞춘다.
 */
function useEditable(path: string, value: unknown) {
  const { onText } = useHandlers()
  const ref = useRef<HTMLElement>(null)
  const text = value == null ? '' : String(value)
  // 처음 글자는 children 으로 한 번만 넣고(React 가 이후엔 건드리지 않음), 바뀐 값은 아래 effect 가 맞춘다.
  const initial = useRef(text).current
  useLayoutEffect(() => {
    const el = ref.current
    if (el && el.textContent !== text && document.activeElement !== el) el.textContent = text
  }, [text])
  return {
    ref,
    initial,
    onInput: (event: React.FormEvent<HTMLElement>) => onText(path, event.currentTarget.innerText.replace(/\n$/, '')),
  }
}

function Ce({ p, v, cls = '' }: { p: string; v: unknown; cls?: string }) {
  const { ref, initial, onInput } = useEditable(p, v)
  return <div ref={ref as React.RefObject<HTMLDivElement>} className={`ce ${cls}`.trim()} contentEditable suppressContentEditableWarning onInput={onInput}>{initial}</div>
}

function Cei({ p, v }: { p: string; v: unknown }) {
  const { ref, initial, onInput } = useEditable(p, v)
  return <span ref={ref as React.RefObject<HTMLSpanElement>} className="ce i" contentEditable suppressContentEditableWarning onInput={onInput}>{initial}</span>
}

function Ck({ p, v, l }: { p: string; v: unknown; l: string }) {
  const { onCheck } = useHandlers()
  return <span className="ck" onClick={() => onCheck(p)}>{v ? '■' : '□'} {l}</span>
}

function Rd({ p, cur, val, l }: { p: string; cur: unknown; val: string; l?: string }) {
  const { onRadio } = useHandlers()
  return <span className="ck" onClick={() => onRadio(p, val)}>{cur === val ? '■' : '□'} {l || val}</span>
}

function Img({ p, src, alt, empty }: { p: string; src?: string; alt: string; empty: string }) {
  const { onImage } = useHandlers()
  return <div className="imgbox" onClick={() => onImage(p)}>{src ? <img src={src} alt={alt} /> : <span>{empty}</span>}</div>
}

/** 열 너비. 빈 문자열은 남는 너비. */
function Cols({ w }: { w: string[] }) {
  return <colgroup>{w.map((x, i) => <col key={i} style={x ? { width: x } : undefined} />)}</colgroup>
}

const SP = ' '
const period = (a: Audit) => {
  if (!a.from) return '20 .   .   . ~ 20 .   .   . (   일간)'
  const n = a.to ? Math.round((new Date(a.to).getTime() - new Date(a.from).getTime()) / 864e5) + 1 : 1
  return `${fd(a.from)} ~ ${fd(a.to || a.from)} (${n}일간)`
}
const teamTxt = (a: Audit) => {
  const L = a.team.filter((t) => t.name)
  return { lead: L.filter((t) => t.role === '심사팀장').map((t) => t.name).join(', '), aud: L.filter((t) => t.role !== '심사팀장').map((t) => t.name).join(', ') }
}

/** 서식 하나(또는 여러 장). carIdx 가 있으면 CAR 서식은 그 부적합 한 건만 그린다. */
export function FormBody({ S, a, k, carIdx = null, handlers }: { S: IatfState; a: Audit; k: DocKey; carIdx?: number | null; handlers: FormHandlers }) {
  const forms = S.settings.forms
  const fno = (fk: DocKey) => `${forms[fk]} (${S.settings.rev})`

  const hdr = (title: string, fk: DocKey) => (
    <table className="f hd">
      <Cols w={['28mm', '', '8mm', '17mm', '17mm', '17mm']} />
      <tbody>
        <tr>
          <td rowSpan={2} className="c"><img src={IATF_LOGO} alt="WOORI" style={{ width: '24mm' }} /></td>
          <td rowSpan={2} className="ttl">{title}<span className="fno">{fno(fk)}</span></td>
          <td rowSpan={2} className="ap" style={{ width: '8mm' }}>결<br />재</td>
          <td className="ap">작 성</td><td className="ap">검 토</td><td className="ap">승 인</td>
        </tr>
        <tr><td className="sg" /><td className="sg" /><td className="sg" /></tr>
      </tbody>
    </table>
  )
  const page = (fk: DocKey, inner: ReactNode, key?: string | number) => (
    <div className="page" key={key}>
      <div className="body">{inner}</div>
      <div className="pf"><span>{fno(fk)}</span><span>{S.settings.company}</span></div>
    </div>
  )

  function dPlan() {
    const keys = ['date', 'time', 'dept', 'item', 'cl', 'shift', 'aud', 'note'] as const
    return page('plan', <>
      {hdr('내부심사 계획서', 'plan')}
      <table className="f"><Cols w={['24mm', '', '24mm', '44mm']} /><tbody>
        <tr><th>심사명</th><td>{aTitle(a)}</td><th>계획 수립일</th><td>{fd(a.planDate)}</td></tr>
        <tr><th>심사구분</th><td colSpan={3}><Rd p="kind" cur={a.kind} val="정기" l="정기심사(연 1회 이상)" />{SP}<Rd p="kind" cur={a.kind} val="특별" l="특별심사" /> (사유 : <Cei p="reason" v={a.reason} />)</td></tr>
        <tr><th>심사유형</th><td colSpan={3}><Ck p="types.sys" v={a.types.sys} l="시스템심사(9.2.2.2)" />{SP}<Ck p="types.proc" v={a.types.proc} l="제조공정심사(9.2.2.3)" />{SP}<Ck p="types.prod" v={a.types.prod} l="제품심사(9.2.2.4)" /></td></tr>
        <tr><th>심사기간</th><td>{period(a)}</td><th>심사장소</th><td><Cei p="place" v={a.place} /></td></tr>
        <tr><th>심사목적</th><td colSpan={3}><Ce p="purpose" v={a.purpose} /></td></tr>
        <tr><th>심사범위</th><td colSpan={3}>대상 프로세스 : <Cei p="scopeProc" v={a.scopeProc || a.checks.map((c) => c.name).join(', ')} /><br />대상 라인·교대조 : <Ck p="shift.day" v={a.shift.day} l="주간" />{SP}<Ck p="shift.night" v={a.shift.night} l="야간" />{SP}&nbsp; 대상 제품군 : <Cei p="product" v={a.product} /></td></tr>
        <tr><th>심사기준</th><td colSpan={3}><Ck p="crit.iatf" v={a.crit.iatf} l="IATF 16949:2016" />{SP}<Ck p="crit.iso9001" v={a.crit.iso9001} l="ISO 9001:2015" />{SP}<Ck p="crit.iso14001" v={a.crit.iso14001} l="ISO 14001:2015" />{SP}<Ck p="crit.csr" v={a.crit.csr} l="고객지정요구사항(CSR" /> : <Cei p="crit.csrName" v={a.crit.csrName} />)<br /><Ck p="crit.manual" v={a.crit.manual} l="품질매뉴얼·절차서" />{SP}<Ck p="crit.std" v={a.crit.std} l="관리계획서·작업표준서·공정체크시트·검사기준서" /></td></tr>
        <tr><th>우선 반영사항<br />(부표1)</th><td colSpan={3}><Ck p="prio.prev" v={a.prio.prev} l="전년도 내부·외부 심사 지적" />{SP}<Ck p="prio.claim" v={a.prio.claim} l="고객불만" />{SP}<Ck p="prio.kpi" v={a.prio.kpi} l="KPI 미달(WR-MP-0101)" />{SP}<Ck p="prio.risk" v={a.prio.risk} l="리스크 A등급(WR-MP-0104)" /><br />내용 : <Ce p="prio.txt" v={a.prio.txt} /></td></tr>
      </tbody></table>
      <table className="f"><Cols w={['18mm', '24mm', '22mm', '30mm', '', '16mm']} /><tbody>
        <tr><th>구 분</th><th>성 명</th><th>소속 부서</th><th>자격유형<br />(시스템/공정/제품)</th><th>담당 심사 부서·프로세스</th><th>독립성</th></tr>
        {a.team.map((t, i) => (
          <tr key={i}><th>{t.role}</th><td><Cei p={`team.${i}.name`} v={t.name} /></td><td><Cei p={`team.${i}.dept`} v={t.dept} /></td><td><Cei p={`team.${i}.qual`} v={t.qual} /></td><td><Cei p={`team.${i}.scope`} v={t.scope} /></td><td className="c"><Ck p={`team.${i}.ind`} v={t.ind} l="확인" /></td></tr>
        ))}
        <tr><td colSpan={6} style={{ fontSize: '8pt' }}>※ 팀장 포함 2인 이상 편성, &lt;부표2&gt;에 따라 자격 부여된 자에 한함. 심사원은 자기 부서 업무를 심사하지 않음 (IATF 16949 9.2.2.1)</td></tr>
      </tbody></table>
      <table className="f"><Cols w={['19mm', '20mm', '18mm', '', '20mm', '12mm', '18mm', '16mm']} />
        <thead><tr><th>일 자</th><th>시 간</th><th>피심사 부서</th><th>프로세스 / 심사 항목</th><th>IATF 조항</th><th>교대조</th><th>심사원</th><th>비 고</th></tr></thead>
        <tbody>
          {(a.sched.length ? a.sched : Array.from({ length: 8 }, () => null)).map((r, i) => (
            <tr key={i}>{keys.map((key) => <td key={key} style={{ fontSize: '8.5pt' }}>{r ? <Ce p={`sched.${i}.${key}`} v={r[key]} /> : null}</td>)}</tr>
          ))}
        </tbody></table>
      <table className="f"><Cols w={['30mm', '']} /><tbody>
        <tr><th>표준류 적합성 점검</th><td><Ck p="stdChk.cp" v={a.stdChk.cp} l="관리계획서" />{SP}<Ck p="stdChk.ws" v={a.stdChk.ws} l="작업표준서" />{SP}<Ck p="stdChk.pc" v={a.stdChk.pc} l="공정체크시트" />{SP}<Ck p="stdChk.ib" v={a.stdChk.ib} l="검사기준서" /> 간 일치성 점검 포함 (연 1회 이상)</td></tr>
        <tr><th>배포처</th><td><Ck p="dist.ceo" v={a.dist.ceo} l="대표이사" />{SP}<Ck p="dist.q" v={a.dist.q} l="품질팀" />{SP}<Ck p="dist.p" v={a.dist.p} l="생산팀" />{SP}<Ck p="dist.s" v={a.dist.s} l="영업팀" />{SP}<Ck p="dist.m" v={a.dist.m} l="관리팀" /> ( <Cei p="dist.etc" v={a.dist.etc} /> )</td></tr>
      </tbody></table>
    </>)
  }

  function infoBlock(extra?: ReactNode) {
    const t = teamTxt(a)
    return (
      <table className="f"><Cols w={['22mm', '', '22mm', '']} /><tbody>
        <tr><th>심사명</th><td>{aTitle(a)}</td><th>심사일자</th><td>{period(a)}</td></tr>
        <tr><th>심사팀</th><td colSpan={3}>팀장 : {t.lead} &nbsp;/&nbsp; 심사원 : {t.aud}</td></tr>
        <tr><th>평가방법</th><td colSpan={3} style={{ fontSize: '8.5pt' }}>{extra || <>YES : 적합 &nbsp; NO : 부적합 &nbsp; # : 관찰사항 및 개선필요 &nbsp; N/A : 평가제외(해당없음)</>}</td></tr>
      </tbody></table>
    )
  }

  function dCS() {
    if (!a.checks.length) return page('cs', <>{hdr('내부심사 점검 Check Sheet', 'cs')}<p>② 대상·일정 탭에서 체크시트를 자동생성하세요.</p></>)
    return page('cs', <>
      {hdr('내부심사 점검 Check Sheet', 'cs')}
      {infoBlock('적합 / 부적합 란에 ✓ 표시, 비고 : # 관찰사항 및 개선필요, N/A 평가제외')}
      <table className="f"><Cols w={['9mm', '18mm', '', '40mm', '11mm', '11mm', '20mm']} />
        <thead><tr><th>No</th><th>IATF 조항</th><th>세부 감사 항목</th><th>점검 내용(Check Point)</th><th>적합</th><th>부적합</th><th>비고</th></tr></thead>
        <tbody>
          {a.checks.map((g, gi) => (
            <Fragment key={gi}>
              <tr><th colSpan={7} style={{ textAlign: 'left', background: '#dfe6f3' }}>{g.name} &nbsp;|&nbsp; {g.no || '문서번호 미등록'} &nbsp;|&nbsp; 피심사부서 : {g.dept}</th></tr>
              {g.items.map((i, k2) => (
                <tr key={k2}><td className="c">{k2 + 1}</td><td className="c">{i.cl}</td><td>{i.q}</td><td style={{ fontSize: '8pt' }}>{CLM[i.cl]?.t || ''}</td><td className="c">□</td><td className="c">□</td><td /></tr>
              ))}
            </Fragment>
          ))}
        </tbody></table>
    </>)
  }

  function dCK() {
    if (!a.checks.length) return page('ck', <>{hdr('내부 심사 점검표', 'ck')}<p>② 대상·일정 탭에서 점검표를 자동생성하세요.</p></>)
    const s = stats(a)
    return page('ck', <>
      {hdr('내부 심사 점검표', 'ck')}
      {infoBlock()}
      <table className="f"><Cols w={['24mm', '19mm', '18mm', '', '12mm', '48mm']} />
        <thead><tr><th>문서명</th><th>문서 NO</th><th>IATF 조항</th><th>세부 감사 항목</th><th>평가</th><th>점검 내용</th></tr></thead>
        <tbody>
          {a.checks.map((g, gi) => g.items.map((i, ii) => (
            <tr key={`${gi}.${ii}`}>
              {ii === 0 && <><td rowSpan={g.items.length} className="c" style={{ fontWeight: 700 }}>{g.name}</td><td rowSpan={g.items.length} className="c" style={{ fontSize: '8pt' }}>{g.no || '-'}</td></>}
              <td className="c">{i.cl}</td><td>{i.q}</td>
              <td className="c" style={{ fontWeight: 700, color: i.ev === 'NO' ? '#c62828' : undefined }}>{i.ev}</td>
              <td style={{ fontSize: '8.5pt' }}><Ce p={`checks.${gi}.items.${ii}.res`} v={i.res} /></td>
            </tr>
          )))}
          <tr><th colSpan={4}>평가 집계</th><td colSpan={2}>YES {s.y} · NO {s.n} · # {s.o} · N/A {s.na} &nbsp; (적합률 {s.rate ?? '-'}%)</td></tr>
        </tbody></table>
    </>)
  }

  function dPA() {
    const tot = paSum(a)
    const t = teamTxt(a)
    return page('pa', <>
      {hdr('공정·제품 심사 점검표', 'pa')}
      <table className="f"><Cols w={['22mm', '', '22mm', '']} /><tbody>
        <tr><th>심사공정</th><td><Cei p="pa.line" v={a.pa.line} /></td><th>심사제품</th><td><Cei p="pa.product" v={a.pa.product} /></td></tr>
        <tr><th>심사일자</th><td>{period(a)}</td><th>심사팀</th><td>{[t.lead, t.aud].filter(Boolean).join(' / ')}</td></tr>
        <tr><th>평가방법</th><td colSpan={3}>표준관리(30) / 단위공정평가(30) / 제품평가(40) : <b>{tot}점</b> {paScored(a) ? `(판정 ${gradeOf(S, tot)} · A≥${S.settings.grade[0]}, B≥${S.settings.grade[1]}, C≥${S.settings.grade[2]})` : ''}</td></tr>
      </tbody></table>
      <table className="f"><Cols w={['22mm', '', '11mm', '11mm', '52mm']} />
        <thead><tr><th>구분</th><th>공정 감사 항목</th><th>배점</th><th>득점</th><th>현상 및 문제점</th></tr></thead>
        <tbody>
          {PA_T.map(([sec]) => {
            const L = a.pa.items.map((i, k2) => ({ i, k: k2 })).filter((x) => x.i.sec === sec)
            return (
              <Fragment key={sec}>
                {L.map(({ i, k: k2 }, j) => (
                  <tr key={k2}>
                    {j === 0 && <td rowSpan={L.length} className="c" style={{ fontWeight: 700 }}>{sec}<br />({paMax(a, sec)})</td>}
                    <td>{j + 1}. {i.q}</td><td className="c">{i.max}</td><td className="c">{i.sc}</td>
                    <td style={{ fontSize: '8.5pt' }}><Ce p={`pa.items.${k2}.note`} v={i.note} /></td>
                  </tr>
                ))}
                <tr><th colSpan={2} style={{ textAlign: 'right' }}>소계</th><td className="c">{paMax(a, sec)}</td><td className="c"><b>{paSum(a, sec)}</b></td><td /></tr>
              </Fragment>
            )
          })}
          <tr><th colSpan={2} style={{ textAlign: 'right' }}>합 계</th><td className="c">{paMax(a)}</td><td className="c"><b>{tot}</b></td><td /></tr>
        </tbody></table>
    </>)
  }

  function dRes() {
    const R = deptRows(a)
    const C = a.finds.filter(isCar)
    const t = teamTxt(a)
    const sum = (key: 'maj' | 'min' | 'obs' | 'ofi') => R.reduce((s, r) => s + r[key], 0)
    return page('res', <>
      {hdr('내부심사 결과보고서', 'res')}
      <table className="f"><Cols w={['22mm', '', '22mm', '']} /><tbody>
        <tr><th>심사명</th><td>{aTitle(a)}</td><th>심사일자</th><td>{period(a)}</td></tr>
        <tr><th>심사유형</th><td><Ck p="types.sys" v={a.types.sys} l="시스템" />{SP}<Ck p="types.proc" v={a.types.proc} l="제조공정" />{SP}<Ck p="types.prod" v={a.types.prod} l="제품" /></td><th>심사구분</th><td><Rd p="kind" cur={a.kind} val="정기" />{SP}<Rd p="kind" cur={a.kind} val="특별" /></td></tr>
        <tr><th>피심사 부서</th><td colSpan={3}>{R.map((r) => r.d).join(', ')}</td></tr>
        <tr><th>심사팀</th><td colSpan={3}>팀장 : {t.lead} &nbsp; 심사원 : {t.aud}</td></tr>
        <tr><th>심사기준</th><td colSpan={3}>IATF 16949:2016 / ISO 9001:2015 / 고객지정요구사항(CSR) / 품질매뉴얼 및 사내 표준</td></tr>
      </tbody></table>
      <table className="f"><tbody>
        <tr><th>피심사 부서</th><th>중부적합</th><th>경부적합</th><th>관찰사항</th><th>개선기회(OFI)</th><th>계</th><th>피심사 팀장 동의</th></tr>
        {R.map((r, i) => (
          <tr key={i}><td className="c">{r.d}</td><td className="c">{r.maj}</td><td className="c">{r.min}</td><td className="c">{r.obs}</td><td className="c">{r.ofi}</td><td className="c"><b>{r.maj + r.min + r.obs + r.ofi}</b></td><td className="c" style={{ color: '#888' }}>(서명)</td></tr>
        ))}
        <tr><th>합 계</th><td className="c"><b>{sum('maj')}</b></td><td className="c"><b>{sum('min')}</b></td><td className="c"><b>{sum('obs')}</b></td><td className="c"><b>{sum('ofi')}</b></td><td className="c"><b>{sum('maj') + sum('min') + sum('obs') + sum('ofi')}</b></td><td /></tr>
      </tbody></table>
      <table className="f"><Cols w={['8mm', '16mm', '15mm', '', '12mm', '22mm', '22mm']} />
        <thead><tr><th>NO</th><th>피심사 부서</th><th>조항</th><th>지적 내용 (요구사항 / 객관적 증거)</th><th>등급</th><th>CAR No.</th><th>완료 예정일</th></tr></thead>
        <tbody>
          {(C.length ? C : [null, null, null]).map((f, i) => (
            <tr key={i}>
              <td className="c">{i + 1}</td><td className="c">{f?.dept}</td><td className="c">{f?.cl}</td>
              <td style={{ fontSize: '7.8pt', lineHeight: 1.3 }}>{f?.req ? <><b>요구사항</b> {f.req}<br /><b>증거</b> {f.txt}</> : null}</td>
              <td className="c">{(f?.grade || '').replace('부적합', '')}</td><td className="c" style={{ fontSize: '8pt' }}>{f?.carNo}</td><td className="c">{f ? f.plan || f.due : ''}</td>
            </tr>
          ))}
        </tbody></table>
      <table className="f"><Cols w={['26mm', '']} /><tbody>
        <tr><th>우수 사항</th><td><Ce p="good" v={a.good} /></td></tr>
        <tr><th>개선 기회<br />(OFI)</th><td><Ce p="ofi" v={a.ofi || autoOFI(a)} /></td></tr>
        <tr><th>종합 소견<br />(시스템 효과성)</th><td><Ce p="opinion" v={a.opinion || autoOpinion(S, a)} /></td></tr>
        <tr><th>경영검토 반영</th><td><Ck p="mr.on" v={a.mr.on} l="내부심사 결과 및 심사 프로그램 효과성을 경영검토 입력으로 상정" /> (상정 예정월 : <Cei p="mr.month" v={a.mr.month} /> 월)</td></tr>
        <tr><th>첨 부</th><td><Ck p="attach.plan" v={a.attach.plan} l="심사계획서" />{SP}<Ck p="attach.cs" v={a.attach.cs} l="프로세스·제품 심사체크시트" />{SP}<Ck p="attach.car" v={a.attach.car} l="감사부적합보고서" />{SP}<Ck p="attach.att" v={a.attach.att} l="시작·종료회의 명단" /></td></tr>
      </tbody></table>
    </>)
  }

  function dCar() {
    const L = a.finds.map((f, i) => ({ f, i })).filter((x) => isCar(x.f))
    if (!L.length) return page('car', <>{hdr('감사 부적합 보고서 (CAR)', 'car')}<p>발행된 CAR이 없습니다. (중부적합·경부적합 등록 시 자동 발행)</p></>)
    const only = carIdx != null ? L.filter((x) => x.i === carIdx) : L
    return <>{(only.length ? only : L).map(({ f, i }) => {
      const p = `finds.${i}`
      return page('car', <>
        {hdr('감사 부적합 보고서 (CAR)', 'car')}
        <table className="f"><Cols w={['24mm', '', '22mm', '']} /><tbody>
          <tr><th>CAR No.</th><td><Cei p={`${p}.carNo`} v={f.carNo} /></td><th>발행일</th><td><Cei p={`${p}.issue`} v={f.issue} /></td></tr>
          <tr><th>피심사 부서</th><td><Cei p={`${p}.dept`} v={f.dept} /></td><th>심사원</th><td><Cei p={`${p}.aud`} v={f.aud} /></td></tr>
          <tr><th>IATF 조항</th><td><Cei p={`${p}.cl`} v={f.cl} /> <span style={{ fontSize: '8pt' }}>{CLM[f.cl]?.t || ''}</span></td><th>등 급</th><td><Rd p={`${p}.grade`} cur={f.grade} val="중부적합" />{SP}<Rd p={`${p}.grade`} cur={f.grade} val="경부적합" /></td></tr>
          <tr><th>요구사항</th><td colSpan={3}><Ce p={`${p}.req`} v={f.req} /></td></tr>
          <tr><th>부적합 내용<br />(객관적 증거)</th><td colSpan={3}><Ce p={`${p}.txt`} v={f.txt} cls="tall" /></td></tr>
          <tr><th>회신 기한</th><td><Cei p={`${p}.due`} v={f.due} /></td><th>피심사 팀장<br />확인</th><td style={{ color: '#888' }}>(서명)</td></tr>
        </tbody></table>
        <table className="f"><Cols w={['28mm', '', '20mm', '28mm']} /><tbody>
          <tr><th>① 현상 파악 및<br />봉쇄(즉시) 조치</th><td colSpan={3}><Ce p={`${p}.contain`} v={f.contain} cls="tall" /></td></tr>
          <tr><th>② 근본원인 분석</th><td colSpan={3}>발생원인 (Why 1 → 5) :<Ce p={`${p}.why`} v={f.why} cls="tall" />유출원인 :<Ce p={`${p}.esc`} v={f.esc} /></td></tr>
          <tr><th>③ 재발방지 대책</th><td colSpan={3}><Ce p={`${p}.action`} v={f.action} cls="tall" /></td></tr>
          <tr><th>담당자</th><td><Cei p={`${p}.owner`} v={f.owner} /></td><th>완료 예정일</th><td><Cei p={`${p}.plan`} v={f.plan} /></td></tr>
          <tr><th>④ 수평전개</th><td colSpan={3}><Rd p={`${p}.horiz`} cur={f.horiz} val="none" l="해당 없음" />{SP}<Rd p={`${p}.horiz`} cur={f.horiz} val="yes" l="해당" /> (대상 라인·제품 : <Cei p={`${p}.horizT`} v={f.horizT} />)</td></tr>
          <tr><th>⑤ 관련 문서 개정</th><td colSpan={3}><Ck p={`${p}.docs.pfmea`} v={f.docs.pfmea} l="PFMEA" />{SP}<Ck p={`${p}.docs.cp`} v={f.docs.cp} l="관리계획서" />{SP}<Ck p={`${p}.docs.ws`} v={f.docs.ws} l="작업표준서" />{SP}<Ck p={`${p}.docs.ib`} v={f.docs.ib} l="검사기준서" />{SP}<Ck p={`${p}.docs.etc`} v={f.docs.etc} l="기타" />( <Cei p={`${p}.docsEtc`} v={f.docsEtc} /> ) 개정일 : <Cei p={`${p}.revDate`} v={f.revDate} /></td></tr>
          <tr><th>작 성</th><td colSpan={3}>부서 : <Cei p={`${p}.wDept`} v={f.wDept} /> &nbsp; 성명 : <Cei p={`${p}.wName`} v={f.wName} /> (서명) &nbsp; 일자 : <Cei p={`${p}.wDate`} v={f.wDate} /></td></tr>
        </tbody></table>
        <table className="f"><Cols w={['28mm', '', '20mm', '28mm']} /><tbody>
          <tr><th>⑥ 조치 결과 확인</th><td colSpan={3}><Ce p={`${p}.result`} v={f.result} cls="tall" /></td></tr>
          <tr><th>⑦ 유효성 판정</th><td><Rd p={`${p}.eff`} cur={f.eff} val="유효" l="유효 (종결)" />{SP}<Rd p={`${p}.eff`} cur={f.eff} val="미흡" l="미흡 → CAR 재발행" /> (No. <Cei p={`${p}.reNo`} v={f.reNo} />)</td><th>확인일</th><td><Cei p={`${p}.chkDate`} v={f.chkDate} /></td></tr>
          <tr><th>확인자</th><td>품질팀 : &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;(서명)</td><th>승 인</th><td>팀장 : &nbsp;&nbsp;&nbsp;&nbsp;(서명)</td></tr>
        </tbody></table>
      </>, i)
    })}</>
  }

  function dAtt() {
    return page('att', <>
      {hdr('시작 · 종료회의 참석자 명단', 'att')}
      <table className="f"><Cols w={['24mm', '', '24mm', '']} /><tbody>
        <tr><th>심사명</th><td>{aTitle(a)}</td><th>심사유형</th><td><Ck p="types.sys" v={a.types.sys} l="시스템" />{SP}<Ck p="types.proc" v={a.types.proc} l="제조공정" />{SP}<Ck p="types.prod" v={a.types.prod} l="제품" /></td></tr>
        <tr><th>시작회의 일시</th><td><Cei p="meet.start" v={a.meet.start} /></td><th>종료회의 일시</th><td><Cei p="meet.end" v={a.meet.end} /></td></tr>
        <tr><th>장 소</th><td><Cei p="meet.place" v={a.meet.place} /></td><th>주 관</th><td>품질팀</td></tr>
        <tr><th>회의 내용</th><td colSpan={3} style={{ fontSize: '8.5pt' }}>시작회의 : 심사 목적·범위·기준·일정·방법 및 심사원 소개, 피심사 부서 협조사항 확인<br />종료회의 : 심사 결과 발표, 부적합 사항 확인·동의, 시정조치 회신 기한 협의</td></tr>
        <tr><th>주요 협의사항</th><td colSpan={3}><Ce p="meet.notes" v={a.meet.notes} cls="tall" /></td></tr>
      </tbody></table>
      <table className="f"><Cols w={['10mm', '', '24mm', '32mm', '28mm', '28mm']} /><tbody>
        <tr><th>NO</th><th>부 서</th><th>직 책</th><th>성 명</th><th>시작회의 서명</th><th>종료회의 서명</th></tr>
        {a.attendees.map((r, i) => (
          <tr key={i} style={{ height: '9mm' }}><td className="c">{i + 1}</td><td><Cei p={`attendees.${i}.dept`} v={r.dept} /></td><td><Cei p={`attendees.${i}.pos`} v={r.pos} /></td><td><Cei p={`attendees.${i}.name`} v={r.name} /></td><td /><td /></tr>
        ))}
      </tbody></table>
    </>)
  }

  function dCeoMain() {
    const C = a.finds.filter(isCar)
    const s = stats(a)
    const t = teamTxt(a)
    const procs = a.checks.map((g) => ({ n: g.name, c: C.filter((f) => (f.key && f.key.startsWith(`${g.pid}|`)) || (!f.key && f.proc && f.proc.startsWith(`${g.no} `) && g.no)).length }))
    const half = Math.ceil(procs.length / 2)
    const cols = [procs.slice(0, half), procs.slice(half)]
    const D = S.settings.depts.map((d) => ({ d, n: C.filter((f) => f.dept === d).length }))
    const mx = Math.max(5, ...D.map((x) => x.n))
    const closed = C.filter((f) => f.eff === '유효').length
    const dots = [0, 1, 2, 3, 4, 5]
    return <>
      {page('ceo', <>
        {hdr(`${a.year}년 내부심사 보고서`, 'ceo')}
        <table className="f"><Cols w={['24mm', '', '22mm', '']} /><tbody>
          <tr><th>관련 규격</th><td>IATF 16949 품질경영시스템</td><th>심사 구분</th><td>{a.kind === '정기' ? '■ 정기 □ 수시' : '□ 정기 ■ 수시'}</td></tr>
          <tr><th>심사 기간</th><td>{period(a)}</td><th>특이사항</th><td><Cei p="ceo.special" v={a.ceo.special} /></td></tr>
          <tr><th>심사 팀장</th><td>{t.lead}</td><th>내부심사원</th><td>{t.aud}</td></tr>
          <tr><th>심사결과<br />종합요약</th><td colSpan={3}>
            - 심사 대상 : {a.checks.length}개 프로세스, {s.done}개 점검항목 (유형 : {typesTxt(a)})<br />
            - 점검 결과 : 적합 {s.y} · 부적합 {s.n} · 관찰 {s.o} · 해당없음 {s.na} → 적합률 <b>{s.rate ?? '-'}%</b><br />
            - 부적합 총 <b>{C.length}건</b>(중 {C.filter((f) => f.grade === '중부적합').length} / 경 {C.filter((f) => f.grade === '경부적합').length}) 식별, 해당 부서에 시정조치 요구서(CAR) 발행 — 종결 {closed}건 / 진행 {C.length - closed}건
            {paScored(a) && <><br />- 공정·제품 심사 : 표준관리 {paSum(a, '표준관리')} + 단위공정 {paSum(a, '단위공정평가')} + 제품 {paSum(a, '제품평가')} = <b>{paSum(a)}점</b> (판정 {gradeOf(S, paSum(a))})</>}
          </td></tr>
        </tbody></table>
        <div className="sec">□ 프로세스별 부적합 세부 내역</div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '3mm' }}>
          {cols.map((L, ci) => (
            <table key={ci} className="f" style={{ margin: 0 }}><Cols w={['', '7mm', '7mm', '7mm', '7mm', '7mm', '7mm']} /><tbody>
              <tr><th>프로세스명</th>{dots.map((n) => <th key={n}>{n}</th>)}</tr>
              {L.map((p, pi) => (
                <tr key={pi}><td style={{ fontSize: '8pt' }}>{p.n}</td>{dots.map((n) => <td key={n} className="c dot">{Math.min(p.c, 5) === n ? '●' : ''}</td>)}</tr>
              ))}
            </tbody></table>
          ))}
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4mm', marginTop: '3mm' }}>
          <div>
            <div className="sec" style={{ marginTop: 0 }}>□ 팀별 부적합 건수</div>
            <div className="vb">{D.map((x, i) => <div key={i}><span>{x.n || ''}</span><i style={{ height: `${(x.n / mx) * 100}%` }} /></div>)}</div>
            <div className="vbl">{D.map((x, i) => <span key={i}>{x.d}</span>)}</div>
            <table className="f" style={{ marginTop: '2mm' }}><tbody>
              <tr><th>팀 명</th>{D.map((x, i) => <td key={i} className="c">{x.d}</td>)}<th>계</th></tr>
              <tr><th>건 수</th>{D.map((x, i) => <td key={i} className="c">{x.n}</td>)}<td className="c"><b>{C.length}</b></td></tr>
            </tbody></table>
          </div>
          <div>
            <div className="sec" style={{ marginTop: 0 }}>□ 첨부자료</div>
            <Ce p="ceo.att" v={a.ceo.att || C.map((f, i) => `${i + 1}) ${(f.action || f.txt || '').split('\n')[0]}`).join('\n')} cls="xl" />
            <div className="sec">□ 대표이사 지시사항</div>
            <Ce p="ceo.order" v={a.ceo.order} cls="tall" />
          </div>
        </div>
      </>, 'main')}
      {page('ceo', <>
        <div className="sec" style={{ fontSize: '13pt' }}>□ 개선 현황 총괄 (CAR {C.length}건 · 종결 {closed} · 진행 {C.length - closed})</div>
        <table className="f"><Cols w={['7mm', '19mm', '18mm', '', '', '16mm', '16mm', '13mm']} />
          <thead><tr><th>NO</th><th>관련문서</th><th>부서/조항</th><th>부적합 내용</th><th>개선 내용(재발방지)</th><th>완료일</th><th>담당자</th><th>유효성</th></tr></thead>
          <tbody>
            {(C.length ? C : [null]).map((f, i) => (
              <tr key={i} style={{ fontSize: '8pt' }}>
                <td className="c">{C.length ? i + 1 : ''}</td><td className="c">{(f?.proc || '').split(' ')[0]}</td>
                <td className="c">{f?.dept}{f?.cl ? <><br />{f.cl}</> : null}</td>
                <td>{f?.txt}</td><td>{f?.action}</td><td className="c">{f?.plan}</td><td className="c">{f?.owner}</td>
                <td className="c">{f?.eff ? <>{f.eff}{f.chkDate ? <><br />{f.chkDate}</> : null}</> : '확인 전'}</td>
              </tr>
            ))}
          </tbody></table>
      </>, 'summary')}
    </>
  }

  /** 대표이사 보고서 : 표지 + 본문 + 개선 상세현황 */
  function dCeo() {
    const C = a.finds.map((f, i) => ({ f, i })).filter((x) => isCar(x.f))
    return <>
      <div className="page cover"><div className="body" style={{ display: 'flex', flexDirection: 'column' }}>
        <div style={{ textAlign: 'right', fontSize: '16pt', fontWeight: 700, color: '#16357a', marginTop: '6mm' }}><Cei p="ceo.date" v={a.ceo.date || a.to || ''} /></div>
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center', textAlign: 'center' }}>
          <img src={IATF_LOGO} alt="WOORI" style={{ width: '46mm', marginBottom: '14mm' }} />
          <div style={{ width: '150mm', borderTop: '3px solid #16357a', borderBottom: '1px solid #16357a', padding: '9mm 0' }}>
            <div style={{ fontSize: '30pt', fontWeight: 700, letterSpacing: '3px', color: '#000' }}>{a.year}년 내부심사 보고서</div>
            <div style={{ fontSize: '12pt', marginTop: '4mm', color: '#333' }}>IATF 16949:2016 품질경영시스템 · {typesTxt(a)} 심사</div>
          </div>
          <div style={{ marginTop: '8mm', fontSize: '11pt', color: '#333' }}>{aTitle(a)} &nbsp;|&nbsp; 심사기간 {period(a)}</div>
        </div>
        <table className="f" style={{ width: '120mm', margin: '0 auto 10mm' }}><Cols w={['24mm', '', '', '']} /><tbody>
          <tr><th>날 짜</th><td colSpan={3} className="c">{fd(a.ceo.date || a.to)}</td></tr>
          <tr><th>장 소</th><td colSpan={3} className="c"><Cei p="ceo.place" v={a.ceo.place || a.place} /></td></tr>
          <tr><th rowSpan={2}>승 인</th><th>작 성</th><th>검 토</th><th>승 인</th></tr>
          <tr style={{ height: '18mm' }}><td /><td /><td /></tr>
        </tbody></table>
        <div style={{ textAlign: 'center', fontSize: '13pt', fontWeight: 700, color: '#16357a', marginBottom: '4mm' }}>{S.settings.company}</div>
      </div></div>
      {dCeoMain()}
      {C.map(({ f, i }, n) => {
        const p = `finds.${i}`
        return page('ceo', <>
          <div className="sec" style={{ fontSize: '13pt' }}>□ 개선 상세 현황 ({n + 1}/{C.length})</div>
          <table className="f"><Cols w={['10mm', '26mm', '', '24mm', '24mm', '26mm']} /><tbody>
            <tr><th>NO</th><th>관련문서</th><th>평가공정 / 조항</th><th>계획일자</th><th>완료일자</th><th>담당자</th></tr>
            <tr><td className="c">{n + 1}</td><td className="c">{(f.proc || '').split(' ')[0] || '-'}</td><td className="c">{(f.proc || '').split(' ').slice(1).join(' ')} / {f.cl}</td><td className="c"><Cei p={`${p}.plan`} v={f.plan} /></td><td className="c"><Cei p={`${p}.done`} v={f.done || (f.eff === '유효' ? f.chkDate : '')} /></td><td className="c"><Cei p={`${p}.owner`} v={f.owner} /></td></tr>
          </tbody></table>
          <table className="f"><Cols w={['24mm', '', '22mm', '46mm']} /><tbody>
            <tr><th>부적합 항목</th><td>{f.req}</td><th rowSpan={2}>유효성<br />검증</th><td rowSpan={2}>상태 : <b>{fStat(f)}</b> ({f.grade})<br />검증 일자 : <Cei p={`${p}.chkDate`} v={f.chkDate} /><br />검증 방법 : <Cei p={`${p}.vMethod`} v={f.vMethod} /></td></tr>
            <tr><th>부적합 내용</th><td><Ce p={`${p}.txt`} v={f.txt} /></td></tr>
            <tr><th>근본 원인</th><td colSpan={3}><Ce p={`${p}.why`} v={f.why} /></td></tr>
          </tbody></table>
          <table className="f"><Cols w={['', '']} /><tbody>
            <tr><th>개 선 전</th><th>개 선 후</th></tr>
            <tr>
              <td style={{ height: '95mm', padding: '2mm' }}><Img p={`${p}.imgB`} src={f.imgB} alt="개선 전 사진" empty="개선 전 사진 첨부 (클릭)" /></td>
              <td style={{ height: '95mm', padding: '2mm' }}><Img p={`${p}.imgA`} src={f.imgA} alt="개선 후 사진" empty="개선 후 사진 첨부 (클릭)" /></td>
            </tr>
            <tr><td style={{ verticalAlign: 'top' }}><Ce p={`${p}.bTxt`} v={f.bTxt || f.txt} cls="tall" /></td><td style={{ verticalAlign: 'top' }}><Ce p={`${p}.aTxt`} v={f.aTxt || f.action} cls="tall" /></td></tr>
          </tbody></table>
          <table className="f"><Cols w={['24mm', '']} /><tbody>
            <tr><th>수평전개</th><td>{f.horiz === 'yes' ? `해당 — ${f.horizT ?? ''}` : f.horiz === 'none' ? '해당 없음' : '-'}</td></tr>
            <tr><th>문서 개정</th><td>{[f.docs.pfmea && 'PFMEA', f.docs.cp && '관리계획서', f.docs.ws && '작업표준서', f.docs.ib && '검사기준서', f.docs.etc && (f.docsEtc || '기타')].filter(Boolean).join(', ') || '-'} {f.revDate ? `(개정일 ${f.revDate})` : ''}</td></tr>
          </tbody></table>
        </>, `det${i}`)
      })}
    </>
  }

  const body = { plan: dPlan, cs: dCS, ck: dCK, pa: dPA, res: dRes, car: dCar, att: dAtt, ceo: dCeo }[k]()
  return <HandlersContext.Provider value={handlers}>{body}</HandlersContext.Provider>
}
