/*
 * 내부심사 서식(A4) 8종. 예전 HTML 버전과 같은 서식을 HTML 문자열로 만든다.
 * 노란 칸(.ce)은 contenteditable, □/■(.ck)는 눌러서 바꾸는 칸, data-b / data-k / data-r 은 저장 위치(심사 기준 경로)다.
 * 화면은 components/quality/iatf/form-doc.tsx 가 그리고 입력을 받는다.
 */

import { CLM, PA_T } from './data'
import { IATF_LOGO } from './logo'
import {
  aTitle, deptsOf, fd, fStat, gradeOf, isCar, paMax, paScored, paSum, stats, typesTxt,
  type Audit, type DocKey, type Find, type IatfState,
} from './model'

export const esc = (v: unknown) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string))

const ce = (p: string, v: unknown, cls = '') => `<div class="ce ${cls}" contenteditable="true" data-b="${p}">${esc(v)}</div>`
const cei = (p: string, v: unknown) => `<span class="ce i" contenteditable="true" data-b="${p}">${esc(v)}</span>`
const ck = (p: string, v: unknown, l: string) => `<span class="ck" data-k="${p}">${v ? '■' : '□'} ${l}</span>`
const rd = (p: string, cur: string, val: string, l?: string) => `<span class="ck" data-r="${p}" data-v="${esc(val)}">${cur === val ? '■' : '□'} ${l || val}</span>`

const period = (a: Audit) => {
  if (!a.from) return '20 .   .   . ~ 20 .   .   . (   일간)'
  const n = a.to ? Math.round((new Date(a.to).getTime() - new Date(a.from).getTime()) / 864e5) + 1 : 1
  return `${fd(a.from)} ~ ${fd(a.to || a.from)} (${n}일간)`
}
const teamTxt = (a: Audit) => {
  const L = a.team.filter((t) => t.name)
  return { lead: L.filter((t) => t.role === '심사팀장').map((t) => t.name).join(', '), aud: L.filter((t) => t.role !== '심사팀장').map((t) => t.name).join(', ') }
}

