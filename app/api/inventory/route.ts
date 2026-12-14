import { NextRequest, NextResponse } from 'next/server'
import { apiError, authorize, largeJson } from '@/lib/api-helpers'
import { appendAuditLog, appendInventory, deleteInventory, readFloor3WorkLogs, readInventory, recomputeFloor3WorkLogTotals, saveFloor3WorkLog, type Floor3WorkLog, updateInventory, type InventoryRecord } from '@/lib/storage'
import { canEdit, isWorkerUser, listUsers } from '@/lib/auth'
import { canOperateFloor } from '@/lib/access'
import { normalizeIssueDate } from '@/lib/lot'
import { localIsoDate } from '@/lib/date-nav'
import { normalizeProductName } from '@/lib/product-name'
import { canIssueTraceBarcode, TRACE_BARCODE_COLLECTION } from '@/lib/trace-barcode'
import { lineName, linesOf } from '@/lib/production-lines'
import { deleteRecordsWhere } from '@/lib/records'
import { issueLotBarcode } from '@/lib/lot-barcode'
import { inboundLotCount, inboundLotNos, parseRollQuantities, sumRollQuantities } from '@/lib/inbound'
import type { TraceBarcode } from '@/lib/trace'
import type { WorkStage } from '@/lib/stock'

const STAGE_LABEL = { waiting: '입고 대기', working: '작업 중', ready: '출고 대기' } as const

function inventoryChanges(before: InventoryRecord, after: InventoryRecord) {
  const lines: string[] = []
  if (before.company !== after.company) lines.push(`업체: ${before.company} → ${after.company}`)
  if (before.product !== after.product) lines.push(`품목: ${before.product} → ${after.product}`)
  if (before.floor !== after.floor) lines.push(`층: ${before.floor}층 → ${after.floor}층`)
  const beforeLine = (before as { line?: number }).line || 0
  const afterLine = (after as { line?: number }).line || 0
  if (before.floor !== after.floor || beforeLine !== afterLine) {
    lines.push(`라인: ${lineName(before.floor ?? 1, beforeLine) || '-'} → ${lineName(after.floor ?? 1, afterLine) || '-'}`)
  }
  if (before.quantity !== after.quantity || before.quantityUnit !== after.quantityUnit) {
    lines.push(`수량: ${before.quantity}${before.quantityUnit} → ${after.quantity}${after.quantityUnit}`)
  }
  if (before.issueDate !== after.issueDate) lines.push(`입고일: ${before.issueDate || '-'} → ${after.issueDate || '-'}`)
  if ((before.lotStart || '') !== (after.lotStart || '')) lines.push(`로트: ${before.lotStart || '-'} → ${after.lotStart || '-'}`)
  if ((before.defectQuantity || 0) !== (after.defectQuantity || 0)) {
    lines.push(`불량: ${before.defectQuantity || 0} → ${after.defectQuantity || 0}`)
  }
  if ((before.sampleQuantity || 0) !== (after.sampleQuantity || 0)) {
    lines.push(`검사시료: ${before.sampleQuantity || 0} → ${after.sampleQuantity || 0}`)
  }
  return lines
}

/** 반품된 입고(inventoryId)와 작업일보를 잇는다. ids 에 없는데 이 입고에 이어져 있던 작업일보는 연결을 푼다. 이어진 작업일 목록을 돌려준다. */
async function linkReturnedWorkLogs(inventoryId: string, ids: string[]) {
  const wanted = new Set(ids)
  const linked: string[] = []
  const touched = new Map<string, Floor3WorkLog>()
  for (const log of await readFloor3WorkLogs()) {
    if (wanted.has(log.id)) {
      linked.push(log.workDate)
      if (log.returnedInventoryId !== inventoryId) {
        await saveFloor3WorkLog({ ...log, returnedInventoryId: inventoryId })
        touched.set(`${log.company}|${log.product}|${log.unit}|${log.floor ?? 3}`, log)
      }
    } else if (log.returnedInventoryId === inventoryId) {
      const { returnedInventoryId: _unlinked, ...rest } = log
      await saveFloor3WorkLog(rest)
      touched.set(`${log.company}|${log.product}|${log.unit}|${log.floor ?? 3}`, log)
    }
  }
  // 반품된 작업분은 총 작업수량(누적)에서도 빠지므로 다시 계산한다.
  for (const log of touched.values()) await recomputeFloor3WorkLogTotals(log.company, log.product, log.unit, log.floor ?? 3)
  return linked.sort()
}

function parseNonNegative(value: unknown, label: string) {
  if (value == null || value === '') return 0
  const number = Number(value)
  if (!Number.isFinite(number) || number < 0) {
    throw new Error(`${label}는 0 이상이어야 합니다.`)
  }
  return number
}

