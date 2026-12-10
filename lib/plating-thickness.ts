/*
 * 도금두께 성적서 (출하성적서에 붙는 X-Ray 도금두께 측정 기록).
 * 양식: 2026년 도금두께측정기 교정_대장 엑셀의 '도금두께' 시트(성적서 한 장)와 '관리대장' 시트(업체명 + 품명별 모음).
 */

/** 한 장에 적을 수 있는 측정값 개수 (양식의 1~20 줄) */
export const THICKNESS_MAX_VALUES = 20
/** 우리가 도금하는 원소 */
export const THICKNESS_ELEMENTS = ['Sn', 'Ni', 'Au', 'Ag'] as const
/** 한 장에 적을 수 있는 도금 층 수 */
export const THICKNESS_MAX_LAYERS = THICKNESS_ELEMENTS.length
/** 자주 쓰는 구분 이름 */
export const THICKNESS_LABELS = ['초물', '종물'] as const

/** 도금 층 하나. min · max 는 관리범위(사양), 비어 있으면 그쪽은 제한 없음. values 는 1~20번 측정값. */
export type ThicknessLayer = { element: string; min: string; max: string; values: string[] }

/** 도금두께 성적서 한 장 (초물 · 종물 …) */
export type ThicknessSheet = {
  id: string
  /** 초물 · 종물 (구분 없음은 '') */
  label: string
  /** 업체명·품명. 비워 두면(undefined) 출하성적서의 값을 쓴다 */
  customer?: string
  product?: string
  /** 측정기 기능 이름 (FUNC). 비워 두면 MEASURE */
  func?: string
  lotNo: string
  /** 측정일 YYYY-MM-DD */
  date: string
  /** 소재 (Al, Cu …) — 'Ni//Al' 처럼 맨 아래에 적는다 */
  base: string
  /** 콜리메이터 (예: 0.100 mm) */
  collimator: string
  /** 측정 시간(초) */
  seconds: string
  layers: ThicknessLayer[]
  /** 측정기 화면 그림 (선택). data URL, 성적서 오른쪽 아래에 들어간다 */
  image?: string
}

export type ThicknessStats = {
  count: number
  max: number
  min: number
  range: number
  mean: number
  /** 표본 표준편차 (엑셀 STDEV) */
  sd: number
  /** 변동계수 % */
  cv: number
}

export function thicknessNumbers(values: string[]): number[] {
  return values.map((value) => value.trim()).filter(Boolean).map(Number).filter((value) => Number.isFinite(value))
}

export function thicknessStats(values: string[]): ThicknessStats | null {
  const list = thicknessNumbers(values)
  if (!list.length) return null
  const count = list.length
  const max = Math.max(...list)
  const min = Math.min(...list)
  const mean = list.reduce((sum, value) => sum + value, 0) / count
  const sd = count > 1 ? Math.sqrt(list.reduce((sum, value) => sum + (value - mean) ** 2, 0) / (count - 1)) : 0
  return { count, max, min, range: max - min, mean, sd, cv: mean ? (sd / mean) * 100 : 0 }
}

/** 관리범위 판정. 값이 없으면 '' , 범위 밖 값이 하나라도 있으면 FAIL. */
export function thicknessJudge(layer: Pick<ThicknessLayer, 'min' | 'max' | 'values'>): '' | 'PASS' | 'FAIL' {
  const list = thicknessNumbers(layer.values)
  if (!list.length) return ''
  const min = layer.min.trim() === '' ? -Infinity : Number(layer.min)
  const max = layer.max.trim() === '' ? Infinity : Number(layer.max)
  return list.every((value) => value >= min && value <= max) ? 'PASS' : 'FAIL'
}

export function outOfRange(value: string, layer: Pick<ThicknessLayer, 'min' | 'max'>) {
  if (!value.trim()) return false
  const number = Number(value)
  if (!Number.isFinite(number)) return true
  if (layer.min.trim() && number < Number(layer.min)) return true
  if (layer.max.trim() && number > Number(layer.max)) return true
  return false
}

/** 03 → 0.3 (도금 정보에 소수점이 빠진 값) */
function specNumber(value: string | undefined) {
  if (!value) return ''
  return /^0\d/.test(value) ? `0.${value.slice(1)}` : value
}

/**
 * 도금 사양(도금 정보 설정의 금도금 · 니켈도금 칸)에서 층과 관리범위를 읽는다. 위층부터.
 * 'Ni 1.5㎛ ~' → 1.5 이상, 'Ni : 3.0㎛ ~ 6.0㎛' → 3.0~6.0, 'Au 0.03㎛ Min' · 'Au 0.03㎛↑' → 0.03 이상,
 * 'Ni 1.0㎛↓' → 1.0 이하, 'Au 0.05㎛' → 0.05 이상
 */
