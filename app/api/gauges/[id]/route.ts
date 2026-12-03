import { NextRequest, NextResponse } from 'next/server'
import { canEdit, getUserFromHeaders } from '@/lib/auth'
import { GAUGES_COLLECTION, parseGaugeInput, type Gauge } from '@/lib/gauges'
import { deleteRecord, findRecords, patchRecord } from '@/lib/records'
import { softDeleteStoredFile } from '@/lib/stored-files'
import { appendAuditLog } from '@/lib/storage'

export const dynamic = 'force-dynamic'

// 계측기 기본 정보 수정 (교정 이력은 그대로 둔다)
export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await getUserFromHeaders(request.headers)
  if (!user) return NextResponse.json({ error: '로그인이 필요합니다.' }, { status: 401 })
  if (!canEdit(user.role)) return NextResponse.json({ error: '계측기를 수정할 권한이 없습니다.' }, { status: 403 })

  const parsed = parseGaugeInput(await request.json().catch(() => null))
  if ('error' in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 })

  const { id } = await params
  const [duplicate] = await findRecords<Gauge>(GAUGES_COLLECTION, (row) => row.id !== id && row.no === parsed.value.no, 1)
  if (duplicate) return NextResponse.json({ error: `관리번호 ${parsed.value.no} 는 이미 등록되어 있습니다.` }, { status: 409 })

  const updated = await patchRecord<Gauge>(GAUGES_COLLECTION, id, { ...parsed.value, updatedAt: new Date().toISOString() })
  if (!updated) return NextResponse.json({ error: '계측기를 찾을 수 없습니다.' }, { status: 404 })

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
  const user = await getUserFromHeaders(request.headers)
  if (!user) return NextResponse.json({ error: '로그인이 필요합니다.' }, { status: 401 })
  if (!canEdit(user.role)) return NextResponse.json({ error: '계측기를 삭제할 권한이 없습니다.' }, { status: 403 })

  const { id } = await params
  const removed = await deleteRecord<Gauge>(GAUGES_COLLECTION, id)
  if (!removed) return NextResponse.json({ error: '계측기를 찾을 수 없습니다.' }, { status: 404 })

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
