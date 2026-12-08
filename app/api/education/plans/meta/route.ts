import { NextRequest, NextResponse } from 'next/server'
import { apiError, authorize } from '@/lib/api-helpers'
import { EDU_CATEGORIES, EDU_PLAN_META_COLLECTION, type EduPlanMeta } from '@/lib/education'
import { putRecord } from '@/lib/records'

export const dynamic = 'force-dynamic'

const str = (value: unknown, max: number) => (typeof value === 'string' ? value.trim().slice(0, max) : '')

/** 계획서 문서 정보 저장 (계획서 No. · 작성일자 · 페이지 · 비고). id = `${year}-${cat}` */
export async function PUT(request: NextRequest) {
  const auth = await authorize(request, { editDenied: '계획서를 수정할 권한이 없습니다.' })
  if ('response' in auth) return auth.response
  const body = await request.json().catch(() => ({}))
  const id = str(body?.id, 30)
  const [year, cat] = id.split('-')
  if (!/^\d{4}$/.test(year ?? '') || !EDU_CATEGORIES.some((item) => item.id === cat)) return apiError('계획서를 찾을 수 없습니다.', 400)
  const saved = await putRecord<EduPlanMeta>(EDU_PLAN_META_COLLECTION, {
    id,
    docNo: str(body.docNo, 60),
    date: str(body.date, 30),
    page: str(body.page, 20),
    note: str(body.note, 300),
  })
  return NextResponse.json({ data: saved })
}
