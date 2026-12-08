import { randomUUID } from 'node:crypto'
import { NextRequest, NextResponse } from 'next/server'
import { apiError, authorize } from '@/lib/api-helpers'
import { deleteRecord, listRecords, patchRecord, putRecord } from '@/lib/records'
import {
  LIQUID_ITEMS_COLLECTION,
  isLiquidFloor,
  toNumberOrNull,
  type LiquidItem,
} from '@/lib/liquid-analysis'
import { isLiquidLine } from '@/lib/liquid-lines'
import { cleanText } from '@/lib/text'

export const dynamic = 'force-dynamic'

const DENIED = '액분석 항목은 관리자만 고칠 수 있습니다.'

/** 항목 입력값 검증. 약품명은 필수, 하한·상한 중 둘 다 있으면 하한 ≤ 상한. */
type ParsedFields =
  | { error: string }
  | { error?: undefined; fields: Omit<LiquidItem, 'id' | 'floor' | 'lineNo' | 'order'> }

/** 항목 입력값 검증. 약품명 필수, 범위는 하한 ≤ 상한. */
function parseFields(body: Record<string, unknown> | null): ParsedFields {
  const name = cleanText(body?.name, 40)
  if (!name) return { error: '약품명을 입력해 주세요.' }
  const min = toNumberOrNull(body?.min)
  const max = toNumberOrNull(body?.max)
  if (min !== null && max !== null && min > max) return { error: '관리범위 하한이 상한보다 클 수 없습니다.' }
  const volume = toNumberOrNull(body?.volume)
  if (volume !== null && volume < 0) return { error: '액용량은 0 이상이어야 합니다.' }
  // 보충기준을 비우면 관리범위 중간값을 쓴다.
  const target = toNumberOrNull(body?.target)
  return {
    fields: {
      process: cleanText(body?.process, 20),
      name,
      unit: cleanText(body?.unit, 20),
      min,
      max,
      volume,
      target,
      note: '',
    },
  }
}

export async function POST(request: NextRequest) {
  const auth = await authorize(request, { editDenied: DENIED })
  if ('response' in auth) return auth.response
  if (auth.user.role !== 'admin') return apiError(DENIED, 403)
  const body = await request.json().catch(() => null)
  const floor = Number(body?.floor)
  const lineNo = Number(body?.lineNo)
  if (!isLiquidFloor(floor) || !(await isLiquidLine(floor, lineNo))) return apiError('층·라인이 올바르지 않습니다.', 400)
  const parsed = parseFields(body)
  if (parsed.error !== undefined) return apiError(parsed.error, 400)

  const siblings = (await listRecords<LiquidItem>(LIQUID_ITEMS_COLLECTION)).filter(
    (item) => item.floor === floor && item.lineNo === lineNo,
  )
  const order = siblings.reduce((max, item) => Math.max(max, item.order), 0) + 1
  const item = await putRecord<LiquidItem>(LIQUID_ITEMS_COLLECTION, { id: randomUUID(), floor, lineNo, order, ...parsed.fields })
  return NextResponse.json({ data: item }, { status: 201 })
}

export async function PATCH(request: NextRequest) {
  const auth = await authorize(request, { editDenied: DENIED })
  if ('response' in auth) return auth.response
  if (auth.user.role !== 'admin') return apiError(DENIED, 403)
  const body = await request.json().catch(() => null)
  const id = cleanText(body?.id, 80)
  if (!id) return apiError('항목 ID가 필요합니다.', 400)
  const parsed = parseFields(body)
  if (parsed.error !== undefined) return apiError(parsed.error, 400)
  const updated = await patchRecord<LiquidItem>(LIQUID_ITEMS_COLLECTION, id, parsed.fields)
  if (!updated) return apiError('항목을 찾을 수 없습니다.', 404)
  return NextResponse.json({ data: updated })
}

export async function DELETE(request: NextRequest) {
  const auth = await authorize(request, { editDenied: DENIED })
  if ('response' in auth) return auth.response
  if (auth.user.role !== 'admin') return apiError(DENIED, 403)
  const body = await request.json().catch(() => null)
  const id = cleanText(body?.id, 80)
  if (!id) return apiError('항목 ID가 필요합니다.', 400)
  const removed = await deleteRecord<LiquidItem>(LIQUID_ITEMS_COLLECTION, id)
  if (!removed) return apiError('항목을 찾을 수 없습니다.', 404)
  return NextResponse.json({ data: removed })
}
