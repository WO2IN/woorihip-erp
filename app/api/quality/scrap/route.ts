import { NextRequest, NextResponse } from 'next/server'
import { canEdit } from '@/lib/auth'
import { getSetting, setSetting } from '@/lib/records'
import { apiError, authorize } from '@/lib/api-helpers'
import { cleanText } from '@/lib/text'

export const runtime = 'nodejs'

const KEY = 'quality-scrap'
const KINDS = new Set(['원자재', '반제품', '완제품', '부자재', '기타'])
const STATUSES = new Set(['등록', '검토중', '승인대기', '폐기승인'])

function normalizeRow(item: unknown) {
  if (!item || typeof item !== 'object') return null
  const row = item as Record<string, unknown>
  const id = cleanText(row.id)
  const name = cleanText(row.name)
  const reason = cleanText(row.reason)
  if (!id || !name || !reason) return null
  return {
    id,
    no: cleanText(row.no),
    registeredOn: cleanText(row.registeredOn),
    kind: KINDS.has(cleanText(row.kind)) ? cleanText(row.kind) : '기타',
    company: cleanText(row.company),
    department: cleanText(row.department),
    name,
    lotNo: cleanText(row.lotNo),
    qty: cleanText(row.qty),
    reason,
    location: cleanText(row.location),
    owner: cleanText(row.owner),
    status: STATUSES.has(cleanText(row.status)) ? cleanText(row.status) : '등록',
  }
}

async function loadRows() {
  const stored = await getSetting<unknown>(KEY, [])
  if (!Array.isArray(stored)) return []
  return stored.map(normalizeRow).filter((row) => row !== null)
}

export async function GET() {
  return NextResponse.json({ data: await loadRows() })
}

export async function PUT(request: NextRequest) {
  const auth = await authorize(request)
  if ('response' in auth) return auth.response
  const { user } = auth
  const role = user.role
  if (!canEdit(role)) {
    return apiError('수정 권한이 없습니다.', 403)
  }

  const body = await request.json().catch(() => null)
  if (!Array.isArray(body?.rows)) {
    return apiError('폐기품 데이터가 올바르지 않습니다.', 400)
  }

  const rows = body.rows.map(normalizeRow).filter((row: ReturnType<typeof normalizeRow>) => row !== null)
  await setSetting(KEY, rows)
  return NextResponse.json({ data: rows })
}
