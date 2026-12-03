/*
 * 내부심사 시스템(IATF 16949 9.2.2) 데이터 모델과 규칙.
 * 저장 형태는 예전 HTML 버전과 같다 (서버 설정 'iatfInternalAudit' 한 덩어리).
 */

import { CLM, PA_T, SEED } from './data'

export type DocKey = 'plan' | 'cs' | 'ck' | 'pa' | 'res' | 'car' | 'att' | 'ceo'
export const DOCS: [DocKey, string][] = [
  ['plan', '내부심사 계획서'], ['cs', '체크시트(현장용)'], ['ck', '내부심사 점검표'], ['pa', '공정·제품 심사 점검표'],
  ['res', '내부심사 결과보고서'], ['car', '감사 부적합 보고서(CAR)'], ['att', '시작·종료회의 참석자 명단'], ['ceo', '대표이사 보고서'],
]

export type Settings = { company: string; depts: string[]; grade: number[]; forms: Record<DocKey, string>; rev: string }
/** 절차서 원본 파일 (MinIO 저장, /api/files/{id} 로 받는다) */
export type ProcFile = { id: string; name: string; size: number; uploadedAt: string }
export type Proc = { id: string; no: string; name: string; grp: string; dept: string; cls: string[]; items: { q: string; cl: string }[]; note: string; file?: ProcFile }
export type CheckItem = { q: string; cl: string; src: 'p' | 'c' | 'u'; ev: string; res: string }
export type CheckGroup = { pid: string; no: string; name: string; dept: string; grp: string; items: CheckItem[] }
export type TeamMember = { role: string; name: string; dept: string; qual: string; scope: string; ind: number }
export type SchedRow = { date: string; time: string; dept: string; item: string; cl: string; shift: string; aud: string; note: string }
export type PaItem = { sec: string; q: string; max: number; sc: number | ''; note: string }
export type Find = {
  id: string; key: string; auto: number; dept: string; cl: string; req: string; txt: string; txtEd: number; grade: string
  carNo: string; issue: string; due: string; aud: string; contain: string; why: string; esc: string; action: string; owner: string
  plan: string; horiz: string; horizT: string; docs: Record<string, number>; docsEtc: string; revDate: string; wDept: string
  wName: string; wDate: string; result: string; eff: string; reNo: string; chkDate: string; proc: string
  done?: string; vMethod?: string; imgA?: string; imgB?: string; bTxt?: string; aTxt?: string
}
export type Audit = {
  id: string; year: number; round: number; kind: string; reason: string; types: { sys: number; proc: number; prod: number }
  from: string; to: string; planDate: string; place: string; purpose: string; scopeProc: string
  shift: { day: number; night: number }; product: string
  crit: { iatf: number; iso9001: number; iso14001: number; csr: number; csrName: string; manual: number; std: number }
  prio: { prev: number; claim: number; kpi: number; risk: number; txt: string }
  team: TeamMember[]; procIds: string[]; useStd: number; sched: SchedRow[]; checks: CheckGroup[]
  pa: { line: string; product: string; items: PaItem[] }; finds: Find[]
  good: string; ofi: string; opinion: string; mr: { on: number; month: string }
  stdChk: { cp: number; ws: number; pc: number; ib: number }; dist: { ceo: number; q: number; p: number; s: number; m: number; etc: string }
  meet: { start: string; end: string; place: string; notes: string }; attendees: { dept: string; pos: string; name: string }[]
  attach: { plan: number; cs: number; car: number; att: number }
  ceo: { special: string; att: string; order: string; date?: string; place?: string }
  created: string; sample?: number
}
export type IatfState = { v: number; settings: Settings; procs: Proc[]; audits: Audit[]; s26?: number }

/* ===== 기본 유틸 ===== */
export const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-3)
export const today = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
/** 2026-10-27 → '2026. 10. 27.' (서식 날짜) */
export const fd = (d?: string) => (d ? `${d.replace(/-/g, '. ')}.` : '20 .   .   .')
/* eslint-disable @typescript-eslint/no-explicit-any */
export const getP = (o: any, p: string): any => p.split('.').reduce((x, k) => (x == null ? x : x[k]), o)
export function setP(o: any, p: string, v: unknown) {
  const ks = p.split('.')
  let x = o
  for (let i = 0; i < ks.length - 1; i += 1) {
    if (x[ks[i]] == null) x[ks[i]] = /^\d+$/.test(ks[i + 1]) ? [] : {}
    x = x[ks[i]]
  }
  x[ks[ks.length - 1]] = v
}
/* eslint-enable @typescript-eslint/no-explicit-any */

