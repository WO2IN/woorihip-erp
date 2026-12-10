import { isPendingInboundCard } from '@/lib/inbound'

export const SELECTED_INBOUND_KEY = 'inbound-register:selected'
export const ADMIN_VIEW_KEY = 'inbound-register:admin-view'

export type Doc = {
  id: string
  done?: boolean
  defect?: boolean
  barcode?: string
  sourceIncomingId?: string
  sourceLotCardId?: string
  inventoryId?: string
  rollIndex?: number
  [key: string]: unknown
}

/** 입고등록(inventory) 한 건. 바코드가 없는 예전 입고도 올 수 있다. */
export type Inbound = {
  id: string
  barcode?: string
  company: string
  product: string
  floor: number
  line?: number
  quantity: number
  quantityUnit: string
  issueDate: string
  lotStart?: string
  createdAt: string
  flow?: boolean
  rollCount?: number
  /** 롤별 수량 (안 적은 롤은 0) */
  rollQuantities?: number[]
  /** 입고 때 정해 둔 로트번호. 있으면 로트마다 바코드를 따로 만든다. */
  rollLots?: string[]
  /** 입고 등록 직후 응답에만 오는, 미리 만든 로트 바코드 */
  lotBarcodes?: string[]
}

export type StepState = 'none' | 'wip' | 'done' | 'defect'
export type Row = { inbound: Inbound; sheets: Doc[]; cards: Doc[]; reports: Doc[] }

export type Form = { issueDate: string; company: string; product: string; floor: string; line: string; lotStart: string; quantity: string; quantityUnit: string; rollCount: string; rollQuantities: string[] }

export const FLOORS = ['all', '1', '2', '3'] as const
const today = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' })
export const dot = (value: string) => value.replace(/-/g, '.')
const key = (value: unknown) => (typeof value === 'string' ? value.trim().toUpperCase() : '')

export const UNITS = ['EA', 'Kg', 'R']
/** 1층은 Kg, 2·3층은 EA 가 기본 단위다. */
export const defaultUnit = (floor: string) => (floor === '1' ? 'Kg' : 'EA')

export function emptyForm(floor: string): Form {
  return { issueDate: today(), company: '', product: '', floor, line: '', lotStart: '', quantity: '', quantityUnit: defaultUnit(floor), rollCount: '', rollQuantities: [] }
}

export function stateOf(docs: Doc[]): StepState {
  // 입고 때 미리 만든 이력카드는 수입검사에 이어지기 전까지 '대기'로 본다.
  if (docs.every(isPendingInboundCard)) return 'none'
  if (docs.some((doc) => doc.defect)) return 'defect'
  return docs.every((doc) => doc.done) ? 'done' : 'wip'
}

/**
 * 수입검사 성적서의 상태. 성적서는 입고 한 건에 한 장이라, 예전에 잘못 늘어난 성적서가 남아 있어도
 * 완료한 성적서가 있으면 완료로 본다 (화면마다 다르게 보이지 않게).
 */
export function sheetStateOf(docs: Doc[]): StepState {
  const done = docs.find((doc) => doc.done && !doc.defect)
  return stateOf(done ? [done] : docs)
}

export async function loadList(path: string): Promise<Doc[]> {
  const response = await fetch(path, { cache: 'no-store' })
  const body = await response.json().catch(() => null)
  if (!response.ok || !Array.isArray(body?.data)) throw new Error(path)
  return body.data as Doc[]
}

export async function loadOptions(name: 'companies' | 'products') {
  try {
    const response = await fetch(`/api/config?name=${name}`, { cache: 'no-store' })
    const body = await response.json().catch(() => null)
    return Array.isArray(body?.data) ? (body.data as unknown[]).filter((item): item is string => typeof item === 'string') : []
  } catch {
    return []
  }
}

/** 업체별 품명 목록. 도금정보·등록 문서·입고 기록에서 업체와 품명 쌍을 모은 것이다. */
export async function loadProductsByCompany(): Promise<Record<string, string[]>> {
  try {
    const response = await fetch('/api/quality/kpi?catalog=1', { cache: 'no-store' })
    const body = await response.json().catch(() => null)
    const map = body?.catalog?.productsByCompany
    return map && typeof map === 'object' && !Array.isArray(map) ? (map as Record<string, string[]>) : {}
  } catch {
    return {}
  }
}

export const normName = (value: string) => value.trim().replace(/\s+/g, ' ')

export function productsOf(map: Record<string, string[]>, company: string): string[] {
  const name = normName(company)
  if (!name) return []
  const found = Object.keys(map).find((item) => normName(item) === name)
  return found ? map[found] : []
}

/** 바코드 하나에 묶인 수입검사·이력카드·출하성적서를 찾는다. 출하성적서는 이력카드를 거쳐서도 연결된다. */
export function buildRows(inbounds: Inbound[], sheets: Doc[], cards: Doc[], reports: Doc[]): Row[] {
  return inbounds.map((inbound) => {
    // 로트마다 바코드를 만든 입고 줄: 그 로트들의 서류를 모두 모아 보인다.
    if (inbound.rollLots?.length) {
      const myCards = cards.filter((doc) => doc.inventoryId === inbound.id)
      const codes = new Set(myCards.map((doc) => key(doc.barcode)).filter(Boolean))
      const cardIds = new Set(myCards.map((doc) => doc.id))
      return {
        inbound,
        sheets: sheets.filter((doc) => codes.has(key(doc.barcode)) || doc.inventoryId === inbound.id),
        cards: myCards,
        reports: reports.filter((doc) => codes.has(key(doc.barcode)) || cardIds.has(String(doc.sourceLotCardId ?? ''))),
      }
    }
    const code = key(inbound.barcode)
    const mySheets = code ? sheets.filter((doc) => key(doc.barcode) === code) : []
    const myCards = code ? cards.filter((doc) => key(doc.barcode) === code || mySheets.some((sheet) => sheet.id === doc.sourceIncomingId)) : []
    const cardIds = new Set(myCards.map((doc) => doc.id))
    const myReports = code ? reports.filter((doc) => key(doc.barcode) === code || cardIds.has(String(doc.sourceLotCardId ?? ''))) : []
    return { inbound, sheets: mySheets, cards: myCards, reports: myReports }
  })
}
