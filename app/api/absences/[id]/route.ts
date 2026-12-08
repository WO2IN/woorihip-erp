import { NextRequest, NextResponse } from 'next/server'
import { canManageUsers } from '@/lib/auth'
import { MANUAL_ABSENCES_COLLECTION, type ManualAbsence } from '@/lib/manual-absences'
import { deleteRecord } from '@/lib/records'
import { apiError, authorize } from '@/lib/api-helpers'

export const dynamic = 'force-dynamic'

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await authorize(request)
  if ('response' in auth) return auth.response
  const { user } = auth
  if (!canManageUsers(user.role)) return apiError('관리자만 삭제할 수 있습니다.', 403)

  const { id } = await params
  const removed = await deleteRecord<ManualAbsence>(MANUAL_ABSENCES_COLLECTION, id)
  if (!removed) return apiError('기록을 찾을 수 없습니다.', 404)
  return NextResponse.json({ ok: true })
}
