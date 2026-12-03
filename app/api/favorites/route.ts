import { NextResponse } from 'next/server'
import { getUserFromHeaders } from '@/lib/auth'
import { NAV_LINKS } from '@/lib/nav'
import { getSetting, setSetting } from '@/lib/records'

export const dynamic = 'force-dynamic'

const MAX_FAVORITES = 12
const keyOf = (userId: string | number) => `menu-favorites:${userId}`

/** 로그인한 사람의 즐겨찾기 메뉴 (주소 목록). 계정에 붙어 있어서 어느 기기에서 들어와도 같다. */
export async function GET(request: Request) {
  const user = await getUserFromHeaders(request.headers)
  if (!user) return NextResponse.json({ error: '로그인이 필요합니다.' }, { status: 401 })
  const saved = await getSetting<unknown>(keyOf(user.id), [])
  return NextResponse.json({ data: Array.isArray(saved) ? saved.filter((href): href is string => typeof href === 'string') : [] })
}

export async function PUT(request: Request) {
  const user = await getUserFromHeaders(request.headers)
  if (!user) return NextResponse.json({ error: '로그인이 필요합니다.' }, { status: 401 })
  const body = await request.json().catch(() => null)
  if (!Array.isArray(body?.hrefs)) return NextResponse.json({ error: '즐겨찾기 목록이 올바르지 않습니다.' }, { status: 400 })
  const known = new Set(NAV_LINKS.map((link) => link.href))
  const hrefs = [...new Set(body.hrefs as unknown[])]
    .filter((href): href is string => typeof href === 'string' && known.has(href))
    .slice(0, MAX_FAVORITES)
  await setSetting(keyOf(user.id), hrefs)
  return NextResponse.json({ data: hrefs })
}
