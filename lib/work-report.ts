/** 작업일보 추이 리포트의 집계: 작업 · 불량 · 검사시료 · TEST시료를 일/주/월로 묶는다. */
import { defectShare, defectTotal, sampleTotal, type Floor3WorkLog } from '@/lib/floor3-work-log'

export type ReportPeriod = 'day' | 'week' | 'month'
export type ReportTotals = { work: number; defect: number; inspection: number; test: number }
export type ReportFilter = { company: string; product: string; floor: string; unit: string; start: string; end: string }
type Entry = ReportTotals & { date: string; company: string; product: string }

const ZERO: ReportTotals = { work: 0, defect: 0, inspection: 0, test: 0 }
const KEYS = Object.keys(ZERO) as (keyof ReportTotals)[]

/** '2026.12.14' · '20261214' → '2026-12-14' */
export function isoDay(value: string) {
  const digits = value.replace(/\D/g, '').slice(0, 8)
  return digits.length === 8 ? `${digits.slice(0, 4)}-${digits.slice(4, 6)}-${digits.slice(6)}` : ''
}

/** 조회 조건에 맞는 작업일보. 반품된 것은 뺀다. 날짜·층·단위는 비교할 수 있게 맞춘다. */
function matchingLogs(workLogs: Floor3WorkLog[], filter: ReportFilter) {
  const match = (row: { company: string; product: string; floor: string; unit: string; date: string }) =>
    !!row.date
    && (!filter.company || row.company === filter.company)
    && (!filter.product || row.product === filter.product)
    && (!filter.floor || row.floor === filter.floor)
    && (!filter.unit || row.unit === filter.unit)
    && (!filter.start || row.date >= filter.start)
    && (!filter.end || row.date <= filter.end)
  return workLogs
    .filter((log) => !log.returnedInventoryId)
    .map((log) => ({ ...log, date: isoDay(log.workDate), floor: String(log.floor ?? 3), unit: log.unit || 'EA' }))
    .filter(match)
}

/** 작업일보를 집계용 줄로 바꾼다. */
export function reportEntries(workLogs: Floor3WorkLog[], filter: ReportFilter): Entry[] {
  return matchingLogs(workLogs, filter)
    .map((log) => ({ ...ZERO, date: log.date, company: log.company, product: log.product, work: log.workQuantity || 0, defect: defectTotal(log), inspection: sampleTotal(log), test: log.testQuantity || 0 }))
}

export const UNTYPED = '미분류'

/**
 * 불량 유형별 수량. 비율을 적은 유형은 불량수 × 비율, 비율이 빈 유형이 하나뿐이면 남은 수량을 모두 갖는다.
 * 어느 유형인지 알 수 없는 수량은 '미분류'. 많은 순이고 미분류는 맨 끝.
 */
export function byDefectType(workLogs: Floor3WorkLog[], filter: ReportFilter) {
  const sums = new Map<string, number>()
  const add = (type: string, quantity: number) => {
    if (quantity > 0) sums.set(type, Math.round(((sums.get(type) ?? 0) + quantity) * 100) / 100)
  }
  for (const log of matchingLogs(workLogs, filter)) {
    let left = defectTotal(log)
    if (left <= 0) continue
    const types = (log.defectType || '').split(', ').filter(Boolean)
    const blank = types.filter((type) => !log.defectPercents?.[type])
    const percentSum = types.reduce((sum, type) => sum + (log.defectPercents?.[type] ?? 0), 0)
    const given = types.filter((type) => !blank.includes(type))
    given.forEach((type, index) => {
      // 비율이 100%를 채우면 반올림으로 남거나 모자란 수량은 마지막 유형이 갖는다.
      const full = !blank.length && percentSum > 99.99 && index === given.length - 1
      const share = full ? left : Math.min(left, defectShare(defectTotal(log), log.defectPercents![type], log.unit))
      add(type, share)
      left = Math.round((left - share) * 100) / 100
    })
    add(blank.length === 1 ? blank[0] : UNTYPED, left)
  }
  return [...sums]
    .map(([type, quantity]) => ({ type, quantity }))
    .sort((a, b) => Number(a.type === UNTYPED) - Number(b.type === UNTYPED) || b.quantity - a.quantity || a.type.localeCompare(b.type, 'ko'))
}

