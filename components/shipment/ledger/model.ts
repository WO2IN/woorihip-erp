import { compactDate, displayDate, type FlowLot } from '@/lib/stock'
import { localIsoDate } from '@/lib/date-nav'

export type TabKey = 'flow' | 'stock' | 'moves' | 'work'

/** 입/출고 내역 탭 안의 구분 */
export type MoveKind = 'all' | 'in' | 'out'

/** 진행현황 단계 이름 (엑셀) */
export const FLOW_STAGE_LABEL: Record<FlowLot['stage'], string> = { waiting: '입고 대기', working: '작업 중', ready: '출고 대기', done: '출고 완료' }

export const STOCK_TAB_ACCENT =
  'bg-slate-800 text-white shadow-sm hover:bg-slate-700 hover:text-white dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white dark:hover:text-slate-900'

export const isTabKey = (v: string | null): v is TabKey => v === 'flow' || v === 'stock' || v === 'moves' || v === 'work'

/** 주소의 tab 값 읽기. 예전 주소 ?tab=in / ?tab=out 은 입/출고 내역의 입고·출고 보기로 연다. */
export const tabFromParam = (v: string | null): { tab: TabKey; kind?: MoveKind } | null =>
  v === 'in' || v === 'out' ? { tab: 'moves', kind: v } : isTabKey(v) ? { tab: v } : null

export const UNITS = ['EA', 'Kg', 'R']

export type InventoryForm = {
  id?: string
  issueDate: string
  company: string
  product: string
  floor: string
  line: string
  quantity: string
  quantityUnit: string
  lotStart: string
  defectQuantity: string
  sampleQuantity: string
  /** 반품 수량 (수정 창에서만). 저장할 때 바뀌었으면 반품 수량도 함께 보낸다. 빈칸·0 = 반품 없음 */
  returnedQuantity?: string
  wasReturnedQuantity?: string
  /** 이 자재로 작업해서 같이 반품한 작업일보 id */
  returnedWorkLogIds?: string[]
  wasReturnedWorkLogIds?: string[]
}

export const emptyForm = (): InventoryForm => ({
  issueDate: localIsoDate(),
  company: '',
  product: '',
  floor: '1',
  line: '',
  quantity: '',
  quantityUnit: 'EA',
  lotStart: '',
  defectQuantity: '',
  sampleQuantity: '',
})

export function uniqueSorted(values: string[], locale = true) {
  const items = [...new Set(values.filter((item) => item && item !== '-'))]
  return locale ? items.sort((a, b) => a.localeCompare(b, 'ko')) : items.sort()
}

export function inDateRange(issueDate: string, startDate: string, endDate: string) {
  const start = startDate ? compactDate(startDate) : ''
  const end = endDate ? compactDate(endDate) : ''
  if (start && issueDate < start) return false
  if (end && issueDate > end) return false
  return true
}

export function unitRank(unit: string) {
  const order = ['EA', 'Kg', 'KG', 'R']
  const index = order.indexOf(unit)
  return index === -1 ? order.length : index
}

export function scrollLedgerRow(scroller: HTMLDivElement | null, key: string) {
  const target = document.getElementById(`ledger-row-${key}`)
  if (!scroller || !target) return
  const stickyHeader = scroller.querySelector('[data-ledger-sticky], thead')?.getBoundingClientRect().height ?? 0
  const top = target.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop - stickyHeader
  scroller.scrollTo({ top: Math.max(0, top), behavior: 'smooth' })
}

export function depletionMark(lot: { issueDate: string; quantity: number }) {
  const quantity = lot.quantity.toLocaleString('ko-KR', { maximumFractionDigits: 2 })
  return `${displayDate(lot.issueDate)} ${quantity}EA 입고분 소진`
}

export const ledgerSheetClass = 'rounded-2xl border border-border bg-card shadow-[0_1px_3px_oklch(0_0_0/0.06),0_4px_12px_oklch(0_0_0/0.04)]'

export function lotLabel(kind: '입고' | '출고', lot: string) {
  const text = lot === '-' ? '' : lot.trim()
  if (text) return text
  return kind === '입고' ? '' : '로트 없음'
}

export function quantityTone(kind: '입고' | '출고') {
  return kind === '입고'
    ? 'font-semibold text-[oklch(0.42_0.19_258)] dark:text-[oklch(0.78_0.12_258)]'
    : 'font-semibold text-[oklch(0.46_0.14_55)] dark:text-[oklch(0.82_0.12_55)]'
}

/** 거래 내역 한 줄의 고유 키 */
export const ledgerKey = (row: { source: string; id: string }) => `${row.source}-${row.id}`
