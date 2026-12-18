import { DocumentMetadata } from './types'
import { normalizeIssueDate } from './lot'

type InventoryLike = Pick<
  DocumentMetadata,
  'id' | 'company' | 'product' | 'floor' | 'quantity' | 'quantityUnit' | 'issueDate' | 'lotStart'
> & {
  defectQuantity?: number
  sampleQuantity?: number
  workStage?: WorkStage
  barcode?: string
  line?: number
  returned?: boolean
  returnedQuantity?: number
}

export type StockKind = '입고' | '출고'
export type WorkStage = 'working' | 'ready'

export interface StockMovement {
  id: string
  kind: StockKind
  company: string
  product: string
  floor: string
  quantity: number
  unit: string
  issueDate: string
  lot: string
  source: 'inventory' | 'document'
  shipmentCategory?: string
  defect: number
  sample: number
  workStage?: WorkStage
  /** 입고등록에서 발급한 바코드 */
  barcode?: string
  /** 생산 라인 번호 (lib/production-lines) */
  line?: number
  /** 1층 출고를 특정 입고 재고 행에 붙인 경우. 없으면 오래된 입고부터 채운다. */
  consumedInboundId?: string
  /** 전량 반품한 입고 (재고 계산에서 뺀다) */
  returned?: boolean
  /** 반품 수량. 일부 반품이면 quantity 는 반품을 뺀 수량, grossQuantity 는 원래 입고 수량 */
  returnedQuantity?: number
  grossQuantity?: number
}

export interface StockGroup {
  key: string
  company: string
  product: string
  floor: string
  unit: string
  opening: number
  incoming: number
  outgoing: number
  defect: number
  /** 검사시료. 불량은 아니지만 재고에서는 빠진다. */
  sample: number
  workQuantity: number
  /** 첫 입고 전에 쌓인 마이너스를 이후 재고 계산에서 빼지 않기 위한 보정 */
  balanceAdjust: number
  stock: number
  finalStock: number
  lastDate: string
  mixedUnits: boolean
}

export function compactDate(value?: string) {
  try {
    return normalizeIssueDate(value).replace(/-/g, '')
  } catch {
    return String(value ?? '').replace(/[^0-9]/g, '').slice(0, 8)
  }
}

export function displayDate(value?: string) {
  const key = compactDate(value)
  if (key.length !== 8) return value?.trim() || '-'
  return `${key.slice(0, 4)}.${key.slice(4, 6)}.${key.slice(6, 8)}`
}

export function displayLot(doc: { lotStart?: string; lotEnd?: string }) {
  if (doc.lotEnd && doc.lotEnd !== doc.lotStart) return `${doc.lotStart} ~ ${doc.lotEnd}`
  return doc.lotStart || '-'
}

export function formatQuantity(quantity: number, unit?: string) {
  if (!Number.isFinite(quantity)) return '-'
  const formatted = quantity.toLocaleString('ko-KR', { maximumFractionDigits: 2 })
  return unit ? `${formatted} ${unit}` : formatted
}

function asMovementFromInventory(record: InventoryLike): StockMovement | null {
  const gross = Number(record.quantity ?? 0)
  if (!Number.isFinite(gross)) return null
  // 반품: returnedQuantity 만큼 뺀다. 예전 기록(returned: true)은 전량 반품.
  const returnedQuantity = Math.min(gross, record.returnedQuantity != null ? nonNegative(record.returnedQuantity) : record.returned ? gross : 0)
  const fullyReturned = gross > 0 && returnedQuantity >= gross
  // 전량 반품은 수량을 그대로 두고 목록에서 빼고, 일부 반품은 남은 수량으로 센다.
  const quantity = fullyReturned ? gross : roundQty(gross - returnedQuantity)
  return {
    id: record.id,
    kind: '입고',
    company: record.company?.trim() || '-',
    product: record.product?.trim() || '-',
    floor: String(record.floor || ''),
    quantity,
    unit: record.quantityUnit?.trim() || 'EA',
    issueDate: compactDate(record.issueDate),
    lot: record.lotStart || '',
    source: 'inventory',
    defect: nonNegative(record.defectQuantity),
    sample: nonNegative(record.sampleQuantity),
    workStage: record.workStage === 'working' || record.workStage === 'ready' ? record.workStage : undefined,
    ...(record.barcode ? { barcode: record.barcode } : {}),
    ...(record.line ? { line: record.line } : {}),
    ...(fullyReturned ? { returned: true } : {}),
    ...(returnedQuantity > 0 ? { returnedQuantity, grossQuantity: gross } : {}),
  }
}