/* ===== 상태 ===== */
export function defSettings(): Settings {
  return {
    company: '우리하이피(주)', depts: ['관리', '영업', '품질', '생산', '개발'], grade: [90, 80, 70],
    forms: { plan: 'WR-MP-1001-01', cs: 'WR-MP-1001-02', ck: 'WR-MP-1001-03', pa: 'WR-MP-1001-07', res: 'WR-MP-1001-04', car: 'WR-MP-1001-05', att: 'WR-MP-1001-06', ceo: 'WR-MP-1001-08' },
    rev: 'Rev.0',
  }
}
export function seedProcs(): Proc[] {
  return SEED.map((s) => ({ id: uid(), no: s[0], name: s[1], grp: s[2], dept: s[3], cls: s[4].slice(), items: s[5].map((i) => ({ q: i[0], cl: i[1] })), note: s[6] || '' }))
}
/** 서버에서 받은 값으로 상태를 만든다. 없으면 시드 절차서 + 예시 심사로 시작한다. */
export function loadState(saved: unknown): IatfState {
  const d = saved as IatfState | null
  let S: IatfState
  if (d && Array.isArray(d.procs)) {
    S = d
    S.settings = Object.assign(defSettings(), S.settings || {})
    S.settings.forms = Object.assign(defSettings().forms, S.settings.forms || {})
  } else {
    S = { v: 1, settings: defSettings(), procs: seedProcs(), audits: [] }
    S.audits.push(sampleAudit(S))
  }
  if (!S.s26) {
    S.audits.push(sample2026(S))
    S.s26 = 1
  }
  return S
}

/* ===== 도메인 ===== */
export const procById = (S: IatfState, id: string) => S.procs.find((p) => p.id === id)
export const isCar = (f: Find) => f.grade === '중부적합' || f.grade === '경부적합'
export const fStat = (f: Find) => (!isCar(f) ? '—' : f.eff === '유효' ? '종결' : (f.action || '').trim() ? '조치중' : '발행')
export const aTitle = (a: Audit) => `${a.year}년 제${a.round}차 내부심사`
export const typesTxt = (a: Audit) => [a.types.sys && '시스템', a.types.proc && '제조공정', a.types.prod && '제품'].filter(Boolean).join('·')
export const deptsOf = (p?: { dept?: string }) => (p?.dept || '').split('/').map((s) => s.trim()).filter(Boolean)
export const GRADES = ['중부적합', '경부적합', '관찰사항', '개선기회(OFI)']
export const sortAudits = (L: Audit[]) => L.slice().sort((a, b) => (b.from || b.created).localeCompare(a.from || a.created))
export const yearsOf = (S: IatfState) => {
  const ys = [...new Set(S.audits.map((a) => +a.year))].sort((a, b) => b - a)
  return ys.length ? ys : [new Date().getFullYear()]
}

