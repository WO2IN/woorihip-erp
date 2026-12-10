import { NextRequest, NextResponse } from 'next/server'
import { INTERNAL_CHECK_SETTINGS_KEY, normalizeSetup } from '@/lib/gauge-internal-check'
import { setSetting } from '@/lib/records'
import { appendAuditLog } from '@/lib/storage'
import { apiError, authorize } from '@/lib/api-helpers'

export const dynamic = 'force-dynamic'

// 층별 계측기 정보 · 시편 · 결재자 저장
export async function PUT(request: NextRequest) {
  const auth = await authorize(request, { editDenied: '사내 검교정 설정을 바꿀 권한이 없습니다.' })
  if ('response' in auth) return auth.response
  const { user } = auth

  const body = await request.json().catch(() => null)
  if (!body || typeof body !== 'object') return apiError('설정 내용이 올바르지 않습니다.', 400)
  const setup = normalizeSetup(body)
  await setSetting(INTERNAL_CHECK_SETTINGS_KEY, setup)

  await appendAuditLog({
    action: 'UPDATE',
    target: 'gauge',
    detail: '사내 검교정 설정 변경',
    userId: user.id,
    userName: user.displayName,
  })
  return NextResponse.json({ data: setup })
}
