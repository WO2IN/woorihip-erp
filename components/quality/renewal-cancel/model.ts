import { type QualificationLedgerRow } from '@/lib/qualification-ledger'

export const RENEWAL_KINDS = ['정기', '수시', '복귀'] as const
export type RenewalKind = (typeof RENEWAL_KINDS)[number]
export const RENEWAL_VERDICTS = ['적격', '부적격'] as const
export type RenewalVerdict = (typeof RENEWAL_VERDICTS)[number]

export const FILTERS = [
  { id: '전체', label: '전체' },
  { id: 'D-90', label: 'D-90 이내' },
] as const
export type ScheduleFilter = (typeof FILTERS)[number]['id']

export const RENEWAL_BASIS = [
  { term: '갱신', body: '내부심사원은 역량 재평가, 검사원은 실기·교육 충족 후 만료일을 1년 연장합니다.' },
  { term: '정지', body: '재평가 부적격, 자격 정지 합의, 대상 기준 미달일 때 자격을 멈춥니다.' },
  { term: '취소', body: '퇴사, 유효기간 만료, 인증서 제외가 확정되면 자격을 취소합니다.' },
  { term: '절차', body: '갱신 대상 확인 → 자격 유지 요건 → 역량 재평가 → 부장 승인 → 대장 · 인정서.' },
] as const

export const PROCESS_STEPS = [
  { title: '갱신 대상 확인', detail: 'D-90 알림 · 대상 확정' },
  { title: '자격 유지 요건', detail: '연 1회 심사 참여 실적' },
  { title: '역량 재평가', detail: '적격성평가서 · 시험' },
  { title: '부장 승인', detail: '재평가 결과 결재' },
  { title: '대장 · 인정서', detail: '갱신일 입력 · 발행' },
] as const
export const CANCEL_REASONS = ['선택하세요', '퇴사', '불합격', '유출', '미수행'] as const
export const RETURN_CONDITIONS = ['재교육 · 재평가', '재교육', '재평가'] as const
/** 대장 연도 열이 비어 있을 때 보여주는 갱신 일정. 대장에 날짜가 있으면 그쪽이 우선입니다. */
const SCHEDULE_DRAFT: Record<string, { recent?: string; next?: string }> = {
  'QA-00': { recent: '2026-01-05', next: '2027-01-04' },
  'QA-01': { recent: '2026-01-05', next: '2027-01-04' },
  'QA-02': { recent: '2026-01-05', next: '2027-01-04' },
  'QA-03': { recent: '2026-01-05', next: '2027-01-04' },
  'QA-10': { recent: '2026-01-05', next: '2027-01-04' },
  'QA-16': { recent: '2025-01-03', next: '2027-01-04' },
  'QA-17': { recent: '2026-01-05', next: '2027-01-04' },
  'QA-19': { recent: '2026-01-05', next: '2027-01-04' },
  'QA-20': { recent: '2026-01-05', next: '2027-01-04' },
  'QA-22': { recent: '2026-01-30', next: '2027-01-04' },
  'QA-23': { next: '2027-08-14' },
  'QA-24': { next: '2027-08-28' },
  'QA-25': { next: '2027-09-07' },
}

/** 대장 2026.01.05 인증취소 기록. 취소일자가 비어 있으면 미기재입니다. */
export const CANCEL_LOG = [
  { name: '서우미', certNo: 'QA-11', date: '2025-02-08', reason: '퇴사' },
  { name: '도유진', certNo: 'QA-18', date: '2025-04-15', reason: '퇴사' },
  { name: '루아', certNo: 'QA-18', date: '2025-07-01', reason: '퇴사' },
  { name: '최영석', certNo: 'QA-01', date: '', reason: '퇴사' },
  { name: '조미혜', certNo: 'QA-02', date: '', reason: '퇴사' },
  { name: '김한욱', certNo: 'QA-04', date: '', reason: '퇴사' },
  { name: '이승자', certNo: 'QA-05', date: '', reason: '퇴사' },
  { name: '송국진', certNo: 'QA-06', date: '', reason: '퇴사' },
  { name: '김연진', certNo: 'QA-07', date: '', reason: '퇴사' },
  { name: '이영희', certNo: 'QA-08', date: '', reason: '퇴사' },
  { name: '나윤환', certNo: 'QA-09', date: '', reason: '퇴사' },
  { name: '윤희', certNo: 'QA-12', date: '', reason: '퇴사' },
] as const

export type ExamHit = {
  id: string
  examineeId?: string
  examinee: string
  examDate: string
  score: number
  passed: boolean
  paperTitle: string
  paperStep: string
  passScore: number
  source: 'auditor' | 'inspector'
}

function parseIso(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null
  const [year, month, day] = value.split('-').map(Number)
  const date = new Date(year, month - 1, day)
  return Number.isNaN(date.getTime()) ? null : date
}

export function daysUntil(iso: string, today: string) {
  const target = parseIso(iso)
  const now = parseIso(today)
  if (!target || !now) return null
  return Math.round((target.getTime() - now.getTime()) / 86_400_000)
}

const CANCEL_REASON_LABELS = ['퇴사', '불합격', '유효', '미수행', '재평가 부적격', '유효기간 만료', '자격 정지', '본인 요청', '기타'] as const

/** 취소 이력 표시용. 과거에 처리·체크 항목까지 한 줄로 저장된 값도 짧은 사유만 보여 줍니다. */
export function cancelHistoryReason(raw: string) {
  if (!raw.trim()) return '퇴사'
  const known = CANCEL_REASON_LABELS.find((label) => raw.includes(label))
  if (known) return known
  const first = raw.split(' · ').find((part) => part && part !== '취소' && part !== '정지')
  return first || raw
}

export function dotDate(iso: string) {
  return iso ? iso.replaceAll('-', '.') : '—'
}

export function dLabel(days: number) {
  if (days === 0) return 'D-day'
  return days > 0 ? `D-${days}` : `D+${Math.abs(days)}`
}

export function recentRenewal(row: QualificationLedgerRow) {
  const dates = Object.values(row.renewals).filter((value) => /^\d{4}-\d{2}-\d{2}$/.test(value)).sort()
  return dates.at(-1) || SCHEDULE_DRAFT[row.certNo]?.recent || ''
}

export function scheduleDate(row: QualificationLedgerRow) {
  return row.plannedRenewalDate || row.expiryDate || SCHEDULE_DRAFT[row.certNo]?.next || ''
}

export function basisLabel(qualification: string) {
  if (qualification === '내부품질감사') return '[부표2]'
  if (qualification === '품질검사원' || qualification === '수입·신뢰성 검사' || qualification === '출하공정목시검사') return '[부표3]'
  return '—'
}

export function passLine(qualification: string) {
  return qualification === '내부품질감사' ? 80 : 60
}

export function addYears(iso: string, years: number) {
  const date = parseIso(iso)
  if (!date) return ''
  date.setFullYear(date.getFullYear() + years)
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

export type SchedulePerson = {
  row: QualificationLedgerRow
  date: string
  recent: string
  acquired: string
  days: number | null
  cancelled: boolean
}

export function judgeClass(value: string) {
  if (value === '충족' || value === '확인') return 'bg-emerald-100 text-emerald-700'
  if (value === '재평가 필요') return 'bg-amber-100 text-amber-800'
  return 'bg-slate-100 text-slate-500'
}