export function newAudit(S: IatfState): Audit {
  const y = new Date().getFullYear()
  const n = S.audits.filter((a) => +a.year === y).length + 1
  return {
    id: uid(), year: y, round: n, kind: '정기', reason: '', types: { sys: 1, proc: 1, prod: 1 }, from: '', to: '', planDate: today(), place: '회의실',
    purpose: '품질경영시스템이 IATF 16949, ISO 9001, 고객지정요구사항(CSR) 및 사내 표준에 적합하고 효과적으로 실행·유지되는지 검증',
    scopeProc: '', shift: { day: 1, night: 0 }, product: '', crit: { iatf: 1, iso9001: 1, iso14001: 0, csr: 0, csrName: '', manual: 1, std: 1 },
    prio: { prev: 0, claim: 0, kpi: 0, risk: 0, txt: '' },
    team: [{ role: '심사팀장', name: '', dept: '', qual: '시스템', scope: '', ind: 0 }, { role: '심사원', name: '', dept: '', qual: '공정', scope: '', ind: 0 }, { role: '심사원', name: '', dept: '', qual: '제품', scope: '', ind: 0 }],
    procIds: [], useStd: 1, sched: [], checks: [], pa: { line: '', product: '', items: paItems(false) }, finds: [],
    good: '', ofi: '', opinion: '', mr: { on: 1, month: '' }, stdChk: { cp: 1, ws: 1, pc: 1, ib: 1 }, dist: { ceo: 1, q: 1, p: 1, s: 1, m: 1, etc: '' },
    meet: { start: '', end: '', place: '회의실', notes: '' }, attendees: Array.from({ length: 17 }, () => ({ dept: '', pos: '', name: '' })),
    attach: { plan: 1, cs: 1, car: 1, att: 1 }, ceo: { special: '', att: '', order: '' }, created: today(),
  }
}
export function paItems(withScore: boolean): PaItem[] {
  const r: PaItem[] = []
  PA_T.forEach(([sec, its]) => its.forEach((i) => r.push({ sec, q: i[0], max: i[1], sc: withScore ? i[2] : '', note: withScore ? i[3] : '' })))
  return r
}
export const paSum = (a: Audit, sec?: string) => a.pa.items.filter((i) => !sec || i.sec === sec).reduce((s, i) => s + (+i.sc || 0), 0)
export const paMax = (a: Audit, sec?: string) => a.pa.items.filter((i) => !sec || i.sec === sec).reduce((s, i) => s + (+i.max || 0), 0)
export const paScored = (a: Audit) => a.pa.items.some((i) => i.sc !== '' && i.sc != null)
export function gradeOf(S: IatfState, sc: number) {
  const g = S.settings.grade
  return sc >= g[0] ? 'A' : sc >= g[1] ? 'B' : sc >= g[2] ? 'C' : 'D'
}

