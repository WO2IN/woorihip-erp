/**
 * 고객만족 관리 (WR-COP-0302): 평가계획서 · 설문조사서 · 평가보고서 · 월 성과지표.
 * 성과지표 일부는 ERP 기록에서 자동으로 계산한다 (lib/customer-satisfaction-linked.ts).
 */

export const CS_SETTING_KEY = 'customerSatisfaction'

export type CatKey = 'Q' | 'D' | 'S' | 'E'
export const CATS: { k: CatKey; n: string }[] = [
  { k: 'Q', n: '품질' },
  { k: 'D', n: '납기' },
  { k: 'S', n: '서비스' },
  { k: 'E', n: '기타' },
]

export type IndKey = 'ship' | 'impr' | 'otd' | 'acc' | 'm4' | 'line'
/** 성과지표. link 가 있으면 ERP 기록에서 자동 계산한다. ERP 값이 없는 달은 직접 입력한 값을 쓴다. */
export const IND: { k: IndKey; c: CatKey; n: string; def: string; src: string; link?: string }[] = [
  { k: 'ship', c: 'Q', n: '출하검사합격율', def: '출하검사 합격 LOT 수 ÷ 출하검사 LOT 수 × 100', src: '출하검사성적서, 검사일지', link: '출하성적서 LOT 수 − 출하 부적합 건수' },
  { k: 'impr', c: 'Q', n: '개선대책완료율', def: '기한 내 완료된 개선대책 건수 ÷ 고객 요구·내부 발행 대책 건수 × 100', src: '고객불만 관리대장, 시정조치보고서', link: '고객 부적합 중 대책·처리·유효성 확인까지 끝난 비율' },
  { k: 'otd', c: 'D', n: '납기율', def: '고객 요구일 이내 납품 건수 ÷ 총 납품 건수 × 100', src: '출하일지, 납품서, 고객 발주서', link: '납기준수 KPI 납품 건' },
  { k: 'acc', c: 'D', n: '납품정확도', def: '수량·품번·포장·식별 이상 없는 납품 건수 ÷ 총 납품 건수 × 100', src: '출하검사 체크시트, 고객 입고 피드백' },
  { k: 'm4', c: 'S', n: '4M변경율', def: '사전 통보·승인 후 적용된 4M 변경 건수 ÷ 전체 4M 변경 건수 × 100 (해당 월 변경 없음 = 100)', src: '4M 변경 신고서, 고객 승인 기록', link: '변경점관리(4M) 고객 승인 기록' },
  { k: 'line', c: 'E', n: '고객라인 가동율', def: '(고객 계획가동시간 − 당사 귀책 정지시간) ÷ 고객 계획가동시간 × 100', src: '고객 통보 자료, 고객 포털·스코어카드' },
]

export type MonKey = 'claim' | 'stop' | 'field' | 'freight' | 'notice' | 'portal'
/** 고객 모니터링 항목 (등급 산정에는 넣지 않는다) */
export const MON: { k: MonKey; n: string; u: string; link?: string }[] = [
  { k: 'claim', n: '고객불만 접수', u: '건', link: '부적합관리 고객 부적합 건수' },
  { k: 'stop', n: '고객 공급중단', u: '건' },
  { k: 'field', n: '필드반송·리콜·보증', u: '건' },
  { k: 'freight', n: '추가운임(특송) 발생', u: '건' },
  { k: 'notice', n: '고객 특별상황 통지', u: '건' },
  { k: 'portal', n: '고객 포털·스코어카드', u: '점' },
]

export const LINKED_IND: IndKey[] = IND.filter((x) => x.link).map((x) => x.k)
export const LINKED_MON: MonKey[] = MON.filter((x) => x.link).map((x) => x.k)

