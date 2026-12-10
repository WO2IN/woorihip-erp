import { randomUUID } from 'node:crypto'
import { NextRequest, NextResponse } from 'next/server'
import { canOperateFloor } from '@/lib/access'
import {
  INTERNAL_CHECK_COLLECTION, INTERNAL_CHECK_SETTINGS_KEY, INTERNAL_CHECK_SIGNS_COLLECTION, checkSignId, evaluate, isCheckFloor, isCheckMonth,
  normalizeSetup, parseReadings, specimenLabel, type CheckSignRecord, type InternalCheck,
} from '@/lib/gauge-internal-check'
import { deleteRecordsWhere, findRecords, getSetting, putRecord } from '@/lib/records'
import { appendAuditLog } from '@/lib/storage'
import { cleanText } from '@/lib/text'
import { apiError, authorize } from '@/lib/api-helpers'

export const dynamic = 'force-dynamic'

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/

// 사내 검교정 기록 + 층별 설정. ?floor=1&month=2026-12
export async function GET(request: NextRequest) {
  const auth = await authorize(request)
  if ('response' in auth) return auth.response
  const params = request.nextUrl.searchParams
  const floor = params.get('floor') ?? ''
  const month = params.get('month') ?? ''
  const rows = await findRecords<InternalCheck>(INTERNAL_CHECK_COLLECTION, (row) =>
    (!floor || row.floor === floor) && (!month || row.date.startsWith(month)))
  rows.sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt))
  const setup = normalizeSetup(await getSetting<unknown>(INTERNAL_CHECK_SETTINGS_KEY, null))
  // 층 + 달을 지정하면 그 성적서의 서명도 같이 보낸다.
  const signs = isCheckFloor(floor) && isCheckMonth(month)
    ? (await findRecords<CheckSignRecord>(INTERNAL_CHECK_SIGNS_COLLECTION, (row) => row.id === checkSignId(floor, month), 1))[0]?.signs ?? {}
    : {}
  return NextResponse.json({ data: rows, setup, signs })
}

// 하루치 측정 등록: 시편마다 한 줄씩 저장한다. body { floor, date, note, rows: [{ element, standard, readings[5] }] }
export async function POST(request: NextRequest) {
  const auth = await authorize(request, { editDenied: '사내 검교정을 등록할 권한이 없습니다.' })
  if ('response' in auth) return auth.response
  const { user } = auth

  const body = await request.json().catch(() => null) as Record<string, unknown> | null
  const floor = body?.floor
  if (!isCheckFloor(floor)) return apiError('층을 골라 주세요.', 400)
  if (!canOperateFloor(user, floor)) return apiError('다른 층 기록은 등록할 수 없습니다.', 403)
  const date = cleanText(body?.date, 10)
  if (!ISO_DATE.test(date)) return apiError('측정일을 입력해 주세요.', 400)
  const rawRows = Array.isArray(body?.rows) ? body.rows as Record<string, unknown>[] : []
  if (rawRows.length === 0) return apiError('측정값을 입력해 주세요.', 400)

  const setup = normalizeSetup(await getSetting<unknown>(INTERNAL_CHECK_SETTINGS_KEY, null))[floor]
  const now = new Date().toISOString()
  const note = cleanText(body?.note, 200)
  const checks: InternalCheck[] = []
  for (const raw of rawRows) {
    const element = cleanText(raw.element, 20)
    const standard = Number(raw.standard)
    const readings = parseReadings(raw.readings)
    if (!element || !(standard > 0)) return apiError('시편 정보가 올바르지 않습니다.', 400)
    if (!readings) return apiError(`${element} ${standard} 측정값 다섯 칸을 모두 숫자로 입력해 주세요.`, 400)
    checks.push({ id: randomUUID(), floor, date, element, standard, tolerancePct: setup.tolerancePct, readings, note, createdAt: now, createdBy: user.displayName })
  }
  for (const check of checks) await putRecord(INTERNAL_CHECK_COLLECTION, check)

  await appendAuditLog({
    action: 'CREATE',
    target: 'gauge',
    detail: [`사내 검교정 등록 (${floor}층 ${setup.gaugeNo || '도금두께 측정기'}, ${date})`, ...checks.map((check) => `${specimenLabel(check)} ${evaluate(check).judge}`)].join('\n'),
    userId: user.id,
    userName: user.displayName,
  })
  return NextResponse.json({ data: checks }, { status: 201 })
}

// 하루치 기록 삭제: 그 층 · 그 날짜의 시편 줄을 모두 지운다. body { floor, date }
export async function DELETE(request: NextRequest) {
  const auth = await authorize(request, { editDenied: '사내 검교정 기록을 삭제할 권한이 없습니다.' })
  if ('response' in auth) return auth.response
  const { user } = auth

  const body = await request.json().catch(() => null) as Record<string, unknown> | null
  const floor = body?.floor
  const date = cleanText(body?.date, 10)
  if (!isCheckFloor(floor) || !ISO_DATE.test(date)) return apiError('층과 날짜가 올바르지 않습니다.', 400)
  if (!canOperateFloor(user, floor)) return apiError('다른 층 기록은 삭제할 수 없습니다.', 403)

  const removed = await deleteRecordsWhere<InternalCheck>(INTERNAL_CHECK_COLLECTION, (row) => row.floor === floor && row.date === date)
  if (removed.length === 0) return apiError('삭제할 기록이 없습니다.', 404)

  await appendAuditLog({
    action: 'DELETE',
    target: 'gauge',
    detail: [`사내 검교정 삭제 (${floor}층, ${date})`, ...removed.map((check) => specimenLabel(check))].join('\n'),
    userId: user.id,
    userName: user.displayName,
  })
  return NextResponse.json({ ok: true, count: removed.length })
}
