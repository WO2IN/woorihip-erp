import { inboundLotCount, inboundRollCards } from '@/lib/inbound'
import { findRecords, putRecord } from '@/lib/records'
import { issueTraceBarcode } from '@/lib/trace-barcode'
import type { InventoryRecord } from '@/lib/storage'

export type LotCard = { id: string; inventoryId?: string; rollIndex?: number; barcode?: string; lotNo?: string }

/**
 * 입고 한 건의 로트(롤) 하나에 바코드를 만들고, 그 로트의 이력카드를 함께 만든다.
 * 이미 만든 로트면 새로 만들지 않고 있던 카드를 돌려준다.
 */
export async function issueLotBarcode(record: InventoryRecord, index: number, by: string) {
  const lots = record.rollLots ?? []
  if (!Number.isInteger(index) || index < 0 || index >= lots.length) throw new Error('로트를 찾을 수 없습니다.')

  const [existing] = await findRecords<LotCard>('lot-cards', (row) => row.inventoryId === record.id && row.rollIndex === index, 1)
  if (existing?.barcode) return { card: existing, created: false }

  const floor = record.floor ?? 1
  const quantity = record.quantity ?? 0
  const unit = record.quantityUnit ?? 'EA'
  const count = inboundLotCount(Number(record.rollCount) || 0, quantity, unit)
  const weight = record.rollQuantities?.[index] ?? (count === 1 && unit === 'Kg' ? quantity : 0)
  const issued = await issueTraceBarcode({
    company: record.company,
    product: record.product,
    floor,
    quantity: weight > 0 ? weight : quantity,
    quantityUnit: weight > 0 ? 'Kg' : unit,
    receivedAt: record.issueDate,
    source: 'inbound',
    inventoryId: record.id,
    note: `LOT ${lots[index]}`,
    by,
  })
  const [card] = inboundRollCards(
    { ...record, barcode: issued.barcode, floor, quantity, quantityUnit: unit, issueDate: record.issueDate ?? '', lotStart: record.lotStart ?? '' },
    count, new Date(), lots,
  ).slice(index, index + 1)
  const saved = { ...card, inventoryId: record.id, rollIndex: index, sortOrder: index + 1 }
  await putRecord('lot-cards', saved)
  return { card: saved, created: true }
}
