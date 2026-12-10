import { NextRequest, NextResponse } from 'next/server'
import { apiError, authorize } from '@/lib/api-helpers'
import { canOperateFloor } from '@/lib/access'
import { issueLotBarcode } from '@/lib/lot-barcode'
import { appendAuditLog, readInventory } from '@/lib/storage'
import { canIssueTraceBarcode } from '@/lib/trace-barcode'

export const dynamic = 'force-dynamic'

/**
 * 바코드가 아직 없는 로트에 바코드를 만든다 (입고 때 만들지 못했을 때를 위한 보충).
 * 로트마다 바코드가 따로 나오며, 이미 만든 로트면 있던 것을 돌려준다.
 */
export async function POST(request: NextRequest) {
  const auth = await authorize(request, { editDenied: '바코드를 만들 권한이 없습니다.' })
  if ('response' in auth) return auth.response
  const { user } = auth
  // 테스트 단계: 지정 계정만 바코드를 만든다 (lib/trace-barcode).
  if (!canIssueTraceBarcode(user)) return apiError('바코드를 만들 수 있는 계정이 아닙니다.', 403)

  const body = await request.json().catch(() => ({}))
  const inventoryId = typeof body.inventoryId === 'string' ? body.inventoryId : ''
  const record = (await readInventory()).find((item) => item.id === inventoryId)
  if (!record) return apiError('입고 내역을 찾을 수 없습니다.', 404)
  if (!canOperateFloor(user, record.floor)) return apiError('다른 층 입고는 바꿀 수 없습니다.', 403)

  try {
    const result = await issueLotBarcode(record, Number(body.index), user.displayName)
    if (result.created) {
      await appendAuditLog({
        action: 'CREATE',
        target: 'inventory',
        detail: `${record.company} · ${record.product}\nLOT ${result.card.lotNo} 바코드 ${result.card.barcode} 발급`,
        userId: user.id,
        userName: user.displayName,
      })
    }
    return NextResponse.json({ data: result.card, created: result.created })
  } catch (error) {
    return apiError(error instanceof Error ? error.message : '바코드를 만들지 못했습니다.', 400)
  }
}
