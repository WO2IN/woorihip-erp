import { NextRequest, NextResponse } from 'next/server'

import { deleteRecord, findRecords, listRecords, patchRecordsWhere, putRecord } from '@/lib/records'
import { canOperateFloor } from '@/lib/access'
import { apiError, authorize } from '@/lib/api-helpers'

const COLLECTION = 'incoming-inspections'

function asSheet(body: unknown): { id: string } | null {
  if (!body || typeof body !== 'object') return null
  const sheet = body as Record<string, unknown>
  const id = String(sheet.id ?? '').trim()
  if (!id) return null
  return { ...sheet, id }
}

export async function GET(req: NextRequest) {
  const auth = await authorize(req)
  if ('response' in auth) return auth.response
  const data = await listRecords<{ id: string }>(COLLECTION)
  return NextResponse.json({ data })
}

export async function PUT(req: NextRequest) {
  const auth = await authorize(req, { editDenied: '수입검사 성적서 저장 권한이 없습니다.' })
  if ('response' in auth) return auth.response
  const sheet = asSheet(await req.json().catch(() => null))
  if (!sheet) return apiError('성적서 내용이 올바르지 않습니다.', 400)
  const [previous] = await findRecords<Record<string, unknown>>(COLLECTION, (row) => row.id === sheet.id, 1)
  const floor = (sheet as { floor?: string }).floor ?? '1'
  if (!canOperateFloor(auth.user, floor) || (previous && !canOperateFloor(auth.user, String(previous.floor ?? '1')))) {
    return apiError('다른 층 수입검사 성적서는 저장할 수 없습니다.', 403)
  }
  const saved = await putRecord(COLLECTION, sheet)
  // LOT 롤수를 바꾸면 이 성적서에서 나온 이력카드들의 롤수도 같이 바꾼다.
  const lotRoll = String((sheet as Record<string, unknown>).lotRoll ?? '')
  if (previous && lotRoll !== String(previous.lotRoll ?? '')) {
    await patchRecordsWhere<Record<string, unknown>>('lot-cards', (row) => row.sourceIncomingId === sheet.id, { rollCount: lotRoll })
  }
  return NextResponse.json({ data: saved })
}

export async function DELETE(req: NextRequest) {
  const auth = await authorize(req, { editDenied: '수입검사 성적서 삭제 권한이 없습니다.' })
  if ('response' in auth) return auth.response
  const body = await req.json().catch(() => null)
  const id = String(body?.id ?? '').trim()
  if (!id) return apiError('삭제할 성적서가 없습니다.', 400)
  const [target] = await findRecords<{ id: string; floor?: string }>(COLLECTION, (row) => row.id === id, 1)
  if (target && !canOperateFloor(auth.user, target.floor ?? '1')) return apiError('다른 층 수입검사 성적서는 삭제할 수 없습니다.', 403)
  await deleteRecord(COLLECTION, id)
  return NextResponse.json({ ok: true })
}

export const dynamic = 'force-dynamic'
