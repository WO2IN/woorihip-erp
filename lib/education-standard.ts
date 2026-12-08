/**
 * 교육관리 › 법정기준 내용. 처음 값은 교육관리시스템_우리하이피_2026.html 의 std() (첨부 엑셀 「교육 2026」 시트 정리).
 * 화면에서 고치면 settings 의 EDU_STANDARD_KEY 에 통째로 저장한다.
 */

export const EDU_STANDARD_KEY = 'edu-standard'

/** check = 원본 자료끼리 다르거나 근거 확인이 필요한 값 (노란 표시) */
export type StdValue = { text: string; check?: boolean }

export interface EduStandard {
  legal: { name: string; target: string; law: string; cycle: string; time: StdValue; fine: StdValue; note: StdValue }[]
  safety: { group: string; rows: { target: string; time: string; note: string }[] }[]
  duty: { target: string; first: string; refresh: string; note: StdValue }[]
  dutyFoot: string
  serious: { name: string; target: string; cycle: string; time: string; basis: string }[]
  source: string
}

const v = (text: string, check = false): StdValue => (check ? { text, check } : { text })

export const DEFAULT_EDU_STANDARD: EduStandard = {
  legal: [
    { name: '산업안전 교육', target: '5인 이상 사업장 모든 근로자', law: '산업안전보건법 제29조', cycle: '반기', time: v('사무직 6h↑ / 현장직 12h↑'), fine: v('인당 500만원 이하'), note: v('첨부 시트 간 조항(제29조/제31조)·주기 표기 상이 — 확인 필요', true) },
    { name: '직장 내 성희롱 예방', target: '모든 근로자', law: '남녀고용평등법 제13조', cycle: '연 1회', time: v('1시간 이상'), fine: v('500만원 이하'), note: v('사내교육 가능') },
    { name: '직장 내 장애인 인식개선', target: '사업주 및 전직원', law: '장애인고용촉진법 제5조의2', cycle: '연 1회', time: v('1시간 이상'), fine: v('300만원 이하'), note: v('사내교육 가능') },
    { name: '개인정보 보호', target: '개인정보취급자', law: '개인정보 보호법 제28조', cycle: '연 1회 (권장)', time: v('규정 없음'), fine: v('첨부 "5억원 이하" — 미실시 과태료 근거 확인 필요', true), note: v('관리자 온라인 / 작업자 교육일지') },
    { name: '퇴직연금 교육', target: '퇴직연금 가입자', law: '근로자퇴직급여 보장법 제32조', cycle: '연 1회', time: v('—'), fine: v('1,000만원 이하'), note: v('사내교육') },
    { name: '직장 내 괴롭힘 예방', target: '근로자', law: '근로기준법 제93조 제11호', cycle: '연 1회 (권장)', time: v('법정 의무 여부 확인 필요', true), fine: v('확인 필요', true), note: v('취업규칙 기재사항') },
  ],
  safety: [
    { group: '정기교육', rows: [{ target: '관리감독자', time: '16시간 / 년', note: '' }, { target: '사무직 근로자', time: '6시간 / 반기', note: '' }, { target: '생산직 근로자', time: '12시간 / 반기', note: '' }] },
    { group: '채용 시 교육', rows: [{ target: '일용직 (7일 이하)', time: '1시간', note: '직무 배치 전 실시' }, { target: '일용직 (7일~30일 이하)', time: '4시간', note: '' }, { target: '일용직 외 근로자', time: '8시간', note: '' }] },
    { group: '작업내용 변경 시', rows: [{ target: '일용직 (7일 이하)', time: '1시간', note: '' }, { target: '일용직 외 근로자', time: '2시간', note: '' }] },
    { group: '특별안전보건교육', rows: [{ target: '일용직', time: '2시간', note: '타워크레인 신호수 8시간 · 특별작업 해당 시' }, { target: '일용직 외', time: '16시간', note: '단기·간헐 작업 2시간 이상' }] },
  ],
  duty: [
    { target: '안전보건관리책임자', first: '6시간', refresh: '6시간', note: v('신규: 선임 후 3개월 이내') },
    { target: '안전관리자', first: '34시간', refresh: '24시간', note: v('') },
    { target: '보건관리자', first: '34시간', refresh: '24시간', note: v('') },
    { target: '안전보건관리담당자', first: '16시간', refresh: '8시간', note: v('"중대재해교육" 시트는 보수 연1회로 기재 — 2년 주기와 상이, 확인 필요', true) },
  ],
  dutyFoot: '※ 안전보건공단 교육 이수 시 정부 전산망에 ①업체 ②교육자 ③교육명 자동 등록',
  serious: [
    { name: '중대재해처벌법 기본교육', target: '중간관리자, 근로자', cycle: '권장 수시', time: '2시간', basis: '고용노동부·KOSHA 지침 (권장)' },
    { name: '경영책임자 안전보건교육', target: '사업주·경영책임자', cycle: '중대재해 발생 사업장 통보 후', time: '총 20시간', basis: '중대재해처벌법 제8조 · 시행령 제6조' },
  ],
  source: '출처: 첨부 엑셀 「교육 2026」 각 시트 (작성일 2026.01.15 / 2026.03.30). 노란 표시는 원본 자료끼리 다르거나 근거 확인이 필요한 값입니다. 법령 개정 여부는 국가법령정보센터(law.go.kr)에서 최신 확인이 필요합니다.',
}

const str = (value: unknown, max = 300) => (typeof value === 'string' ? value.slice(0, max) : '')
const val = (value: unknown): StdValue => {
  const raw = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>
  return raw.check ? { text: str(raw.text), check: true } : { text: str(raw.text) }
}
const list = (value: unknown, max = 50) => (Array.isArray(value) ? value.slice(0, max) : []).map((row) => (row && typeof row === 'object' ? row as Record<string, unknown> : {}))

/** 저장 전에 모양을 맞춘다 (모르는 칸은 버림) */
export function cleanEduStandard(body: unknown): EduStandard {
  const raw = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>
  return {
    legal: list(raw.legal).map((row) => ({ name: str(row.name), target: str(row.target), law: str(row.law), cycle: str(row.cycle), time: val(row.time), fine: val(row.fine), note: val(row.note) })),
    safety: list(raw.safety).map((group) => ({ group: str(group.group), rows: list(group.rows).map((row) => ({ target: str(row.target), time: str(row.time), note: str(row.note) })) })),
    duty: list(raw.duty).map((row) => ({ target: str(row.target), first: str(row.first), refresh: str(row.refresh), note: val(row.note) })),
    dutyFoot: str(raw.dutyFoot, 500),
    serious: list(raw.serious).map((row) => ({ name: str(row.name), target: str(row.target), cycle: str(row.cycle), time: str(row.time), basis: str(row.basis) })),
    source: str(raw.source, 1000),
  }
}