/** 서식 하나(또는 여러 장)의 HTML. carIdx 가 있으면 CAR 서식은 그 부적합 한 건만 그린다. */
export function docHTML(S: IatfState, a: Audit, k: DocKey, carIdx: number | null = null): string {
  const forms = S.settings.forms
  const hdr = (title: string, fk: DocKey) => `<table class="f hd"><colgroup><col style="width:28mm"><col><col style="width:8mm"><col style="width:17mm"><col style="width:17mm"><col style="width:17mm"></colgroup>
 <tr><td rowspan="2" class="c"><img src="${IATF_LOGO}" alt="WOORI" style="width:24mm"></td><td rowspan="2" class="ttl">${title}<span class="fno">${esc(forms[fk])} (${esc(S.settings.rev)})</span></td><td rowspan="2" class="ap" style="width:8mm">결<br>재</td><td class="ap">작 성</td><td class="ap">검 토</td><td class="ap">승 인</td></tr>
 <tr><td class="sg"></td><td class="sg"></td><td class="sg"></td></tr></table>`
  const page = (fk: DocKey, inner: string) => `<div class="page"><div class="body">${inner}</div><div class="pf"><span>${esc(forms[fk])} (${esc(S.settings.rev)})</span><span>${esc(S.settings.company)}</span></div></div>`

  function dPlan() {
    return page('plan', hdr('내부심사 계획서', 'plan') + `<table class="f"><colgroup><col style="width:24mm"><col><col style="width:24mm"><col style="width:44mm"></colgroup>
 <tr><th>심사명</th><td>${esc(aTitle(a))}</td><th>계획 수립일</th><td>${fd(a.planDate)}</td></tr>
 <tr><th>심사구분</th><td colspan="3">${rd('kind', a.kind, '정기', '정기심사(연 1회 이상)')} ${rd('kind', a.kind, '특별', '특별심사')} (사유 : ${cei('reason', a.reason)})</td></tr>
 <tr><th>심사유형</th><td colspan="3">${ck('types.sys', a.types.sys, '시스템심사(9.2.2.2)')} ${ck('types.proc', a.types.proc, '제조공정심사(9.2.2.3)')} ${ck('types.prod', a.types.prod, '제품심사(9.2.2.4)')}</td></tr>
 <tr><th>심사기간</th><td>${period(a)}</td><th>심사장소</th><td>${cei('place', a.place)}</td></tr>
 <tr><th>심사목적</th><td colspan="3">${ce('purpose', a.purpose)}</td></tr>
 <tr><th>심사범위</th><td colspan="3">대상 프로세스 : ${cei('scopeProc', a.scopeProc || a.checks.map((c) => c.name).join(', '))}<br>대상 라인·교대조 : ${ck('shift.day', a.shift.day, '주간')} ${ck('shift.night', a.shift.night, '야간')} &nbsp; 대상 제품군 : ${cei('product', a.product)}</td></tr>
 <tr><th>심사기준</th><td colspan="3">${ck('crit.iatf', a.crit.iatf, 'IATF 16949:2016')} ${ck('crit.iso9001', a.crit.iso9001, 'ISO 9001:2015')} ${ck('crit.iso14001', a.crit.iso14001, 'ISO 14001:2015')} ${ck('crit.csr', a.crit.csr, '고객지정요구사항(CSR')} : ${cei('crit.csrName', a.crit.csrName)})<br>${ck('crit.manual', a.crit.manual, '품질매뉴얼·절차서')} ${ck('crit.std', a.crit.std, '관리계획서·작업표준서·공정체크시트·검사기준서')}</td></tr>
 <tr><th>우선 반영사항<br>(부표1)</th><td colspan="3">${ck('prio.prev', a.prio.prev, '전년도 내부·외부 심사 지적')} ${ck('prio.claim', a.prio.claim, '고객불만')} ${ck('prio.kpi', a.prio.kpi, 'KPI 미달(WR-MP-0101)')} ${ck('prio.risk', a.prio.risk, '리스크 A등급(WR-MP-0104)')}<br>내용 : ${ce('prio.txt', a.prio.txt)}</td></tr></table>
 <table class="f"><colgroup><col style="width:18mm"><col style="width:24mm"><col style="width:22mm"><col style="width:30mm"><col><col style="width:16mm"></colgroup>
 <tr><th>구 분</th><th>성 명</th><th>소속 부서</th><th>자격유형<br>(시스템/공정/제품)</th><th>담당 심사 부서·프로세스</th><th>독립성</th></tr>
 ${a.team.map((t, i) => `<tr><th>${esc(t.role)}</th><td>${cei(`team.${i}.name`, t.name)}</td><td>${cei(`team.${i}.dept`, t.dept)}</td><td>${cei(`team.${i}.qual`, t.qual)}</td><td>${cei(`team.${i}.scope`, t.scope)}</td><td class="c">${ck(`team.${i}.ind`, t.ind, '확인')}</td></tr>`).join('')}
 <tr><td colspan="6" style="font-size:8pt">※ 팀장 포함 2인 이상 편성, &lt;부표2&gt;에 따라 자격 부여된 자에 한함. 심사원은 자기 부서 업무를 심사하지 않음 (IATF 16949 9.2.2.1)</td></tr></table>
 <table class="f"><colgroup><col style="width:19mm"><col style="width:20mm"><col style="width:18mm"><col><col style="width:20mm"><col style="width:12mm"><col style="width:18mm"><col style="width:16mm"></colgroup>
 <thead><tr><th>일 자</th><th>시 간</th><th>피심사 부서</th><th>프로세스 / 심사 항목</th><th>IATF 조항</th><th>교대조</th><th>심사원</th><th>비 고</th></tr></thead>
 ${(a.sched.length ? a.sched : Array.from({ length: 8 }, () => null)).map((r, i) => `<tr>${(['date', 'time', 'dept', 'item', 'cl', 'shift', 'aud', 'note'] as const).map((key) => `<td style="font-size:8.5pt">${r ? ce(`sched.${i}.${key}`, r[key]) : ''}</td>`).join('')}</tr>`).join('')}</table>
 <table class="f"><colgroup><col style="width:30mm"><col></colgroup>
 <tr><th>표준류 적합성 점검</th><td>${ck('stdChk.cp', a.stdChk.cp, '관리계획서')} ${ck('stdChk.ws', a.stdChk.ws, '작업표준서')} ${ck('stdChk.pc', a.stdChk.pc, '공정체크시트')} ${ck('stdChk.ib', a.stdChk.ib, '검사기준서')} 간 일치성 점검 포함 (연 1회 이상)</td></tr>
 <tr><th>배포처</th><td>${ck('dist.ceo', a.dist.ceo, '대표이사')} ${ck('dist.q', a.dist.q, '품질팀')} ${ck('dist.p', a.dist.p, '생산팀')} ${ck('dist.s', a.dist.s, '영업팀')} ${ck('dist.m', a.dist.m, '관리팀')} ( ${cei('dist.etc', a.dist.etc)} )</td></tr></table>`)
  }

  function infoBlock(extra = '') {
    const t = teamTxt(a)
    return `<table class="f"><colgroup><col style="width:22mm"><col><col style="width:22mm"><col></colgroup>
 <tr><th>심사명</th><td>${esc(aTitle(a))}</td><th>심사일자</th><td>${period(a)}</td></tr>
 <tr><th>심사팀</th><td colspan="3">팀장 : ${esc(t.lead)} &nbsp;/&nbsp; 심사원 : ${esc(t.aud)}</td></tr>
 <tr><th>평가방법</th><td colspan="3" style="font-size:8.5pt">${extra || 'YES : 적합 &nbsp; NO : 부적합 &nbsp; # : 관찰사항 및 개선필요 &nbsp; N/A : 평가제외(해당없음)'}</td></tr></table>`
  }

  function dCS() {
    if (!a.checks.length) return page('cs', `${hdr('내부심사 점검 Check Sheet', 'cs')}<p>② 대상·일정 탭에서 체크시트를 자동생성하세요.</p>`)
    return page('cs', hdr('내부심사 점검 Check Sheet', 'cs') + infoBlock('적합 / 부적합 란에 ✓ 표시, 비고 : # 관찰사항 및 개선필요, N/A 평가제외') + `<table class="f"><colgroup><col style="width:9mm"><col style="width:18mm"><col><col style="width:40mm"><col style="width:11mm"><col style="width:11mm"><col style="width:20mm"></colgroup>
 <thead><tr><th>No</th><th>IATF 조항</th><th>세부 감사 항목</th><th>점검 내용(Check Point)</th><th>적합</th><th>부적합</th><th>비고</th></tr></thead>
 ${a.checks.map((g) => `<tr><th colspan="7" style="text-align:left;background:#dfe6f3">${esc(g.name)} &nbsp;|&nbsp; ${esc(g.no || '문서번호 미등록')} &nbsp;|&nbsp; 피심사부서 : ${esc(g.dept)}</th></tr>` + g.items.map((i, k2) => `<tr><td class="c">${k2 + 1}</td><td class="c">${esc(i.cl)}</td><td>${esc(i.q)}</td><td style="font-size:8pt">${esc(CLM[i.cl]?.t || '')}</td><td class="c">□</td><td class="c">□</td><td></td></tr>`).join('')).join('')}</table>`)
  }

  function dCK() {
    if (!a.checks.length) return page('ck', `${hdr('내부 심사 점검표', 'ck')}<p>② 대상·일정 탭에서 점검표를 자동생성하세요.</p>`)
    const s = stats(a)
    return page('ck', hdr('내부 심사 점검표', 'ck') + infoBlock() + `<table class="f"><colgroup><col style="width:24mm"><col style="width:19mm"><col style="width:18mm"><col><col style="width:12mm"><col style="width:48mm"></colgroup>
 <thead><tr><th>문서명</th><th>문서 NO</th><th>IATF 조항</th><th>세부 감사 항목</th><th>평가</th><th>점검 내용</th></tr></thead>
 ${a.checks.map((g, gi) => g.items.map((i, ii) => `<tr>${ii === 0 ? `<td rowspan="${g.items.length}" class="c" style="font-weight:700">${esc(g.name)}</td><td rowspan="${g.items.length}" class="c" style="font-size:8pt">${esc(g.no || '-')}</td>` : ''}<td class="c">${esc(i.cl)}</td><td>${esc(i.q)}</td><td class="c" style="font-weight:700;${i.ev === 'NO' ? 'color:#c62828' : ''}">${esc(i.ev)}</td><td style="font-size:8.5pt">${ce(`checks.${gi}.items.${ii}.res`, i.res)}</td></tr>`).join('')).join('')}
 <tr><th colspan="4">평가 집계</th><td colspan="2">YES ${s.y} · NO ${s.n} · # ${s.o} · N/A ${s.na} &nbsp; (적합률 ${s.rate ?? '-'}%)</td></tr></table>`)
  }

  function dPA() {
    const tot = paSum(a)
    const t = teamTxt(a)
    return page('pa', hdr('공정·제품 심사 점검표', 'pa') + `<table class="f"><colgroup><col style="width:22mm"><col><col style="width:22mm"><col></colgroup>
 <tr><th>심사공정</th><td>${cei('pa.line', a.pa.line)}</td><th>심사제품</th><td>${cei('pa.product', a.pa.product)}</td></tr>
 <tr><th>심사일자</th><td>${period(a)}</td><th>심사팀</th><td>${esc([t.lead, t.aud].filter(Boolean).join(' / '))}</td></tr>
 <tr><th>평가방법</th><td colspan="3">표준관리(30) / 단위공정평가(30) / 제품평가(40) : <b>${tot}점</b> ${paScored(a) ? `(판정 ${gradeOf(S, tot)} · A≥${S.settings.grade[0]}, B≥${S.settings.grade[1]}, C≥${S.settings.grade[2]})` : ''}</td></tr></table>
 <table class="f"><colgroup><col style="width:22mm"><col><col style="width:11mm"><col style="width:11mm"><col style="width:52mm"></colgroup>
 <thead><tr><th>구분</th><th>공정 감사 항목</th><th>배점</th><th>득점</th><th>현상 및 문제점</th></tr></thead>
 ${PA_T.map(([sec]) => {
    const L = a.pa.items.map((i, k2) => ({ i, k: k2 })).filter((x) => x.i.sec === sec)
    return L.map(({ i, k: k2 }, j) => `<tr>${j === 0 ? `<td rowspan="${L.length}" class="c" style="font-weight:700">${sec}<br>(${paMax(a, sec)})</td>` : ''}<td>${j + 1}. ${esc(i.q)}</td><td class="c">${i.max}</td><td class="c">${esc(i.sc)}</td><td style="font-size:8.5pt">${ce(`pa.items.${k2}.note`, i.note)}</td></tr>`).join('')
      + `<tr><th colspan="2" style="text-align:right">소계</th><td class="c">${paMax(a, sec)}</td><td class="c"><b>${paSum(a, sec)}</b></td><td></td></tr>`
  }).join('')}
 <tr><th colspan="2" style="text-align:right">합 계</th><td class="c">${paMax(a)}</td><td class="c"><b>${tot}</b></td><td></td></tr></table>`)
  }

  function dRes() {
    const R = deptRows(a)
    const C = a.finds.filter(isCar)
    const t = teamTxt(a)
    const sum = (key: 'maj' | 'min' | 'obs' | 'ofi') => R.reduce((s, r) => s + r[key], 0)
    return page('res', hdr('내부심사 결과보고서', 'res') + `<table class="f"><colgroup><col style="width:22mm"><col><col style="width:22mm"><col></colgroup>
 <tr><th>심사명</th><td>${esc(aTitle(a))}</td><th>심사일자</th><td>${period(a)}</td></tr>
 <tr><th>심사유형</th><td>${ck('types.sys', a.types.sys, '시스템')} ${ck('types.proc', a.types.proc, '제조공정')} ${ck('types.prod', a.types.prod, '제품')}</td><th>심사구분</th><td>${rd('kind', a.kind, '정기')} ${rd('kind', a.kind, '특별')}</td></tr>
 <tr><th>피심사 부서</th><td colspan="3">${esc(R.map((r) => r.d).join(', '))}</td></tr>
 <tr><th>심사팀</th><td colspan="3">팀장 : ${esc(t.lead)} &nbsp; 심사원 : ${esc(t.aud)}</td></tr>
 <tr><th>심사기준</th><td colspan="3">IATF 16949:2016 / ISO 9001:2015 / 고객지정요구사항(CSR) / 품질매뉴얼 및 사내 표준</td></tr></table>
 <table class="f"><tr><th>피심사 부서</th><th>중부적합</th><th>경부적합</th><th>관찰사항</th><th>개선기회(OFI)</th><th>계</th><th>피심사 팀장 동의</th></tr>
 ${R.map((r) => `<tr><td class="c">${esc(r.d)}</td><td class="c">${r.maj}</td><td class="c">${r.min}</td><td class="c">${r.obs}</td><td class="c">${r.ofi}</td><td class="c"><b>${r.maj + r.min + r.obs + r.ofi}</b></td><td class="c" style="color:#888">(서명)</td></tr>`).join('')}
 <tr><th>합 계</th><td class="c"><b>${sum('maj')}</b></td><td class="c"><b>${sum('min')}</b></td><td class="c"><b>${sum('obs')}</b></td><td class="c"><b>${sum('ofi')}</b></td><td class="c"><b>${sum('maj') + sum('min') + sum('obs') + sum('ofi')}</b></td><td></td></tr></table>
 <table class="f"><colgroup><col style="width:8mm"><col style="width:16mm"><col style="width:15mm"><col><col style="width:12mm"><col style="width:22mm"><col style="width:22mm"></colgroup>
 <thead><tr><th>NO</th><th>피심사 부서</th><th>조항</th><th>지적 내용 (요구사항 / 객관적 증거)</th><th>등급</th><th>CAR No.</th><th>완료 예정일</th></tr></thead>
 ${(C.length ? C : [null, null, null]).map((f, i) => `<tr><td class="c">${i + 1}</td><td class="c">${esc(f?.dept)}</td><td class="c">${esc(f?.cl)}</td><td style="font-size:7.8pt;line-height:1.3">${f?.req ? `<b>요구사항</b> ${esc(f.req)}<br><b>증거</b> ${esc(f.txt)}` : ''}</td><td class="c">${esc((f?.grade || '').replace('부적합', ''))}</td><td class="c" style="font-size:8pt">${esc(f?.carNo)}</td><td class="c">${esc(f ? f.plan || f.due : '')}</td></tr>`).join('')}</table>
 <table class="f"><colgroup><col style="width:26mm"><col></colgroup>
 <tr><th>우수 사항</th><td>${ce('good', a.good)}</td></tr>
 <tr><th>개선 기회<br>(OFI)</th><td>${ce('ofi', a.ofi || autoOFI(a))}</td></tr>
 <tr><th>종합 소견<br>(시스템 효과성)</th><td>${ce('opinion', a.opinion || autoOpinion(S, a))}</td></tr>
 <tr><th>경영검토 반영</th><td>${ck('mr.on', a.mr.on, '내부심사 결과 및 심사 프로그램 효과성을 경영검토 입력으로 상정')} (상정 예정월 : ${cei('mr.month', a.mr.month)} 월)</td></tr>
 <tr><th>첨 부</th><td>${ck('attach.plan', a.attach.plan, '심사계획서')} ${ck('attach.cs', a.attach.cs, '프로세스·제품 심사체크시트')} ${ck('attach.car', a.attach.car, '감사부적합보고서')} ${ck('attach.att', a.attach.att, '시작·종료회의 명단')}</td></tr></table>`)
  }

  function dCar() {
    const L = a.finds.map((f, i) => ({ f, i })).filter((x) => isCar(x.f))
    if (!L.length) return page('car', `${hdr('감사 부적합 보고서 (CAR)', 'car')}<p>발행된 CAR이 없습니다. (중부적합·경부적합 등록 시 자동 발행)</p>`)
    const only = carIdx != null ? L.filter((x) => x.i === carIdx) : L
    return (only.length ? only : L).map(({ f, i }) => {
      const p = `finds.${i}`
      return page('car', hdr('감사 부적합 보고서 (CAR)', 'car') + `<table class="f"><colgroup><col style="width:24mm"><col><col style="width:22mm"><col></colgroup>
 <tr><th>CAR No.</th><td>${cei(`${p}.carNo`, f.carNo)}</td><th>발행일</th><td>${cei(`${p}.issue`, f.issue)}</td></tr>
 <tr><th>피심사 부서</th><td>${cei(`${p}.dept`, f.dept)}</td><th>심사원</th><td>${cei(`${p}.aud`, f.aud)}</td></tr>
 <tr><th>IATF 조항</th><td>${cei(`${p}.cl`, f.cl)} <span style="font-size:8pt">${esc(CLM[f.cl]?.t || '')}</span></td><th>등 급</th><td>${rd(`${p}.grade`, f.grade, '중부적합')} ${rd(`${p}.grade`, f.grade, '경부적합')}</td></tr>
 <tr><th>요구사항</th><td colspan="3">${ce(`${p}.req`, f.req)}</td></tr>
 <tr><th>부적합 내용<br>(객관적 증거)</th><td colspan="3">${ce(`${p}.txt`, f.txt, 'tall')}</td></tr>
 <tr><th>회신 기한</th><td>${cei(`${p}.due`, f.due)}</td><th>피심사 팀장<br>확인</th><td style="color:#888">(서명)</td></tr></table>
 <table class="f"><colgroup><col style="width:28mm"><col><col style="width:20mm"><col style="width:28mm"></colgroup>
 <tr><th>① 현상 파악 및<br>봉쇄(즉시) 조치</th><td colspan="3">${ce(`${p}.contain`, f.contain, 'tall')}</td></tr>
 <tr><th>② 근본원인 분석</th><td colspan="3">발생원인 (Why 1 → 5) :${ce(`${p}.why`, f.why, 'tall')}유출원인 :${ce(`${p}.esc`, f.esc)}</td></tr>
 <tr><th>③ 재발방지 대책</th><td colspan="3">${ce(`${p}.action`, f.action, 'tall')}</td></tr>
 <tr><th>담당자</th><td>${cei(`${p}.owner`, f.owner)}</td><th>완료 예정일</th><td>${cei(`${p}.plan`, f.plan)}</td></tr>
 <tr><th>④ 수평전개</th><td colspan="3">${rd(`${p}.horiz`, f.horiz, 'none', '해당 없음')} ${rd(`${p}.horiz`, f.horiz, 'yes', '해당')} (대상 라인·제품 : ${cei(`${p}.horizT`, f.horizT)})</td></tr>
 <tr><th>⑤ 관련 문서 개정</th><td colspan="3">${ck(`${p}.docs.pfmea`, f.docs.pfmea, 'PFMEA')} ${ck(`${p}.docs.cp`, f.docs.cp, '관리계획서')} ${ck(`${p}.docs.ws`, f.docs.ws, '작업표준서')} ${ck(`${p}.docs.ib`, f.docs.ib, '검사기준서')} ${ck(`${p}.docs.etc`, f.docs.etc, '기타')}( ${cei(`${p}.docsEtc`, f.docsEtc)} ) 개정일 : ${cei(`${p}.revDate`, f.revDate)}</td></tr>
 <tr><th>작 성</th><td colspan="3">부서 : ${cei(`${p}.wDept`, f.wDept)} &nbsp; 성명 : ${cei(`${p}.wName`, f.wName)} (서명) &nbsp; 일자 : ${cei(`${p}.wDate`, f.wDate)}</td></tr></table>
 <table class="f"><colgroup><col style="width:28mm"><col><col style="width:20mm"><col style="width:28mm"></colgroup>
 <tr><th>⑥ 조치 결과 확인</th><td colspan="3">${ce(`${p}.result`, f.result, 'tall')}</td></tr>
 <tr><th>⑦ 유효성 판정</th><td>${rd(`${p}.eff`, f.eff, '유효', '유효 (종결)')} ${rd(`${p}.eff`, f.eff, '미흡', '미흡 → CAR 재발행')} (No. ${cei(`${p}.reNo`, f.reNo)})</td><th>확인일</th><td>${cei(`${p}.chkDate`, f.chkDate)}</td></tr>
 <tr><th>확인자</th><td>품질팀 : &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;(서명)</td><th>승 인</th><td>팀장 : &nbsp;&nbsp;&nbsp;&nbsp;(서명)</td></tr></table>`)
    }).join('')
  }

  function dAtt() {
    return page('att', hdr('시작 · 종료회의 참석자 명단', 'att') + `<table class="f"><colgroup><col style="width:24mm"><col><col style="width:24mm"><col></colgroup>
 <tr><th>심사명</th><td>${esc(aTitle(a))}</td><th>심사유형</th><td>${ck('types.sys', a.types.sys, '시스템')} ${ck('types.proc', a.types.proc, '제조공정')} ${ck('types.prod', a.types.prod, '제품')}</td></tr>
 <tr><th>시작회의 일시</th><td>${cei('meet.start', a.meet.start)}</td><th>종료회의 일시</th><td>${cei('meet.end', a.meet.end)}</td></tr>
 <tr><th>장 소</th><td>${cei('meet.place', a.meet.place)}</td><th>주 관</th><td>품질팀</td></tr>
 <tr><th>회의 내용</th><td colspan="3" style="font-size:8.5pt">시작회의 : 심사 목적·범위·기준·일정·방법 및 심사원 소개, 피심사 부서 협조사항 확인<br>종료회의 : 심사 결과 발표, 부적합 사항 확인·동의, 시정조치 회신 기한 협의</td></tr>
 <tr><th>주요 협의사항</th><td colspan="3">${ce('meet.notes', a.meet.notes, 'tall')}</td></tr></table>
 <table class="f"><colgroup><col style="width:10mm"><col><col style="width:24mm"><col style="width:32mm"><col style="width:28mm"><col style="width:28mm"></colgroup>
 <tr><th>NO</th><th>부 서</th><th>직 책</th><th>성 명</th><th>시작회의 서명</th><th>종료회의 서명</th></tr>
 ${a.attendees.map((r, i) => `<tr style="height:9mm"><td class="c">${i + 1}</td><td>${cei(`attendees.${i}.dept`, r.dept)}</td><td>${cei(`attendees.${i}.pos`, r.pos)}</td><td>${cei(`attendees.${i}.name`, r.name)}</td><td></td><td></td></tr>`).join('')}</table>`)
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
    return page('ceo', hdr(`${a.year}년 내부심사 보고서`, 'ceo') + `<table class="f"><colgroup><col style="width:24mm"><col><col style="width:22mm"><col></colgroup>
 <tr><th>관련 규격</th><td>IATF 16949 품질경영시스템</td><th>심사 구분</th><td>${a.kind === '정기' ? '■ 정기 □ 수시' : '□ 정기 ■ 수시'}</td></tr>
 <tr><th>심사 기간</th><td>${period(a)}</td><th>특이사항</th><td>${cei('ceo.special', a.ceo.special)}</td></tr>
 <tr><th>심사 팀장</th><td>${esc(t.lead)}</td><th>내부심사원</th><td>${esc(t.aud)}</td></tr>
 <tr><th>심사결과<br>종합요약</th><td colspan="3">- 심사 대상 : ${a.checks.length}개 프로세스, ${s.done}개 점검항목 (유형 : ${esc(typesTxt(a))})<br>- 점검 결과 : 적합 ${s.y} · 부적합 ${s.n} · 관찰 ${s.o} · 해당없음 ${s.na} → 적합률 <b>${s.rate ?? '-'}%</b><br>- 부적합 총 <b>${C.length}건</b>(중 ${C.filter((f) => f.grade === '중부적합').length} / 경 ${C.filter((f) => f.grade === '경부적합').length}) 식별, 해당 부서에 시정조치 요구서(CAR) 발행 — 종결 ${closed}건 / 진행 ${C.length - closed}건${paScored(a) ? `<br>- 공정·제품 심사 : 표준관리 ${paSum(a, '표준관리')} + 단위공정 ${paSum(a, '단위공정평가')} + 제품 ${paSum(a, '제품평가')} = <b>${paSum(a)}점</b> (판정 ${gradeOf(S, paSum(a))})` : ''}</td></tr></table>
 <div class="sec">□ 프로세스별 부적합 세부 내역</div>
 <div style="display:grid;grid-template-columns:1fr 1fr;gap:3mm">${cols.map((L) => `<table class="f" style="margin:0"><colgroup><col><col style="width:7mm"><col style="width:7mm"><col style="width:7mm"><col style="width:7mm"><col style="width:7mm"><col style="width:7mm"></colgroup><tr><th>프로세스명</th>${[0, 1, 2, 3, 4, 5].map((n) => `<th>${n}</th>`).join('')}</tr>${L.map((p) => `<tr><td style="font-size:8pt">${esc(p.n)}</td>${[0, 1, 2, 3, 4, 5].map((n) => `<td class="c dot">${Math.min(p.c, 5) === n ? '●' : ''}</td>`).join('')}</tr>`).join('')}</table>`).join('')}</div>
 <div style="display:grid;grid-template-columns:1fr 1fr;gap:4mm;margin-top:3mm"><div><div class="sec" style="margin-top:0">□ 팀별 부적합 건수</div><div class="vb">${D.map((x) => `<div><span>${x.n || ''}</span><i style="height:${(x.n / mx) * 100}%"></i></div>`).join('')}</div><div class="vbl">${D.map((x) => `<span>${esc(x.d)}</span>`).join('')}</div>
 <table class="f" style="margin-top:2mm"><tr><th>팀 명</th>${D.map((x) => `<td class="c">${esc(x.d)}</td>`).join('')}<th>계</th></tr><tr><th>건 수</th>${D.map((x) => `<td class="c">${x.n}</td>`).join('')}<td class="c"><b>${C.length}</b></td></tr></table></div>
 <div><div class="sec" style="margin-top:0">□ 첨부자료</div>${ce('ceo.att', a.ceo.att || C.map((f, i) => `${i + 1}) ${(f.action || f.txt || '').split('\n')[0]}`).join('\n'), 'xl')}<div class="sec">□ 대표이사 지시사항</div>${ce('ceo.order', a.ceo.order, 'tall')}</div></div>
 `) + page('ceo', `<div class="sec" style="font-size:13pt">□ 개선 현황 총괄 (CAR ${C.length}건 · 종결 ${closed} · 진행 ${C.length - closed})</div>
 <table class="f"><colgroup><col style="width:7mm"><col style="width:19mm"><col style="width:18mm"><col><col><col style="width:16mm"><col style="width:16mm"><col style="width:13mm"></colgroup>
 <thead><tr><th>NO</th><th>관련문서</th><th>부서/조항</th><th>부적합 내용</th><th>개선 내용(재발방지)</th><th>완료일</th><th>담당자</th><th>유효성</th></tr></thead>
 ${(C.length ? C : [null]).map((f, i) => `<tr style="font-size:8pt"><td class="c">${C.length ? i + 1 : ''}</td><td class="c">${esc((f?.proc || '').split(' ')[0])}</td><td class="c">${esc(f?.dept)}${f?.cl ? `<br>${esc(f.cl)}` : ''}</td><td>${esc(f?.txt)}</td><td>${esc(f?.action)}</td><td class="c">${esc(f?.plan)}</td><td class="c">${esc(f?.owner)}</td><td class="c">${f?.eff ? esc(f.eff) + (f.chkDate ? `<br>${esc(f.chkDate)}` : '') : '확인 전'}</td></tr>`).join('')}</table>`)
  }

  /** 대표이사 보고서 : 표지 + 본문 + 개선 상세현황 */
  function dCeo() {
    const C = a.finds.map((f, i) => ({ f, i })).filter((x) => isCar(x.f))
    const cover = `<div class="page cover"><div class="body" style="display:flex;flex-direction:column">
  <div style="text-align:right;font-size:16pt;font-weight:700;color:#16357a;margin-top:6mm">${cei('ceo.date', a.ceo.date || a.to || '')}</div>
  <div style="flex:1;display:flex;flex-direction:column;justify-content:center;align-items:center;text-align:center">
   <img src="${IATF_LOGO}" alt="WOORI" style="width:46mm;margin-bottom:14mm">
   <div style="width:150mm;border-top:3px solid #16357a;border-bottom:1px solid #16357a;padding:9mm 0">
    <div style="font-size:30pt;font-weight:700;letter-spacing:3px;color:#000">${a.year}년 내부심사 보고서</div>
    <div style="font-size:12pt;margin-top:4mm;color:#333">IATF 16949:2016 품질경영시스템 · ${esc(typesTxt(a))} 심사</div></div>
   <div style="margin-top:8mm;font-size:11pt;color:#333">${esc(aTitle(a))} &nbsp;|&nbsp; 심사기간 ${period(a)}</div></div>
  <table class="f" style="width:120mm;margin:0 auto 10mm"><colgroup><col style="width:24mm"><col><col><col></colgroup>
   <tr><th>날 짜</th><td colspan="3" class="c">${fd(a.ceo.date || a.to)}</td></tr>
   <tr><th>장 소</th><td colspan="3" class="c">${cei('ceo.place', a.ceo.place || a.place)}</td></tr>
   <tr><th rowspan="2">승 인</th><th>작 성</th><th>검 토</th><th>승 인</th></tr>
   <tr style="height:18mm"><td></td><td></td><td></td></tr></table>
  <div style="text-align:center;font-size:13pt;font-weight:700;color:#16357a;margin-bottom:4mm">${esc(S.settings.company)}</div></div></div>`
    const det = C.map(({ f, i }, n) => {
      const p = `finds.${i}`
      return page('ceo', `<div class="sec" style="font-size:13pt">□ 개선 상세 현황 (${n + 1}/${C.length})</div>
  <table class="f"><colgroup><col style="width:10mm"><col style="width:26mm"><col><col style="width:24mm"><col style="width:24mm"><col style="width:26mm"></colgroup>
  <tr><th>NO</th><th>관련문서</th><th>평가공정 / 조항</th><th>계획일자</th><th>완료일자</th><th>담당자</th></tr>
  <tr><td class="c">${n + 1}</td><td class="c">${esc((f.proc || '').split(' ')[0] || '-')}</td><td class="c">${esc((f.proc || '').split(' ').slice(1).join(' '))} / ${esc(f.cl)}</td><td class="c">${cei(`${p}.plan`, f.plan)}</td><td class="c">${cei(`${p}.done`, f.done || (f.eff === '유효' ? f.chkDate : ''))}</td><td class="c">${cei(`${p}.owner`, f.owner)}</td></tr></table>
  <table class="f"><colgroup><col style="width:24mm"><col><col style="width:22mm"><col style="width:46mm"></colgroup>
  <tr><th>부적합 항목</th><td>${esc(f.req)}</td><th rowspan="2">유효성<br>검증</th><td rowspan="2">상태 : <b>${fStat(f)}</b> (${esc(f.grade)})<br>검증 일자 : ${cei(`${p}.chkDate`, f.chkDate)}<br>검증 방법 : ${cei(`${p}.vMethod`, f.vMethod)}</td></tr>
  <tr><th>부적합 내용</th><td>${ce(`${p}.txt`, f.txt)}</td></tr>
  <tr><th>근본 원인</th><td colspan="3">${ce(`${p}.why`, f.why)}</td></tr></table>
  <table class="f"><colgroup><col><col></colgroup><tr><th>개 선 전</th><th>개 선 후</th></tr>
  <tr><td style="height:95mm;padding:2mm"><div class="imgbox" data-img="${p}.imgB">${f.imgB ? `<img src="${f.imgB}" alt="개선 전 사진">` : '<span>개선 전 사진 첨부 (클릭)</span>'}</div></td>
      <td style="height:95mm;padding:2mm"><div class="imgbox" data-img="${p}.imgA">${f.imgA ? `<img src="${f.imgA}" alt="개선 후 사진">` : '<span>개선 후 사진 첨부 (클릭)</span>'}</div></td></tr>
  <tr><td style="vertical-align:top">${ce(`${p}.bTxt`, f.bTxt || f.txt, 'tall')}</td><td style="vertical-align:top">${ce(`${p}.aTxt`, f.aTxt || f.action, 'tall')}</td></tr></table>
  <table class="f"><colgroup><col style="width:24mm"><col></colgroup><tr><th>수평전개</th><td>${f.horiz === 'yes' ? `해당 — ${esc(f.horizT)}` : f.horiz === 'none' ? '해당 없음' : '-'}</td></tr>
  <tr><th>문서 개정</th><td>${[f.docs.pfmea && 'PFMEA', f.docs.cp && '관리계획서', f.docs.ws && '작업표준서', f.docs.ib && '검사기준서', f.docs.etc && (f.docsEtc || '기타')].filter(Boolean).map(esc).join(', ') || '-'} ${f.revDate ? `(개정일 ${esc(f.revDate)})` : ''}</td></tr></table>`)
    }).join('')
    return cover + dCeoMain() + det
  }

  return { plan: dPlan, cs: dCS, ck: dCK, pa: dPA, res: dRes, car: dCar, att: dAtt, ceo: dCeo }[k]()
}

