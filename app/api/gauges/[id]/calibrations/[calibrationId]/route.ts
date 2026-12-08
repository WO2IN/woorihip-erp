import { NextRequest, NextResponse } from 'next/server'

import { GAUGES_COLLECTION, type Calibration, type Gauge } from '@/lib/gauges'
import { patchRecord } from '@/lib/records'
import { softDeleteStoredFile } from '@/lib/stored-files'
import { appendAuditLog } from '@/lib/storage'
import { apiError, authorize } from '@/lib/api-helpers'

export const dynamic = 'force-dynamic'

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; calibrationId: string }> },
) {
  const auth = await authorize(request, { editDenied: '교정 이력을 삭제할 권한이 없습니다.' })
  if ('response' in auth) return auth.response
  const { user } = auth

  const { id, calibrationId } = await params
  // 잠금 안에서 찾은 이력을 밖으로 꺼내기 위한 그릇
  const found: { item?: Calibration } = {}
  const updated = await patchRecord<Gauge>(GAUGES_COLLECTION, id, (current) => {
    found.item = current.calibrations.find((item) => item.id === calibrationId)
    return {
      calibrations: current.calibrations.filter((item) => item.id !== calibrationId),
      ...(found.item ? { updatedAt: new Date().toISOString() } : {}),
    }
  })
  if (!updated) return apiError('계측기를 찾을 수 없습니다.', 404)
  const removed = found.item
  if (!removed) return apiError('교정 이력을 찾을 수 없습니다.', 404)

  if (removed.fileId) await softDeleteStoredFile(removed.fileId)
  await appendAuditLog({
    action: 'DELETE',
    target: 'gauge',
    detail: `교정 이력 삭제 (${updated.no} ${updated.name}, ${removed.date})`,
    userId: user.id,
    userName: user.displayName,
  })
  return NextResponse.json({ data: updated })
}