/** 체크리스트 자동 생성 : 절차서 등록 항목 + (옵션) 절차서 관련 IATF 조항 표준질문. 기존 평가 결과는 유지한다. */
export function buildChecks(S: IatfState, a: Audit) {
  const old: Record<string, CheckItem> = {}
  a.checks.forEach((g) => g.items.forEach((i) => { old[`${g.pid}|${i.q}`] = i }))
  a.checks = a.procIds.map((pid): CheckGroup | null => {
    const p = procById(S, pid)
    if (!p) return null
    const its: CheckItem[] = p.items.map((i) => ({ q: i.q, cl: i.cl, src: 'p', ev: '', res: '' }))
    if (a.useStd) {
      const cov = new Set(its.map((i) => i.cl))
      p.cls.forEach((c) => { if (!cov.has(c) && CLM[c]) CLM[c].q.forEach((q) => its.push({ q, cl: c, src: 'c', ev: '', res: '' })) })
    }
    its.forEach((i) => {
      const o = old[`${pid}|${i.q}`]
      i.ev = o ? o.ev : ''
      i.res = o ? o.res : ''
    })
    return { pid, no: p.no, name: p.name, dept: p.dept, grp: p.grp, items: its }
  }).filter((g): g is CheckGroup => g !== null)
  a.finds = a.finds.filter((f) => !f.auto || a.checks.some((g) => g.items.some((i) => `${g.pid}|${i.q}` === f.key)))
}
export function auditorFor(a: Audit, dept: string, k: number) {
  const pool = a.team.filter((t) => t.name)
  if (!pool.length) return ''
  const ok = pool.filter((t) => !dept.split('/').includes(t.dept))
  const L = ok.length ? ok : pool
  return L[k % L.length].name
}
/** 일정 자동생성: 시작회의 → COP → SP → MP → 공정·제품 심사 → 종료회의, 30분 단위(점심 12~13시 제외) */
export function genSched(S: IatfState, a: Audit) {
  const d = a.from || today()
  let m = 9 * 60
  let k = 0
  const hm = (x: number) => `${String(Math.floor(x / 60)).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}`
  const slot = (len: number) => {
    if (m < 13 * 60 && m + len > 12 * 60) m = 13 * 60
    const s = `${hm(m)}~${hm(m + len)}`
    m += len
    return s
  }
  const r: SchedRow[] = [{ date: d, time: '08:30~09:00', dept: '전 부서', item: '시작회의 (목적·범위·일정 확인)', cl: '-', shift: '주간', aud: '', note: '' }]
  const gn: Record<string, string> = { MP: '경영(MP)', COP: '고객지향(COP)', SP: '지원(SP)' }
  ;['COP', 'SP', 'MP'].forEach((g) => a.checks.filter((c) => c.grp === g).forEach((c) => {
    const p = procById(S, c.pid)
    r.push({ date: d, time: slot(30), dept: c.dept, item: `${gn[g]} ${c.name}`, cl: (p?.cls || []).slice(0, 3).join(', '), shift: a.shift.night ? '주·야' : '주간', aud: auditorFor(a, c.dept, k++), note: c.no })
  }))
  if (a.types.proc) r.push({ date: d, time: slot(60), dept: '생산', item: `제조공정 심사 ${a.pa.line || ''}`, cl: '9.2.2.3', shift: a.shift.night ? '주·야' : '주간', aud: auditorFor(a, '생산', k++), note: '교대 인수인계 포함' })
  if (a.types.prod) r.push({ date: d, time: slot(60), dept: '생산/품질', item: `제품 심사 ${a.pa.product || ''}`, cl: '9.2.2.4', shift: '주간', aud: auditorFor(a, '생산/품질', k++), note: '' })
  r.push({ date: d, time: slot(30), dept: '전 부서', item: '종료회의 (심사결과 발표·부적합 확인)', cl: '-', shift: '', aud: '', note: '' })
  a.sched = r
}
export function nextCarNo(a: Audit) {
  const n = a.finds.filter(isCar).map((f) => +((f.carNo || '').split('-').pop() ?? '') || 0)
  return `CAR-${String(a.year).slice(2)}${String(a.round).padStart(2, '0')}-${String(Math.max(0, ...n) + 1).padStart(2, '0')}`
}
export function mkFind(a: Audit, o: Partial<Find>): Find {
  return Object.assign({
    id: uid(), key: '', auto: 0, dept: '', cl: '', req: '', txt: '', txtEd: 0, grade: '경부적합', carNo: '', issue: a.to || a.from || today(), due: '', aud: '',
    contain: '', why: '', esc: '', action: '', owner: '', plan: '', horiz: '', horizT: '', docs: {}, docsEtc: '', revDate: '', wDept: '', wName: '', wDate: '',
    result: '', eff: '', reNo: '', chkDate: '', proc: '',
  }, o)
}
/** 점검표 평가(NO / #)를 부적합 목록과 맞춘다. NO → 경부적합(CAR), # → 관찰사항 */
export function syncFind(a: Audit, gi: number, ii: number) {
  const g = a.checks[gi]
  const it = g.items[ii]
  const key = `${g.pid}|${it.q}`
  let f = a.finds.find((x) => x.key === key)
  if (it.ev === 'NO' || it.ev === '#') {
    const grade = it.ev === 'NO' ? '경부적합' : '관찰사항'
    if (!f) {
      f = mkFind(a, { key, auto: 1, dept: deptsOf(g)[0] || '', cl: it.cl, req: it.q, txt: it.res || '', grade, proc: `${g.no} ${g.name}`, aud: auditorFor(a, g.dept, 0) })
      a.finds.push(f)
    } else {
      if (it.ev === 'NO' && f.grade === '관찰사항') f.grade = '경부적합'
      if (it.ev === '#' && isCar(f) && !(f.action || '').trim()) f.grade = '관찰사항'
    }
    if (isCar(f) && !f.carNo) f.carNo = nextCarNo(a)
    if (!f.txtEd) f.txt = it.res || ''
  } else if (f && f.auto && !(f.action || '').trim()) {
    a.finds = a.finds.filter((x) => x !== f)
  }
}
export function stats(a: Audit) {
  let y = 0
  let n = 0
  let o = 0
  let na = 0
  let blank = 0
  a.checks.forEach((g) => g.items.forEach((i) => {
    if (i.ev === 'YES') y += 1
    else if (i.ev === 'NO') n += 1
    else if (i.ev === '#') o += 1
    else if (i.ev === 'N/A') na += 1
    else blank += 1
  }))
  const tot = y + n + o + na + blank
  return { y, n, o, na, blank, tot, done: tot - blank, rate: y + n + o ? Math.round((y / (y + n + o)) * 1000) / 10 : null }
}
export const openCarCount = (a: Audit) => a.finds.filter((f) => isCar(f) && f.eff !== '유효').length