function parseIssueDate(value: unknown) {
  if (value == null || String(value).trim() === '') return ''
  try {
    return normalizeIssueDate(String(value))
  } catch (error) {
    throw new Error(error instanceof Error ? error.message : '입고일자가 올바르지 않습니다.')
  }
}

export async function GET(request: NextRequest) {
  const records = await readInventory()
  // 테스트 단계: 입고 등록 목록(?list=inbound)에는 바코드를 만들 수 있는 계정이 등록한 입고만 보인다. 정식 운영 때 걷어낸다.
  if (request.nextUrl.searchParams.get('list') !== 'inbound') return largeJson(request, { data: records })
  const testerIds = new Set((await listUsers()).filter(canIssueTraceBarcode).map((user) => user.id))
  return largeJson(request, { data: records.filter((record) => testerIds.has((record as { createdById?: string }).createdById ?? '')) })
}

export async function DELETE(req: NextRequest) {
  const auth = await authorize(req)
  if ('response' in auth) return auth.response
  const { user: requestUser } = auth
  if (!canEdit(requestUser.role) || isWorkerUser(requestUser)) {
    return apiError(isWorkerUser(requestUser) ? '작업자 계정은 수정·삭제할 수 없습니다.' : '입고 삭제 권한이 없습니다.', 403)
  }

  const { id } = await req.json().catch(() => ({}))
  if (!id || typeof id !== 'string') {
    return apiError('삭제할 입고 ID가 필요합니다.', 400)
  }

  const target = (await readInventory()).find((item) => item.id === id)
  if (target && !canOperateFloor(requestUser, target.floor)) {
    return apiError('다른 층 입고는 삭제할 수 없습니다.', 403)
  }
  const removed = await deleteInventory(id)
  if (!removed) {
    return apiError('입고 내역을 찾을 수 없습니다.', 404)
  }
  // 반품으로 이어 둔 작업일보는 연결만 푼다.
  await linkReturnedWorkLogs(id, [])
  // 이 입고로 발급된 바코드도 바코드 대장에서 지운다.
  await deleteRecordsWhere<TraceBarcode>(TRACE_BARCODE_COLLECTION, (row) => row.source === 'inbound' && row.inventoryId === id)
  // 로트마다 바코드를 만들며 생긴 이력카드도 같이 지운다.
  await deleteRecordsWhere<{ inventoryId?: string }>('lot-cards', (row) => row.inventoryId === id)

  await appendAuditLog({
    action: 'DELETE',
    target: 'inventory',
    detail: [
      `${removed.company} · ${removed.product}`,
      `${removed.floor}층 · ${removed.quantity}${removed.quantityUnit} 입고 삭제`,
    ].join('\n'),
    userId: requestUser.id,
    userName: requestUser.displayName,
  })

  return NextResponse.json({ success: true, data: removed })
}