export const QS: { id: string; c: CatKey; t: string }[] = [
  { id: 'q1', c: 'Q', t: '공급 제품의 품질 수준(외관, 도금 두께, 밀착성 등)' },
  { id: 'q2', c: 'Q', t: '품질 문제 발생 시 초기 대응(봉쇄·선별)의 신속성과 정확성' },
  { id: 'q3', c: 'Q', t: '시정조치의 유효성 및 재발 방지 수준' },
  { id: 'q4', c: 'Q', t: '검사성적서·품질기록 등 품질 증빙 제공의 적정성' },
  { id: 'q5', c: 'D', t: '요구 납기 준수 수준' },
  { id: 'q6', c: 'D', t: '납품 수량·품번·포장·식별표시의 정확성' },
  { id: 'q7', c: 'D', t: '긴급 발주·일정 변경 요청에 대한 대응력' },
  { id: 'q8', c: 'S', t: '담당자 응대 태도 및 의사소통의 원활성' },
  { id: 'q9', c: 'S', t: '공정·자재·설비·작업자(4M) 변경 시 사전 통보 및 승인 절차 준수' },
  { id: 'q10', c: 'S', t: '고객 요구사항(특별특성, 포장, 문서 등) 반영 수준' },
  { id: 'q11', c: 'E', t: '가격 및 원가 경쟁력' },
  { id: 'q12', c: 'E', t: '신규 품목·사양 변경에 대한 기술 대응력' },
  { id: 'q13', c: 'E', t: '당사와의 거래에 대한 전반적 만족도' },
  { id: 'q14', c: 'E', t: '향후 거래 유지·확대 의향' },
]

export type SurveyType = 'send' | 'self'
export const STYPE: Record<SurveyType, string> = { send: '고객 발송', self: '자체점검' }
export const CTYPE = ['원청', '1차사', '기타'] as const
export const SCALE = ['매우 불만', '불만', '보통', '만족', '매우 만족']
export const COMPARE = ['우수', '동등', '미흡'] as const
export const ACTION_STATES = ['요구', '진행', '완료', '유효성 확인'] as const
export const MONTHS = Array.from({ length: 12 }, (_, index) => `${index + 1}월`)
export const SURVEY_INTRO = '귀사의 변함없는 협조에 감사드립니다. 당사는 공급 제품과 서비스에 대한 고객의 평가를 바탕으로 품질과 납기, 서비스 수준을 지속적으로 개선하고자 합니다. 각 문항에 대해 해당하는 만족 수준을 표시해 주시고, 개선이 필요한 사항은 자유롭게 기재해 주시기 바랍니다.'
export const SELF_REASON = '당사 고객사 중 원청 및 1차 협력사는 협력사를 대상으로 한 개별 설문에 회신하지 않는 경우가 대부분이어서, 설문지를 발송하더라도 회신을 받기 어려운 실정입니다. 이에 고객사의 운영 방침과 업무 부담을 존중하여 별도의 회신을 요청하지 않고, 고객사가 제공한 납품·품질 실적, 고객 통지 및 포털 평가 자료와 당사 월 성과지표 실적을 근거로 품질팀이 고객의 관점에서 만족도를 자체 점검하였습니다. 본 점검 결과는 고객 응답을 대신하는 참고 평가로 활용하며, 고객사로부터 평가 결과나 의견을 받는 경우에는 이를 우선 반영하겠습니다.'

export type Val = number | null
export type Months = Val[]

export interface CsConfig {
  company: string
  /** 종합점수 반영 비율: 설문 · 성과지표 (%) */
  ws: number
  wk: number
  /** 부문 가중치 (%) */
  cw: Record<CatKey, number>
  /** 전사 목표 종합점수 */
  target: number
  /** 지표별 목표 (%) */
  indT: Record<IndKey, number>
}

export interface CsCustomer {
  id: string
  /** 업체 목록(설정)의 업체명. 이 이름으로 ERP 기록을 찾는다. */
  name: string
  prod: string
  who: string
  stype: SurveyType
  ctype: string
  target: number
}

export interface CsPlan {
  date: string
  purpose: string
  scope: string
  sched: { t: string; o: string; m: boolean[] }[]
  roles: { r: string; d: string }[]
  method: string
}

export interface CsFile {
  id: string
  name: string
  size: number
  date: string
}

export interface CsSurvey {
  id: string
  cid: string
  yr: number
  date: string
  who: string
  pos: string
  type: SurveyType
  ctype: string
  period: string
  reason: string
  scores: Record<string, number>
  cmp: Partial<Record<CatKey, string>>
  c1: string
  c2: string
  files: CsFile[]
}

/** 직접 입력하는 성과지표 값 (한 고객사 · 한 해). 연동 지표는 ERP 값이 없는 달에만 쓴다. */
export interface CsKpiYear {
  ind: Partial<Record<IndKey, Months>>
  mon: Partial<Record<MonKey, Months>>
}

