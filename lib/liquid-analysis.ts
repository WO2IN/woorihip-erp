import type { ProductionLine } from '@/lib/production-lines'

/**
 * 액분석: 층·라인별 분석 항목(기준)과 날짜별 측정값.
 * 검사원은 분석한 농도를 그대로 넣고, 판정·보충량은 항목의 기준으로 구한다.
 */
export const LIQUID_ITEMS_COLLECTION = 'liquidAnalysisItems'
export const LIQUID_RESULTS_COLLECTION = 'liquidAnalysisResults'
export const LIQUID_CHEMICALS_COLLECTION = 'liquidChemicals'

export const CHEMICAL_FORMS = ['액상', '분말', '기타'] as const
/** 보충에 쓰는 약품. 층·라인과 상관없이 한 목록이다. (분석 항목과 잇지 않는다) */
export type LiquidChemical = {
  id: string
  name: string
  /** 제조사·공급처 */
  maker: string
  /** 농도·순도 (예: 36%, 98% 이상) */
  spec: string
  form: (typeof CHEMICAL_FORMS)[number]
  /** 포장 단위 (예: 25 kg/포, 20 L/말) */
  pack: string
  note: string
  updatedAt: string
}

export type LiquidFloor = 1 | 2 | 3

/** 도금 공정. 빈 값은 후처리처럼 공정이 따로 없는 항목. */
export const LIQUID_PROCESSES = ['Ni', 'Sn', 'Ag', 'Au'] as const

/** 분석 항목. 예: 공정 Ni, 약품명 염화니켈, 관리범위 5~15, 보충기준 10 */
export type LiquidItem = {
  id: string
  floor: LiquidFloor
  lineNo: number
  process: string
  name: string
  unit: string
  /** 관리범위(규격) */
  min: number | null
  max: number | null
  /** 보충기준(기록시트의 '보충기준', 보충량 계산의 목표값). 비우면 관리범위 중간값. */
  target?: number | null
  /** 액용량(리터). 비우면 보충량을 계산하지 않는다. */
  volume: number | null
  order: number
  /** 임시로 잡아 둔 값이라 확인이 필요한 이유. 화면에서 저장하면 지워진다. */
  note?: string
  /** 보충에 쓰는 약품(약품 관리의 기본 약품)과 섞는 비율. 하나면 원액 그대로, 둘 이상이면 혼합. 비면 미지정. */
  supply?: LiquidSupply[]
}

export type LiquidSupply = { chemicalId: string; ratio: number }

export type LiquidJudge = 'none' | 'pass' | 'refill' | 'dilute' | 'low' | 'high'

/** value 는 검사원이 넣은 값, judge·refill 은 저장 시점의 계산 결과(나중에 기준을 바꿔도 남는다). */
export type LiquidEntry = {
  value: number | null
  judge?: LiquidJudge
  refill?: string
  confirm: string
  /** 자동채우기로 만든 시연용 임시 값. 직접 다른 값을 넣으면 없어진다. */
  sample?: boolean
  /** 보충한 날, 보충 후 다시 분석한 값. value 는 보충 전 값이며 판정·보충량은 value 로 구한다. */
  after?: number
}

/** 한 층·라인의 하루치 측정값. entries 의 키는 항목 id. */
export type LiquidResult = {
  id: string
  floor: LiquidFloor
  lineNo: number
  date: string
  entries: Record<string, LiquidEntry>
  updatedBy: string
  updatedAt: string
}

/** 기록시트의 작성·검토·승인 서명. 층·날짜마다 한 벌. */
export const LIQUID_SIGNS_COLLECTION = 'liquidAnalysisSigns'
export const LIQUID_SIGN_STEPS = ['작성', '검토', '승인'] as const
export type LiquidSignStep = (typeof LIQUID_SIGN_STEPS)[number]
export type LiquidSigns = Partial<Record<LiquidSignStep, { userId: string; name: string; at: string }>>
export type LiquidSignRecord = { id: string; floor: LiquidFloor; date: string; signs: LiquidSigns; writer?: string }