export function autoOpinion(S: IatfState, a: Audit) {
  const s = stats(a)
  const C = a.finds.filter(isCar)
  return `${a.checks.length}개 프로세스 ${s.done}개 항목을 심사한 결과, 적합률 ${s.rate ?? '-'}%이며 부적합 ${C.length}건(중 ${C.filter((f) => f.grade === '중부적합').length}, 경 ${C.filter((f) => f.grade === '경부적합').length}), 관찰사항 ${a.finds.filter((f) => f.grade === '관찰사항').length}건이 확인됨.`
    + (paScored(a) ? ` 공정·제품 심사 ${paSum(a)}점(${gradeOf(S, paSum(a))}).` : '')
    + ` 품질경영시스템은 ${C.some((f) => f.grade === '중부적합') ? '중부적합 사항에 대한 즉각적인 시정조치가 필요함.' : '전반적으로 효과적으로 실행·유지되고 있으며, 지적사항은 시정조치 후 유효성을 확인함.'}`
}
export const autoOFI = (a: Audit) => a.finds.filter((f) => !isCar(f)).map((f, i) => `${i + 1}) [${f.dept}/${f.cl}] ${f.txt || f.req}`).join('\n')
function deptRows(a: Audit) {
  const ds = [...new Set([...a.checks.flatMap((g) => deptsOf(g)), ...a.finds.map((f) => f.dept)])].filter(Boolean)
  return ds.map((d) => {
    const F = a.finds.filter((f: Find) => f.dept === d)
    const c = (g: string) => F.filter((f) => f.grade === g).length
    return { d, maj: c('중부적합'), min: c('경부적합'), obs: c('관찰사항'), ofi: c('개선기회(OFI)') }
  })
}