export interface CsAction {
  area: string
  cause: string
  action: string
  team: string
  due: string
  st: string
}

export interface CsReport {
  date: string
  actions: CsAction[]
  opinion: string
  next: string
}

export interface CsDoc {
  v: 1
  cfg: CsConfig
  customers: CsCustomer[]
  plan: Record<string, CsPlan>
  surveys: CsSurvey[]
  kpi: Record<string, Record<string, CsKpiYear>>
  report: Record<string, CsReport>
  updatedAt?: string
  updatedBy?: string
}

/** ERP 기록에서 계산한 값: 고객사 이름 → 지표 → 12개월 */
export type CsLinked = Record<string, { ind: Partial<Record<IndKey, Months>>; mon: Partial<Record<MonKey, Months>>; note: Record<string, string[]> }>

export const emptyMonths = (): Months => Array(12).fill(null)

export function blankDoc(): CsDoc {
  return {
    v: 1,
    cfg: {
      company: '우리하이피(주)', ws: 40, wk: 60, cw: { Q: 35, D: 30, S: 20, E: 15 }, target: 90,
      indT: { ship: 95, impr: 95, otd: 95, acc: 95, m4: 95, line: 95 },
    },
    customers: [],
    plan: {},
    surveys: [],
    kpi: {},
    report: {},
  }
}

export function planDefault(): CsPlan {
  const months = (on: number[]) => Array.from({ length: 12 }, (_, index) => on.includes(index))
  const all = Array.from({ length: 12 }, (_, index) => index)
  return {
    date: '',
    purpose: '고객의 요구 및 기대에 대한 충족 정도를 객관적 데이터와 고객 의견으로 정량 평가하고, 미달 부문에 대한 시정조치와 지속적 개선을 통해 고객만족을 향상시키는 것을 목적으로 한다.',
    scope: '당사가 제품을 공급하는 전 고객사를 대상으로 하며, 품질·납기·서비스·기타(가격·기술·종합) 부문의 고객 인식(설문조사)과 내부 실적(월 성과지표)을 통합하여 평가한다.',
    sched: [
      { t: '연간 고객만족도 평가계획 수립 및 승인', o: '품질팀', m: months([0]) },
      { t: '월 성과지표 집계·평가 및 대표이사 보고', o: '품질팀 / 관리팀', m: months(all) },
      { t: '미달 부문 시정조치 요구 및 유효성 확인', o: '품질팀 / 해당팀', m: months(all.slice(1)) },
      { t: '고객만족 설문조사서 배포 및 회수', o: '품질팀 / 영업팀', m: months([9, 10]) },
      { t: '설문·성과지표 통합 평가 및 보고서 작성', o: '품질팀', m: months([11]) },
      { t: '경영검토·차년도 성과지표·사업계획 반영', o: '품질팀 / 대표이사', m: months([11]) },
    ],
    roles: [
      { r: '품질팀(주관)', d: '계획 수립, 설문 배포·회수, 월 성과지표 집계·평가, 종합평가 보고, 시정조치 요구 및 유효성 확인' },
      { r: '관리팀(협조)', d: '납기·납품 실적, 추가운임 발생 등 성과지표 기초 데이터 제공' },
      { r: '영업팀(협조)', d: '설문 배포·회수 지원, 고객 통지·포털 정보 수집 및 고객 피드백 전달' },
      { r: '해당팀', d: '미달 부문 원인 분석, 시정조치 계획 수립·실행 및 결과 통보' },
      { r: '대표이사', d: '평가계획 및 월·연간 평가 결과 승인, 경영검토 반영 결정' },
    ],
    method: '설문지 직접 전달 또는 전자우편 배포, 고객 품질·구매 담당자 응답, 회수 후 품질팀 집계',
  }
}

export const blankReport = (): CsReport => ({ date: '', actions: [], opinion: '', next: '' })

/* ---------- 계산 ---------- */

export const f1 = (value: Val | undefined) => (value == null || Number.isNaN(value) ? '-' : (Math.round(value * 10) / 10).toFixed(1))
export type Grade = 'A' | 'B' | 'C' | 'D' | 'E' | 'F'
export const grade = (value: Val | undefined): Grade | '' =>
  value == null || Number.isNaN(value) ? '' : value >= 95 ? 'A' : value >= 90 ? 'B' : value >= 85 ? 'C' : value >= 80 ? 'D' : value >= 70 ? 'E' : 'F'