/* ===== 예시 데이터 ===== */
/** 2025 내부심사(첨부 PPT) 실적 */
export function sampleAudit(S: IatfState): Audit {
  const a = newAudit(S)
  Object.assign(a, { year: 2025, round: 1, from: '2025-12-29', to: '2025-12-29', planDate: '2025-12-15', created: '2025-12-15', useStd: 0, scopeProc: 'COP·SP·MP 전 프로세스 및 1층 56/78라인', product: '신흥 AL판재 도금' })
  a.team = [{ role: '심사팀장', name: '임종배 상무', dept: '경영', qual: '시스템', scope: '전 프로세스 총괄', ind: 1 }, { role: '심사원', name: '조승현 부장', dept: '품질', qual: '시스템·공정', scope: '관리·영업·생산', ind: 1 }, { role: '심사원', name: '유기곤 차장', dept: '관리', qual: '시스템·제품', scope: '품질·개발·생산', ind: 1 }]
  a.procIds = S.procs.filter((p) => p.no).map((p) => p.id)
  buildChecks(S, a)
  a.checks.forEach((g) => {
    const s = SEED.find((x) => x[0] === g.no)
    g.items.forEach((i, k) => {
      const r = s?.[5][k]
      if (r) { i.ev = r[2]; i.res = r[3] }
    })
  })
  a.pa = { line: '1층 AL라인(자동차부품 도금)', product: 'AL판재(신흥SEC)', items: paItems(true) }
  genSched(S, a)
  a.sched.forEach((r) => { r.date = '2025-12-29' })
  const car: Record<string, Partial<Find>> = {
    'WR-PR-0105': { dept: '생산', why: '작업표준서 개정 시 개정이력표와 표지 개정일을 대조하는 확인 절차 없음', action: '작업표준의 개정 이력 및 날짜가 일치하도록 수정하고, 문서 개정 이력 확인표(체크시트)를 작성·운영', owner: '조승현 부장', plan: '2025-12-30', docsEtc: '', eff: '유효', chkDate: '2026-02-11', result: '체크시트 점검 실시 결과 개정이력 일치 확인', txt: '작업표준서의 개정 이력과 날짜가 일치하지 않음 (1층 니켈도금 라인 5·6번, 1층 코일링 공정 16번)' },
    'WR-PR-0102': { dept: '관리', why: '조직 개편 시 품질 책임·권한 분리 기준 미검토', action: '조직도 변경(품질조직과 연구개발조직 분리) 및 업무분장표 개정', owner: '조승현 부장', plan: '2025-12-30' },
    'WR-PR-0805': { dept: '생산', why: '3정5S 체크시트 점검 결과를 확인하는 절차 부재', action: '5S 점검표를 작성하여 실제 구현 여부 및 문제점 확인 점검 체크시트 운영', owner: '조승현 부장', plan: '2025-12-30', txt: '정기적으로 3정5S 체크시트는 관리 중이나 일부 설비 청소 누락(설비 윗부분 거미줄)' },
  }
  a.checks.forEach((g, gi) => g.items.forEach((i, ii) => {
    if (i.ev !== 'NO') return
    syncFind(a, gi, ii)
    const f = a.finds[a.finds.length - 1]
    const c = car[g.no] || {}
    Object.assign(f, c, { txtEd: c.txt ? 1 : 0, issue: '2025-12-29', due: '2026-01-12', aud: g.dept === '관리' ? '조승현 부장' : '유기곤 차장', wDept: c.dept || '', wDate: '2025-12-30' })
  }))
  const p501 = S.procs.find((p) => p.no === 'WR-PR-0501')
  a.finds.push(mkFind(a, { dept: '생산', cl: '8.5.4.1', req: '물류 보관상태는 양호하며 선입선출은 관리되고 있는가? (제품심사)', txt: '온도 관리 기준(20±10℃)의 합리적인 설정 근거 자료 없음', carNo: nextCarNo(a), issue: '2025-12-29', due: '2026-01-12', aud: '조승현 부장', proc: p501 ? `${p501.no} ${p501.name}` : '', why: '보관 온도 기준 설정 시 소재·도금 특성 근거 검토 누락', action: '온도 관리 기준 재정립(근거자료 확보 후 기준서 개정)', owner: '조승현 부장', plan: '2025-12-30', wDept: '생산', wDate: '2025-12-30' }))
  a.ceo.att = '1) 내부심사규정 일부 개정\n2) 조직도 변경\n3) 온도 관리기준 재정립\n4) 3정5S 체크시트'
  a.meet = { start: '2025-12-29 08:30~09:00', end: '2025-12-29 16:00~16:30', place: '회의실', notes: '' }
  a.mr.month = '1'
  a.sample = 1
  return a
}