export function layersFromSpec(spec: string): Pick<ThicknessLayer, 'element' | 'min' | 'max'>[] {
  const found: Pick<ThicknessLayer, 'element' | 'min' | 'max'>[] = []
  const number = '(\\d*\\.?\\d+)'
  const pattern = new RegExp(`(?<![a-z])(${THICKNESS_ELEMENTS.join('|')})(?![a-z])\\s*:?\\s*${number}?\\s*(?:㎛|μm|µm|um)?\\s*(?:(~)\\s*${number}?|(↑|min)|(↓|max))?`, 'gi')
  for (const match of spec.matchAll(pattern)) {
    const element = THICKNESS_ELEMENTS.find((name) => name.toLowerCase() === match[1].toLowerCase())!
    if (found.some((layer) => layer.element === element)) continue
    const first = specNumber(match[2])
    if (match[6]) found.push({ element, min: '', max: first })
    else found.push({ element, min: first, max: match[3] ? specNumber(match[4]) : '' })
  }
  return found
}

/** 도금 사양에서 이 원소의 관리범위. 없으면 빈 칸. */
export function specRange(spec: string, element: string) {
  return layersFromSpec(spec).find((layer) => layer.element === element) ?? { element, min: '', max: '' }
}

/** 재질 글자(AL, C1100 …)에서 소재 원소 이름. 모르면 그대로. */
export function baseFromMaterial(material: string) {
  const text = material.trim()
  if (/^al/i.test(text)) return 'Al'
  if (/^(cu|c1)/i.test(text)) return 'Cu'
  return text
}

/** 'Sn/Ni//Al' (위층부터, 소재는 // 뒤) */
export function layerStackText(sheet: Pick<ThicknessSheet, 'layers' | 'base'>) {
  const top = sheet.layers.map((layer) => layer.element.trim()).filter(Boolean).join('/')
  return sheet.base.trim() ? `${top}//${sheet.base.trim()}` : top
}

/** 성적서 로트번호(20260915, 01~12) → 도금두께 성적서 LOT NO (260915-01) */
export function defaultThicknessLot(lotNo: string, lotRange: string) {
  const digits = lotNo.trim()
  const short = /^20\d{6}$/.test(digits) ? digits.slice(2) : digits
  const first = lotRange.trim().split(/[~,]/)[0]?.trim() ?? ''
  if (!first) return short
  return `${short}-${first.padStart(2, '0')}`
}

/** 2026-09-14 → 26.09.14. (측정기 출력과 같은 모양) */
export function thicknessDateText(date: string) {
  const match = date.match(/^\d{2}(\d{2})-(\d{2})-(\d{2})$/)
  return match ? `${match[1]}.${match[2]}.${match[3]}.` : date
}

/** COL 값에서 숫자만 (예: '0.100 mm' → '0.100'). 단위 mm 는 화면에서 붙인다. */
export function collimatorNumber(text: string) {
  return text.replace(/[^0-9.]/g, '')
}

/** COL 표시 모양: 뒤에 0 을 채운다 (0.4 → 0.400, 측정기 출력과 같음) */
export function collimatorText(text: string) {
  const number = collimatorNumber(text)
  return number && Number.isFinite(Number(number)) ? Number(number).toFixed(3) : number
}

export function emptyThicknessSheet(init: { label: string; lotNo: string; date: string; base: string; spec: string }): ThicknessSheet {
  const layers = layersFromSpec(init.spec)
  return {
    id: crypto.randomUUID(),
    label: init.label,
    lotNo: init.lotNo,
    date: init.date,
    base: init.base,
    collimator: '0.100 mm',
    seconds: '15',
    layers: (layers.length ? layers : [{ element: 'Ni', min: '', max: '' }]).map((layer) => ({ ...layer, values: [] })),
  }
}

/** 저장된 값을 믿을 수 있는 모양으로 정리한다. 측정값은 20개, 층은 2개까지. */
export function normalizeThicknessSheets(value: unknown): ThicknessSheet[] | undefined {
  if (!Array.isArray(value)) return undefined
  const text = (item: unknown) => (typeof item === 'string' ? item : '')
  return value.filter((item) => item && typeof item === 'object').map((raw) => {
    const sheet = raw as Partial<ThicknessSheet>
    const layers = Array.isArray(sheet.layers) ? sheet.layers : []
    return {
      id: text(sheet.id) || crypto.randomUUID(),
      label: text(sheet.label),
      lotNo: text(sheet.lotNo),
      date: text(sheet.date),
      base: text(sheet.base),
      collimator: text(sheet.collimator),
      seconds: text(sheet.seconds),
      ...(typeof sheet.customer === 'string' ? { customer: sheet.customer } : {}),
      ...(typeof sheet.product === 'string' ? { product: sheet.product } : {}),
      ...(typeof sheet.func === 'string' ? { func: sheet.func } : {}),
      ...(typeof sheet.image === 'string' && sheet.image.startsWith('data:image/') && sheet.image.length <= 600_000 ? { image: sheet.image } : {}),
      layers: layers.slice(0, THICKNESS_MAX_LAYERS).filter((layer) => layer && typeof layer === 'object').map((layer) => ({
        element: text(layer.element),
        min: text(layer.min),
        max: text(layer.max),
        values: (Array.isArray(layer.values) ? layer.values : []).slice(0, THICKNESS_MAX_VALUES).map(text),
      })),
    }
  })
}
