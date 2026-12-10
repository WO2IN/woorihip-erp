import type { TraceBarcode } from '@/lib/trace'
import { defaultLotNo, nextLotNo } from '@/lib/lot'

/**
 * 입고등록 한 건 = 바코드 하나. 수입검사 성적서 → 이력카드 → 출하성적서가 이 바코드로 묶인다.
 * 바코드 대장(trace-barcodes)을 기준으로 하고, 입고등록(inventory)에서 로트번호를 가져와 붙인다.
 */
export interface InboundItem {
  /** 입고등록(inventory) id. 입고 없이 직접 등록한 바코드는 빈 값 */
  inventoryId: string
  barcode: string
  company: string
  product: string
  floor: '1' | '2' | '3'
  quantity: number
  quantityUnit: string
  receivedAt: string
  lotNo: string
  /** 입고등록 때 적은 롤 수 (모르면 0) */
  rollCount: number
  source: 'inbound' | 'manual'
  note: string
  createdAt: string
  /** 바코드 진행 상태 (입고 → 작업중 → … → 출하완료) */
  status: TraceBarcode['status']
}

type InventoryRow = { id: string; lotStart?: string; rollCount?: number; quantity?: number; quantityUnit?: string; rollLots?: string[] }

const floorOf = (value: unknown): InboundItem['floor'] => (String(value) === '2' ? '2' : String(value) === '3' ? '3' : '1')

