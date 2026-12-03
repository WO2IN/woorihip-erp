import { NextRequest, NextResponse } from 'next/server'
import { canEdit, getUserFromHeaders } from '@/lib/auth'
import { GAUGES_COLLECTION, type Calibration, type Gauge } from '@/lib/gauges'
import { patchRecord } from '@/lib/records'
import { softDeleteStoredFile } from '@/lib/stored-files'
import { appendAuditLog } from '@/lib/storage'

export const dynamic = 'force-dynamic'

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; calibrationId: string }> },
) {
  const user = await getUserFromHeaders(request.headers)
  if (!user) return NextResponse.json({ error: '로그인이 필요합니다.' }, { status: 401 })
  if (!canEdit(user.role)) return NextResponse.json({ error: '교정 이력을 삭제할 권한이 없습니다.' }, { status: 403 })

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
  if (!updated) return NextResponse.json({ error: '계측기를 찾을 수 없습니다.' }, { status: 404 })
  const removed = found.item
  if (!removed) return NextResponse.json({ error: '교정 이력을 찾을 수 없습니다.' }, { status: 404 })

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