function asMovementFromDocument(doc: DocumentMetadata): StockMovement | null {
  if (doc.documentType !== '성적서') return null
  if (doc.movementType === '입고' && doc.filename === '수기입력') return null
  if (doc.storagePath === 'INVENTORY') return null
  if (doc.linkedMovementId) return null
  // 재고 관리 화면에서 완료할 때 자동 저장된 문서는 수량이 없는 사본이라 출고로 세지 않는다.
  if (doc.sourceSheetId) return null
  const quantity = Number(doc.quantity ?? 0)
  if (!Number.isFinite(quantity)) return null
  return {
    id: doc.id,
    kind: doc.movementType === '입고' ? '입고' : '출고',
    company: doc.company?.trim() || '-',
    product: doc.product?.trim() || '-',
    floor: String(doc.floor ?? doc.shipmentFloor ?? ''),
    quantity,
    unit: doc.quantityUnit?.trim() || 'Kg',
    issueDate: compactDate(doc.issueDate),
    lot: displayLot(doc),
    source: 'document',
    shipmentCategory: doc.shipmentCategory,
    defect: 0,
    sample: 0,
    consumedInboundId: doc.consumedInboundId?.trim() || undefined,
  }
}

function nonNegative(value: unknown) {
  const number = Number(value ?? 0)
  return Number.isFinite(number) && number > 0 ? number : 0
}

function byMovementOrder(left: StockMovement, right: StockMovement) {
  const byDate = left.issueDate.localeCompare(right.issueDate)
  if (byDate !== 0) return byDate
  return left.kind.localeCompare(right.kind, 'ko')
}

/**
 * 재고 이동 목록. 반품 처리한 입고는 재고 계산에서 빠지도록 기본으로 뺀다.
 * includeReturned: 입고내역처럼 반품 건도 보여 줘야 하는 목록에서 true.
 */
export function collectMovements(
  documents: DocumentMetadata[],
  inventory: InventoryLike[],
  { includeReturned = false }: { includeReturned?: boolean } = {},
): StockMovement[] {
  return [
    ...inventory.map(asMovementFromInventory),
    ...documents.map(asMovementFromDocument),
  ].filter((item): item is StockMovement => Boolean(item) && (includeReturned || !item?.returned))
}

export function stockGroupKey(item: Pick<StockMovement, 'company' | 'product' | 'floor' | 'unit'>) {
  return [item.company, item.product, item.floor || '-', item.unit].join('\u0000')
}

