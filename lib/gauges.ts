// 계측기 이력관리: 계측기 대장 + 교정 이력. 계측기 한 대가 records 한 행이고, 교정 이력은 그 안에 쌓는다.
import { addMonths, differenceInCalendarDays, format, parseISO } from 'date-fns'

export const GAUGES_COLLECTION = 'gauges'
export const GAUGE_STATUSES = ['사용', '보류', '폐기'] as const
/** 교정: 외부 기관 교정 대상(계획서 ○) / 비교정: 교정 대상이 아닌 자체 점검 품목(계획서 ■) */
export const CALIBRATION_TYPES = ['교정', '비교정'] as const
export const CALIBRATION_RESULTS = ['합격', '불합격'] as const
/** 교정 예정일이 이 날수 안으로 들어오면 '교정 임박'으로 본다. */
export const DUE_SOON_DAYS = 30

export type GaugeStatus = (typeof GAUGE_STATUSES)[number]
export type CalibrationType = (typeof CALIBRATION_TYPES)[number]
export type CalibrationResult = (typeof CALIBRATION_RESULTS)[number]

export interface Calibration {
  id: string
  /** 교정일 YYYY-MM-DD */
  date: string
  agency: string
  result: CalibrationResult
  certNo: string
  note: string
  /** 교정 성적서 (stored_files id) */
  fileId?: string
  fileName?: string
  createdAt: string
  createdBy: string
}

export interface Gauge {
  id: string
  /** 관리번호 */
  no: string
  name: string
  /** 형식 및 규격 */
  spec: string
  /** 제조번호 */
  serial: string
  floor: string
  location: string
  owner: string
  /** 교정 주기 (개월) */
  cycleMonths: number
  /** 교정 계획월 YYYY-MM. 이 달부터 교정 주기마다 연간 계획표에 표시한다. 빈 값이면 계획 없음. */
  planStart: string
  calibrationType: CalibrationType
  status: GaugeStatus
  note: string
  calibrations: Calibration[]
  createdAt: string
  updatedAt: string
}

/** 계측기 기본 정보 (교정 이력·시각 제외). 등록·수정 폼이 다루는 항목. */
export type GaugeInput = Omit<Gauge, 'id' | 'calibrations' | 'createdAt' | 'updatedAt'>
export type CalibrationInput = Pick<Calibration, 'date' | 'agency' | 'result' | 'certNo' | 'note'>

export type DueState = 'overdue' | 'soon' | 'ok' | 'none' | 'inactive'

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/
const ISO_MONTH = /^\d{4}-(0[1-9]|1[0-2])$/

function text(value: unknown, max = 120) {
  return typeof value === 'string' ? value.trim().slice(0, max) : ''
}

function pick<T extends string>(value: unknown, options: readonly T[], fallback: T): T {
  return options.includes(value as T) ? (value as T) : fallback
}

export function emptyGaugeInput(): GaugeInput {
  return {
    no: '', name: '', spec: '', serial: '',
    floor: '', location: '', owner: '', cycleMonths: 12, planStart: '', calibrationType: '교정', status: '사용', note: '',
  }
}

/** 요청 본문을 계측기 기본 정보로 검증한다. 잘못되면 사용자에게 보여줄 메시지를 돌려준다. */
export function parseGaugeInput(body: unknown): { value: GaugeInput } | { error: string } {
  const raw = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>
  const no = text(raw.no, 40)
  const name = text(raw.name, 80)
  if (!no) return { error: '관리번호를 입력해 주세요.' }
  if (!name) return { error: '계측기명을 입력해 주세요.' }
  const cycleMonths = Number(raw.cycleMonths)
  if (!Number.isInteger(cycleMonths) || cycleMonths < 1 || cycleMonths > 120) {
    return { error: '교정 주기는 1~120개월 사이로 입력해 주세요.' }
  }
  const planStart = text(raw.planStart, 7)
  if (planStart && !ISO_MONTH.test(planStart)) return { error: '교정 계획월을 올바르게 입력해 주세요.' }
  const floor = text(raw.floor, 4)
  return {
    value: {
      no,
      name,
      spec: text(raw.spec, 200),
      serial: text(raw.serial),
      floor: ['1', '2', '3'].includes(floor) ? floor : '',
      location: text(raw.location),
      owner: text(raw.owner, 40),
      cycleMonths,
      planStart,
      calibrationType: pick(raw.calibrationType, CALIBRATION_TYPES, '교정'),
      status: pick(raw.status, GAUGE_STATUSES, '사용'),
      note: text(raw.note, 500),
    },
  }
}

