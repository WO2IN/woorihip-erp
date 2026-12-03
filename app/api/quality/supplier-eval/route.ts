import { NextRequest, NextResponse } from 'next/server'
import { getUserFromHeaders } from '@/lib/auth'
import { getSetting, setSetting } from '@/lib/records'

export const dynamic = 'force-dynamic'

const KEY = 'supplierEvaluation'

/** 협력업체평가 데이터(업체 · 평가). 아직 없으면 null — 화면이 예시 데이터로 시작한다. */
export async function GET(req: NextRequest) {
  if (!await getUserFromHeaders(req.headers)) return NextResponse.json({ error: '로그인이 필요합니다.' }, { status: 401 })
  return NextResponse.json({ data: await getSetting<unknown>(KEY, null) })
}

/** 협력업체평가 데이터를 통째로 저장한다. */
export async function PUT(req: NextRequest) {
  const user = await getUserFromHeaders(req.headers)
  if (!user || user.role !== 'admin') return NextResponse.json({ error: '관리자만 저장할 수 있습니다.' }, { status: 403 })
  const body = await req.json().catch(() => null)
  if (!body || !Array.isArray(body.sup) || !Array.isArray(body.ev)) return NextResponse.json({ error: '협력업체평가 데이터가 올바르지 않습니다.' }, { status: 400 })
  await setSetting(KEY, body)
  return NextResponse.json({ ok: true })
}