export function buildStockGroups(
  movements: StockMovement[],
  startDate = '',
  endDate = '',
): StockGroup[] {
  const start = startDate ? compactDate(startDate) : ''
  const end = endDate ? compactDate(endDate) : ''
  const grouped = new Map<string, StockGroup>()
  const calcState = new Map<string, { seenInbound: boolean; running: number }>()
  const sorted = [...movements].sort((a, b) => {
    const byDate = a.issueDate.localeCompare(b.issueDate)
    if (byDate !== 0) return byDate
    return a.kind.localeCompare(b.kind, 'ko')
  })

  for (const movement of sorted) {
    const key = stockGroupKey(movement)
    const current = grouped.get(key) ?? {
      key,
      company: movement.company,
      product: movement.product,
      floor: movement.floor,
      unit: movement.unit,
      opening: 0,
      incoming: 0,
      outgoing: 0,
      defect: 0,
      sample: 0,
      workQuantity: 0,
      balanceAdjust: 0,
      stock: 0,
      finalStock: 0,
      lastDate: '',
      mixedUnits: false,
    }
    const calc = calcState.get(key) ?? { seenInbound: false, running: 0 }

    const beforeRange = Boolean(start && movement.issueDate && movement.issueDate < start)
    const afterRange = Boolean(end && movement.issueDate && movement.issueDate > end)
    if (afterRange) {
      grouped.set(key, current)
      continue
    }

    const signed = movement.kind === '입고' ? movement.quantity : -movement.quantity
    const floor3Deduction = movement.floor === '3' && movement.kind === '입고'
      ? movement.defect + movement.sample
      : 0
    // 3층은 첫 입고 전 출고도 마이너스로 그대로 남긴다 (settleStock 참고).
    if (movement.kind === '입고' && !calc.seenInbound && movement.floor !== '3') {
      if (beforeRange) current.opening = 0
      else current.balanceAdjust = roundQty(current.balanceAdjust - calc.running)
      calc.running = 0
      calc.seenInbound = true
    } else if (movement.kind === '입고') {
      calc.seenInbound = true
    }
    if (beforeRange) {
      current.opening += signed - floor3Deduction
      calc.running = roundQty(calc.running + signed - floor3Deduction)
    } else {
      if (movement.kind === '입고') current.incoming += movement.quantity
      else current.outgoing += movement.quantity
      if (movement.floor === '3' && movement.kind === '입고') {
        current.defect += movement.defect
        current.sample += movement.sample
      }
      if (movement.issueDate > current.lastDate) current.lastDate = movement.issueDate
      calc.running = roundQty(calc.running + signed)
    }
    grouped.set(key, current)
    calcState.set(key, calc)
  }

  return [...grouped.values()]
    .map(settleStock)
    .sort((a, b) =>
      `${a.company}${a.product}${a.floor}`.localeCompare(`${b.company}${b.product}${b.floor}`, 'ko'),
    )
}

/**
 * 재고 마무리 계산.
 * 3층은 마이너스를 그대로 보여 준다 (보정·채움 없음).
 * 다른 층은 입고 등록이 다 들어오기 전까지 모자란 입고를 출고에 맞춰 채워 재고가 마이너스가 되지 않게 한다.
 */
function settleStock(group: StockGroup): StockGroup {
  if (group.floor === '3') {
    const stock = roundQty(group.opening + group.incoming - group.outgoing)
    return { ...group, balanceAdjust: 0, stock, finalStock: roundQty(stock - group.defect - group.sample) }
  }
  const raw = roundQty(group.opening + group.incoming - group.outgoing + (group.balanceAdjust || 0))
  const fill = raw < 0 ? -raw : 0
  const stock = roundQty(raw + fill)
  return { ...group, incoming: roundQty(group.incoming + fill), stock, finalStock: Math.max(0, roundQty(stock - group.defect - group.sample)) }
}

export interface Floor3WorkLogInput {
  company: string
  product: string
  floor?: number
  unit?: string
  workDate: string
  workQuantity?: number
  defectQuantity?: number
  sampleQuantity?: number
  shipSampleQuantity?: number
  testQuantity?: number
  returnedInventoryId?: string
}

