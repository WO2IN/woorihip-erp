import { randomUUID } from 'node:crypto'
import { NextRequest, NextResponse } from 'next/server'
import { apiError, authorize } from '@/lib/api-helpers'
import { ACT_DONE, EDU_CATEGORIES, EDU_JOURNAL_PREFIX, EDU_JOURNALS_COLLECTION, EDU_PLANS_COLLECTION, type EduCategory, type EduJournal, type EduPlanItem } from '@/lib/education'
import { deleteRecord, findRecords, insertRecordPrepared, listRecords, putRecord } from '@/lib/records'
import { softDeleteStoredFile } from '@/lib/stored-files'

export const dynamic = 'force-dynamic'

/** 교육일지 목록 (최신 교육일자 순). 사진은 /api/files/<fileId> 로 본다. */
export async function GET(request: NextRequest) {
  const auth = await authorize(request)
  if ('response' in auth) return auth.response
  const rows = await listRecords<EduJournal>(EDU_JOURNALS_COLLECTION)
  rows.sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id))
  return NextResponse.json({ data: rows })
}

const str = (value: unknown, max = 20000) => (typeof value === 'string' ? value.trim().slice(0, max) : '')
const DATE = /^\d{4}-\d{2}-\d{2}$/

/** 작성 창에서 온 값 중 저장할 칸만 골라 다듬는다. 잘못되면 오류 문구. */
function clean(body: Record<string, unknown>): Omit<EduJournal, 'id' | 'sourceFile' | 'createdAt' | 'createdBy'> | string {
  const cat = body.cat as EduCategory
  if (!EDU_CATEGORIES.some((item) => item.id === cat)) return '교육 구분이 올바르지 않습니다.'
  const subject = str(body.subject, 200)
  const type = str(body.type, 100)
  if (!subject && !type) return '교육과목명을 입력하세요.'
  const date = str(body.date, 10)
  if (!DATE.test(date)) return '교육일자를 입력하세요.'
  const dateEnd = str(body.dateEnd, 10)
  const hoursNum = Number(body.hours)
  const cnt = (body.cnt && typeof body.cnt === 'object' ? body.cnt : {}) as Record<string, unknown>
  const mats = (body.mats && typeof body.mats === 'object' ? body.mats : {}) as Record<string, unknown>
  const pages = Array.isArray(body.pages) ? body.pages.map((page) => (typeof page === 'string' ? page.slice(0, 20000) : '')) : []
  return {
    cat,
    // ed = 교육일지(첨부 양식) · rec = 교육훈련기록부(구) · sh = 안전보건 교육일지(구)
    form: body.form === 'rec' || body.form === 'sh' ? body.form : 'ed',
    no: str(body.no, 40),
    type,
    subject,
    instType: str(body.instType, 10),
    inst: str(body.inst, 100),
    date,
    dateEnd: DATE.test(dateEnd) && dateEnd !== date ? dateEnd : '',
    time: str(body.time, 60),
    hours: body.hours === '' || body.hours == null || !Number.isFinite(hoursNum) || hoursNum < 0 ? null : hoursNum,
    attend: str(body.attend, 20),
    target: str(body.target, 100),
    prep: str(body.prep, 200),
    place: str(body.place, 100),
    planId: str(body.planId, 80),
    pages: pages.length ? pages : [''],
    participants: str(body.participants, 5000),
    evalTxt: str(body.evalTxt, 5000),
    suggest: str(body.suggest, 5000),
    images: (Array.isArray(body.images) ? body.images : [])
      .filter((image): image is Record<string, unknown> => !!image && typeof image === 'object' && /^[a-f0-9-]{36}$/i.test(String(image.fileId)))
      .map((image) => ({ fileId: String(image.fileId), caption: str(image.caption, 200), page: Math.max(0, Math.floor(Number(image.page) || 0)) })),
    kinds: (Array.isArray(body.kinds) ? body.kinds : []).map(Number).filter((kind) => Number.isInteger(kind) && kind >= 1 && kind <= 6),
    kindEtc: str(body.kindEtc, 100),
    cnt: Object.fromEntries(
      ['tT', 'tM', 'tF', 'tR', 'dT', 'dM', 'dF', 'dR', 'nT', 'nM', 'nF', 'nR'].map((key) => [key, str(cnt[key], 100)]),
    ),
    goal: str(body.goal, 2000),
    mats: { g: mats.g ? 1 : 0, p: mats.p ? 1 : 0, v: mats.v ? 1 : 0, e: mats.e ? 1 : 0, eTxt: str(mats.eTxt, 100) },
    conds: (Array.isArray(body.conds) ? body.conds : [])
      .map((row) => (row && typeof row === 'object' ? row as Record<string, unknown> : {}))
      .map((row) => ({ title: str(row.title, 60), name: str(row.name, 60), place: str(row.place, 100) }))
      .filter((row) => row.title || row.name || row.place)
      .slice(0, 10),
    special: str(body.special, 5000),
    // 안전보건 교육일지(구) 칸
    writer: str(body.writer, 60),
    kind: Number.isInteger(Number(body.kind)) && Number(body.kind) >= 1 && Number(body.kind) <= 6 ? Number(body.kind) : undefined,
    reason: str(body.reason, 1000),
    conductors: (Array.isArray(body.conductors) ? body.conductors : []).slice(0, 4)
      .map((row) => (row && typeof row === 'object' ? row as Record<string, unknown> : {}))
      .map((row) => ({ name: str(row.name, 60), title: str(row.title, 60), date: str(row.date, 40), place: str(row.place, 100) })),
  }
}

