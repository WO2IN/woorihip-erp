/**
 * 제품 바코드의 진행 상태. 입고등록에서 바코드가 만들어지고, 현장에서 스캔 모드를 골라 찍을 때마다 바뀐다.
 *   입고 → 작업중 ⇄ 대기 → 작업완료 → 출하대기 → 출하완료
 * 대기: 이력카드(롤) 몇 개는 작업을 마쳤는데 다음 롤 작업을 아직 시작하지 않은 상태.
 */
export const BARCODE_STATUSES = ['received', 'working', 'paused', 'done', 'shipReady', 'shipped'] as const
export type BarcodeStatus = (typeof BARCODE_STATUSES)[number]

export const BARCODE_STATUS_LABEL: Record<BarcodeStatus, string> = {
  received: '입고',
  working: '작업중',
  paused: '대기',
  done: '작업완료',
  shipReady: '출하대기',
  shipped: '출하완료',
}

export function isBarcodeStatus(value: unknown): value is BarcodeStatus {
  return typeof value === 'string' && (BARCODE_STATUSES as readonly string[]).includes(value)
}

/** 바코드 대장의 한 줄. 입고등록 한 건(또는 직접 등록)당 하나이고, 이력카드·출하성적서는 이 바코드에 여러 장 묶인다. */
export interface TraceBarcode {
  id: string
  barcode: string
  company: string
  product: string
  floor: number
  quantity: number
  quantityUnit: string
  receivedAt: string
  /** inbound: 입고등록에서 발급, manual: 입고 없이 직접 등록 */
  source: 'inbound' | 'manual'
  /** 연결된 입고등록 (직접 등록한 바코드는 비어 있다) */
  inventoryId: string
  note: string
  status: BarcodeStatus
  statusLog: StatusLogEntry[]
  createdAt: string
  createdBy: string
}

export interface StatusLogEntry {
  status: BarcodeStatus
  at: string
  by: string
}

/** 바코드 선택 목록에 쓰는 요약 (이력카드가 몇 장 연결됐는지 포함). */
export interface TraceBarcodeOption extends TraceBarcode {
  cardCount: number
}

/** 바코드 하나로 모은 이력 (입고 → 이력카드들 → 출하성적서들 + 성적서 문서). */
/** 같은 입고에서 아직 바코드(이력카드)를 만들지 않은 롤 */
export interface TracePendingRoll {
  index: number
  lot: string
  weight: number
}

export interface TraceResult {
  pendingRolls: TracePendingRoll[]
  barcode: string
  status: BarcodeStatus
  statusLog: StatusLogEntry[]
  /** 입고등록에서 발급했는지, 직접 등록했는지 */
  source: 'inbound' | 'manual'
  partner: string
  product: string
  spec: string
  material: string
  /** 이 바코드에 묶인 LOT 번호들 */
  lots: string[]
  floor: string
  /** 입고 수량 (단위 포함) */
  inboundQuantity: string
  /** 이력카드 수량 합계 / 도금 후 수량 합계 */
  quantity: string
  platedQuantity: string
  rollCount: string
  materialVendor: string
  receivedOn: string
  workPeriod: string
  steps: TraceStep[]
  incomings: TraceDoc[]
  cards: TraceDoc[]
  reports: TraceDoc[]
  inbound: TraceInbound[]
  workLogs: TraceWorkLog[]
  documents: TraceFile[]
}

export interface TraceStep {
  date: string
  label: string
  /** 어느 서류에서 나온 기록인지 */
  source: string
  /** 이력카드가 여러 장일 때 어느 LOT 의 기록인지 */
  lot?: string
  detail?: string
  judge?: string
}

export interface TraceDoc {
  id: string
  date: string
  judge: string
  done: boolean
  lot?: string
  by?: string
  note?: string
}

export interface TraceFile {
  id: string
  name: string
  type: string
  issueDate: string
  fileId: string
}

/** 입고등록: 업체·품명이 같은 입고 기록 (입고등록에는 LOT 가 없어 바코드가 연결된 건과 업체·품명으로 연결한다). */
export interface TraceInbound {
  id: string
  date: string
  quantity: string
  lot: string
  /** 이 바코드가 발급된 입고 건인지 */
  own?: boolean
}

/** 작업일보: 업체·품명이 같은 작업 기록. */
export interface TraceWorkLog {
  id: string
  date: string
  work: number
  defect: number
  unit: string
}

/** 스캔 모드로 상태를 바꾼 결과. */
export interface StatusChangeResult {
  barcode: string
  partner: string
  product: string
  previous: BarcodeStatus
  status: BarcodeStatus
  changed: boolean
}

/**
 * 입고 한 건의 진행 상태. 로트(롤)마다 바코드가 따로라서 하나로 모은다:
 * 작업 중인 롤이 있으면 작업중, 모두 같으면 그 상태, 아직 안 끝난 롤이 섞여 있으면 대기, 모두 작업이 끝났으면 가장 덜 나간 상태.
 */
export function inboundStatus(statuses: BarcodeStatus[]): BarcodeStatus {
  if (statuses.includes('working')) return 'working'
  if (statuses.every((status) => status === statuses[0])) return statuses[0]
  if (statuses.includes('received') || statuses.includes('paused')) return 'paused'
  return statuses.includes('done') ? 'done' : 'shipReady'
}

/** 입고 건수 기준의 단계별 개수. 입고 없이 직접 등록한 바코드는 한 건씩 센다. */
export function inboundProgress(rows: Pick<TraceBarcode, 'id' | 'inventoryId' | 'status'>[]) {
  const groups = new Map<string, BarcodeStatus[]>()
  for (const row of rows) {
    const key = row.inventoryId || row.id
    groups.set(key, [...(groups.get(key) ?? []), row.status])
  }
  const states = [...groups.values()].map(inboundStatus)
  return {
    total: states.length,
    stages: BARCODE_STATUSES.map((key) => ({ key, label: BARCODE_STATUS_LABEL[key], count: states.filter((state) => state === key).length })),
  }
}
