import { randomUUID } from 'node:crypto'
import { NextRequest, NextResponse } from 'next/server'
import { apiError, authorize } from '@/lib/api-helpers'
import {
  ACT_DONE, ACT_ING, EDU_CATEGORIES, EDU_JOURNALS_COLLECTION, EDU_PLAN_META_COLLECTION, EDU_PLANS_COLLECTION, PLAN_MARK,
  type EduCategory, type EduJournal, type EduMonthMark, type EduPlanItem, type EduPlanMeta,
} from '@/lib/education'
import { deleteRecord, findRecords, insertRecordPrepared, listRecords, patchRecordsWhere, putRecord } from '@/lib/records'

export const dynamic = 'force-dynamic'

/** 교육계획 항목 전체와 계획서 문서 정보. 화면이 연도 · 구분으로 거른다. */
export async function GET(request: NextRequest) {
  const auth = await authorize(request)
  if ('response' in auth) return auth.response
  const [items, metas] = await Promise.all([
    listRecords<EduPlanItem>(EDU_PLANS_COLLECTION),
    listRecords<EduPlanMeta>(EDU_PLAN_META_COLLECTION),
  ])
  items.sort((a, b) => a.year - b.year || a.order - b.order)
  return NextResponse.json({ data: items, meta: metas })
}

const str = (value: unknown, max: number) => (typeof value === 'string' ? value.trim().slice(0, max) : '')

function months(value: unknown): EduMonthMark[] {
  const list = Array.isArray(value) ? value : []
  return Array.from({ length: 12 }, (_, index) => {
    const mark = (list[index] && typeof list[index] === 'object' ? list[index] : {}) as Record<string, unknown>
    return {
      p: mark.p === PLAN_MARK ? PLAN_MARK : '',
      a: mark.a === ACT_ING || mark.a === ACT_DONE ? mark.a : '',
    }
  })
}

/** 항목 칸만 골라 다듬는다 (id · 순서는 따로). 잘못되면 오류 문구 */
function clean(body: Record<string, unknown>) {
  const cat = body.cat as EduCategory
  if (!EDU_CATEGORIES.some((item) => item.id === cat)) return '교육 구분이 올바르지 않습니다.'
  const year = Number(body.year)
  if (!Number.isInteger(year) || year < 2000 || year > 2100) return '연도가 올바르지 않습니다.'
  const subject = str(body.subject, 200)
  if (!subject) return '교육과목을 입력하세요.'
  return {
    year,
    cat,
    course: str(body.course, 60),
    subject,
    sector: str(body.sector, 60),
    target: str(body.target, 100),
    col3: str(body.col3, 60),
    inst: str(body.inst, 100),
    hours: str(body.hours, 20),
    law: str(body.law, 200),
    note: str(body.note, 500),
    m: months(body.m),
  }
}

/** 교육 항목 추가 (그 계획서 맨 아래) */
export async function POST(request: NextRequest) {
  const auth = await authorize(request, { editDenied: '교육계획을 등록할 권한이 없습니다.' })
  if ('response' in auth) return auth.response
  const data = clean(await request.json().catch(() => ({})))
  if (typeof data === 'string') return apiError(data, 400)
  const saved = await insertRecordPrepared<EduPlanItem>(EDU_PLANS_COLLECTION, (existing) => ({
    ...data,
    id: `P-${randomUUID()}`,
    order: Math.max(0, ...existing.filter((row) => row.year === data.year && row.cat === data.cat).map((row) => row.order)) + 1,
  }))
  return NextResponse.json({ data: saved })
}

/**
 * 수정 (body.id).
 * - action 'move' + dir(-1 · 1): 같은 계획서 안에서 한 칸 위 · 아래로
 * - 그 밖: 항목 칸 · 월 표시 전체를 바꾼다
 */
export async function PUT(request: NextRequest) {
  const auth = await authorize(request, { editDenied: '교육계획을 수정할 권한이 없습니다.' })
  if ('response' in auth) return auth.response
  const body = await request.json().catch(() => ({}))
  const id = typeof body?.id === 'string' ? body.id : ''
  const [current] = id ? await findRecords<EduPlanItem>(EDU_PLANS_COLLECTION, (row) => row.id === id, 1) : []
  if (!current) return apiError('교육 항목을 찾을 수 없습니다.', 404)

  if (body.action === 'move') {
    const dir = body.dir === -1 ? -1 : 1
    const siblings = (await findRecords<EduPlanItem>(EDU_PLANS_COLLECTION, (row) => row.year === current.year && row.cat === current.cat))
      .sort((a, b) => a.order - b.order)
    const index = siblings.findIndex((row) => row.id === id)
    const other = siblings[index + dir]
    if (!other) return NextResponse.json({ ok: true })
    await putRecord(EDU_PLANS_COLLECTION, { ...current, order: other.order })
    await putRecord(EDU_PLANS_COLLECTION, { ...other, order: current.order })
    return NextResponse.json({ ok: true })
  }

  const data = clean({ ...body, year: current.year, cat: current.cat })
  if (typeof data === 'string') return apiError(data, 400)
  const saved = await putRecord<EduPlanItem>(EDU_PLANS_COLLECTION, { ...current, ...data })
  return NextResponse.json({ data: saved })
}

/** 항목 삭제 (?id=). 연결해 둔 교육일지는 연결만 푼다 (원본과 같음) */
export async function DELETE(request: NextRequest) {
  const auth = await authorize(request, { editDenied: '교육계획을 삭제할 권한이 없습니다.' })
  if ('response' in auth) return auth.response
  const id = request.nextUrl.searchParams.get('id') ?? ''
  const removed = id ? await deleteRecord<EduPlanItem>(EDU_PLANS_COLLECTION, id) : null
  if (!removed) return apiError('교육 항목을 찾을 수 없습니다.', 404)
  await patchRecordsWhere<EduJournal>(EDU_JOURNALS_COLLECTION, (row) => row.planId === id, { planId: '' })
  return NextResponse.json({ ok: true })
}
