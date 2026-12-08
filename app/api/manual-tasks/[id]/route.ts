import { NextRequest, NextResponse } from 'next/server'

import { MANUAL_TASKS_COLLECTION, type ManualTask } from '@/lib/manual-tasks'
import { deleteRecord, findRecords, patchRecord } from '@/lib/records'
import { apiError, authorize } from '@/lib/api-helpers'

export const dynamic = 'force-dynamic'

// 업무 완료 처리 (편집 권한이 있는 사용자)
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await authorize(request, { editDenied: '업무를 변경할 권한이 없습니다.' })
  if ('response' in auth) return auth.response

  const body = await request.json().catch(() => ({}))
  if (body.done !== true) return apiError('완료 처리만 지원합니다.', 400)

  const { id } = await params
  const updated = await patchRecord<ManualTask>(MANUAL_TASKS_COLLECTION, id, { done: true })
  if (!updated) return apiError('업무를 찾을 수 없습니다.', 404)
  return NextResponse.json({ data: updated })
}

// 등록자 본인 또는 관리자만 삭제할 수 있다.
export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await authorize(request)
  if ('response' in auth) return auth.response
  const { user } = auth

  const { id } = await params
  const [target] = await findRecords<ManualTask>(MANUAL_TASKS_COLLECTION, (row) => row.id === id, 1)
  if (!target) return apiError('업무를 찾을 수 없습니다.', 404)
  if (user.role !== 'admin' && target.createdById !== user.id) {
    return apiError('등록한 사람 또는 관리자만 삭제할 수 있습니다.', 403)
  }

  await deleteRecord(MANUAL_TASKS_COLLECTION, id)
  return NextResponse.json({ ok: true })
}
