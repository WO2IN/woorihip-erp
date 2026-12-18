import { KPI_KINDS, lotsFromCertificates, lotsFromCustomerNonconformities, normalizeState, type InspectionLot } from '@/lib/incoming-kpi'
import { getSetting } from '@/lib/records'
import { readCustomerNonconformities, readMetadata } from '@/lib/storage'
import { companyKey, emptyMonths, type CsLinked, type IndKey, type MonKey, type Months } from '@/lib/customer-satisfaction'

const CHANGE_REQUEST_KEY = 'development-change-requests'

type Counts = Map<string, number[]>
const round1 = (value: number) => Math.round(value * 10) / 10

/** 업체 · 월별로 센다 (그 해 것만) */
function countBy(rows: { company: string; date: string }[], year: number): Counts {
  const counts: Counts = new Map()
  for (const row of rows) {
    if (!row.date.startsWith(`${year}-`)) continue
    const month = Number(row.date.slice(5, 7)) - 1
    if (month < 0 || month > 11) continue
    const key = companyKey(row.company)
    if (!key) continue
    const list = counts.get(key) ?? Array(12).fill(0)
    list[month] += 1
    counts.set(key, list)
  }
  return counts
}

const lotRows = (lots: InspectionLot[], keep: (lot: InspectionLot) => boolean = () => true) =>
  lots.filter(keep).map((lot) => ({ company: lot.vendor, date: lot.date }))

/** 지나간 달까지만 (올해면 이번 달까지, 지난해면 12월까지) */
function monthsSoFar(year: number, today = new Date()) {
  if (year < today.getFullYear()) return 12
  if (year > today.getFullYear()) return 0
  return today.getMonth() + 1
}

/**
 * ERP 기록으로 고객사 · 월별 성과지표를 계산한다. 키는 companyKey(업체명).
 * - 출하검사합격율: (출하성적서 LOT − 출하 부적합) ÷ 출하성적서 LOT
 * - 개선대책완료율: 고객 부적합 중 대책·처리·유효성 확인이 모두 끝난 비율
 * - 납기율: 납기준수 KPI 에 입력한 납품 건 중 지연 아닌 비율
 * - 4M변경율: 그 달 적용한 4M 변경 중 고객 승인이 적힌 비율 (변경 없는 지난 달은 100)
 * - 고객불만 접수: 고객 부적합 건수 (지난 달은 0 건도 적는다)
 */
export async function computeLinked(year: number, customerNames: string[] = []): Promise<CsLinked> {
  const [docs, customerNcs, outgoingNcs, deliveryRaw, changeRaw] = await Promise.all([
    readMetadata(),
    readCustomerNonconformities(),
    readCustomerNonconformities('outgoing'),
    getSetting<unknown>(KPI_KINDS.delivery.key, null),
    getSetting<unknown>(CHANGE_REQUEST_KEY, []),
  ])
  const passed = monthsSoFar(year)

  const shipped = countBy(lotRows(lotsFromCertificates(docs)), year)
  const outgoingFails = countBy(lotRows(lotsFromCustomerNonconformities(outgoingNcs)), year)
  const claimLots = lotsFromCustomerNonconformities(customerNcs)
  const claims = countBy(lotRows(claimLots), year)
  const claimsClosed = countBy(lotRows(claimLots, (lot) => lot.scar === 'closed'), year)
  const deliveryLots = normalizeState(deliveryRaw)?.lots ?? []
  const deliveries = countBy(lotRows(deliveryLots), year)
  const late = countBy(lotRows(deliveryLots, (lot) => lot.result === 'fail'), year)

  const changes = (Array.isArray(changeRaw) ? changeRaw : []).flatMap((value) => {
    const row = value && typeof value === 'object' ? value as Record<string, unknown> : {}
    if (row.hidden === true) return []
    const company = typeof row.customerName === 'string' ? row.customerName : ''
    const when = typeof row.applyDate === 'string' && row.applyDate ? row.applyDate : typeof row.createdAt === 'string' ? row.createdAt.slice(0, 10) : ''
    const signs = row.signs && typeof row.signs === 'object' ? row.signs as Record<string, unknown> : {}
    const approved = [row.customerDecision, row.customerFinal, signs.customerDecision, signs.customerFinal].some((v) => typeof v === 'string' && v.trim())
    return [{ company, date: when, approved }]
  })
  const changeAll = countBy(changes, year)
  const changeOk = countBy(changes.filter((row) => row.approved), year)

  // 기록이 없는 고객사도 넣는다: 지난 달은 4M 100 · 불만 0 건이 된다
  const names = new Set([...customerNames.map(companyKey).filter(Boolean), ...shipped.keys(), ...outgoingFails.keys(), ...claims.keys(), ...deliveries.keys(), ...changeAll.keys()])
  const out: CsLinked = {}
  const zeros = Array(12).fill(0)
  for (const key of names) {
    const ind: Partial<Record<IndKey, Months>> = {}
    const mon: Partial<Record<MonKey, Months>> = {}
    const note: Record<string, string[]> = {}
    const rate = (k: string, base: number[] | undefined, good: (m: number) => number, describe: (m: number) => string, empty: (m: number) => number | null = () => null) => {
      const values = emptyMonths()
      const notes = Array(12).fill('')
      for (let m = 0; m < 12; m += 1) {
        const total = base?.[m] ?? 0
        if (total > 0) {
          values[m] = round1(Math.max(0, Math.min(100, (good(m) / total) * 100)))
          notes[m] = describe(m)
        } else values[m] = m < passed ? empty(m) : null
      }
      note[k] = notes
      return values
    }
    const s = shipped.get(key)
    const f = outgoingFails.get(key) ?? zeros
    ind.ship = rate('ship', s, (m) => (s?.[m] ?? 0) - f[m], (m) => `출하 LOT ${s?.[m] ?? 0} · 출하 부적합 ${f[m]}`)
    const c = claims.get(key)
    const cc = claimsClosed.get(key) ?? zeros
    ind.impr = rate('impr', c, (m) => cc[m], (m) => `고객 부적합 ${c?.[m] ?? 0} · 조치 완료 ${cc[m]}`)
    const d = deliveries.get(key)
    const l = late.get(key) ?? zeros
    ind.otd = rate('otd', d, (m) => (d?.[m] ?? 0) - l[m], (m) => `납품 ${d?.[m] ?? 0} · 지연 ${l[m]}`)
    const ch = changeAll.get(key)
    const ok = changeOk.get(key) ?? zeros
    ind.m4 = rate('m4', ch, (m) => ok[m], (m) => `4M 변경 ${ch?.[m] ?? 0} · 고객 승인 ${ok[m]}`, () => 100)
    mon.claim = Array.from({ length: 12 }, (_, m) => (m < passed || (c?.[m] ?? 0) > 0 ? c?.[m] ?? 0 : null))
    out[key] = { ind, mon, note }
  }
  return out
}
