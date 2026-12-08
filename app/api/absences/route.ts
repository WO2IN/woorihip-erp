import { randomUUID } from 'node:crypto'
import { NextRequest, NextResponse } from 'next/server'
import { canManageUsers } from '@/lib/auth'
import { MANUAL_ABSENCES_COLLECTION, parseManualAbsence, type ManualAbsence } from '@/lib/manual-absences'
import { insertRecordPrepared } from '@/lib/records'
import { apiError, authorize } from '@/lib/api-helpers'

export const dynamic = 'force-dynamic'

// 관리자가 결재 없이 출장·연차·반차를 직접 등록한다.
export async function POST(request: NextRequest) {
  const auth = await authorize(request)
  if ('response' in auth) return auth.response
  const { user } = auth
  if (!canManageUsers(user.role)) return apiError('관리자만 등록할 수 있습니다.', 403)

  const parsed = parseManualAbsence(await request.json().catch(() => null))
  if ('error' in parsed) return apiError(parsed.error, 400)

  const created = await insertRecordPrepared<ManualAbsence>(MANUAL_ABSENCES_COLLECTION, () => ({
    id: randomUUID(),
    ...parsed.value,
    createdAt: new Date().toISOString(),
    createdBy: user.displayName,
  }))
  return NextResponse.json({ data: created }, { status: 201 })
}
