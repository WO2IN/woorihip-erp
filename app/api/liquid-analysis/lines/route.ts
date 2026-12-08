import { randomUUID } from 'node:crypto'
import { NextRequest, NextResponse } from 'next/server'
import { apiError, authorize } from '@/lib/api-helpers'
import { getSetting, listRecords, putRecord, deleteRecord, setSetting } from '@/lib/records'
import { appendAuditLog } from '@/lib/storage'
import {
  LIQUID_ITEMS_COLLECTION,
  LIQUID_LINES_KEY,
  isLiquidFloor,
  lineTitle,
  type LiquidItem,
  type LiquidLineBook,
} from '@/lib/liquid-analysis'
import { linesOf } from '@/lib/production-lines'

export const dynamic = 'force-dynamic'

const DENIED = '액분석 라인은 관리자만 고칠 수 있습니다.'

/**
 * 액분석 라인 추가 · 이름 변경 · 삭제 · 순서 변경. 결과로 그 층의 라인 목록을 돌려준다.
 * add: { label, copyFrom? } copyFrom 라인의 분석 항목을 그대로 복사해 시작한다.
 * rename: { no, label } / delete: { no } 그 라인의 분석 항목도 지운다(지난 측정값은 남는다). / move: { no, dir: -1 | 1 }
 */
export async function PUT(request: NextRequest) {
  const auth = await authorize(request, { editDenied: DENIED })
  if ('response' in auth) return auth.response
  if (auth.user.role !== 'admin') return apiError(DENIED, 403)
  const body = await request.json().catch(() => null)
  const floor = Number(body?.floor)
  if (!isLiquidFloor(floor)) return apiError('층이 올바르지 않습니다.', 400)

  const book = await getSetting<LiquidLineBook>(LIQUID_LINES_KEY, {})
  const lines = [...(book[floor]?.lines ?? linesOf(floor))]
  const items = (await listRecords<LiquidItem>(LIQUID_ITEMS_COLLECTION)).filter((item) => item.floor === floor)
  // 예전 라인 번호를 새 라인이 물려받지 않도록, 지금까지 쓴 가장 큰 번호 다음부터 쓴다.
  let lastNo = Math.max(book[floor]?.lastNo ?? 0, ...linesOf(floor).map((line) => line.no), ...lines.map((line) => line.no), ...items.map((item) => item.lineNo))
  const label = typeof body?.label === 'string' ? body.label.trim().slice(0, 20) : ''
  const no = Number(body?.no)
  const index = lines.findIndex((line) => line.no === no)
  const taken = (except?: number) => lines.some((line) => line.no !== except && line.label === label)
  let detail = ''

  if (body?.action === 'add') {
    if (!label) return apiError('라인 이름을 입력해 주세요.', 400)
    if (taken()) return apiError(`이미 '${label}' 라인이 있습니다.`, 400)
    lastNo += 1
    lines.push({ no: lastNo, label })
    detail = `액분석 라인 추가: ${floor}층 ${label}`
    const copyFrom = Number(body?.copyFrom)
    const source = items.filter((item) => item.lineNo === copyFrom).sort((a, b) => a.order - b.order)
    for (const item of source) await putRecord<LiquidItem>(LIQUID_ITEMS_COLLECTION, { ...item, id: randomUUID(), lineNo: lastNo })
    if (source.length) detail += ` (${lineTitle(floor, lines.find((line) => line.no === copyFrom))} 항목 ${source.length}개 복사)`
  } else if (index < 0) {
    return apiError('라인을 찾을 수 없습니다.', 404)
  } else if (body?.action === 'rename') {
    if (!label) return apiError('라인 이름을 입력해 주세요.', 400)
    if (taken(no)) return apiError(`이미 '${label}' 라인이 있습니다.`, 400)
    detail = `액분석 라인 이름 변경: ${floor}층 ${lines[index].label} → ${label}`
    lines[index] = { ...lines[index], label }
  } else if (body?.action === 'delete') {
    detail = `액분석 라인 삭제: ${floor}층 ${lines[index].label}`
    lines.splice(index, 1)
    const targets = items.filter((item) => item.lineNo === no)
    for (const item of targets) await deleteRecord<LiquidItem>(LIQUID_ITEMS_COLLECTION, item.id)
    if (targets.length) detail += ` (항목 ${targets.length}개)`
  } else if (body?.action === 'move') {
    const target = index + (body?.dir === -1 ? -1 : 1)
    if (target < 0 || target >= lines.length) return NextResponse.json({ lines })
    ;[lines[index], lines[target]] = [lines[target], lines[index]]
  } else {
    return apiError('알 수 없는 요청입니다.', 400)
  }

  await setSetting(LIQUID_LINES_KEY, { ...book, [floor]: { lines, lastNo } })
  if (detail) {
    await appendAuditLog({ action: 'UPDATE', target: 'liquid-analysis', detail, userId: auth.user.id, userName: auth.user.displayName })
  }
  return NextResponse.json({ lines })
}
