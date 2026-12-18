import { NextRequest, NextResponse } from 'next/server'

import { deleteAuditLog, readAuditLogs } from '@/lib/storage'
import { apiError, authorize } from '@/lib/api-helpers'

export async function GET(request: NextRequest) {
  const auth = await authorize(request)
  if ('response' in auth) return auth.response
  const { user } = auth
  if (user.role !== 'admin') {
    return apiError('권한이 없습니다.', 403)
  }

  const limit = Math.min(Number(new URL(request.url).searchParams.get('limit')) || 200, 500)
  const logs = await readAuditLogs()
  return NextResponse.json({ data: logs.slice(0, limit), total: logs.length })
}

export async function DELETE(request: NextRequest) {
  const auth = await authorize(request)
  if ('response' in auth) return auth.response
  const { user } = auth
  if (user.role !== 'admin') {
    return apiError('로그를 삭제할 권한이 없습니다.', 403)
  }

  const { id } = await request.json().catch(() => ({}))
  if (!id || typeof id !== 'string') {
    return apiError('삭제할 로그를 지정해 주세요.', 400)
  }

  if (!await deleteAuditLog(id)) {
    return apiError('로그를 찾을 수 없습니다.', 404)
  }

  return NextResponse.json({ success: true })
}

export const dynamic = 'force-dynamic'