export const hasSample = (results: LiquidResult[]) =>
  results.some((row) => Object.values(row.entries).some((entry) => entry.sample))

export function resultId(floor: number, lineNo: number, date: string) {
  return `${floor}-${lineNo}-${date}`
}

export function isLiquidFloor(value: unknown): value is LiquidFloor {
  return value === 1 || value === 2 || value === 3
}

/**
 * 액분석 라인 목록. 생산 라인(lib/production-lines)으로 시작하지만 액분석에서는 따로 추가·이름 변경·삭제한다.
 * (3층은 랙 종류가 바뀌기도 한다) 다른 화면(입고·로트카드 등)의 라인과 바코드 번호에는 영향이 없다.
 */
export const LIQUID_LINES_KEY = 'liquidAnalysisLines'
/** lastNo: 지금까지 쓴 가장 큰 라인 번호. 지운 라인의 번호(와 그 기록)를 새 라인이 물려받지 않게 한다. */
export type LiquidLineBook = Partial<Record<LiquidFloor, { lines: ProductionLine[]; lastNo: number }>>

/** 화면 표시용 라인 이름. 3층은 이름 그대로, 1·2층은 '1·2 라인'. */
export function lineTitle(floor: number, line: ProductionLine | undefined) {
  if (!line) return ''
  return floor === 3 ? line.label : `${line.label} 라인`
}

export const liquidLineName = (floor: number, lines: ProductionLine[], no: number | undefined) =>
  lineTitle(floor, lines.find((line) => line.no === no))

export function isIsoDate(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
}

/** 빈 문자열·null·숫자가 아닌 값은 null, 아니면 숫자. */
export function toNumberOrNull(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null
  const n = typeof value === 'number' ? value : Number(String(value).trim())
  return Number.isFinite(n) ? n : null
}

/**
 * 판정은 관리범위로만 한다: 벗어나면 low·high, 안이면 pass.
 * (refill·dilute 는 예전에 보충 기준 범위로 판정해 저장한 기록을 보여 주려고 남겨 둔다)
 */
export function judgeValue(value: number | null, item: Pick<LiquidItem, 'min' | 'max'>): LiquidJudge {
  const { min, max } = item
  if (value === null || (min === null && max === null)) return 'none'
  if (min !== null && value < min) return 'low'
  if (max !== null && value > max) return 'high'
  return 'pass'
}

export const JUDGE_LABEL: Record<LiquidJudge, string> = {
  none: '',
  pass: '적합',
  refill: '적합 · 보충 요청',
  dilute: '적합 · 희석 요청',
  low: '부적합 · 규격 미달',
  high: '부적합 · 규격 초과',
}

/** 측정값 표시. pH 는 소수점 둘째 자리까지 적는다. 빈 값은 ''. */
export function valueText(value: number | string | null | undefined, name: string) {
  const n = toNumberOrNull(value)
  if (n === null) return ''
  return /ph/i.test(name) ? n.toFixed(2) : String(value)
}

/** 화면·출력에 쓰는 조치 문구. pH 는 보충·희석이 아니라 안정화를 요청한다. */
export function actionLabel(judge: LiquidJudge, name: string) {
  if (judge !== 'pass' && judge !== 'none' && /ph/i.test(name)) return 'pH 안정화 요청'
  return JUDGE_LABEL[judge]
}

/**
 * 보충량(L) = (보충기준 − 분석값) × 액용량(L) ÷ 1000. 분석값이 관리범위 하한보다 낮을 때만.
 * 필요 없거나 계산할 수 없으면 ''.
 */
export function refillText(value: number | null, item: LiquidItem) {
  const liters = refillLiters(value, item)
  return liters === null ? '' : `${liters.toFixed(2)} L`
}