export const actionFor = (g: Grade | '') =>
  !g ? '' : g === 'A' ? '유지 관리' : g === 'B' ? '불만사항 관리 및 관련부서 대책 접수' : '시정조치 요구 및 개선대책 요청'
export function avg(values: (Val | undefined)[]): Val {
  const list = values.filter((value): value is number => typeof value === 'number' && !Number.isNaN(value))
  return list.length ? list.reduce((sum, value) => sum + value, 0) / list.length : null
}
export const sum = (values: (Val | undefined)[]) => values.reduce<number>((total, value) => total + (typeof value === 'number' ? value : 0), 0)

/** 업체명 비교용: 공백 · (주) · 주식회사 를 뺀다 */
export const companyKey = (name: string) => name.replace(/\(주\)|㈜|주식회사|\s+/g, '').toLowerCase()

/** 한 고객사 · 한 해의 성과지표: 달마다 ERP 값이 있으면 그 값, 없으면 직접 입력한 값 */
export interface KpiData {
  ind: Record<IndKey, Months>
  mon: Record<MonKey, Months>
}

export function kpiData(doc: CsDoc, linked: CsLinked, customer: CsCustomer, year: number): KpiData {
  const manual = doc.kpi[customer.id]?.[String(year)]
  const auto = linked[companyKey(customer.name)]
  const pick = (fromErp: Months | undefined, typed: Months | undefined) => Array.from({ length: 12 }, (_, m) => fromErp?.[m] ?? typed?.[m] ?? null)
  const ind = {} as Record<IndKey, Months>
  for (const x of IND) ind[x.k] = pick(x.link ? auto?.ind[x.k] : undefined, manual?.ind[x.k])
  const mon = {} as Record<MonKey, Months>
  for (const x of MON) mon[x.k] = pick(x.link ? auto?.mon[x.k] : undefined, manual?.mon[x.k])
  return { ind, mon }
}

function weighted(cfg: CsConfig, byCat: Record<CatKey, Val>): Val {
  let total = 0
  let weight = 0
  for (const cat of CATS) {
    const value = byCat[cat.k]
    if (value == null) continue
    const w = Number(cfg.cw[cat.k]) || 0
    total += value * w
    weight += w
  }
  return weight ? total / weight : null
}

export function kpiMonth(cfg: CsConfig, data: KpiData, month: number) {
  const cat = {} as Record<CatKey, Val>
  for (const c of CATS) cat[c.k] = avg(IND.filter((x) => x.c === c.k).map((x) => data.ind[x.k][month]))
  return { cat, tot: weighted(cfg, cat) }
}

export function kpiYear(cfg: CsConfig, data: KpiData) {
  const months = MONTHS.map((_, month) => kpiMonth(cfg, data, month))
  const cat = {} as Record<CatKey, Val>
  for (const c of CATS) cat[c.k] = avg(months.map((x) => x.cat[c.k]))
  return { months, cat, tot: avg(months.map((x) => x.tot)) }
}

export function surveyScore(cfg: CsConfig, survey: CsSurvey) {
  const cat = {} as Record<CatKey, Val>
  for (const c of CATS) cat[c.k] = avg(QS.filter((q) => q.c === c.k).map((q) => (survey.scores[q.id] ? survey.scores[q.id] * 20 : null)))
  return { cat, tot: weighted(cfg, cat) }
}

export function surveyForCustomer(doc: CsDoc, customerId: string, year: number) {
  const scores = doc.surveys.filter((s) => s.cid === customerId && s.yr === year).map((s) => surveyScore(doc.cfg, s))
  const cat = {} as Record<CatKey, Val>
  for (const c of CATS) cat[c.k] = avg(scores.map((x) => x.cat[c.k]))
  return { n: scores.length, cat, tot: avg(scores.map((x) => x.tot)) }
}

