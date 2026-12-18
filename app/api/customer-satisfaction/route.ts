import { NextRequest, NextResponse } from 'next/server'
import { canManageQualityRecords } from '@/lib/auth'
import { apiError, authorize } from '@/lib/api-helpers'
import { CS_SETTING_KEY, cleanDoc } from '@/lib/customer-satisfaction'
import { computeLinked } from '@/lib/customer-satisfaction-linked'
import { getSetting, setSetting } from '@/lib/records'
import { appendAuditLog, readConfig } from '@/lib/storage'

export const dynamic = 'force-dynamic'

/** 고객만족 문서 · 그 해 ERP 연동 성과지표 · 업체 목록. 저장한 적이 없으면 data 는 null */
export async function GET(request: NextRequest) {
  const auth = await authorize(request)
  if ('response' in auth) return auth.response
  const yearParam = Number(new URL(request.url).searchParams.get('year'))
  const year = Number.isInteger(yearParam) && yearParam >= 2000 && yearParam <= 2100 ? yearParam : new Date().getFullYear()
  const saved = await getSetting<unknown>(CS_SETTING_KEY, null)
  const data = saved ? cleanDoc(saved) : null
  const extra = saved && typeof saved === 'object' ? saved as { updatedAt?: unknown; updatedBy?: unknown } : {}
  const [linked, companies] = await Promise.all([
    computeLinked(year, data?.customers.map((customer) => customer.name) ?? []),
    readConfig('companies'),
  ])
  return NextResponse.json({
    data: data ? { ...data, updatedAt: typeof extra.updatedAt === 'string' ? extra.updatedAt : undefined, updatedBy: typeof extra.updatedBy === 'string' ? extra.updatedBy : undefined } : null,
    linked,
    year,
    companies: [...new Set(companies.map((name) => name.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ko')),
  })
}

/** 문서를 통째로 저장한다 (관리자) */
export async function PUT(request: NextRequest) {
  const auth = await authorize(request)
  if ('response' in auth) return auth.response
  const { user } = auth
  if (!canManageQualityRecords(user.role)) return apiError('관리자만 저장할 수 있습니다.', 403)
  const body = await request.json().catch(() => null)
  if (!body || typeof body !== 'object' || !body.doc) return apiError('고객만족 데이터가 올바르지 않습니다.', 400)
  const doc = { ...cleanDoc(body.doc), updatedAt: new Date().toISOString(), updatedBy: user.displayName }
  await setSetting(CS_SETTING_KEY, doc)
  await appendAuditLog({
    action: 'UPDATE',
    target: 'customer-satisfaction',
    detail: typeof body.detail === 'string' && body.detail ? body.detail.slice(0, 200) : '고객만족관리 수정',
    userId: user.id,
    userName: user.displayName,
  })
  return NextResponse.json({ ok: true, updatedAt: doc.updatedAt, updatedBy: doc.updatedBy })
}