/** 보충량(L) 숫자. 필요 없거나 계산할 수 없으면 null. */
export function refillLiters(value: number | null, item: LiquidItem) {
  const target = refillTarget(item)
  if (value === null || item.min === null || target === null || value >= item.min || !item.volume) return null
  return ((target - value) * item.volume) / 1000
}

/** 관리범위 중간값. 한쪽만 있으면 그 값, 없으면 null. */
export function midOf(min: number | null | undefined, max: number | null | undefined) {
  const low = min ?? max
  const high = max ?? min
  if (low == null || high == null) return null
  return Number(((low + high) / 2).toFixed(4))
}

/** 보충기준: 직접 넣은 값, 없으면 관리범위 중간값. 기준이 없으면 null. */
export function refillTarget(item: Pick<LiquidItem, 'min' | 'max' | 'target'>) {
  return item.target ?? midOf(item.min, item.max)
}

export function rangeText(min: number | null | undefined, max: number | null | undefined) {
  if (min != null && max != null) return `${min}~${max}`
  if (min != null) return `${min} 이상`
  if (max != null) return `${max} 이하`
  return ''
}

export const rangeLabel = (item: Pick<LiquidItem, 'min' | 'max'>) => rangeText(item.min, item.max)

/**
 * 개별값 관리도(I-MR) 통계. 하루 한 번 측정하는 값이라 이동범위(MR)로 산포를 추정한다.
 * σ = 평균 이동범위 / 1.128, 관리한계 = 평균 ± 3σ. Cp·Cpk 는 관리범위(규격)와 σ 로 구한다.
 * 값은 날짜순이어야 하며 2개 미만이면 null.
 */
export function spcStats(values: number[], min: number | null, max: number | null) {
  const n = values.length
  if (n < 2) return null
  const mean = values.reduce((sum, v) => sum + v, 0) / n
  const mrBar = values.slice(1).reduce((sum, v, i) => sum + Math.abs(v - values[i]), 0) / (n - 1)
  const sigma = mrBar / 1.128
  const cp = sigma > 0 && min !== null && max !== null ? (max - min) / (6 * sigma) : null
  const sides = [
    ...(max !== null ? [max - mean] : []),
    ...(min !== null ? [mean - min] : []),
  ]
  const cpk = sigma > 0 && sides.length ? Math.min(...sides) / (3 * sigma) : null
  return { n, mean, sigma, ucl: mean + 3 * sigma, lcl: mean - 3 * sigma, cp, cpk }
}

const PLATING = ['Ni', 'Sn', 'Ag', 'Au']

/** 약품명 끝의 괄호(1#, 1차, 무광 등)는 도금조 구분이다. */
export function splitTank(name: string) {
  const match = name.match(/^(.*?)\s*\(([^)]*)\)$/)
  return match ? { name: match[1], tank: match[2].replace(/^(\d+)#$/, '#$1') } : { name, tank: '' }
}

/** 같은 공정·도금조끼리 묶고 'Ni 도금 #1' 제목과 액용량을 만든다. 액용량은 묶음 안이 모두 같을 때만 적는다. */
export function tankGroups(items: LiquidItem[]) {
  const groups = new Map<string, LiquidItem[]>()
  for (const item of items) {
    const key = `${item.process}|${splitTank(item.name).tank}`
    groups.set(key, [...(groups.get(key) ?? []), item])
  }
  return [...groups].map(([key, rows]) => {
    const [process, tank] = key.split('|')
    const base = !process ? '전·후처리' : PLATING.includes(process) ? `${process} 도금` : process
    const volumes = [...new Set(rows.flatMap((row) => (row.volume ? [row.volume] : [])))]
    // editKey: 공정 수정 창이 쓰는 키(도금조를 저장된 그대로, 예 'Ni|1#')
    const editKey = `${rows[0].process}|${rows[0].name.match(/\(([^)]*)\)\s*$/)?.[1] ?? ''}`
    return { key, editKey, rows, title: [base, tank].filter(Boolean).join(' '), volume: volumes.length === 1 ? `${volumes[0]} L` : '' }
  })
}
