import { randomUUID } from 'node:crypto'
import { NextRequest, NextResponse } from 'next/server'
import { apiError, authorize } from '@/lib/api-helpers'
import { appendAuditLog } from '@/lib/storage'
import { listRecords, putRecord } from '@/lib/records'
import { LIQUID_ITEMS_COLLECTION, midOf, type LiquidItem } from '@/lib/liquid-analysis'
import { LIQUID_PRESETS } from '@/lib/liquid-presets'
import { isLiquidLine } from '@/lib/liquid-lines'

export const dynamic = 'force-dynamic'

/** 액보충기준서 기준 항목을 비어 있는 라인에만 넣는다. 항목이 하나라도 있는 라인은 건드리지 않는다. */
export async function POST(request: NextRequest) {
  const auth = await authorize(request, { editDenied: '기준을 불러올 권한이 없습니다.' })
  if ('response' in auth) return auth.response
  if (auth.user.role !== 'admin') return apiError('기준은 관리자만 불러올 수 있습니다.', 403)

  const existing = await listRecords<LiquidItem>(LIQUID_ITEMS_COLLECTION)
  const filled = new Set(existing.map((item) => `${item.floor}-${item.lineNo}`))
  let lines = 0
  let count = 0
  for (const [floor, lineNo, presets] of LIQUID_PRESETS) {
    // 액분석에서 지운 라인에는 다시 채우지 않는다.
    if (filled.has(`${floor}-${lineNo}`) || !(await isLiquidLine(floor, lineNo))) continue
    // 기준서의 보충 기준 범위는 그 중간값을 보충기준 하나로 넣는다. (기록시트와 같은 방식)
    const items: LiquidItem[] = presets.map(({ refillMin, refillMax, ...preset }, index) => ({
      ...preset,
      target: midOf(refillMin, refillMax),
      id: randomUUID(),
      floor,
      lineNo,
      order: index + 1,
    }))
    for (const item of items) await putRecord(LIQUID_ITEMS_COLLECTION, item)
    lines += 1
    count += items.length
  }
  if (count > 0) {
    await appendAuditLog({
      action: 'CREATE',
      target: 'liquid-analysis',
      detail: `액보충기준서 기준 불러오기: ${lines}개 라인, ${count}개 항목`,
      userId: auth.user.id,
      userName: auth.user.displayName,
    })
  }
  return NextResponse.json({ lines, count })
}