export function sumTotals(rows: ReportTotals[]): ReportTotals {
  const total = { ...ZERO }
  for (const row of rows) for (const key of KEYS) total[key] = Math.round((total[key] + row[key]) * 1000) / 1000
  return total
}

/** 불량률(%) = 불량 ÷ 작업수량. 작업이 없으면 null. */
export const defectRate = (row: ReportTotals) => (row.work > 0 ? Math.round((row.defect / row.work) * 10000) / 100 : null)

const toDate = (iso: string) => new Date(`${iso}T00:00:00Z`)
const toIso = (date: Date) => date.toISOString().slice(0, 10)

/** 그 날짜가 속한 구간의 시작일 (주는 월요일, 달은 'yyyy-mm') */
export function periodKey(date: string, period: ReportPeriod) {
  if (period === 'month') return date.slice(0, 7)
  if (period === 'day') return date
  const day = toDate(date)
  day.setUTCDate(day.getUTCDate() - ((day.getUTCDay() + 6) % 7))
  return toIso(day)
}

/** 기간 길이에 맞는 기본 묶음 */
export function defaultPeriod(dates: string[]): ReportPeriod {
  if (dates.length === 0) return 'day'
  const sorted = [...dates].sort()
  const span = (toDate(sorted[sorted.length - 1]).getTime() - toDate(sorted[0]).getTime()) / 86400000
  return span <= 31 ? 'day' : span <= 180 ? 'week' : 'month'
}

/** 구간별 합계. 주·월은 중간에 빈 구간도 0으로 채워 추이가 끊기지 않게 한다. 일 단위는 기록이 있는 날만. */
export function byPeriod(entries: Entry[], period: ReportPeriod) {
  const groups = new Map<string, Entry[]>()
  for (const entry of entries) {
    const key = periodKey(entry.date, period)
    groups.set(key, [...(groups.get(key) ?? []), entry])
  }
  const keys = [...groups.keys()].sort()
  if (period !== 'day' && keys.length > 1) {
    const last = keys[keys.length - 1]
    const cursor = toDate(period === 'month' ? `${keys[0]}-01` : keys[0])
    for (;;) {
      if (period === 'month') cursor.setUTCMonth(cursor.getUTCMonth() + 1)
      else cursor.setUTCDate(cursor.getUTCDate() + 7)
      const key = toIso(cursor).slice(0, period === 'month' ? 7 : 10)
      if (key >= last) break
      if (!groups.has(key)) groups.set(key, [])
    }
  }
  return [...groups.keys()].sort().map((key) => {
    const total = sumTotals(groups.get(key) ?? [])
    return { key, ...total, rate: defectRate(total) }
  })
}

/** 업체·품목별 합계 (불량 많은 순) */
export function byProduct(entries: Entry[]) {
  const groups = new Map<string, Entry[]>()
  for (const entry of entries) {
    const key = `${entry.company}\u0000${entry.product}`
    groups.set(key, [...(groups.get(key) ?? []), entry])
  }
  return [...groups.values()]
    .map((rows) => ({ company: rows[0].company, product: rows[0].product, ...sumTotals(rows) }))
    .sort((a, b) => b.defect - a.defect || b.work - a.work || a.company.localeCompare(b.company, 'ko'))
}

/** 큰 수를 짧게: 1,007,580 → '101만', 31,754 → '3.2만', 9,500 → '9,500' */
export function shortNumber(value: number) {
  const short = (amount: number, unit: string) => `${amount.toLocaleString('ko-KR', { maximumFractionDigits: amount >= 100 ? 0 : 1 })}${unit}`
  if (value >= 100_000_000) return short(value / 100_000_000, '억')
  if (value >= 10_000) return short(value / 10_000, '만')
  return value.toLocaleString('ko-KR', { maximumFractionDigits: 1 })
}
