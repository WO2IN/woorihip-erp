import { NextRequest, NextResponse } from 'next/server'
import { getUserFromHeaders } from '@/lib/auth'
import { getSetting, setSetting } from '@/lib/records'
import { IATF_STATE_KEY } from '@/lib/iatf-audit'

export const dynamic = 'force-dynamic'

/** 내부심사 시스템 전체 데이터(절차서 · 심사 · 설정). 아직 없으면 null — 화면이 시드 데이터로 시작한다. */
export async function GET(req: NextRequest) {
  const user = await getUserFromHeaders(req.headers)
  if (!user) return NextResponse.json({ error: '로그인이 필요합니다.' }, { status: 401 })
  return NextResponse.json({ data: await getSetting<unknown>(IATF_STATE_KEY, null) })
}

/** 내부심사 시스템 전체 데이터(절차서 · 심사 · 설정)를 통째로 저장한다. */
export async function PUT(req: NextRequest) {
  const user = await getUserFromHeaders(req.headers)
  if (!user || user.role !== 'admin') return NextResponse.json({ error: '관리자만 저장할 수 있습니다.' }, { status: 403 })
  const body = await req.json().catch(() => null)
  if (!body || typeof body !== 'object' || !Array.isArray(body.procs) || !Array.isArray(body.audits)) {
    return NextResponse.json({ error: '내부심사 데이터가 올바르지 않습니다.' }, { status: 400 })
  }
  await setSetting(IATF_STATE_KEY, body)
  return NextResponse.json({ ok: true })
}