/** 종합점수 = 설문 × ws% + 성과지표 연평균 × wk%. 한쪽만 있으면 그 값 */
export function composite(doc: CsDoc, linked: CsLinked, customer: CsCustomer, year: number) {
  const s = surveyForCustomer(doc, customer.id, year)
  const data = kpiData(doc, linked, customer, year)
  const k = kpiYear(doc.cfg, data)
  const ws = Number(doc.cfg.ws) || 0
  const wk = Number(doc.cfg.wk) || 0
  const t = s.tot != null && k.tot != null ? (s.tot * ws + k.tot * wk) / (ws + wk || 1) : (s.tot ?? k.tot)
  return { s, k, t, data }
}

/* 자체점검: 실적으로 설문 점수를 제안한다 */
const KPI_FOR_QUESTION: Record<string, IndKey> = { q1: 'ship', q2: 'ship', q3: 'impr', q4: 'ship', q5: 'otd', q6: 'acc', q7: 'otd', q9: 'm4' }
const percentToScore = (value: Val) => (value == null ? null : value >= 95 ? 5 : value >= 90 ? 4 : value >= 85 ? 3 : value >= 80 ? 2 : 1)
const claimsToScore = (count: number) => (count <= 0 ? 5 : count === 1 ? 4 : count === 2 ? 3 : count === 3 ? 2 : 1)

export function evidence(cfg: CsConfig, data: KpiData, questionId: string): { t: string; s: number | null } {
  const key = KPI_FOR_QUESTION[questionId]
  if (key) {
    const ind = IND.find((x) => x.k === key)!
    const value = avg(data.ind[key])
    return { t: value == null ? '실적 없음' : `${ind.n} ${f1(value)}%`, s: percentToScore(value) }
  }
  if (questionId === 'q8' || questionId === 'q10') {
    const months = data.mon.claim.filter((value) => value != null)
    if (!months.length) return { t: '실적 없음', s: null }
    const count = sum(months)
    return { t: `고객불만 ${count}건`, s: claimsToScore(count) }
  }
  if (questionId === 'q13' || questionId === 'q14') {
    const value = kpiYear(cfg, data).tot
    return { t: value == null ? '실적 없음' : `성과지표 종합 ${f1(value)}`, s: percentToScore(value) }
  }
  return { t: '품질팀 판단', s: null }
}

/* ---------- 저장 전 정리 ---------- */

const text = (value: unknown, max = 2000) => (typeof value === 'string' ? value.slice(0, max) : '')
const num = (value: unknown, fallback: number, min = 0, max = 100) => {
  const n = Number(value)
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback
}
const date = (value: unknown) => (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : '')
const id = (value: unknown) => (typeof value === 'string' ? value.replace(/[^\w-]/g, '').slice(0, 40) : '')
function months(value: unknown, max = 100): Months {
  const list = Array.isArray(value) ? value : []
  return Array.from({ length: 12 }, (_, index) => {
    const raw = list[index]
    if (raw === null || raw === undefined || raw === '') return null
    const n = Number(raw)
    return Number.isFinite(n) ? Math.min(max, Math.max(0, Math.round(n * 100) / 100)) : null
  })
}
const record = (value: unknown): Record<string, unknown> => (value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {})
const list = (value: unknown, max: number) => (Array.isArray(value) ? value.slice(0, max) : [])
const yearKeys = (value: unknown) => Object.entries(record(value)).filter(([key]) => /^\d{4}$/.test(key))

