// 사내 검교정: 층마다 도금두께측정기(XRF) 한 대를 매일 교정시편으로 5번 재서 기준값 ±허용범위 안인지 기록한다.
// 종이 양식 '사내 검교정 성적서'(측정주기 1회/1일, 관리범위 합격 5% 미만)를 그대로 옮긴 것.
import { cleanText } from '@/lib/text'

export const INTERNAL_CHECK_COLLECTION = 'gauge-internal-checks'
export const INTERNAL_CHECK_SETTINGS_KEY = 'gaugeInternalCheckSetup'
export const INTERNAL_CHECK_FLOORS = ['1', '2', '3'] as const
/** 시편 하나를 재는 횟수 (#1 ~ #5) */
export const READING_COUNT = 5
export const DEFAULT_TOLERANCE_PCT = 5

export type CheckFloor = (typeof INTERNAL_CHECK_FLOORS)[number]
export type CheckJudge = 'PASS' | 'FAIL'

/** 교정시편. 예) Ni 2.732 */
export interface Specimen {
  element: string
  /** 기준 두께 (㎛) */
  value: number
}

/** 층별 기본 정보 (성적서 머리칸 + 시편) */
export interface FloorSetup {
  /** 계측기 관리번호. 예) WR-QM-40 */
  gaugeNo: string
  gaugeName: string
  place: string
  maker: string
  owner: string
  /** 관리범위 (± %) */
  tolerancePct: number
  specimens: Specimen[]
}

export type CheckSetup = Record<CheckFloor, FloorSetup>

/** 작성 · 검토 · 승인 서명: 층 + 달마다 한 장의 성적서에 서명한다. 서명 그림은 각자 내 정보에 올려 둔 것을 쓴다. */
export const INTERNAL_CHECK_SIGNS_COLLECTION = 'gauge-internal-check-signs'
export const INTERNAL_CHECK_SIGN_STEPS = ['작성', '검토', '승인'] as const
export type CheckSignStep = (typeof INTERNAL_CHECK_SIGN_STEPS)[number]
export interface CheckSign { userId: string; name: string; at: string }
export type CheckSigns = Partial<Record<CheckSignStep, CheckSign>>
export interface CheckSignRecord { id: string; floor: CheckFloor; month: string; signs: CheckSigns }
export const checkSignId = (floor: CheckFloor, month: string) => `${floor}-${month}`
export const isCheckMonth = (value: unknown): value is string => typeof value === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(value)
export const isCheckSignStep = (value: unknown): value is CheckSignStep => INTERNAL_CHECK_SIGN_STEPS.includes(value as CheckSignStep)

/** 한 번 잰 기록 = 시편 한 줄 */
export interface InternalCheck {
  id: string
  floor: CheckFloor
  /** 측정일 YYYY-MM-DD */
  date: string
  element: string
  /** 기준 두께 (㎛). 시편 값을 나중에 바꿔도 이 기록은 잰 날의 값으로 판정한다. */
  standard: number
  tolerancePct: number
  /** #1 ~ #5 측정값 (㎛) */
  readings: number[]
  note: string
  createdAt: string
  createdBy: string
}

export function emptyFloorSetup(floor: CheckFloor): FloorSetup {
  return {
    gaugeNo: '', gaugeName: '도금두께 측정기', place: `${floor}층 측정실`, maker: '', owner: '',
    tolerancePct: DEFAULT_TOLERANCE_PCT,
    specimens: [{ element: 'Ni', value: 2.732 }, { element: 'Sn', value: 2.085 }],
  }
}

const round = (value: number, digits = 4) => Math.round(value * 10 ** digits) / 10 ** digits

/** 관리범위 Min · Max = 기준값 × (1 ∓ 허용%) */
export function limits(standard: number, tolerancePct: number) {
  const span = standard * (tolerancePct / 100)
  return { min: round(standard - span), max: round(standard + span) }
}

/** 측정값 Min · Max · 평균과 판정. 다섯 번 모두 관리범위 안이어야 PASS. */
export function evaluate(check: Pick<InternalCheck, 'standard' | 'tolerancePct' | 'readings'>) {
  const { min, max } = limits(check.standard, check.tolerancePct)
  const values = check.readings
  const low = Math.min(...values)
  const high = Math.max(...values)
  const avg = round(values.reduce((sum, value) => sum + value, 0) / values.length)
  const judge: CheckJudge = values.every((value) => value >= min && value <= max) ? 'PASS' : 'FAIL'
  return { min, max, low, high, avg, judge }
}

/** 시편 표시 이름. 예) Ni 2.732 */
export const specimenLabel = (item: { element: string; value?: number; standard?: number }) => `${item.element} ${item.value ?? item.standard}`

function positive(value: unknown) {
  const number = typeof value === 'number' ? value : Number(String(value ?? '').trim())
  return Number.isFinite(number) && number > 0 ? number : null
}

function parseSpecimens(raw: unknown): Specimen[] {
  if (!Array.isArray(raw)) return []
  return raw
    .map((item) => ({ element: cleanText((item as Specimen)?.element, 20), value: positive((item as Specimen)?.value) }))
    .filter((item): item is Specimen => !!item.element && item.value != null)
    .slice(0, 6)
}

/** 저장된 설정(또는 요청 본문)을 세 층 모두 채운 설정으로 만든다. */
export function normalizeSetup(raw: unknown): CheckSetup {
  const source = (raw && typeof raw === 'object' ? raw : {}) as Record<string, Partial<FloorSetup>>
  const setup = {} as CheckSetup
  for (const floor of INTERNAL_CHECK_FLOORS) {
    const base = emptyFloorSetup(floor)
    const item = source[floor]
    if (!item || typeof item !== 'object') {
      setup[floor] = base
      continue
    }
    const tolerance = positive(item.tolerancePct)
    const specimens = parseSpecimens(item.specimens)
    setup[floor] = {
      gaugeNo: cleanText(item.gaugeNo, 40),
      gaugeName: cleanText(item.gaugeName, 60) || base.gaugeName,
      place: cleanText(item.place, 60),
      maker: cleanText(item.maker, 60),
      owner: cleanText(item.owner, 40),
      tolerancePct: tolerance != null && tolerance <= 50 ? tolerance : base.tolerancePct,
      specimens: Array.isArray(item.specimens) ? specimens : base.specimens,
    }
  }
  return setup
}

/** 측정 입력 한 줄을 검증한다. 다섯 칸 모두 0보다 큰 숫자여야 한다. */
export function parseReadings(raw: unknown): number[] | null {
  if (!Array.isArray(raw) || raw.length !== READING_COUNT) return null
  const values = raw.map(positive)
  return values.every((value): value is number => value != null) ? values : null
}

export function isCheckFloor(value: unknown): value is CheckFloor {
  return typeof value === 'string' && (INTERNAL_CHECK_FLOORS as readonly string[]).includes(value)
}
