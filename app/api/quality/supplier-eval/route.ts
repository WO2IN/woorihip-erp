import { NextRequest, NextResponse } from 'next/server'
import { getSetting, setSetting } from '@/lib/records'
import { apiError, authorize } from '@/lib/api-helpers'

export const dynamic = 'force-dynamic'

const KEY = 'supplierEvaluation'

/** 협력업체평가 데이터(업체 · 평가). 아직 없으면 null — 화면이 예시 데이터로 시작한다. */
export async function GET(req: NextRequest) {
  const auth = await authorize(req)
  if ('response' in auth) return auth.response
  return NextResponse.json({ data: await getSetting<unknown>(KEY, null) })
}

/** 협력업체평가 데이터를 통째로 저장한다. */
export async function PUT(req: NextRequest) {
  const auth = await authorize(req)
  if ('response' in auth) return auth.response
  const { user } = auth
  if (user.role !== 'admin') return apiError('관리자만 저장할 수 있습니다.', 403)
  const body = await req.json().catch(() => null)
  if (!body || !Array.isArray(body.sup) || !Array.isArray(body.ev)) return apiError('협력업체평가 데이터가 올바르지 않습니다.', 400)
  await setSetting(KEY, body)
  return NextResponse.json({ ok: true })
}