export function parseCalibrationInput(raw: Record<string, unknown>): { value: CalibrationInput } | { error: string } {
  const date = text(raw.date, 10)
  if (!ISO_DATE.test(date) || Number.isNaN(parseISO(date).getTime())) return { error: '교정일을 입력해 주세요.' }
  return {
    value: {
      date,
      agency: text(raw.agency, 80),
      result: pick(raw.result, CALIBRATION_RESULTS, '합격'),
      certNo: text(raw.certNo, 60),
      note: text(raw.note, 300),
    },
  }
}

/** 가장 최근 교정 (교정일 기준) */
export function lastCalibration(gauge: Pick<Gauge, 'calibrations'>): Calibration | undefined {
  return gauge.calibrations.reduce<Calibration | undefined>((latest, item) => (!latest || item.date > latest.date ? item : latest), undefined)
}

/** 다음 교정 예정일 = 최근 교정일 + 교정 주기. 교정 이력이 없으면 빈 값. */
export function nextDueDate(gauge: Pick<Gauge, 'calibrations' | 'cycleMonths'>): string {
  const last = lastCalibration(gauge)
  return last ? format(addMonths(parseISO(last.date), gauge.cycleMonths), 'yyyy-MM-dd') : ''
}

/** 오늘부터 다음 교정 예정일까지 남은 날 (지났으면 음수). 예정일이 없으면 null. */
export function daysUntilDue(gauge: Pick<Gauge, 'calibrations' | 'cycleMonths'>, today: string): number | null {
  const due = nextDueDate(gauge)
  return due ? differenceInCalendarDays(parseISO(due), parseISO(today)) : null
}

export function dueState(gauge: Pick<Gauge, 'calibrations' | 'cycleMonths' | 'status'>, today: string): DueState {
  if (gauge.status !== '사용') return 'inactive'
  const days = daysUntilDue(gauge, today)
  if (days === null) return 'none'
  if (days < 0) return 'overdue'
  return days <= DUE_SOON_DAYS ? 'soon' : 'ok'
}

/** 해당 연도에 교정이 계획된 달 (1~12). 교정 계획월부터 교정 주기마다 반복한다. */
export function plannedMonths(gauge: Pick<Gauge, 'planStart' | 'cycleMonths'>, year: number): number[] {
  if (!ISO_MONTH.test(gauge.planStart) || gauge.cycleMonths < 1) return []
  const [startYear, startMonth] = gauge.planStart.split('-').map(Number)
  const start = startYear * 12 + startMonth - 1
  const first = year * 12
  const last = first + 11
  const months: number[] = []
  const skip = Math.max(0, Math.ceil((first - start) / gauge.cycleMonths))
  for (let at = start + skip * gauge.cycleMonths; at <= last; at += gauge.cycleMonths) {
    months.push(at - first + 1)
  }
  return months
}

/** 계획월의 교정을 했는지: 계획월 앞뒤로 교정 주기의 절반 안에 교정 기록이 있으면 실시로 본다. (12개월 주기 7월 계획 → 그해 1~12월) */
export function planFulfilled(gauge: Pick<Gauge, 'calibrations' | 'cycleMonths'>, year: number, month: number): boolean {
  const at = year * 12 + month - 1
  const half = gauge.cycleMonths / 2
  return gauge.calibrations.some((item) => {
    const [itemYear, itemMonth] = item.date.split('-').map(Number)
    const index = itemYear * 12 + itemMonth - 1
    return index >= at - half && index < at + half
  })
}
