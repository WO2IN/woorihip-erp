import { NextRequest, NextResponse } from 'next/server'
import { apiError, authorize } from '@/lib/api-helpers'
import { listRecords, patchRecord } from '@/lib/records'
import { LIQUID_CHEMICALS_COLLECTION, LIQUID_ITEMS_COLLECTION, type LiquidChemical, type LiquidItem, type LiquidSupply } from '@/lib/liquid-analysis'

export const dynamic = 'force-dynamic'

/**
 * 라인별 약품: 분석 항목의 보충 약품을 정한다. 편집자 이상.
 * { id, supply: [{ chemicalId, ratio }] } 하나면 원액, 둘 이상이면 혼합, 빈 배열이면 미지정.
 */
export async function PUT(request: NextRequest) {
  const auth = await authorize(request, { editDenied: '보충 약품을 정할 권한이 없습니다.' })
  if ('response' in auth) return auth.response
  const body = await request.json().catch(() => null)
  const id = typeof body?.id === 'string' ? body.id : ''
  if (!id) return apiError('항목 ID가 필요합니다.', 400)
  const raw = Array.isArray(body?.supply) ? (body.supply as Record<string, unknown>[]) : []

  const known = new Set((await listRecords<LiquidChemical>(LIQUID_CHEMICALS_COLLECTION)).map((chemical) => chemical.id))
  const seen = new Set<string>()
  const supply: LiquidSupply[] = []
  for (const part of raw.slice(0, 10)) {
    const chemicalId = typeof part?.chemicalId === 'string' ? part.chemicalId : ''
    const ratio = raw.length === 1 ? 1 : Number(part?.ratio)
    if (!known.has(chemicalId)) return apiError('약품 관리에 없는 약품입니다.', 400)
    if (seen.has(chemicalId)) return apiError('같은 약품을 두 번 넣을 수 없습니다.', 400)
    if (!Number.isFinite(ratio) || ratio <= 0) return apiError('비율은 0보다 크게 넣어 주세요.', 400)
    seen.add(chemicalId)
    supply.push({ chemicalId, ratio: Math.min(ratio, 1000) })
  }

  const updated = await patchRecord<LiquidItem>(LIQUID_ITEMS_COLLECTION, id, { supply })
  if (!updated) return apiError('항목을 찾을 수 없습니다.', 404)
  return NextResponse.json({ data: updated })
}
