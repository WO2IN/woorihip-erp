import { randomUUID } from 'node:crypto'
import { NextRequest, NextResponse } from 'next/server'
import { apiError, authorize } from '@/lib/api-helpers'
import { appendAuditLog } from '@/lib/storage'
import { listRecords, putRecord } from '@/lib/records'
import { LIQUID_ITEMS_COLLECTION, type LiquidItem } from '@/lib/liquid-analysis'
import { LIQUID_PRESETS } from '@/lib/liquid-presets'
import { isLiquidLine } from '@/lib/liquid-lines'

export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest) {
  const auth = await authorize(request, { editDenied: '기준을 불러올 권한이 없습니다.' })
  if ('response' in auth) return auth.response
  if (auth.user.role !== 'admin') return apiError('기준은 관리자만 불러올 수 있습니다.', 403)

  const existing = await listRecords<LiquidItem>(LIQUID_ITEMS_COLLECTION)
  const filled = new Set(existing.map((item) => `${item.floor}-${item.lineNo}`))
  let lines = 0
  let count = 0
  for (const [floor, lineNo, presets] of LIQUID_PRESETS) {
    if (filled.has(`${floor}-${lineNo}`) || !(await isLiquidLine(floor, lineNo))) continue
    const items: LiquidItem[] = presets.map(({ refillMin: _min, refillMax: _max, ...preset }, index) => ({
      ...preset,
      target: null,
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
