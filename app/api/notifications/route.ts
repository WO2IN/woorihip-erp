import { NextRequest, NextResponse } from 'next/server'
import { getUserFromHeaders } from '@/lib/auth'
import { notificationsFor, removeNotificationsFor } from '@/lib/notifications'

export const dynamic = 'force-dynamic'

/**
 * since(ISO 시각)가 있으면 그 뒤에 온 내 알림, 없으면 최근 알림 30건(최신순)을 준다.
 * now(서버 시계)를 같이 돌려줘서, 화면 시계가 틀려도 다음 확인 때 알림을 놓치지 않게 한다.
 */
export async function GET(request: NextRequest) {
  const user = await getUserFromHeaders(request.headers)
  if (!user) return NextResponse.json({ error: '로그인이 필요합니다.' }, { status: 401 })
  const now = new Date().toISOString()
  const since = request.nextUrl.searchParams.get('since')
  const data = since
    ? await notificationsFor(user.displayName, since)
    : (await notificationsFor(user.displayName, '')).reverse().slice(0, 30)
  return NextResponse.json({ data, now })
}

/** 내 알림 지우기. body: { id } 한 건, 또는 { all: true } 전부. */
export async function DELETE(request: NextRequest) {
  const user = await getUserFromHeaders(request.headers)
  if (!user) return NextResponse.json({ error: '로그인이 필요합니다.' }, { status: 401 })
  const body = await request.json().catch(() => ({}))
  if (!body.all && typeof body.id !== 'string') return NextResponse.json({ error: '지울 알림을 골라주세요.' }, { status: 400 })
  const removed = await removeNotificationsFor(user.displayName, body.all ? undefined : [body.id])
  return NextResponse.json({ removed })
}
