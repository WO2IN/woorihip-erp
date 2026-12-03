import { randomUUID } from 'node:crypto'
import { NextRequest, NextResponse } from 'next/server'
import { canEdit, getUserFromHeaders } from '@/lib/auth'
import { GAUGES_COLLECTION, parseGaugeInput, type Gauge } from '@/lib/gauges'
import { insertRecordPrepared, listRecords } from '@/lib/records'
import { appendAuditLog } from '@/lib/storage'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  if (!await getUserFromHeaders(request.headers)) {
    return NextResponse.json({ error: '로그인이 필요합니다.' }, { status: 401 })
  }
  const rows = await listRecords<Gauge>(GAUGES_COLLECTION)
  return NextResponse.json({ data: [...rows].sort((a, b) => a.no.localeCompare(b.no, 'ko', { numeric: true })) })
}

export async function POST(request: NextRequest) {
  const user = await getUserFromHeaders(request.headers)
  if (!user) return NextResponse.json({ error: '로그인이 필요합니다.' }, { status: 401 })
  if (!canEdit(user.role)) return NextResponse.json({ error: '계측기를 등록할 권한이 없습니다.' }, { status: 403 })

  const parsed = parseGaugeInput(await request.json().catch(() => null))
  if ('error' in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 })

  const now = new Date().toISOString()
  const duplicate = new Error('duplicate-no')
  let created: Gauge
  try {
    // 컬렉션 잠금 안에서 관리번호 중복을 확인한다. 겹치면 던져서 트랜잭션을 되돌린다.
    created = await insertRecordPrepared<Gauge>(GAUGES_COLLECTION, (existing) => {
      if (existing.some((row) => row.no === parsed.value.no)) throw duplicate
      return { id: randomUUID(), ...parsed.value, calibrations: [], createdAt: now, updatedAt: now }
    })
  } catch (error) {
    if (error !== duplicate) throw error
    return NextResponse.json({ error: `관리번호 ${parsed.value.no} 는 이미 등록되어 있습니다.` }, { status: 409 })
  }

  await appendAuditLog({
    action: 'CREATE',
    target: 'gauge',
    detail: `계측기 등록 (${created.no} ${created.name})`,
    userId: user.id,
    userName: user.displayName,
  })
  return NextResponse.json({ data: created }, { status: 201 })
}
