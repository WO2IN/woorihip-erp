import { NextRequest, NextResponse } from 'next/server'

import { APPROVALS_COLLECTION, markApprovalRead, visibleApproval, type ApprovalRequest } from '@/lib/approval'
import { patchRecord } from '@/lib/records'
import { apiError, authorize } from '@/lib/api-helpers'

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await authorize(request)
  if ('response' in auth) return auth.response
  const { user } = auth

  const { id } = await params
  let failure = ''
  const updated = await patchRecord<ApprovalRequest>(APPROVALS_COLLECTION, id, (current) => {
    if (!visibleApproval(current, user.id)) {
      failure = '결재를 찾을 수 없습니다.'
      return {}
    }
    return markApprovalRead(current, user.id)
  })
  if (!updated) return apiError('결재를 찾을 수 없습니다.', 404)
  if (failure) return apiError(failure, 404)
  return NextResponse.json({ data: updated })
}

export const dynamic = 'force-dynamic'
