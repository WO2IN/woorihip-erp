import { randomUUID } from 'node:crypto'
import { NextRequest, NextResponse } from 'next/server'
import { apiError, authorize } from '@/lib/api-helpers'
import { deleteRecord, listRecords, patchRecord, putRecord } from '@/lib/records'
import { CHEMICAL_FORMS, LIQUID_CHEMICALS_COLLECTION, type LiquidChemical } from '@/lib/liquid-analysis'
import { cleanText } from '@/lib/text'

export const dynamic = 'force-dynamic'

const DENIED = '약품 삭제는 관리자만 할 수 있습니다.'

function parseFields(body: Record<string, unknown> | null): { error: string } | { error?: undefined; fields: Omit<LiquidChemical, 'id'> } {
  const name = cleanText(body?.name, 60)
  if (!name) return { error: '약품명을 입력해 주세요.' }
  const form = CHEMICAL_FORMS.find((value) => value === body?.form) ?? '기타'
  return {
    fields: {
      name,
      maker: cleanText(body?.maker, 60),
      spec: cleanText(body?.spec, 60),
      form,
      pack: cleanText(body?.pack, 40),
      note: cleanText(body?.note, 200),
      updatedAt: new Date().toISOString(),
    },
  }
}

async function authorizeAdmin(request: NextRequest) {
  const auth = await authorize(request, { editDenied: DENIED })
  if ('response' in auth) return auth
  if (auth.user.role !== 'admin') return { response: apiError(DENIED, 403) }
  return auth
}

export async function GET(request: NextRequest) {
  const auth = await authorize(request)
  if ('response' in auth) return auth.response
  const chemicals = (await listRecords<LiquidChemical>(LIQUID_CHEMICALS_COLLECTION)).sort((a, b) => a.name.localeCompare(b.name, 'ko'))
  return NextResponse.json({ chemicals })
}

/** 추가·수정은 편집자도 할 수 있다. 삭제는 관리자만. */
export async function POST(request: NextRequest) {
  const auth = await authorize(request, { editDenied: '약품을 추가할 권한이 없습니다.' })
  if ('response' in auth) return auth.response
  const parsed = parseFields(await request.json().catch(() => null))
  if (parsed.error !== undefined) return apiError(parsed.error, 400)
  const chemical = await putRecord<LiquidChemical>(LIQUID_CHEMICALS_COLLECTION, { id: randomUUID(), ...parsed.fields })
  return NextResponse.json({ data: chemical }, { status: 201 })
}

export async function PATCH(request: NextRequest) {
  const auth = await authorize(request, { editDenied: '약품을 수정할 권한이 없습니다.' })
  if ('response' in auth) return auth.response
  const body = await request.json().catch(() => null)
  const id = cleanText(body?.id, 80)
  if (!id) return apiError('약품 ID가 필요합니다.', 400)
  const parsed = parseFields(body)
  if (parsed.error !== undefined) return apiError(parsed.error, 400)
  const updated = await patchRecord<LiquidChemical>(LIQUID_CHEMICALS_COLLECTION, id, parsed.fields)
  if (!updated) return apiError('약품을 찾을 수 없습니다.', 404)
  return NextResponse.json({ data: updated })
}

export async function DELETE(request: NextRequest) {
  const auth = await authorizeAdmin(request)
  if ('response' in auth) return auth.response
  const id = cleanText((await request.json().catch(() => null))?.id, 80)
  if (!id) return apiError('약품 ID가 필요합니다.', 400)
  const removed = await deleteRecord<LiquidChemical>(LIQUID_CHEMICALS_COLLECTION, id)
  if (!removed) return apiError('약품을 찾을 수 없습니다.', 404)
  return NextResponse.json({ data: removed })
}