export function applyFloor3WorkLogs(
  groups: StockGroup[],
  logs: Floor3WorkLogInput[],
  startDate = '',
  endDate = '',
): StockGroup[] {
  const start = startDate ? compactDate(startDate) : ''
  const end = endDate ? compactDate(endDate) : ''
  const grouped = new Map(groups.map((group) => [group.key, { ...group, workQuantity: group.workQuantity || 0 }]))

  for (const log of logs) {
    // 자재와 함께 반품된 작업분은 재고에서 이미 빠졌으므로 불량·시료를 다시 빼지 않는다.
    if (log.returnedInventoryId) continue
    const date = compactDate(log.workDate)
    if (end && date && date > end) continue
    const company = log.company?.trim() || '-'
    const product = log.product?.trim() || '-'
    const unit = log.unit?.trim() || 'EA'
    const floor = String(log.floor ?? 3)
    const key = stockGroupKey({ company, product, floor, unit })
    const current = grouped.get(key) ?? {
      key,
      company,
      product,
      floor,
      unit,
      opening: 0,
      incoming: 0,
      outgoing: 0,
      defect: 0,
      sample: 0,
      workQuantity: 0,
      balanceAdjust: 0,
      stock: 0,
      finalStock: 0,
      lastDate: '',
      mixedUnits: false,
    }
    // 검사시료(예전 출하용 포함)는 불량과 따로 센다. TEST시료는 양품이라 빼지 않는다.
    const defect = nonNegative(log.defectQuantity)
    const sample = nonNegative(log.sampleQuantity) + nonNegative(log.shipSampleQuantity)
    const beforeRange = Boolean(start && date && date < start)
    if (beforeRange) {
      current.opening -= defect + sample
    } else {
      current.defect += defect
      current.sample += sample
      current.workQuantity += nonNegative(log.workQuantity)
      if (date > current.lastDate) current.lastDate = date
    }
    grouped.set(key, current)
  }

  return [...grouped.values()]
    .map(settleStock)
    .sort((a, b) =>
      `${a.company}${a.product}${a.floor}`.localeCompare(`${b.company}${b.product}${b.floor}`, 'ko'),
    )
}

export function uniqueUnits(groups: StockGroup[]) {
  return [...new Set(groups.map((group) => group.unit).filter(Boolean))]
}

const QTY_EPS = 0.0001

function roundQty(value: number) {
  return Math.round((value + Number.EPSILON) * 10000) / 10000
}

/** 1층 출고를 입고에 붙인다. 지정된 출고를 먼저 두고, 나머지는 오래된 입고부터 채운다. */
function assignInboundTargets(movements: StockMovement[]) {
  const sorted = [...movements].sort(byMovementOrder)
  const inbounds = sorted.filter((item) => item.kind === '입고')
  const inboundById = new Map(inbounds.map((item) => [item.id, item]))
  const consumed = new Map<string, number>()
  const targets = new Map<string, StockMovement>()
  const take = (outbound: StockMovement, inbound: StockMovement) => {
    targets.set(outbound.id, inbound)
    consumed.set(inbound.id, roundQty((consumed.get(inbound.id) ?? 0) + outbound.quantity))
  }
  const usePins = sorted.length > 0 && sorted.every((item) => item.floor === '1')
  const pinned: StockMovement[] = []
  const rest: StockMovement[] = []
  for (const movement of sorted) {
    if (movement.kind !== '출고') continue
    if (usePins && movement.consumedInboundId && inboundById.has(movement.consumedInboundId)) pinned.push(movement)
    else rest.push(movement)
  }
  for (const outbound of pinned) take(outbound, inboundById.get(outbound.consumedInboundId!)!)
  const queue = [...inbounds]
  const filled = (inbound: StockMovement) => (consumed.get(inbound.id) ?? 0) >= inbound.quantity - QTY_EPS
  for (const outbound of rest) {
    while (queue.length > 0 && filled(queue[0])) queue.shift()
    if (queue.length === 0) break
    take(outbound, queue[0])
  }
  return targets
}

export interface InboundChoice {
  id: string
  issueDate: string
  quantity: number
  unit: string
  remaining: number
}

/** 1층 입고 후보. 잔량은 이미 붙은 출고를 뺀 값이다. */
export function floor1InboundChoices(movements: StockMovement[]): InboundChoice[] {
  const targets = assignInboundTargets(movements)
  const used = new Map<string, number>()
  for (const movement of movements) {
    if (movement.kind !== '출고') continue
    const inbound = targets.get(movement.id)
    if (!inbound) continue
    used.set(inbound.id, roundQty((used.get(inbound.id) ?? 0) + movement.quantity))
  }
  return movements
    .filter((item) => item.kind === '입고')
    .sort(byMovementOrder)
    .map((item) => ({
      id: item.id,
      issueDate: item.issueDate,
      quantity: item.quantity,
      unit: item.unit,
      remaining: roundQty(item.quantity - (used.get(item.id) ?? 0)),
    }))
}