export async function PATCH(req: NextRequest) {
  const auth = await authorize(req)
  if ('response' in auth) return auth.response
  const { user: requestUser } = auth
  if (!canEdit(requestUser.role) || isWorkerUser(requestUser)) {
    return apiError(isWorkerUser(requestUser) ? '작업자 계정은 수정·삭제할 수 없습니다.' : '입고 수정 권한이 없습니다.', 403)
  }

  const body = await req.json().catch(() => ({}))
  if (!body.id || typeof body.id !== 'string') {
    return apiError('수정할 입고 ID가 필요합니다.', 400)
  }
  const previous = (await readInventory()).find((item) => item.id === body.id)
  // 반품 처리 / 반품 취소: 입고내역에는 남기고 재고 계산에서만 뺀다.
  if (('returned' in body || 'returnedQuantity' in body) && body.quantity == null) {
    if (!previous) return apiError('입고 내역을 찾을 수 없습니다.', 404)
    if (!canOperateFloor(requestUser, previous.floor)) {
      return apiError('다른 층 입고는 반품 처리할 수 없습니다.', 403)
    }
    // returnedQuantity: 반품 수량 (0 = 반품 취소, 입고 수량과 같으면 전량). 예전 방식 returned: true 는 전량.
    const total = Number(previous.quantity) || 0
    const asked = 'returnedQuantity' in body ? Number(body.returnedQuantity) : body.returned === true ? total : 0
    if (!Number.isFinite(asked) || asked < 0) return apiError('반품 수량이 올바르지 않습니다.', 400)
    if (asked > total) return apiError(`반품 수량은 입고 수량(${total.toLocaleString('ko-KR')})보다 많을 수 없습니다.`, 400)
    const returnedQuantity = Math.round(asked * 1000) / 1000
    const returned = returnedQuantity > 0
    const updated = await updateInventory(body.id, returned
      ? { returned: returnedQuantity >= total, returnedQuantity, returnedAt: new Date().toISOString(), returnedBy: requestUser.displayName }
      : { returned: false, returnedQuantity: 0, returnedAt: '', returnedBy: '' })
    if (!updated) return apiError('입고 내역을 찾을 수 없습니다.', 404)
    // 이 자재로 한 작업일보도 같이 반품 처리 (반품 취소면 연결을 모두 푼다).
    const linkedDates = Array.isArray(body.returnedWorkLogIds) || !returned
      ? await linkReturnedWorkLogs(body.id, returned ? body.returnedWorkLogIds.map(String) : [])
      : []
    await appendAuditLog({
      action: 'UPDATE',
      target: 'inventory',
      detail: [
        `${updated.company} · ${updated.product}`,
        `${updated.floor}층 · 입고 ${updated.quantity}${updated.quantityUnit} ${returned ? `중 ${returnedQuantity}${updated.quantityUnit} 반품` : '반품 취소'}`,
        ...(linkedDates.length ? [`같이 반품한 작업일보: ${linkedDates.join(', ')}`] : []),
      ].join('\n'),
      userId: requestUser.id,
      userName: requestUser.displayName,
    })
    return NextResponse.json({ success: true, data: updated })
  }
  if ('workStage' in body && body.quantity == null) {
    if (!previous) return apiError('입고 내역을 찾을 수 없습니다.', 404)
    if (!canOperateFloor(requestUser, previous.floor)) {
      return apiError('다른 층 소재는 바꿀 수 없습니다.', 403)
    }
    const stage: WorkStage | undefined = body.workStage === 'working' || body.workStage === 'ready' ? body.workStage : undefined
    const updated = await updateInventory(body.id, { workStage: stage })
    if (!updated) return apiError('입고 내역을 찾을 수 없습니다.', 404)
    await appendAuditLog({
      action: 'UPDATE',
      target: 'inventory',
      detail: [`${updated.company} · ${updated.product}`, `작업 단계: ${STAGE_LABEL[previous.workStage ?? 'waiting']} → ${STAGE_LABEL[stage ?? 'waiting']}`].join('\n'),
      userId: requestUser.id,
      userName: requestUser.displayName,
    })
    return NextResponse.json({ success: true, data: updated })
  }
  const quantity = Number(body.quantity)
  if (!Number.isFinite(quantity) || quantity < 0) {
    return apiError('수량은 0 이상이어야 합니다.', 400)
  }
  let issueDate: string | undefined
  try {
    issueDate = parseIssueDate(body.issueDate) || undefined
  } catch (error) {
    return apiError(error instanceof Error ? error.message : '입고일자가 올바르지 않습니다.', 400)
  }
  const floor = body.floor == null ? undefined : Math.min(3, Math.max(1, Number(body.floor) || 1)) as 1 | 2 | 3
  if (!previous) return apiError('입고 내역을 찾을 수 없습니다.', 404)
  const nextFloor = floor ?? previous.floor
  if (!canOperateFloor(requestUser, previous.floor) || !canOperateFloor(requestUser, nextFloor)) {
    return apiError('다른 층 입고는 수정할 수 없습니다.', 403)
  }
  const line = body.line == null ? undefined : Number(body.line) || 0
  if (line && !linesOf(nextFloor ?? 1).some((item) => item.no === line)) {
    return apiError('라인이 올바르지 않습니다.', 400)
  }
  let quality: { defectQuantity?: number; sampleQuantity?: number } = {}
  try {
    if (nextFloor === 3) {
      if (body.defectQuantity != null) quality.defectQuantity = parseNonNegative(body.defectQuantity, '불량수')
      if (body.sampleQuantity != null) quality.sampleQuantity = parseNonNegative(body.sampleQuantity, '검사시료수')
    } else if (floor != null) {
      quality = { defectQuantity: 0, sampleQuantity: 0 }
    }
  } catch (error) {
    return apiError(error instanceof Error ? error.message : '수량이 올바르지 않습니다.', 400)
  }
  const updated = await updateInventory(body.id, {
    quantity,
    quantityUnit: body.quantityUnit || 'EA',
    ...(issueDate ? { issueDate } : {}),
    ...(body.company != null ? { company: String(body.company).trim() } : {}),
    ...(body.product != null ? { product: normalizeProductName(String(body.product)) } : {}),
    ...(floor != null ? { floor } : {}),
    ...(line != null ? { line } : {}),
    ...(body.lotStart != null ? { lotStart: String(body.lotStart).trim() } : {}),
    ...quality,
  } as Partial<InventoryRecord>)
  if (!updated) return apiError('입고 내역을 찾을 수 없습니다.', 404)

  const changes = previous ? inventoryChanges(previous, updated) : [`수량 ${updated.quantity}${updated.quantityUnit}`]
  // 바뀐 게 없으면 (예: 반품 수량만 바꿔 저장) 기록을 남기지 않는다. 반품은 따로 기록된다.
  if (changes.length) await appendAuditLog({
    action: 'UPDATE',
    target: 'inventory',
    detail: [`${updated.company} · ${updated.product}`, ...changes].join('\n'),
    userId: requestUser.id,
    userName: requestUser.displayName,
  })
  return NextResponse.json({ success: true, data: updated })
}

