

export const SELECTED_INBOUND_KEY = 'inbound-register:selected'
export const ADMIN_VIEW_KEY = 'inbound-register:admin-view'

export type Doc = {
  id: string
  done?: boolean
  defect?: boolean
  barcode?: string
  sourceIncomingId?: string
  sourceLotCardId?: string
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
}

export type StepState = 'none' | 'wip' | 'done' | 'defect'
export type Row = { inbound: Inbound; sheets: Doc[]; cards: Doc[]; reports: Doc[] }

export type Form = { issueDate: string; company: string; product: string; floor: string; line: string; lotStart: string; quantity: string; quantityUnit: string }

export const FLOORS = ['all', '1', '2', '3'] as const
const today = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' })
export const dot = (value: string) => value.replace(/-/g, '.')
const key = (value: unknown) => (typeof value === 'string' ? value.trim().toUpperCase() : '')

export const UNITS = ['EA', 'Kg', 'R']
/** 1층은 Kg, 2·3층은 EA 가 기본 단위다. */
export const defaultUnit = (floor: string) => (floor === '1' ? 'Kg' : 'EA')

export function emptyForm(floor: string): Form {
  return { issueDate: today(), company: '', product: '', floor, line: '', lotStart: '', quantity: '', quantityUnit: defaultUnit(floor) }
}

export function stateOf(docs: Doc[]): StepState {
  if (docs.length === 0) return 'none'
  if (docs.some((doc) => doc.defect)) return 'defect'
  return docs.every((doc) => doc.done) ? 'done' : 'wip'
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
    const code = key(inbound.barcode)
    const mySheets = code ? sheets.filter((doc) => key(doc.barcode) === code) : []
    const myCards = code ? cards.filter((doc) => key(doc.barcode) === code || mySheets.some((sheet) => sheet.id === doc.sourceIncomingId)) : []
    const cardIds = new Set(myCards.map((doc) => doc.id))
    const myReports = code ? reports.filter((doc) => key(doc.barcode) === code || cardIds.has(String(doc.sourceLotCardId ?? ''))) : []
    return { inbound, sheets: mySheets, cards: myCards, reports: myReports }
  })
}
