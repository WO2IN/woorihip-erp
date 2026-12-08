import { NextRequest, NextResponse } from 'next/server'

import { APPROVALS_COLLECTION, applyReject, isApprovalError, markApprovalRead, type ApprovalRequest } from '@/lib/approval'
import { patchRecord } from '@/lib/records'
import { appendAuditLog } from '@/lib/storage'
import { apiError, authorize } from '@/lib/api-helpers'

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await authorize(request)
  if ('response' in auth) return auth.response
  const { user } = auth

  const payload = await request.json().catch(() => null) as { reason?: unknown } | null
  const reason = typeof payload?.reason === 'string' ? payload.reason : ''
  const { id } = await params
  const now = new Date().toISOString()
  let failure = ''
  const updated = await patchRecord<ApprovalRequest>(APPROVALS_COLLECTION, id, (current) => {
    const next = applyReject(current, user.id, reason, now)
    if (isApprovalError(next)) {
      failure = next.error
      return {}
    }
    return markApprovalRead(next, user.id)
  })
  if (!updated) return apiError('결재를 찾을 수 없습니다.', 404)
  if (failure) return apiError(failure, 400)

  await appendAuditLog({
    action: 'UPDATE',
    target: 'approval',
    detail: `결재 반려 · ${updated.title}`,
    userId: user.id,
    userName: user.displayName,
  })
  return NextResponse.json({ data: updated })
}

export const dynamic = 'force-dynamic'