/** 비어 있으면 <머리><yyMMdd>-<순번> (원본 교육관리시스템과 같은 규칙) */
function nextNo(existing: EduJournal[], cat: EduCategory, date: string, selfId?: string) {
  const prefix = EDU_JOURNAL_PREFIX[cat] + date.slice(2).replaceAll('-', '')
  let n = 1
  while (existing.some((row) => row.no === `${prefix}-${String(n).padStart(2, '0')}` && row.id !== selfId)) n += 1
  return `${prefix}-${String(n).padStart(2, '0')}`
}

/** 연결 계획이 있으면 그 계획 항목의 교육일자 달에 실시 ● 를 찍는다 (원본과 같이 지우지는 않는다) */
async function markPlanDone(journal: EduJournal) {
  if (!journal.planId) return
  const [plan] = await findRecords<EduPlanItem>(EDU_PLANS_COLLECTION, (row) => row.id === journal.planId, 1)
  const month = Number(journal.date.slice(5, 7)) - 1
  if (!plan || month < 0 || month > 11 || plan.m[month]?.a === ACT_DONE) return
  await putRecord<EduPlanItem>(EDU_PLANS_COLLECTION, { ...plan, m: plan.m.map((mark, index) => (index === month ? { ...mark, a: ACT_DONE } : mark)) })
}

/** 교육일지 작성 */
export async function POST(request: NextRequest) {
  const auth = await authorize(request, { editDenied: '교육일지를 작성할 권한이 없습니다.' })
  if ('response' in auth) return auth.response
  const data = clean(await request.json().catch(() => ({})))
  if (typeof data === 'string') return apiError(data, 400)
  const saved = await insertRecordPrepared<EduJournal>(EDU_JOURNALS_COLLECTION, (existing) => ({
    ...data,
    id: `J-${randomUUID()}`,
    no: data.no || nextNo(existing, data.cat, data.date),
    sourceFile: '',
    createdAt: new Date().toISOString(),
    createdBy: auth.user.displayName,
  }))
  await markPlanDone(saved)
  return NextResponse.json({ data: saved })
}

/** 교육일지 수정 (body.id). 빠진 사진은 저장소에서도 지운다. */
export async function PUT(request: NextRequest) {
  const auth = await authorize(request, { editDenied: '교육일지를 수정할 권한이 없습니다.' })
  if ('response' in auth) return auth.response
  const body = await request.json().catch(() => ({}))
  const id = typeof body?.id === 'string' ? body.id : ''
  const [current] = id ? await findRecords<EduJournal>(EDU_JOURNALS_COLLECTION, (row) => row.id === id, 1) : []
  if (!current) return apiError('교육일지를 찾을 수 없습니다.', 404)
  const data = clean(body)
  if (typeof data === 'string') return apiError(data, 400)
  const all = data.no ? [] : await listRecords<EduJournal>(EDU_JOURNALS_COLLECTION)
  const saved = await putRecord<EduJournal>(EDU_JOURNALS_COLLECTION, {
    ...current,
    ...data,
    no: data.no || nextNo(all, data.cat, data.date, id),
    updatedAt: new Date().toISOString(),
    updatedBy: auth.user.displayName,
  })
  await markPlanDone(saved)
  const kept = new Set(saved.images.map((image) => image.fileId))
  await Promise.all(current.images.filter((image) => !kept.has(image.fileId)).map((image) => softDeleteStoredFile(image.fileId)))
  return NextResponse.json({ data: saved })
}

/** 교육일지 삭제 (?id=). 사진도 저장소에서 지운다. */
export async function DELETE(request: NextRequest) {
  const auth = await authorize(request, { editDenied: '교육일지를 삭제할 권한이 없습니다.' })
  if ('response' in auth) return auth.response
  const id = request.nextUrl.searchParams.get('id') ?? ''
  const removed = id ? await deleteRecord<EduJournal>(EDU_JOURNALS_COLLECTION, id) : null
  if (!removed) return apiError('교육일지를 찾을 수 없습니다.', 404)
  await Promise.all(removed.images.map((image) => softDeleteStoredFile(image.fileId)))
  return NextResponse.json({ ok: true })
}
