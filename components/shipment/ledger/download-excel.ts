import { localIsoDate } from '@/lib/date-nav'
import { formatDefectRate } from '@/lib/format'
import { buildShipmentWorkbook } from '@/lib/shipment-excel'
import { displayDate, type FlowLot, type StockGroup, type StockMovement } from '@/lib/stock'
import { defectTotal, sampleTotal, type Floor3WorkLog, defectTypeText } from '@/lib/floor3-work-log'
import { FLOW_STAGE_LABEL } from './model'

const ledgerRow = (row: StockMovement) => ({
  issueDate: displayDate(row.issueDate),
  kind: row.returned ? '입고(반품)' : row.returnedQuantity ? `입고(반품 ${row.returnedQuantity})` : row.kind,
  company: row.company,
  product: row.product,
  floor: row.floor ? `${row.floor}층` : '-',
  lot: row.lot || '-',
  quantity: row.quantity,
  unit: row.unit,
})

/** 재고 관리의 '엑셀 다운로드': 화면에 걸린 필터가 그대로 적용된 목록을 받아 파일로 내려받는다. */
export async function downloadShipmentExcel({ floor3, startDate, groups, lots, inbound, outbound, workRows }: {
  floor3: boolean
  startDate: string
  groups: StockGroup[]
  lots: FlowLot[]
  inbound: StockMovement[]
  outbound: StockMovement[]
  workRows: Floor3WorkLog[]
}) {
  const buffer = await buildShipmentWorkbook({
    floor3,
    includeOpening: Boolean(startDate),
    stock: groups.map((row) => ({
      company: row.company,
      product: row.product,
      floor: row.floor ? `${row.floor}층` : '-',
      unit: row.unit,
      opening: row.opening,
      incoming: row.incoming,
      outgoing: row.outgoing,
      stock: row.stock,
      defect: row.defect,
      sample: row.sample,
      workQuantity: row.workQuantity,
      finalStock: row.finalStock,
      defectRate: formatDefectRate(row.defect, row.incoming) || '-',
      lastDate: displayDate(row.lastDate),
    })),
    // 화면의 각 탭과 같은 목록 (지금 걸어 둔 업체·품목·층·기간 필터가 그대로 적용된다)
    flow: lots
      .filter((lot) => lot.stage !== 'done')
      .map((lot) => ({
        issueDate: displayDate(lot.inbound.issueDate),
        company: lot.inbound.company,
        product: lot.inbound.product,
        floor: lot.inbound.floor ? `${lot.inbound.floor}층` : '-',
        lot: lot.inbound.lot || '-',
        quantity: lot.inbound.quantity,
        shipped: lot.shipped,
        remaining: lot.remaining,
        unit: lot.inbound.unit,
        stage: FLOW_STAGE_LABEL[lot.stage],
        lastShipDate: lot.lastShipDate ? displayDate(lot.lastShipDate) : '-',
      })),
    inbound: inbound.map(ledgerRow),
    outbound: outbound.map(ledgerRow),
    work: workRows.map((log) => ({
      workDate: displayDate(log.workDate),
      company: log.company,
      product: log.product,
      floor: `${log.floor ?? 3}층`,
      workQuantity: log.workQuantity,
      defectQuantity: defectTotal(log),
      defectType: defectTypeText(log),
      sampleQuantity: sampleTotal(log),
      testQuantity: log.testQuantity ?? 0,
      totalQuantity: log.totalQuantity,
      unit: log.unit,
      createdBy: log.createdBy ?? '',
      note: log.note ?? '',
    })),
    ledger: [...inbound, ...outbound]
      .sort((a, b) => a.issueDate.localeCompare(b.issueDate))
      .map(ledgerRow),
  })
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `입출고관리_${localIsoDate().replace(/-/g, '')}.xlsx`
  link.click()
  URL.revokeObjectURL(url)
}
