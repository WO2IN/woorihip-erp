/**
 * 교육관리 (품질관리 › 교육관리). 교육관리시스템_우리하이피_2026.html 을 옮겼다.
 * 계획서 4종(일반 · 법정 · 안전보건 · 소방)의 항목은 'edu-plans', 문서 정보는 'edu-plan-meta', 교육일지는 'edu-journals' 컬렉션.
 */

export const EDU_CATEGORIES = [
  { id: 'general', label: '일반교육', title: '일반 교육훈련 계획서', col3: '인원', page: '1/4' },
  { id: 'legal', label: '법정교육', title: '법정교육 계획서', col3: '방법', page: '2/4' },
  { id: 'safety', label: '안전보건교육', title: '안전보건 · 중대재해 교육 계획서', col3: '방법', page: '3/4' },
  { id: 'fire', label: '소방교육', title: '소방 교육훈련 계획서', col3: '방법', page: '4/4' },
] as const

export type EduCategory = (typeof EDU_CATEGORIES)[number]['id']

export const EDU_JOURNALS_COLLECTION = 'edu-journals'
export const EDU_PLANS_COLLECTION = 'edu-plans'

export const EDU_PLAN_META_COLLECTION = 'edu-plan-meta'

/** 월 칸 표시: 계획 ○ / 진행 ◐ · 실시 ● (원본과 같은 기호) */
export const PLAN_MARK = '○'
export const ACT_ING = '◐'
export const ACT_DONE = '●'
export type EduMonthMark = { p: '' | typeof PLAN_MARK; a: '' | typeof ACT_ING | typeof ACT_DONE }

/** 계획서 한 줄 (교육 항목). 교육일지는 planId 로 이 항목에 연결한다. */
export interface EduPlanItem {
  id: string
  year: number
  cat: EduCategory
  /** 계획서 안 순서 (작을수록 위) */
  order: number
  course: string
  subject: string
  /** 교육대상: 부문 · 대상 · 인원(일반) 또는 방법(나머지) */
  sector: string
  target: string
  col3: string
  /** 강사(교육기관) */
  inst: string
  /** 시간(Hr). 원본처럼 비워 둘 수 있어 글자로 둔다 */
  hours: string
  law: string
  note: string
  /** 1~12월 */
  m: EduMonthMark[]
}

/** 계획서 문서 정보 (연도 · 구분마다). id = `${year}-${cat}` */
export interface EduPlanMeta {
  id: string
  docNo: string
  date: string
  page: string
  note: string
}

/** 작성일자: 저장은 2026-01-15, 예전 값 '2026. 01. 15' 도 읽는다 */
export const planDateValue = (date: string) => {
  const match = date.match(/(\d{4})\D+(\d{1,2})\D+(\d{1,2})/)
  return match ? `${match[1]}-${match[2].padStart(2, '0')}-${match[3].padStart(2, '0')}` : ''
}
/** 인쇄용 작성일자: 2026. 01. 15 */
export const planDateText = (date: string) => {
  const value = planDateValue(date)
  return value ? value.replaceAll('-', '. ') : date
}

export const blankMonths = (): EduMonthMark[] => Array.from({ length: 12 }, () => ({ p: '', a: '' }))
export const defaultPlanMeta = (year: number, cat: EduCategory): EduPlanMeta => {
  const info = EDU_CATEGORIES.find((item) => item.id === cat)!
  return { id: `${year}-${cat}`, docNo: `EDU-${year}-0${EDU_CATEGORIES.indexOf(info) + 1}`, date: `${year}-01-15`, page: info.page, note: '' }
}

/** 교육일지 사진. fileId 로 /api/files/<fileId> 에서 본다. page = 몇 번째 교육내용 쪽에 붙은 사진인지 */
export interface EduJournalImage {
  fileId: string
  caption: string
  page: number
}

