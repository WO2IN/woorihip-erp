import { NextResponse } from 'next/server'
import { toPublicUser, updateUser } from '@/lib/auth'
import { normalizeNavOrder } from '@/lib/nav-order'
import { apiError, authorize } from '@/lib/api-helpers'

export async function PATCH(request: Request) {
  const auth = await authorize(request)
  if ('response' in auth) return auth.response
  const { user: requestUser } = auth

  const body = await request.json().catch(() => null)
  const raw = body?.order
  if (raw !== null && !Array.isArray(raw)) {
    return apiError('메뉴 순서가 올바르지 않습니다.', 400)
  }

  const order = raw === null ? null : normalizeNavOrder(raw.filter((id: unknown): id is string => typeof id === 'string'))
  const user = await updateUser(requestUser.id, { navOrder: order })
  if (!user) return apiError('계정을 찾을 수 없습니다.', 404)
  return NextResponse.json({ ok: true, user: toPublicUser(user) })
}
