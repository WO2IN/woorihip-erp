import { NextRequest, NextResponse } from 'next/server'
import {
  appendAuditLog,
  deleteFloor3WorkLog,
  readFloor3WorkLogs,
  recomputeFloor3WorkLogTotals,
  saveFloor3WorkLog,
} from '@/lib/storage'
import { Floor3WorkLog, defectTypeText } from '@/lib/floor3-work-log'

import { canOperateFloor } from '@/lib/access'
import { normalizeIssueDate } from '@/lib/lot'
import { getSetting } from '@/lib/records'
import { DEFAULT_TARGET, KPI_KINDS, normalizeState } from '@/lib/incoming-kpi'
import { apiError, authorize } from '@/lib/api-helpers'

function workFloor(value: unknown): 1 | 2 | 3 {
  const floor = Number(value)
  return floor === 1 || floor === 2 || floor === 3 ? floor : 3
}

function parseNonNegative(value: unknown, label: string) {
  if (value == null || value === '') return 0
  const number = Number(value)
  if (!Number.isFinite(number) || number < 0) {
    throw new Error(`${label} 값은 0 이상이어야 합니다.`)
  }
  return number
}

export async function GET(req: NextRequest) {
  // 추이 리포트의 점선: 공정불량률 KPI 목표. KPI 화면은 관리자 전용이라 목표값만 여기서 준다.
  if (req.nextUrl.searchParams.has('target')) {
    const state = normalizeState(await getSetting<unknown>(KPI_KINDS.process.key, null))
    return NextResponse.json({ target: state?.target ?? DEFAULT_TARGET, monthTargets: state?.monthTargets ?? {} })
  }
  return NextResponse.json({ data: await readFloor3WorkLogs() })
}

export async function POST(req: NextRequest) {
  const auth = await authorize(req, { editDenied: '기록 권한이 없습니다.' })
  if ('response' in auth) return auth.response
  const { user: requestUser } = auth
  const body = await req.json().catch(() => ({}))
  const floor = workFloor(body.floor)
  if (!canOperateFloor(requestUser, floor)) {
    return apiError(`${floor}층 작업일보는 ${floor}층 담당만 기록할 수 있습니다.`, 403)
  }
  const company = String(body.company || '').trim()
  const product = String(body.product || '').trim()
  const unit = String(body.unit || 'EA').trim() || 'EA'
  const note = String(body.note || '').trim().slice(0, 200)
  const defectType = String(body.defectType || '').trim().slice(0, 200)
  // 고른 유형의 0 초과 100 이하 비율만 남긴다.
  const defectPercents = Object.fromEntries(
    defectType.split(', ')
      .map((type) => [type, Number(body.defectPercents?.[type])] as const)
      .filter(([type, percent]) => type && percent > 0 && percent <= 100),
  )
  if (!company || !product) {
    return apiError('업체와 품목은 필수입니다.', 400)
  }

  if (Object.values(defectPercents).reduce((sum, percent) => sum + percent, 0) > 100.001) {
    return apiError('불량 유형 비율의 합이 100%를 넘을 수 없습니다.', 400)
  }

  let workDate = ''
  let workQuantity = 0
  let defectQuantity = 0
  let sampleQuantity = 0
  let testQuantity = 0
  try {
    workDate = normalizeIssueDate(String(body.workDate || ''))
    if (!workDate) throw new Error('일자를 입력해주세요.')
    workQuantity = parseNonNegative(body.workQuantity, '작업수량')
    defectQuantity = parseNonNegative(body.defectQuantity, '불량수')
    sampleQuantity = parseNonNegative(body.sampleQuantity, '검사시료')
    testQuantity = parseNonNegative(body.testQuantity, 'TEST시료')
  } catch (error) {
    return apiError(error instanceof Error ? error.message : '수량이 올바르지 않습니다.', 400)
  }
  if (workQuantity === 0 && defectQuantity === 0 && sampleQuantity === 0 && testQuantity === 0) {
    return apiError('양품, 불량수, 검사시료, TEST시료 중 하나는 입력해주세요.', 400)
  }

  const existing = (await readFloor3WorkLogs()).find((item) =>
    (body.id && item.id === body.id) ||
    (item.company === company && item.product === product && (item.floor ?? 3) === floor && item.unit === unit && item.workDate === workDate),
  )
  const now = new Date().toISOString()
  const record: Floor3WorkLog = {
    id: existing?.id || crypto.randomUUID(),
    company,
    product,
    floor,
    unit,
    workDate,
    workQuantity,
    defectQuantity,
    ...(defectType && defectQuantity > 0 ? { defectType, defectPercents } : {}),
    sampleQuantity,
    testQuantity,
    totalQuantity: 0,
    ...(note ? { note } : {}),
    createdAt: existing?.createdAt || now,
    createdBy: existing?.createdBy || requestUser.displayName,
    createdById: existing?.createdById || requestUser.id,
    updatedAt: existing ? now : undefined,
    // 반품 연결은 작업일보를 고쳐도 유지한다.
    ...(existing?.returnedInventoryId ? { returnedInventoryId: existing.returnedInventoryId } : {}),
  }
  await saveFloor3WorkLog(record)
  await recomputeFloor3WorkLogTotals(company, product, unit, floor)
  if (existing && (existing.company !== company || existing.product !== product || existing.unit !== unit || (existing.floor ?? 3) !== floor)) {
    await recomputeFloor3WorkLogTotals(existing.company, existing.product, existing.unit, existing.floor ?? 3)
  }
  const saved = (await readFloor3WorkLogs()).find((item) => item.id === record.id) || record
  await appendAuditLog({
    action: existing ? 'UPDATE' : 'CREATE',
    target: 'floor3-work-log',
    detail: [
      `${saved.company} · ${saved.product}`,
      `${saved.floor}층 · ${saved.workDate} 작업 ${saved.workQuantity} · 불량 ${saved.defectQuantity}${saved.defectType ? ` (${defectTypeText(saved)})` : ''} · 검사시료 ${saved.sampleQuantity} · TEST시료 ${saved.testQuantity ?? 0} · 총 작업 ${saved.totalQuantity}`,
    ].join('\n'),
    userId: requestUser.id,
    userName: requestUser.displayName,
  })
  return NextResponse.json({ success: true, data: saved, updated: Boolean(existing) })
}

export async function DELETE(req: NextRequest) {
  const auth = await authorize(req, { editDenied: '삭제 권한이 없습니다.' })
  if ('response' in auth) return auth.response
  const { user: requestUser } = auth
  const { id } = await req.json().catch(() => ({}))
  if (!id || typeof id !== 'string') {
    return apiError('삭제할 기록 ID가 필요합니다.', 400)
  }
  const preview = (await readFloor3WorkLogs()).find((item) => item.id === id)
  if (!canOperateFloor(requestUser, preview?.floor ?? 3)) {
    return apiError(`${preview?.floor ?? 3}층 작업일보는 해당 층 담당만 삭제할 수 있습니다.`, 403)
  }
  const removed = await deleteFloor3WorkLog(id)
  if (!removed) return apiError('기록을 찾을 수 없습니다.', 404)
  await recomputeFloor3WorkLogTotals(removed.company, removed.product, removed.unit, removed.floor ?? 3)
  await appendAuditLog({
    action: 'DELETE',
    target: 'floor3-work-log',
    detail: [
      `${removed.company} · ${removed.product}`,
      `${removed.floor}층 · ${removed.workDate} 작업 기록 삭제`,
    ].join('\n'),
    userId: requestUser.id,
    userName: requestUser.displayName,
  })
  return NextResponse.json({ success: true, data: removed })
}
