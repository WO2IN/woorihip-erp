import { findRecords, insertRecord, nextSequence } from '@/lib/records'
import type { BarcodeStatus, TraceBarcode } from '@/lib/trace'
import type { WorkStage } from '@/lib/stock'
import { localIsoDate } from '@/lib/date-nav'

export const TRACE_BARCODE_COLLECTION = 'trace-barcodes'

/** 테스트 단계: 이 계정(username)이 등록한 것만 바코드를 만든다. 정식 운영 때 이 제한을 걷어낸다. */
const BARCODE_TEST_USERNAMES = ['woo_1n'] // 나우인

export function canIssueTraceBarcode(user: { username: string }) {
  return BARCODE_TEST_USERNAMES.includes(user.username)
}

function seoulStamp(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Seoul',
    year: '2-digit',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now)
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? ''
  return `${part('year')}${part('month')}${part('day')}`
}

interface IssueInput {
  company: string
  product: string
  floor?: number
  quantity?: number
  quantityUnit?: string
  receivedAt?: string
  source: TraceBarcode['source']
  inventoryId?: string
  note?: string
  by: string
}

/**
 * 바코드 번호를 새로 만들고 바코드 대장에 올린다. 처음 상태는 '입고'.
 * 번호: WR + 날짜 6자리(YYMMDD) + 층 1자리 + 순번 3자리. 예) WR2611271001
 * 순번은 날짜·층마다 001부터 다시 센다. 이미 있는 번호와 겹치면 건너뛴다.
 */
export async function issueTraceBarcode(input: IssueInput): Promise<TraceBarcode> {
  const stamp = seoulStamp()
  const floor = Math.min(9, Math.max(0, Math.trunc(input.floor ?? 1)))
  const prefix = `WR${stamp}${floor}`
  let barcode = ''
  do {
    const sequence = await nextSequence(`lot-barcode-${prefix}`)
    barcode = `${prefix}${String(sequence).padStart(3, '0')}`
  } while (await findTraceBarcode(barcode))
  const now = new Date().toISOString()
  const record: TraceBarcode = {
    id: crypto.randomUUID(),
    barcode,
    company: input.company.trim(),
    product: input.product.trim(),
    floor: input.floor ?? 1,
    quantity: input.quantity ?? 0,
    quantityUnit: input.quantityUnit || 'EA',
    receivedAt: input.receivedAt || localIsoDate(),
    source: input.source,
    inventoryId: input.inventoryId ?? '',
    note: input.note?.trim() ?? '',
    status: 'received',
    statusLog: [{ status: 'received', at: now, by: input.by }],
    createdAt: now,
    createdBy: input.by,
  }
  await insertRecord(TRACE_BARCODE_COLLECTION, record, 'first')
  return record
}

export async function findTraceBarcode(code: string): Promise<TraceBarcode | null> {
  const upper = code.trim().toUpperCase()
  if (!upper) return null
  const [found] = await findRecords<TraceBarcode>(TRACE_BARCODE_COLLECTION, (row) => row.barcode.toUpperCase() === upper, 1)
  return found ?? null
}

/** 입고 건의 기존 '작업 단계' 표시(입고 대기·작업 중·출고 대기)와 맞추기 위한 변환. */
export function stageForStatus(status: BarcodeStatus): WorkStage | undefined {
  if (status === 'working' || status === 'paused' || status === 'done') return 'working'
  if (status === 'shipReady' || status === 'shipped') return 'ready'
  return undefined
}