/** 교육일지 (실시 기록). 2021~2025년 것은 교육관리시스템_우리하이피_2026.html 에서 옮겨 왔다. */
export interface EduJournal {
  id: string
  cat: EduCategory
  form?: string
  no: string
  type: string
  subject: string
  /** 사내 · 사외 */
  instType: string
  inst: string
  date: string
  dateEnd: string
  time: string
  hours: number | null
  attend: string
  target: string
  prep: string
  place: string
  /** 교육 내용 (쪽마다 한 덩어리) */
  pages: string[]
  participants: string
  evalTxt: string
  suggest: string
  images: EduJournalImage[]
  /** 출력 양식: ed = 교육일지/산업안전보건교육일지(첨부 양식). formOld = 원본 HTML 의 예전 양식(rec · sh) */
  formOld?: string
  /** 아래는 원본 산업안전보건교육일지(sh)에서 온 칸 */
  writer?: string
  /** 교육의 구분 (예전 번호 1~6) */
  kind?: string | number
  kindEtc?: string
  /** 교육인원: t=대상 · d=실시 · n=미실시, T=계 · M=남 · F=여 · R=비고 */
  cnt?: Partial<Record<'tT' | 'tM' | 'tF' | 'tR' | 'dT' | 'dM' | 'dF' | 'dR' | 'nT' | 'nM' | 'nF' | 'nR', string>>
  reason?: string
  conductors?: { name?: string; title?: string; date?: string; place?: string }[]
  special?: string
  /** 아래는 앱에서 작성한 일지의 첨부 양식 칸 (원본 HTML 의 openJ 와 같다) */
  /** 교육의 구분 (첨부 양식 번호 1~6, 복수). 있으면 kind 대신 쓴다 */
  kinds?: number[]
  goal?: string
  /** 교육자료: g=교안 · p=프로젝터 · v=VTR · e=기타 (1이면 ○), eTxt=기타 자료명 */
  mats?: { g?: number; p?: number; v?: number; e?: number; eTxt?: string }
  /** 교육실시자 (직명 · 성명 · 교육실시 장소). 있으면 conductors 대신 쓴다 */
  conds?: { title: string; name: string; place: string }[]
  /** 연결한 교육계획 항목 (EduPlanItem.id). 원본과 같이 교육일자 연도 · 같은 구분의 계획에서 고른다 */
  planId?: string
  sourceFile: string
  createdAt: string
  createdBy: string
  updatedAt?: string
  updatedBy?: string
}

/** 교육일지 번호 머리 (원본과 같이 <머리><yyMMdd>-<순번>) */
export const EDU_JOURNAL_PREFIX: Record<EduCategory, string> = { general: '일반', legal: '법정', safety: '안전', fire: '소방' }

export interface EduStats {
  /** 계획 횟수 (항목 × 계획 월) */
  planned: number
  done: number
  ing: number
  /** 계획 월이 지났는데 실시(●) 안 한 횟수 */
  late: number
  rate: number
  hours: number
  doneHours: number
}

/** 원본 stat(): 계획 ○ 횟수 대비 실시 ● 횟수. 지연 = 지난 달(지금 달 제외)까지 계획했는데 ● 가 없는 것. nowMonth 는 0~11, 지난 연도면 12 */
export function eduStats(plans: EduPlanItem[], nowMonth: number): EduStats {
  let planned = 0
  let done = 0
  let ing = 0
  let late = 0
  let hours = 0
  let doneHours = 0
  for (const item of plans) {
    const h = parseFloat(item.hours) || 0
    item.m.forEach((mark, index) => {
      if (mark.p) { planned += 1; hours += h }
      if (mark.a === ACT_DONE) { done += 1; doneHours += h }
      if (mark.a === ACT_ING) ing += 1
      if (mark.p && mark.a !== ACT_DONE && index < nowMonth) late += 1
    })
  }
  return { planned, done, ing, late, rate: planned ? Math.round((done / planned) * 100) : 0, hours, doneHours }
}

export const formatHours = (value: number) => (Number.isInteger(value) ? String(value) : value.toFixed(1))