/** 받은 문서를 정리한다. 모르는 값은 버리고 길이·범위를 제한한다. */
export function cleanDoc(raw: unknown): CsDoc {
  const base = blankDoc()
  const body = record(raw)
  const cfgRaw = record(body.cfg)
  const cwRaw = record(cfgRaw.cw)
  const indRaw = record(cfgRaw.indT)
  const cfg: CsConfig = {
    company: text(cfgRaw.company, 60) || base.cfg.company,
    ws: num(cfgRaw.ws, base.cfg.ws),
    wk: num(cfgRaw.wk, base.cfg.wk),
    cw: Object.fromEntries(CATS.map((c) => [c.k, num(cwRaw[c.k], base.cfg.cw[c.k])])) as Record<CatKey, number>,
    target: num(cfgRaw.target, base.cfg.target),
    indT: Object.fromEntries(IND.map((x) => [x.k, num(indRaw[x.k], base.cfg.indT[x.k])])) as Record<IndKey, number>,
  }
  const customers: CsCustomer[] = list(body.customers, 200).map((value) => {
    const c = record(value)
    return {
      id: id(c.id) || `c${Math.random().toString(36).slice(2, 8)}`,
      name: text(c.name, 80),
      prod: text(c.prod, 120),
      who: text(c.who, 80),
      stype: c.stype === 'self' ? 'self' : 'send',
      ctype: CTYPE.includes(c.ctype as (typeof CTYPE)[number]) ? String(c.ctype) : '기타',
      target: num(c.target, 90),
    }
  })
  const ids = new Set(customers.map((c) => c.id))
  const plan: Record<string, CsPlan> = {}
  for (const [year, value] of yearKeys(body.plan)) {
    const p = record(value)
    plan[year] = {
      date: date(p.date),
      purpose: text(p.purpose),
      scope: text(p.scope),
      sched: list(p.sched, 40).map((row) => {
        const r = record(row)
        const m = Array.isArray(r.m) ? r.m : []
        return { t: text(r.t, 200), o: text(r.o, 80), m: Array.from({ length: 12 }, (_, index) => Boolean(m[index])) }
      }),
      roles: list(p.roles, 20).map((row) => ({ r: text(record(row).r, 80), d: text(record(row).d, 400) })),
      method: text(p.method, 400),
    }
  }
  const surveys: CsSurvey[] = list(body.surveys, 500).flatMap((value) => {
    const s = record(value)
    const cid = id(s.cid)
    if (!ids.has(cid)) return []
    const scoresRaw = record(s.scores)
    const cmpRaw = record(s.cmp)
    return [{
      id: id(s.id) || `s${Math.random().toString(36).slice(2, 8)}`,
      cid,
      yr: num(s.yr, new Date().getFullYear(), 2000, 2100),
      date: date(s.date),
      who: text(s.who, 80),
      pos: text(s.pos, 80),
      type: s.type === 'self' ? 'self' : 'send',
      ctype: text(s.ctype, 20),
      period: text(s.period, 40),
      reason: text(s.reason),
      scores: Object.fromEntries(QS.flatMap((q) => {
        const n = Number(scoresRaw[q.id])
        return Number.isInteger(n) && n >= 1 && n <= 5 ? [[q.id, n]] : []
      })),
      cmp: Object.fromEntries(CATS.flatMap((c) => (COMPARE.includes(cmpRaw[c.k] as (typeof COMPARE)[number]) ? [[c.k, String(cmpRaw[c.k])]] : []))),
      c1: text(s.c1),
      c2: text(s.c2),
      files: list(s.files, 20).flatMap((row) => {
        const f = record(row)
        const fileId = id(f.id)
        return fileId ? [{ id: fileId, name: text(f.name, 160), size: num(f.size, 0, 0, 1e9), date: date(f.date) }] : []
      }),
    }]
  })
  const kpi: Record<string, Record<string, CsKpiYear>> = {}
  for (const [cid, value] of Object.entries(record(body.kpi))) {
    if (!ids.has(cid)) continue
    kpi[cid] = {}
    for (const [year, yearValue] of yearKeys(value)) {
      const y = record(yearValue)
      const indRow = record(y.ind)
      const monRow = record(y.mon)
      kpi[cid][year] = {
        ind: Object.fromEntries(IND.filter((x) => x.k in indRow).map((x) => [x.k, months(indRow[x.k])])),
        mon: Object.fromEntries(MON.filter((x) => x.k in monRow).map((x) => [x.k, months(monRow[x.k], x.k === 'portal' ? 100 : 9999)])),
      }
    }
  }
  const report: Record<string, CsReport> = {}
  for (const [year, value] of yearKeys(body.report)) {
    const r = record(value)
    report[year] = {
      date: date(r.date),
      actions: list(r.actions, 60).map((row) => {
        const a = record(row)
        return {
          area: text(a.area, 300), cause: text(a.cause, 600), action: text(a.action, 800), team: text(a.team, 80), due: date(a.due),
          st: ACTION_STATES.includes(a.st as (typeof ACTION_STATES)[number]) ? String(a.st) : '요구',
        }
      }),
      opinion: text(r.opinion, 4000),
      next: text(r.next, 4000),
    }
  }
  return { v: 1, cfg, customers, plan, surveys, kpi, report }
}
