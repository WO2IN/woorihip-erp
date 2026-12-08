import { NextRequest, NextResponse } from 'next/server'

import { GAUGES_COLLECTION, parseGaugeInput, type Gauge } from '@/lib/gauges'
import { deleteRecord, findRecords, patchRecord } from '@/lib/records'
import { softDeleteStoredFile } from '@/lib/stored-files'
import { appendAuditLog } from '@/lib/storage'
import { apiError, authorize } from '@/lib/api-helpers'

export const dynamic = 'force-dynamic'

// 계측기 기본 정보 수정 (교정 이력은 그대로 둔다)
export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await authorize(request, { editDenied: '계측기를 수정할 권한이 없습니다.' })
  if ('response' in auth) return auth.response
  const { user } = auth

  const parsed = parseGaugeInput(await request.json().catch(() => null))
  if ('error' in parsed) return apiError(parsed.error, 400)

  const { id } = await params
  const [duplicate] = await findRecords<Gauge>(GAUGES_COLLECTION, (row) => row.id !== id && row.no === parsed.value.no, 1)
  if (duplicate) return apiError(`관리번호 ${parsed.value.no} 는 이미 등록되어 있습니다.`, 409)

  const updated = await patchRecord<Gauge>(GAUGES_COLLECTION, id, { ...parsed.value, updatedAt: new Date().toISOString() })
  if (!updated) return apiError('계측기를 찾을 수 없습니다.', 404)

  await appendAuditLog({
    action: 'UPDATE',
    target: 'gauge',
    detail: `계측기 수정 (${updated.no} ${updated.name})`,
    userId: user.id,
    userName: user.displayName,
  })
  return NextResponse.json({ data: updated })
}

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await authorize(request, { editDenied: '계측기를 삭제할 권한이 없습니다.' })
  if ('response' in auth) return auth.response
  const { user } = auth

  const { id } = await params
  const removed = await deleteRecord<Gauge>(GAUGES_COLLECTION, id)
  if (!removed) return apiError('계측기를 찾을 수 없습니다.', 404)

  for (const item of removed.calibrations) {
    if (item.fileId) await softDeleteStoredFile(item.fileId)
  }
  await appendAuditLog({
    action: 'DELETE',
    target: 'gauge',
    detail: `계측기 삭제 (${removed.no} ${removed.name})`,
    userId: user.id,
    userName: user.displayName,
  })
  return NextResponse.json({ ok: true })
}