/** 2026 내부심사 임시 데이터 (개발·화면 확인용) */
export function sample2026(S: IatfState): Audit {
  const a = newAudit(S)
  Object.assign(a, { year: 2026, round: 1, kind: '정기', from: '2026-10-27', to: '2026-10-28', planDate: '2026-10-13', created: '2026-10-13', useStd: 1, place: '2층 회의실', scopeProc: 'COP·SP·MP 전 프로세스, 1층 판재도금·2층 릴투릴·3층 랙/바렐 도금라인', product: '자동차부품 주석·니켈 도금품', sample: 2 })
  a.shift = { day: 1, night: 1 }
  Object.assign(a.crit, { csr: 1, csrName: '임시고객 A사' })
  a.prio = { prev: 1, claim: 1, kpi: 1, risk: 0, txt: '2025년 내부심사 지적 4건(문서화·조직·3정5S·보관온도) 재발 여부 확인 / 2026년 고객불만(도금 밀착 불량) 관련 공정 중점 심사 / KPI 미달(공정불량률) 라인 우선 심사' }
  a.team = [
    { role: '심사팀장', name: '홍길동 상무', dept: '경영', qual: '시스템', scope: '전 프로세스 총괄, MP', ind: 1 },
    { role: '심사원', name: '김민수 부장', dept: '품질', qual: '시스템·공정', scope: '관리·영업·생산 / 공정심사', ind: 1 },
    { role: '심사원', name: '이영희 차장', dept: '관리', qual: '시스템·제품', scope: '품질·생산 / 제품심사', ind: 1 },
    { role: '심사원', name: '박준호 과장', dept: '생산', qual: '공정', scope: '영업·관리·품질', ind: 1 },
  ]
  a.procIds = S.procs.map((p) => p.id)
  buildChecks(S, a)
  const seedRes: Record<string, string> = {}
  SEED.forEach((s) => s[5].forEach((r) => { if (r[3]) seedRes[r[0]] = r[3] }))
  a.checks.forEach((g) => g.items.forEach((i, k) => {
    if (g.no === 'WR-PR-0402' && i.src === 'p' && k < 5) { i.ev = 'N/A'; i.res = '2026년 신규 개발 실적 없음' } else {
      i.ev = 'YES'
      i.res = i.src === 'p' ? (seedRes[i.q] && seedRes[i.q] !== '-' ? seedRes[i.q] : '관련 기록 샘플링 확인 — 적합') : '관련 기록 샘플링 확인 — 적합'
    }
  }))
  const OV: [string, string, string, string][] = [
    ['WR-PR-0404', '4M 변경 발생 시', 'NO', '도금 광택제 공급업체 변경(2026.08) 시 4M 변경의뢰서 미작성, 고객 사전 통보·승인 없이 양산 적용'],
    ['WR-PR-0702', '연간 계측기 검교정', 'NO', '2층 릴투릴 라인 X선 도금두께측정기(XRF-02) 교정 유효기한(2026.09.30) 경과 후 사용 중'],
    ['WR-PR-0602', '작업 셋업 검증', 'NO', '3층 랙도금 라인 10/27 주간조 품번 교체 시 초물(셋업) 검사 기록 누락 2건'],
    ['WR-PR-0801', '별도 격리하는가', 'NO', '1층 판재 라인 의심제품 2 BOX가 식별표 미부착 상태로 양품 랙 옆에 보관됨'],
    ['WR-PR-0201', '자격인증은 자격평가서', 'NO', '2026.09 투입 파견 작업자 2명(3층 바렐 라인) OJT 및 자격평가 기록 없음'],
    ['WR-PR-0606', '비상계획에 대한', 'NO', '2026년 비상계획(정전·약품 누출) 모의훈련 미실시, 사이버 공격 시나리오 미포함'],
    ['WR-PR-0805', '3정5S 담당자', '#', '분석실 시약 보관함 라벨 일부 퇴색 — 라벨 재부착 및 정기 점검 권고'],
    ['WR-PR-0302', '고객 만족에 대해', '#', '고객 스코어카드 월별 추세 그래프화 및 목표 대비 분석 권고'],
    ['WR-PR-0105', '정해진 절차에 의해', 'YES', '2025년 지적(작업표준서 개정일 불일치) 시정 후 재발 없음 확인'],
    ['WR-PR-0805', '주기적으로 평가', 'YES', '5S 점검표 월 1회 운영 확인 (2025년 지적 종결)'],
    ['WR-PR-0102', '책임 및 권한을 갖는 인원을 할당', 'YES', '품질조직·연구개발조직 분리 조직도(2026.01 개정) 확인'],
  ]
  OV.forEach(([no, key, ev, res]) => a.checks.forEach((g, gi) => {
    if (g.no !== no) return
    g.items.forEach((i, ii) => { if (i.q.includes(key)) { i.ev = ev; i.res = res; syncFind(a, gi, ii) } })
  }))
  const CAR: Record<string, Partial<Find>> = {
    'WR-PR-0404': {
      grade: '중부적합', dept: '품질', contain: '변경 후 생산 LOT(8 LOT) 추적, 재고품 밀착성(X-Cutting)·외관 전수검사 실시, 고객 A사 통보(10/28)',
      why: 'Why1 광택제 공급업체 변경을 4M 대상으로 인식하지 못함 → Why2 4M 변경 기준에 약품·부자재 공급업체 변경 항목 미기재 → Why3 절차서 개정 시 IATF 16949 8.5.6.1 요구사항 반영 누락',
      esc: '수입검사 시 공급업체 변경 여부 확인 항목 없음', action: '4M 변경관리 절차서(WR-PR-0404)에 약품·부자재 공급업체 변경 항목 추가, 구매 발주 시 4M 체크 항목 신설, 구매·품질·생산 담당자 교육',
      owner: '최성진 과장', plan: '2026-11-14', horiz: 'yes', horizT: '1층 판재·2층 릴투릴 라인 사용 약품 전체', docs: { cp: 1, etc: 1 }, docsEtc: 'WR-PR-0404 절차서', revDate: '2026-11-12',
      result: '절차서 개정·교육 완료, 고객 A사 변경 승인 회신 대기 중', vMethod: '고객 승인서 접수 후 3 LOT 밀착성 검사', wName: '최성진',
    },
    'WR-PR-0702': {
      dept: '품질', contain: 'XRF-02 즉시 사용 중지, 외부 교정 의뢰, 교정 경과 기간(10/01~10/27) 측정품 XRF-01로 재측정', why: '계측기 관리대장에 교정 만료 알림 기능 없음, 담당자 부재(휴가) 시 대행자 미지정',
      action: '계측기 관리대장에 교정 만료 30일 전 알림 표시, 계측기 담당 대행자 지정', owner: '정다은 대리', plan: '2026-11-07', docs: { etc: 1 }, docsEtc: '계측기 관리대장', revDate: '2026-11-05',
      result: '교정성적서(2026.11.03) 확인, 재측정 결과 규격 이내', eff: '유효', chkDate: '2026-11-25', vMethod: '교정성적서·관리대장 확인', wName: '정다은',
    },
    'WR-PR-0602': {
      dept: '생산', contain: '해당 LOT 초물 재검사(두께·외관) 실시 — 이상 없음', why: '품번 교체 시 셋업 검증 기록 양식이 작업일보와 분리되어 누락 발생',
      action: '셋업 검증 체크 항목을 작업일보에 통합, 반장 확인란 추가, 주·야간조 교육', owner: '강동원 반장', plan: '2026-11-10', docs: { ws: 1 }, revDate: '2026-11-08',
      result: '개정 작업일보 2주 운영 결과 누락 0건', eff: '유효', chkDate: '2026-11-26', vMethod: '작업일보 2주분 샘플링', wName: '강동원',
    },
    'WR-PR-0801': {
      dept: '생산', contain: '의심제품 2 BOX 즉시 격리·식별표 부착, 선별검사 실시(불량 3EA 폐기)', why: '의심제품 전용 보관 구역이 없어 임시로 양품 랙 옆에 보관',
      action: '의심제품 전용 적색 보관대 설치, 식별표 부착 의무화 및 일일 점검', owner: '강동원 반장', plan: '2026-11-05', horiz: 'yes', horizT: '2층·3층 도금라인 동일 적용',
      result: '적색 보관대 3개소 설치 확인', eff: '유효', chkDate: '2026-11-20', vMethod: '현장 확인', wName: '강동원',
    },
    'WR-PR-0201': {
      dept: '관리', contain: '해당 작업자 2명 즉시 OJT 실시 및 자격평가 진행', why: '파견 작업자 투입 절차에 OJT·자격평가 단계 미규정',
      action: 'OJT 계획·기록 양식 제정, 파견 작업자 투입 전 자격평가 필수화', owner: '윤서연 대리', plan: '2026-12-05', docs: { etc: 1 }, docsEtc: 'WR-PR-0201 교육훈련 절차서',
      result: '양식 제정 완료, 절차서 개정 결재 진행 중', vMethod: '신규 투입자 기록 확인', wName: '윤서연',
    },
    'WR-PR-0606': { dept: '관리', due: '2026-12-10', owner: '윤서연 대리', plan: '2026-12-10', why: '', action: '' },
  }
  a.finds.forEach((f) => {
    const no = (f.proc || '').split(' ')[0]
    const c = CAR[no]
    if (!c) return
    Object.assign(f, c, { issue: '2026-10-28', due: c.due || '2026-11-11', aud: f.dept === '품질' ? '이영희 차장' : f.dept === '관리' ? '김민수 부장' : '이영희 차장', wDept: c.dept, wDate: c.plan ? '2026-11-03' : '' })
    if (isCar(f) && !f.carNo) f.carNo = nextCarNo(a)
  })
  a.finds.filter(isCar).forEach((f, i) => { f.carNo = `CAR-2601-${String(i + 1).padStart(2, '0')}` })
  const PS: [number, string][] = [
    [5, '작업표준서·작업지도서 라인 비치 확인'], [4, '검사주기 일부 표준 간 상이(관찰)'], [4, 'PFMEA-관리계획서 연계 확인'], [3, '광택제 공급업체 변경 4M 미적용(CAR-2601-01)'], [5, '교육일지 보관 양호'], [3, '숙련도 평가표 운영'], [2, 'CSR 교육 실시'],
    [4, '작업표준 준수'], [3, '근본대책 기록 일부 미흡'], [4, '공정검사 주기 준수'], [3, '기록 보관 양호'], [3, '라인별 계측기 비치'], [2, '치구 점검 이력 일부 누락'], [3, '마모 교환주기 관리'], [2, '셋업 검증 기록 누락(CAR-2601-03)'], [3, '이상 발생 FLOW 준수'],
    [5, '연 1회 신뢰성 시험 실시'], [9, '외관 양호, 밀착성 일부 경계값'], [8, '공정 품질지수 주간 보고'], [9, '목표 대비 실적 그래프 관리'], [4, '의심제품 보관 미흡(CAR-2601-04)'],
  ]
  a.pa = { line: '3층 랙도금 라인 (자동차부품 니켈·주석 도금)', product: '커넥터 단자 주석도금품 (임시 품번 WH-TN-2026)', items: paItems(false) }
  a.pa.items.forEach((it, k) => { it.sc = PS[k][0]; it.note = PS[k][1] })
  genSched(S, a)
  a.sched.forEach((r, i) => { r.date = i > a.sched.length / 2 ? '2026-10-28' : '2026-10-27' })
  a.good = '도금액 분석실 일일 분석 기록 및 SPC 관리도 운영 우수\n2025년 내부심사 지적사항 4건 재발 없음 확인'
  a.opinion = ''
  a.mr = { on: 1, month: '1' }
  a.meet = { start: '2026-10-27 08:30~09:00', end: '2026-10-28 16:00~16:30', place: '2층 회의실', notes: '중부적합 1건(4M 변경) 고객 통보 일정 협의, CAR 회신 기한 2026.11.11 합의' }
  ;[['경영', '대표이사', '(임시) 대표이사'], ['경영', '상무', '홍길동'], ['품질', '부장', '김민수'], ['관리', '차장', '이영희'], ['생산', '과장', '박준호'], ['품질', '과장', '최성진'], ['생산', '반장', '강동원'], ['관리', '대리', '윤서연'], ['품질', '대리', '정다은']]
    .forEach((r, i) => { a.attendees[i] = { dept: r[0], pos: r[1], name: r[2] } })
  a.ceo = {
    date: '2026-11-30', place: '본사 2층 회의실', special: '임시 데이터(개발 참고용)', att: '1) 4M 변경관리 절차서 개정본\n2) 계측기 교정성적서(XRF-02)\n3) 개정 작업일보(셋업 검증란)\n4) 의심제품 보관대 설치 사진\n5) OJT 기록 양식',
    order: '1) 중부적합(4M 변경) 건은 고객 승인 완료 시까지 주간 보고\n2) 계측기 교정 관리 ERP 전산화 추진\n3) 미결 CAR 2건 12월 중 종결',
  }
  return a
}
