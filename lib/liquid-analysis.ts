import type { ProductionLine } from '@/lib/production-lines'

export const LIQUID_ITEMS_COLLECTION = 'liquidAnalysisItems'
export const LIQUID_RESULTS_COLLECTION = 'liquidAnalysisResults'
export const LIQUID_CHEMICALS_COLLECTION = 'liquidChemicals'

export const CHEMICAL_FORMS = ['액상', '분말', '기타'] as const
export type LiquidChemical = {
  id: string
  name: string
  maker: string
  spec: string
  form: (typeof CHEMICAL_FORMS)[number]
  pack: string
  note: string
  updatedAt: string
}

export type LiquidFloor = 1 | 2 | 3

export const LIQUID_PROCESSES = ['Ni', 'Sn', 'Ag', 'Au'] as const

export type LiquidItem = {
  id: string
  floor: LiquidFloor
  lineNo: number
  process: string
  name: string
  unit: string
  min: number | null
  max: number | null
  target?: number | null
  volume: number | null
  order: number
  note?: string
  supply?: LiquidSupply[]
}

export type LiquidSupply = { chemicalId: string; ratio: number }

export type LiquidJudge = 'none' | 'pass' | 'refill' | 'dilute' | 'low' | 'high'

export type LiquidEntry = {
  value: number | null
  judge?: LiquidJudge
  refill?: string
  confirm: string
  sample?: boolean
  after?: number
}

export type LiquidResult = {
  id: string
  floor: LiquidFloor
  lineNo: number
  date: string
  entries: Record<string, LiquidEntry>
  updatedBy: string
  updatedAt: string
}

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

export const LIQUID_LINES_KEY = 'liquidAnalysisLines'
export type LiquidLineBook = Partial<Record<LiquidFloor, { lines: ProductionLine[]; lastNo: number }>>

export function lineTitle(floor: number, line: ProductionLine | undefined) {
  if (!line) return ''
  return floor === 3 ? line.label : `${line.label} 라인`
}

export const liquidLineName = (floor: number, lines: ProductionLine[], no: number | undefined) =>
  lineTitle(floor, lines.find((line) => line.no === no))

export function isIsoDate(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
}

export function toNumberOrNull(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null
  const n = typeof value === 'number' ? value : Number(String(value).trim())
  return Number.isFinite(n) ? n : null
}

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

export function valueText(value: number | string | null | undefined, name: string) {
  const n = toNumberOrNull(value)
  if (n === null) return ''
  return /ph/i.test(name) ? n.toFixed(2) : String(value)
}

export function actionLabel(judge: LiquidJudge, name: string) {
  if (judge !== 'pass' && judge !== 'none' && /ph/i.test(name)) return 'pH 안정화 요청'
  return JUDGE_LABEL[judge]
}

export function refillText(value: number | null, item: LiquidItem) {
  const amount = refillAmount(value, item)
  if (amount === null) return ''
  const { unit } = refillRule(item.name)
  return unit === 'g' ? `${Math.round(amount).toLocaleString('ko-KR')} g` : `${amount.toFixed(2)} ${unit}`
}

export function refillAmount(value: number | null, item: LiquidItem) {
  const target = refillTarget(item)
  if (value === null || target === null || !item.volume) return null
  if (value >= target) return null
  return ((target - value) * item.volume) / refillRule(item.name).per
}

function refillRule(name: string): { per: number; unit: 'g' | 'L' | 'kg' } {
  const base = splitTank(name).name.trim().toLowerCase()
  if (base.includes('탈지')) return { per: 1, unit: 'g' }
  if (/[설썰]파민산\s*니켈/.test(base)) return { per: 1000, unit: 'L' }
  if (base === 'tin') return { per: 300, unit: 'L' }
  if (base === 'acid') return { per: 900, unit: 'L' }
  return { per: 1000, unit: 'kg' }
}

/** 보충기준 기본값: 관리범위 아래에서 30% 지점 (50~90 이면 62). 이 밑으로 떨어지면 보충한다. */
export const REFILL_RATIO = 0.3

export function refillLevel(min: number | null | undefined, max: number | null | undefined) {
  const low = min ?? max
  const high = max ?? min
  if (low == null || high == null) return null
  return Number((low + (high - low) * REFILL_RATIO).toFixed(4))
}

export function refillTarget(item: Pick<LiquidItem, 'min' | 'max' | 'target'>) {
  return item.target ?? refillLevel(item.min, item.max)
}

export function rangeText(min: number | null | undefined, max: number | null | undefined) {
  if (min != null && max != null) return `${min}~${max}`
  if (min != null) return `${min} 이상`
  if (max != null) return `${max} 이하`
  return ''
}

export const rangeLabel = (item: Pick<LiquidItem, 'min' | 'max'>) => rangeText(item.min, item.max)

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

export function splitTank(name: string) {
  const match = name.match(/^(.*?)\s*\(([^)]*)\)$/)
  return match ? { name: match[1], tank: match[2].replace(/^(\d+)#$/, '#$1') } : { name, tank: '' }
}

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
    const editKey = `${rows[0].process}|${rows[0].name.match(/\(([^)]*)\)\s*$/)?.[1] ?? ''}`
    return { key, editKey, rows, title: [base, tank].filter(Boolean).join(' '), volume: volumes.length === 1 ? `${volumes[0]} L` : '' }
  })
}