export interface ClosedInboundLot {
  id: string
  issueDate: string
  lot: string
  quantity: number
  unit: string
}

export interface OpenInboundLot extends ClosedInboundLot {
  remaining: number
}

export interface LedgerEntry extends StockMovement {
  running: number
  band: number
  closedLots: ClosedInboundLot[]
  /** 첫 입고보다 앞선 출고 */
  beforeInbound: boolean
  /** 1층 출고가 차감된 입고 */
  consumedFrom?: ClosedInboundLot
}

export type LedgerSegmentTone = 'plain' | 'settled' | 'open' | 'uncovered' | 'unknown'

export interface LedgerSegment {
  key: string
  tone: LedgerSegmentTone
  title: string
  detail: string
  rows: LedgerEntry[]
}

export interface LedgerView {
  rows: LedgerEntry[]
  openLots: OpenInboundLot[]
  segments: LedgerSegment[]
}

interface DraftSection {
  key: string
  tone: LedgerSegmentTone
  rows: LedgerEntry[]
  remaining: number
  lot: ClosedInboundLot | null
  running: number
}

function blankSection(key: string, tone: LedgerSegmentTone): DraftSection {
  return { key, tone, rows: [], remaining: 0, lot: null, running: 0 }
}

export function buildLedger(movements: StockMovement[], startDate = '', endDate = ''): LedgerView {
  const start = startDate ? compactDate(startDate) : ''
  const end = endDate ? compactDate(endDate) : ''
  const sorted = [...movements].sort((a, b) => {
    const byDate = a.issueDate.localeCompare(b.issueDate)
    if (byDate !== 0) return byDate
    return a.kind.localeCompare(b.kind, 'ko')
  })

  const floor1 = sorted.length > 0 && sorted.every((item) => item.floor === '1')
  const targets = floor1 ? assignInboundTargets(sorted) : new Map<string, StockMovement>()
  const inboundSections: DraftSection[] = []
  const queue: DraftSection[] = []
  const sectionsByInbound = new Map<string, DraftSection>()
  const unknown = blankSection('unknown', 'unknown')
  const uncovered = blankSection('uncovered', 'uncovered')
  let band = 0

  const append = (section: DraftSection, movement: StockMovement, closedLots: ClosedInboundLot[] = [], consumedFrom?: ClosedInboundLot) => {
    section.rows.push({
      ...movement,
      running: section.running,
      band,
      closedLots,
      beforeInbound: section.key === 'unknown',
      consumedFrom,
    })
  }

  const openSection = (inbound: StockMovement) => {
    const existing = sectionsByInbound.get(inbound.id)
    if (existing) return existing
    const lot: ClosedInboundLot = {
      id: `${inbound.source}-${inbound.id}`,
      issueDate: inbound.issueDate,
      lot: inbound.lot,
      quantity: inbound.quantity,
      unit: inbound.unit,
    }
    const section = blankSection(lot.id, 'open')
    section.lot = lot
    section.remaining = inbound.quantity
    section.running = inbound.quantity
    band += 1
    inboundSections.push(section)
    queue.push(section)
    sectionsByInbound.set(inbound.id, section)
    return section
  }

  for (const movement of sorted) {
    if (end && movement.issueDate && movement.issueDate > end) continue
    const beforeRange = Boolean(start && movement.issueDate && movement.issueDate < start)

    if (movement.kind === '입고') {
      const section = openSection(movement)
      if (!beforeRange) append(section, movement)
      continue
    }

    if (floor1) {
      const assigned = targets.get(movement.id)
      if (!assigned) {
        const bucket = inboundSections.length === 0 ? unknown : uncovered
        bucket.running = roundQty(bucket.running - movement.quantity)
        band = inboundSections.length === 0 ? 0 : band + 1
        if (!beforeRange) append(bucket, movement)
        continue
      }
      const target = openSection(assigned)
      target.remaining = roundQty(target.remaining - movement.quantity)
      target.running = roundQty(target.running - movement.quantity)
      const closedLots: ClosedInboundLot[] = []
      if (target.remaining <= QTY_EPS && target.lot && target.tone !== 'settled') {
        closedLots.push(target.lot)
        target.tone = 'settled'
        target.remaining = 0
        const index = queue.indexOf(target)
        if (index >= 0) queue.splice(index, 1)
      }
      if (!beforeRange) append(target, movement, closedLots, target.lot ?? undefined)
      continue
    }

    if (queue.length === 0) {
      const bucket = inboundSections.length === 0 ? unknown : uncovered
      bucket.running = roundQty(bucket.running - movement.quantity)
      band = inboundSections.length === 0 ? 0 : band + 1
      if (!beforeRange) append(bucket, movement)
      continue
    }

    const target = queue[0]
    target.remaining = roundQty(target.remaining - movement.quantity)
    target.running = roundQty(target.running - movement.quantity)
    const closedLots: ClosedInboundLot[] = []
    if (target.remaining <= QTY_EPS && target.lot) {
      closedLots.push(target.lot)
      target.tone = 'settled'
      target.remaining = 0
      queue.shift()
    }
    if (!beforeRange) append(target, movement, closedLots)
  }

  const visibleRows = [unknown, ...inboundSections, uncovered]
    .flatMap((section) => section.rows)
    .sort((a, b) => {
      const byDate = a.issueDate.localeCompare(b.issueDate)
      if (byDate !== 0) return byDate
      return a.kind.localeCompare(b.kind, 'ko')
    })

  let running = 0
  let seenInbound = false
  const applyRunning = (kind: StockKind, quantity: number) => {
    if (kind === '입고' && !seenInbound) {
      running = 0
      seenInbound = true
    } else if (kind === '입고') {
      seenInbound = true
    }
    const signed = kind === '입고' ? quantity : -quantity
    running = roundQty(running + signed)
  }
  for (const movement of sorted) {
    if (end && movement.issueDate && movement.issueDate > end) continue
    if (start && movement.issueDate && movement.issueDate < start) {
      applyRunning(movement.kind, movement.quantity)
    }
  }
  for (const row of visibleRows) {
    applyRunning(row.kind, row.quantity)
    row.running = running
  }

  const segments: LedgerSegment[] = [{
    key: 'all',
    tone: 'plain',
    title: '',
    detail: '',
    rows: visibleRows,
  }]

  return {
    rows: segments.flatMap((section) => section.rows),
    openLots: queue
      .filter((section) => section.remaining > QTY_EPS && section.lot)
      .map((section) => ({ ...section.lot!, remaining: section.remaining })),
    segments,
  }
}

