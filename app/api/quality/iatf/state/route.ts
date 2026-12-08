import { NextRequest, NextResponse } from 'next/server'

import { getSetting, setSetting } from '@/lib/records'
import { IATF_STATE_KEY } from '@/lib/iatf-audit'
import { apiError, authorize } from '@/lib/api-helpers'

export const dynamic = 'force-dynamic'

/** 내부심사 시스템 전체 데이터(절차서 · 심사 · 설정). 아직 없으면 null — 화면이 시드 데이터로 시작한다. */
export async function GET(req: NextRequest) {
  const auth = await authorize(req)
  if ('response' in auth) return auth.response
  return NextResponse.json({ data: await getSetting<unknown>(IATF_STATE_KEY, null) })
}

/** 내부심사 시스템 전체 데이터(절차서 · 심사 · 설정)를 통째로 저장한다. */
export async function PUT(req: NextRequest) {
  const auth = await authorize(req)
  if ('response' in auth) return auth.response
  const { user } = auth
  if (user.role !== 'admin') return apiError('관리자만 저장할 수 있습니다.', 403)
  const body = await req.json().catch(() => null)
  if (!body || typeof body !== 'object' || !Array.isArray(body.procs) || !Array.isArray(body.audits)) {
    return apiError('내부심사 데이터가 올바르지 않습니다.', 400)
  }
  await setSetting(IATF_STATE_KEY, body)
  return NextResponse.json({ ok: true })
}
