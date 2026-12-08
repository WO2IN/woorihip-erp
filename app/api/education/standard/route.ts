import { NextRequest, NextResponse } from 'next/server'
import { authorize } from '@/lib/api-helpers'
import { DEFAULT_EDU_STANDARD, EDU_STANDARD_KEY, cleanEduStandard, type EduStandard } from '@/lib/education-standard'
import { getSetting, setSetting } from '@/lib/records'

export const dynamic = 'force-dynamic'

/** 법정기준 내용 (저장한 적 없으면 첨부자료 기준 기본값) */
export async function GET(request: NextRequest) {
  const auth = await authorize(request)
  if ('response' in auth) return auth.response
  return NextResponse.json({ data: await getSetting<EduStandard>(EDU_STANDARD_KEY, DEFAULT_EDU_STANDARD) })
}

/** 법정기준 통째로 저장 */
export async function PUT(request: NextRequest) {
  const auth = await authorize(request, { editDenied: '법정기준을 수정할 권한이 없습니다.' })
  if ('response' in auth) return auth.response
  const data = cleanEduStandard(await request.json().catch(() => ({})))
  await setSetting(EDU_STANDARD_KEY, data)
  return NextResponse.json({ data })
}