export async function POST(req: NextRequest) {
  const auth = await authorize(req, { editDenied: '입고 등록 권한이 없습니다.' })
  if ('response' in auth) return auth.response
  const { user: requestUser } = auth

  const body = await req.json().catch(() => ({}))
  if (!body.company || !body.product || !body.quantity || Number(body.quantity) <= 0) {
    return apiError('업체명, 품목, 수량은 필수입니다.', 400)
  }

  const now = new Date().toISOString()
  let issueDate = localIsoDate()
  const floor = Math.min(3, Math.max(1, Number(body.floor) || 1)) as 1 | 2 | 3
  if (!canOperateFloor(requestUser, floor)) {
    return apiError('다른 층에는 입고를 등록할 수 없습니다.', 403)
  }
  let defectQuantity = 0
  let sampleQuantity = 0
  let rollCount = 0
  try {
    issueDate = parseIssueDate(body.issueDate) || issueDate
    rollCount = Math.floor(parseNonNegative(body.rollCount, '롤 수'))
    if (floor === 3) {
      defectQuantity = parseNonNegative(body.defectQuantity, '불량수')
      sampleQuantity = parseNonNegative(body.sampleQuantity, '검사시료수')
    }
  } catch (error) {
    return apiError(error instanceof Error ? error.message : '입고일자가 올바르지 않습니다.', 400)
  }
  const line = Number(body.line) || 0
  if (line && !linesOf(floor).some((item) => item.no === line)) {
    return apiError('라인이 올바르지 않습니다.', 400)
  }
  const rollQuantities = body.quantityUnit === 'R' ? [] : parseRollQuantities(body.rollQuantities, Math.min(rollCount, 30))
  if (rollQuantities.length && Math.abs(sumRollQuantities(rollQuantities) - Number(body.quantity)) > 0.001) {
    return apiError('롤별 수량의 합이 전체 수량과 다릅니다.', 400)
  }
  const id = crypto.randomUUID()
  const record = {
    id,
    // 바코드는 입고 때 만들지 않고, 현장 작업 화면에서 로트마다 따로 만든다 (/api/inventory/lot-barcode).
    barcode: '',
    company: String(body.company).trim(),
    product: normalizeProductName(String(body.product)),
    floor,
    ...(line ? { line } : {}),
    quantity: Number(body.quantity),
    quantityUnit: body.quantityUnit || 'EA',
    issueDate,
    lotStart: body.lotStart || '',
    ...(rollCount > 0 ? { rollCount } : {}),
    ...(rollQuantities.length ? { rollQuantities } : {}),
    rollLots: inboundLotNos(String(body.lotStart || ''), inboundLotCount(rollCount, Number(body.quantity), body.quantityUnit || 'EA')),
    ...(floor === 3 ? { defectQuantity, sampleQuantity } : {}),
    ...(body.flow === true ? { flow: true } : {}),
    movementType: '입고' as const,
    storagePath: 'INVENTORY' as const,
    createdAt: now,
    createdBy: requestUser.displayName,
    createdById: requestUser.id,
  }

  await appendInventory(record)
  // 로트마다 바코드와 이력카드를 미리 다 만들어 둔다 (현장에서는 출력만). 테스트 단계라 지정 계정이 등록한 입고만.
  const lotBarcodes: string[] = []
  if (canIssueTraceBarcode(requestUser)) {
    for (let index = 0; index < record.rollLots.length; index += 1) {
      const made = await issueLotBarcode(record, index, requestUser.displayName)
      if (made.card.barcode) lotBarcodes.push(made.card.barcode)
    }
  }
  await appendAuditLog({
    action: 'CREATE',
    target: 'inventory',
    detail: [
      `${record.company} · ${record.product}`,
      `${record.floor}층 · ${record.quantity}${record.quantityUnit} · ${record.issueDate} 입고 등록${
        record.floor === 3 ? ` · 불량 ${defectQuantity} · 검사시료 ${sampleQuantity}` : ''
      }`,
      `로트 ${record.rollLots.length}개${lotBarcodes.length ? ` · 바코드 ${lotBarcodes.join(', ')} 발급` : ' (바코드 없음)'}`,
    ].join('\n'),
    userId: requestUser.id,
    userName: requestUser.displayName,
  })

  return NextResponse.json({ success: true, data: { ...record, lotBarcodes } })
}