export interface InboundBatch {
  key: string
  inbound: StockMovement | null
  rows: StockMovement[]
}

/** 입고 한 건과, 그 수량을 날짜순으로 소진한 출고. 원장 구간 배정과 같은 순서입니다. */
export function inboundBatches(movements: StockMovement[]): InboundBatch[] {
  const sorted = [...movements].sort(byMovementOrder)
  if (sorted.length > 0 && sorted.every((item) => item.floor === '1')) {
    const targets = assignInboundTargets(sorted)
    const batches: InboundBatch[] = []
    const byId = new Map<string, InboundBatch>()
    let unknown: InboundBatch | null = null
    for (const movement of sorted) {
      if (movement.kind !== '입고') continue
      const batch: InboundBatch = { key: `${movement.source}-${movement.id}`, inbound: movement, rows: [movement] }
      batches.push(batch)
      byId.set(movement.id, batch)
    }
    for (const movement of sorted) {
      if (movement.kind !== '출고') continue
      const inbound = targets.get(movement.id)
      const batch = inbound ? byId.get(inbound.id) : undefined
      if (!batch) {
        if (!unknown) {
          unknown = { key: 'unknown', inbound: null, rows: [] }
          batches.push(unknown)
        }
        unknown.rows.push(movement)
        continue
      }
      batch.rows.push(movement)
    }
    return batches
  }
  const batches: InboundBatch[] = []
  const queue: InboundBatch[] = []
  let unknown: InboundBatch | null = null
  let uncovered: InboundBatch | null = null
  let seenInbound = false

  for (const movement of sorted) {
    if (movement.kind === '입고') {
      const batch: InboundBatch = {
        key: `${movement.source}-${movement.id}`,
        inbound: movement,
        rows: [movement],
      }
      batches.push(batch)
      queue.push(batch)
      seenInbound = true
      continue
    }

    if (queue.length === 0) {
      const bucket = seenInbound
        ? (uncovered ??= { key: 'uncovered', inbound: null, rows: [] })
        : (unknown ??= { key: 'unknown', inbound: null, rows: [] })
      if (bucket.rows.length === 0) batches.push(bucket)
      bucket.rows.push(movement)
      continue
    }

    const target = queue[0]
    target.rows.push(movement)
    const consumed = target.rows
      .filter((row) => row.kind === '출고')
      .reduce((sum, row) => sum + row.quantity, 0)
    if (target.inbound && consumed >= target.inbound.quantity - QTY_EPS) queue.shift()
  }

  return batches
}