/** 서식 CSS (예전 HTML 과 같은 값). .iatf-doc 안에서만 쓴다. */
export const FORM_CSS = `
.iatf-doc{font-family:"Noto Sans KR","Malgun Gothic","Apple SD Gothic Neo",sans-serif;color:#000}
.iatf-doc img{display:inline-block;max-width:none}
.iatf-doc p{margin:1em 0}
.iatf-doc .page{width:210mm;min-height:297mm;margin:0 auto 18px;background:#fff;color:#000;padding:12mm 12mm 14mm;box-shadow:0 2px 12px rgba(20,30,60,.15);position:relative;font-size:9.5pt;line-height:1.4;display:flex;flex-direction:column}
.iatf-doc .page .body{flex:1}
.iatf-doc table.f{width:100%;border-collapse:collapse;margin-bottom:3mm;table-layout:fixed}
.iatf-doc table.f th,.iatf-doc table.f td{border:1px solid #000;padding:3px 5px;vertical-align:middle;word-break:keep-all;overflow-wrap:anywhere}
.iatf-doc table.f th{background:#e9edf4;font-weight:700;text-align:center}
.iatf-doc table.f td.c{text-align:center}
.iatf-doc table.f thead{display:table-header-group}
.iatf-doc table.f tr{page-break-inside:avoid}
.iatf-doc .hd td{height:16mm}
.iatf-doc .hd .ttl{font-size:17pt;font-weight:700;text-align:center;letter-spacing:2px}
.iatf-doc .hd .fno{display:block;font-size:8pt;font-weight:400;letter-spacing:0;color:#333;margin-top:2px}
.iatf-doc .hd .ap{width:17mm;text-align:center;font-weight:700;background:#e9edf4;height:6mm}
.iatf-doc .hd .sg{height:13mm}
.iatf-doc .pf{display:flex;justify-content:space-between;font-size:8pt;border-top:1px solid #000;padding-top:2mm;margin-top:3mm}
.iatf-doc .ce{outline:none;min-height:1.4em;white-space:pre-wrap}
.iatf-doc .page .ce{background:#fffbe6;border-radius:2px}
.iatf-doc .page .ce:focus{background:#fff3c4;box-shadow:inset 0 0 0 1px #ef8a00}
.iatf-doc .ce.i{display:inline-block;min-width:3em}
.iatf-doc .ce.tall{min-height:18mm}.iatf-doc .ce.xl{min-height:30mm}
.iatf-doc .ck{cursor:pointer;white-space:nowrap;margin-right:8px;user-select:none}
.iatf-doc .dot{font-size:11pt;line-height:1}
.iatf-doc .vb{display:flex;align-items:flex-end;gap:5mm;height:34mm;padding:0 3mm;border-bottom:1px solid #000}
.iatf-doc .vb div{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;height:100%;font-size:8pt}
.iatf-doc .vb i{display:block;width:60%;background:#16357a}
.iatf-doc .vbl{display:flex;gap:5mm;padding:1mm 3mm 0}
.iatf-doc .vbl span{flex:1;text-align:center;font-size:8pt}
.iatf-doc .sec{font-weight:700;font-size:11pt;margin:3mm 0 1.5mm;color:#16357a}
.iatf-doc .imgbox{width:100%;height:100%;display:flex;align-items:center;justify-content:center;border:1px dashed #9aa3b2;cursor:pointer;color:#8a93a3;font-size:9pt;overflow:hidden;background:#fafbfd}
.iatf-doc .imgbox img{max-width:100%;max-height:100%;object-fit:contain}
#iatf-print-area{display:none}
@page iatf-a4{size:A4;margin:0}
@media print{
 body.iatf-printing{page:iatf-a4;background:#fff!important;margin:0!important}
 body.iatf-printing>*:not(#iatf-print-area){display:none!important}
 body.iatf-printing #iatf-print-area{display:block}
 #iatf-print-area .page{box-shadow:none;margin:0;width:210mm;min-height:296mm;page-break-after:always}
 #iatf-print-area .page:last-child{page-break-after:auto}
 #iatf-print-area .page .ce{background:none!important;box-shadow:none!important}
 #iatf-print-area table.f th,#iatf-print-area .hd .ap{-webkit-print-color-adjust:exact;print-color-adjust:exact}
 #iatf-print-area .vb i{-webkit-print-color-adjust:exact;print-color-adjust:exact}
 #iatf-print-area .imgbox{border:0;background:none}#iatf-print-area .imgbox span{visibility:hidden}
}
`

/** Word(.doc) 파일용 CSS: .iatf-doc 범위 없이 예전과 같은 규칙 */
export const WORD_CSS = FORM_CSS.split('\n').filter((line) => line.startsWith('.iatf-doc ')).map((line) => line.replace(/\.iatf-doc /g, '')).join('\n')
