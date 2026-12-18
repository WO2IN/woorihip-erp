import { NextRequest, NextResponse } from 'next/server'
import { deleteRecord, findRecords, listRecords, patchRecord, patchRecordsWhere, putRecord } from '@/lib/records'
import { canOperateFloor } from '@/lib/access'
import { apiError, authorize } from '@/lib/api-helpers'

const COLLECTION = 'lot-cards'
const WORK_FIELDS = ['workStatus', 'workStartedAt', 'workStartedBy', 'workDoneAt', 'workDoneBy', 'workLine', 'workDefect', 'workDefectType', 'workNote']

type LotCardRecord = { id: string; floor?: string }

function asCard(body: unknown): LotCardRecord | null {
  if (!body || typeof body !== 'object') return null
  const card = body as Record<string, unknown>
  const id = String(card.id ?? '').trim()
  if (!id) return null
  const floor = card.floor === '2' || card.floor === '3' ? card.floor : '1'
  return { ...card, id, floor }
}

export async function GET(req: NextRequest) {
  const auth = await authorize(req)
  if ('response' in auth) return auth.response
  // ?lines=1: 라인을 고른 롤만, 라인 번호와 어느 입고·바코드인지만 보낸다 (작업 현황 화면의 라인별 보기).
  if (req.nextUrl.searchParams.get('lines')) {
    type LineRow = LotCardRecord & { inventoryId?: string; barcode?: string; workLine?: number; partner?: string; product?: string; spec?: string; workStartedAt?: string; createdAt?: string }
    const cards = await findRecords<LineRow>(COLLECTION, (row) => !!row.workLine)
    // partner·product·at: 같은 업체·품명이 전에 어느 라인에서 작업됐는지 알아내는 데 쓴다 (라인 자동 제안).
    return NextResponse.json({ data: cards.map(({ inventoryId, barcode, workLine, floor, partner, product, spec, workStartedAt, createdAt }) => ({ inventoryId, barcode, workLine, floor, partner, product: product || spec, at: workStartedAt || createdAt || '' })) })
  }
  // ?barcode= 를 주면 그 바코드의 이력카드만 보낸다 (현장 작업 칸 등에서 전체 목록을 받지 않도록).
  const barcode = (req.nextUrl.searchParams.get('barcode') ?? '').trim().toUpperCase()
  const inventoryId = (req.nextUrl.searchParams.get('inventoryId') ?? '').trim()
  const data = inventoryId
    ? await findRecords<LotCardRecord & { inventoryId?: unknown }>(COLLECTION, (row) => row.inventoryId === inventoryId)
    : barcode
    ? await findRecords<LotCardRecord & { barcode?: unknown }>(COLLECTION, (row) => String(row.barcode ?? '').trim().toUpperCase() === barcode)
    : await listRecords<LotCardRecord>(COLLECTION)
  return NextResponse.json({ data })
}

export async function PUT(req: NextRequest) {
  const auth = await authorize(req, { editDenied: '이력카드 저장 권한이 없습니다.' })
  if ('response' in auth) return auth.response
  const card = asCard(await req.json().catch(() => null))
  if (!card) return apiError('이력카드 내용이 올바르지 않습니다.', 400)
  const [previous] = await findRecords<Record<string, unknown>>(COLLECTION, (row) => row.id === card.id, 1)
  if (!canOperateFloor(auth.user, card.floor) || (previous && !canOperateFloor(auth.user, String(previous.floor ?? '1')))) {
    return apiError('다른 층 이력카드는 저장할 수 없습니다.', 403)
  }
  // 현장 작업 기록은 /api/lot-cards/work 에서만 바꾼다. 이력카드 화면이 예전 값을 들고 저장해도 덮어쓰지 않게 서버 값을 유지한다.
  if (previous) {
    for (const key of WORK_FIELDS) {
      if (key in previous) (card as Record<string, unknown>)[key] = previous[key]
      else delete (card as Record<string, unknown>)[key]
    }
  }
  const saved = await putRecord(COLLECTION, card)
  // 롤수를 바꾸면 이 카드가 나온 수입검사 성적서(LOT 롤수)와 같은 성적서에서 나온 다른 이력카드도 같이 바꾼다.
  const next = card as Record<string, unknown>
  const source = String(next.sourceIncomingId ?? '')
  const rollCount = String(next.rollCount ?? '')
  if (previous && source && rollCount !== String(previous.rollCount ?? '')) {
    await patchRecord<Record<string, unknown>>('incoming-inspections', source, { lotRoll: rollCount })
    await patchRecordsWhere<Record<string, unknown>>(COLLECTION, (row) => row.sourceIncomingId === source && row.id !== card.id, { rollCount })
  }
  return NextResponse.json({ data: saved })
}

export async function DELETE(req: NextRequest) {
  const auth = await authorize(req, { editDenied: '이력카드 삭제 권한이 없습니다.' })
  if ('response' in auth) return auth.response
  const body = await req.json().catch(() => null)
  const id = String(body?.id ?? '').trim()
  if (!id) return apiError('삭제할 이력카드가 없습니다.', 400)
  const [previous] = await findRecords<LotCardRecord>(COLLECTION, (row) => row.id === id, 1)
  if (previous && !canOperateFloor(auth.user, previous.floor ?? '1')) return apiError('다른 층 이력카드는 삭제할 수 없습니다.', 403)
  await deleteRecord(COLLECTION, id)
  return NextResponse.json({ ok: true })
}