export type FlowStage = 'waiting' | 'working' | 'ready' | 'done'

export interface FlowLot {
  inbound: StockMovement
  shipped: number
  remaining: number
  stage: FlowStage
  outbound: StockMovement[]
  lastShipDate: string
}

export interface UnregisteredOutbound {
  key: string
  company: string
  product: string
  floor: string
  unit: string
  count: number
  quantity: number
  firstDate: string
  lastDate: string
}

export interface LotFlow {
  lots: FlowLot[]
  unregistered: UnregisteredOutbound[]
}

/** 입고 한 건을 고객 소재 한 묶음으로 보고, 선입선출로 붙은 출고로 단계를 정한다. */
export function buildLotFlow(movements: StockMovement[]): LotFlow {
  const byItem = new Map<string, StockMovement[]>()
  for (const movement of movements) {
    const key = stockGroupKey(movement)
    const list = byItem.get(key) ?? []
    list.push(movement)
    byItem.set(key, list)
  }

  const lots: FlowLot[] = []
  const unregistered: UnregisteredOutbound[] = []
  for (const [key, list] of byItem) {
    let orphan: UnregisteredOutbound | null = null
    for (const batch of inboundBatches(list)) {
      const outbound = batch.rows.filter((row) => row.kind === '출고')
      if (!batch.inbound) {
        const first = outbound[0]
        if (!first) continue
        orphan ??= { key, company: first.company, product: first.product, floor: first.floor, unit: first.unit, count: 0, quantity: 0, firstDate: '', lastDate: '' }
        for (const row of outbound) {
          orphan.count += 1
          orphan.quantity = roundQty(orphan.quantity + row.quantity)
          if (!orphan.firstDate || row.issueDate < orphan.firstDate) orphan.firstDate = row.issueDate
          if (row.issueDate > orphan.lastDate) orphan.lastDate = row.issueDate
        }
        continue
      }
      const total = batch.inbound.quantity
      const shipped = roundQty(Math.min(total, outbound.reduce((sum, row) => sum + row.quantity, 0)))
      const remaining = roundQty(total - shipped)
      const stage: FlowStage = remaining <= QTY_EPS
        ? 'done'
        : batch.inbound.workStage ?? (shipped > QTY_EPS ? 'working' : 'waiting')
      lots.push({
        inbound: batch.inbound,
        shipped,
        remaining,
        stage,
        outbound,
        lastShipDate: outbound.reduce((latest, row) => (row.issueDate > latest ? row.issueDate : latest), ''),
      })
    }
    if (orphan) unregistered.push(orphan)
  }

  lots.sort((a, b) => a.inbound.issueDate.localeCompare(b.inbound.issueDate))
  unregistered.sort((a, b) => b.lastDate.localeCompare(a.lastDate))
  return { lots, unregistered }
}
