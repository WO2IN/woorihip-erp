import { NextRequest, NextResponse } from 'next/server'
import { readUserSignature } from '@/lib/auth'
import { APPROVALS_COLLECTION, visibleApproval, type ApprovalRequest } from '@/lib/approval'
import { listRecords } from '@/lib/records'
import { prepareSignature } from '@/lib/signature'
import { apiError, authorize } from '@/lib/api-helpers'

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await authorize(request)
  if ('response' in auth) return auth.response
  const { user } = auth

  const { id } = await params
  const signerId = request.nextUrl.searchParams.get('userId') ?? ''
  const all = await listRecords<ApprovalRequest>(APPROVALS_COLLECTION)
  const item = all.find((entry) => entry.id === id)
  if (!item || !visibleApproval(item, user.id)) {
    return apiError('결재를 찾을 수 없습니다.', 404)
  }
  const onLine =
    item.steps.some((step) => step.userId === signerId && step.status === 'approved')
    || item.requesterId === signerId
  if (!onLine) return apiError('서명을 볼 수 없습니다.', 403)

  const image = await readUserSignature(signerId)
  if (!image) return new NextResponse(null, { status: 404 })
  const prepared = await prepareSignature(image)
  return new NextResponse(new Uint8Array(prepared ?? image), {
    headers: {
      'Content-Type': 'image/png',
      'Cache-Control': 'private, no-store',
    },
  })
}

export const dynamic = 'force-dynamic'