/** 바코드 대장 + 입고등록을 합쳐 입고 목록(최신순)을 만든다. */
export async function fetchInbounds(): Promise<InboundItem[]> {
  const [ledgerRes, inventoryRes] = await Promise.all([
    fetch('/api/trace-barcodes', { cache: 'no-store' }),
    fetch('/api/inventory', { cache: 'no-store' }),
  ])
  const ledgerBody = await ledgerRes.json().catch(() => null)
  if (!ledgerRes.ok || !Array.isArray(ledgerBody?.data)) throw new Error('inbound-load')
  const inventoryBody = inventoryRes.ok ? await inventoryRes.json().catch(() => null) : null
  const inventoryOf = new Map<string, InventoryRow>(
    (Array.isArray(inventoryBody?.data) ? (inventoryBody.data as InventoryRow[]) : []).map((row) => [row.id, row]),
  )
  return (ledgerBody.data as TraceBarcode[])
    .map<InboundItem>((row) => {
      const inventory = inventoryOf.get(row.inventoryId)
      // 로트마다 바코드를 따로 만든 입고: 수입검사 성적서는 입고 한 건(모든 로트 합계)에 한 장이다.
      const whole = !!inventory?.rollLots?.length
      return {
      inventoryId: row.inventoryId || '',
      barcode: row.barcode,
      company: row.company,
      product: row.product,
      floor: floorOf(row.floor),
      quantity: whole ? Number(inventory?.quantity) || row.quantity : row.quantity,
      quantityUnit: (whole ? inventory?.quantityUnit : '') || row.quantityUnit || 'EA',
      receivedAt: row.receivedAt || '',
      lotNo: whole ? (inventory?.rollLots?.[0] ?? '') : (inventory?.lotStart ?? '').trim(),
      rollCount: whole ? inventory?.rollLots?.length ?? 0 : Number(inventory?.rollCount) || 0,
      source: row.source,
      note: row.note || '',
      createdAt: row.createdAt,
      status: row.status,
      }
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

export function findInbound(items: InboundItem[], code: string) {
  const upper = code.trim().toUpperCase()
  return upper ? items.find((item) => item.barcode.toUpperCase() === upper) : undefined
}

/** 입고 수량 → 수입검사 성적서의 'LOT 중량 / R' 칸. 단위가 R(롤)이면 롤 칸에, 그 외는 중량 칸에 넣고 입고 때 적은 롤 수를 R 칸에 넣는다. */
export function sheetQuantityFields(item: Pick<InboundItem, 'quantity' | 'quantityUnit' | 'rollCount'>) {
  const qty = item.quantity > 0 ? String(item.quantity) : ''
  if (item.quantityUnit === 'R') return { lotWeight: '', lotWeightUnit: 'Kg' as const, lotRoll: qty }
  return { lotWeight: qty, lotWeightUnit: item.quantityUnit === 'EA' ? ('EA' as const) : ('Kg' as const), lotRoll: item.rollCount > 0 ? String(item.rollCount) : '' }
}

/** 입고 한 건에서 한 번에 만드는 이력카드(롤) 수 상한. 롤 수를 잘못 적었을 때 카드가 너무 많이 생기지 않게. */
export const MAX_INBOUND_ROLLS = 30

/** 입고 때 아는 롤 수. 따로 적은 롤 수가 먼저이고, 없으면 단위가 R 일 때 수량을 롤 수로 본다. */
export function inboundRollTotal(rollCount: number, quantity: number, quantityUnit: string) {
  const rolls = rollCount > 0 ? rollCount : quantityUnit === 'R' ? quantity : 0
  return Math.min(Math.max(Math.floor(rolls), 0), MAX_INBOUND_ROLLS)
}

/** 롤마다 적은 수량 글자 → 숫자 목록. 롤 수(rolls)만큼, 비었거나 잘못된 칸은 0. 하나도 적지 않았으면 빈 목록. */
export function parseRollQuantities(values: unknown, rolls: number) {
  if (!Array.isArray(values) || rolls < 2) return []
  const list = Array.from({ length: rolls }, (_, index) => {
    const value = Number(values[index])
    return Number.isFinite(value) && value > 0 ? value : 0
  })
  return list.some((value) => value > 0) ? list : []
}

/**
 * 전체 수량을 롤마다 똑같이 나눈다 (434, 7롤 → 62씩). 딱 떨어지지 않으면 남는 몫은 마지막 롤에 더한다.
 * 개수(EA)는 정수로, 나머지는 소수 2자리까지. 롤이 2개 미만이거나 수량이 없으면 빈 목록.
 */
export function splitRollQuantities(quantity: string | number, rolls: number, unit: string) {
  const total = Number(quantity)
  if (!(total > 0) || rolls < 2) return []
  const scale = unit === 'EA' && Number.isInteger(total) ? 1 : 100
  const units = Math.round(total * scale)
  const each = Math.floor(units / rolls)
  return Array.from({ length: rolls }, (_, index) => String((index === rolls - 1 ? units - each * (rolls - 1) : each) / scale))
}

/** 롤별 수량의 합 (부동소수 오차는 소수 4자리로 정리). */
export function sumRollQuantities(values: ArrayLike<string | number>) {
  let total = 0
  for (let index = 0; index < values.length; index += 1) total += Number(values[index]) || 0
  return Math.round(total * 10000) / 10000
}

/**
 * 입고등록 때 롤 수를 알면 롤마다 이력카드를 미리 만든다 (현장 작업 목록에 바로 뜨게).
 * 수입검사 성적서와는 아직 이어지지 않았고(sourceIncomingId 없음), 성적서에서 이력카드로 넘길 때 바코드로 찾아 이어 붙인다.
 */
export function inboundRollCards(inbound: {
  barcode: string
  company: string
  product: string
  floor: number
  quantity: number
  quantityUnit: string
  issueDate: string
  lotStart: string
  /** 롤마다 적은 수량. 카드의 '해당 롤 무게'가 된다 (전체 무게는 모든 롤의 합인 입고 수량) */
  rollQuantities?: number[]
}, rolls: number, now = new Date(), lotNos?: string[]) {
  const createdAt = now.toISOString()
  const quantity = inbound.quantityUnit === 'R' ? '' : `${inbound.quantity}${inbound.quantityUnit === 'EA' ? ' EA' : ' Kg'}`
  const base = {
    floor: String(inbound.floor),
    done: false,
    createdAt,
    updatedAt: createdAt,
    partner: inbound.company,
    product: '',
    spec: inbound.product,
    material: '',
    sourceIncomingId: '',
    /** 입고등록 때 롤 수로 미리 만든 카드. 수입검사 성적서에 이어지기 전에는 서류 상태를 '대기'로 본다 (isPendingInboundCard). */
    fromInbound: true,
    barcode: inbound.barcode,
    receivedAt: inbound.issueDate,
    quantity,
    rollCount: String(rolls),
    rollWeight: '',
    // 수입검사에서 넘길 때와 같이 OK/NG 칸은 OK로 채워 두고 문제 있는 칸만 NG로 바꾸게 한다.
    adhesion: 'OK', solder: 'OK', salt: 'OK',
  }
  const cards: (typeof base & { id: string; lotNo: string; sortOrder?: number })[] = []
  let lotNo = inbound.lotStart.trim() || defaultLotNo(now)
  for (let index = 0; index < rolls; index += 1) {
    if (lotNos?.[index]) lotNo = lotNos[index]
    else if (index > 0) lotNo = nextLotNo(lotNo, cards.map((card) => card.lotNo))
    const own = inbound.rollQuantities?.[index]
    // 해당 롤 무게: Kg 로 입고했으면 롤별로 적은 무게, 롤이 하나뿐이면 입고 무게 전체. 나눌 수 없으면 비워 둔다.
    const weight = inbound.quantityUnit === 'Kg' ? (own || (rolls === 1 ? inbound.quantity : 0)) : 0
    cards.push({ ...base, rollWeight: weight > 0 ? `${weight} Kg` : '', id: crypto.randomUUID(), lotNo, ...(rolls > 1 ? { sortOrder: index + 1 } : {}) })
  }
  return cards
}

/** 입고 한 건의 로트(롤) 수. 롤 수를 모르면 한 로트로 본다. */
export function inboundLotCount(rollCount: number, quantity: number, quantityUnit: string) {
  return Math.max(1, inboundRollTotal(rollCount, quantity, quantityUnit))
}

/** 입고 때 정해 두는 로트번호 목록. 로트마다 바코드를 따로 만들 때 이 번호를 쓴다. */
export function inboundLotNos(lotStart: string, lots: number, now = new Date()) {
  const list: string[] = []
  let lotNo = lotStart.trim() || defaultLotNo(now)
  for (let index = 0; index < lots; index += 1) {
    if (index > 0) lotNo = nextLotNo(lotNo, list)
    list.push(lotNo)
  }
  return list
}

/** 수입검사 성적서의 LOT 중량 / R → 이력카드의 '수량(무게)' 글자 */
export function cardQuantityText(sheet: { lotWeight: string; lotWeightUnit: string }) {
  return sheet.lotWeight.trim() ? `${sheet.lotWeight.trim()}${sheet.lotWeightUnit === 'EA' ? ' EA' : ' Kg'}` : ''
}

/** 입고등록 때 미리 만들었고 아직 수입검사 성적서에 이어지지 않은(손대지 않은) 이력카드. 서류 흐름에서는 없는 것처럼 '대기'로 보인다. */
export function isPendingInboundCard(card: { fromInbound?: unknown; sourceIncomingId?: unknown; done?: unknown; defect?: unknown } | undefined) {
  return !!card && card.fromInbound === true && !card.sourceIncomingId && !card.done && !card.defect
}

/** 바코드 번호를 스캐너·키보드로 받을 때 공백·소문자를 정리한다. */
export function cleanBarcode(value: string) {
  return value.trim().toUpperCase()
}
