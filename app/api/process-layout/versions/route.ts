import { NextRequest, NextResponse } from 'next/server'
import { apiError, authorize } from '@/lib/api-helpers'
import { canEditProcessLayout, PROCESS_LAYOUT } from '@/lib/process-layout'
import { cleanPlanDoc, PLAN_VERSIONS, type PlanVersion } from '@/lib/process-plan'
import { deleteRecord, listRecords, putRecord } from '@/lib/records'
import { appendAuditLog } from '@/lib/storage'

/** 도면 보관함: 이름을 붙여 따로 저장해 두고 다시 불러오는 도면. 편집 권한이 있는 사람만 쓴다. */
async function editor(request: NextRequest) {
  const auth = await authorize(request, { editDenied: '도면을 고칠 권한이 없습니다.' })
  if ('response' in auth) return auth
  if (!canEditProcessLayout(auth.user)) return { response: apiError('도면은 관리자만 고칠 수 있습니다.', 403) }
  return auth
}

export async function GET(request: NextRequest) {
  const auth = await editor(request)
  if ('response' in auth) return auth.response
  const areaId = request.nextUrl.searchParams.get('areaId')
  const data = (await listRecords<PlanVersion>(PLAN_VERSIONS)).filter((row) => row.areaId === areaId)
  return NextResponse.json({ data: data.sort((a, b) => b.savedAt.localeCompare(a.savedAt)) })
}

export async function POST(request: NextRequest) {
  const auth = await editor(request)
  if ('response' in auth) return auth.response
  const body = await request.json().catch(() => null) as { areaId?: unknown; name?: unknown; doc?: unknown } | null
  const area = PROCESS_LAYOUT.find((item) => item.id === body?.areaId)
  if (!area) return apiError('층을 찾을 수 없습니다.', 400)
  const name = String(body?.name ?? '').trim().slice(0, 40)
  if (!name) return apiError('보관할 이름을 적어주세요.', 400)
  const doc = cleanPlanDoc(body?.doc)
  if (!doc) return apiError('도면 내용이 올바르지 않습니다.', 400)
  const version: PlanVersion = { id: crypto.randomUUID(), areaId: area.id, name, savedAt: new Date().toISOString(), savedBy: auth.user.displayName, doc }
  await putRecord(PLAN_VERSIONS, version)
  await appendAuditLog({ action: 'CREATE', target: 'process-layout', detail: `${area.floor}층 도면 보관: ${name}`, userId: auth.user.id, userName: auth.user.displayName })
  return NextResponse.json({ data: version })
}

/** 보관한 도면의 이름을 바꾸거나, doc 을 보내면 그 도면으로 덮어쓴다. */
export async function PATCH(request: NextRequest) {
  const auth = await editor(request)
  if ('response' in auth) return auth.response
  const body = await request.json().catch(() => null) as { id?: unknown; name?: unknown; doc?: unknown } | null
  const found = (await listRecords<PlanVersion>(PLAN_VERSIONS)).find((row) => row.id === body?.id)
  if (!found) return apiError('보관한 도면을 찾을 수 없습니다.', 404)
  const overwrite = body?.doc !== undefined
  const doc = overwrite ? cleanPlanDoc(body?.doc) : found.doc
  if (!doc) return apiError('도면 내용이 올바르지 않습니다.', 400)
  const name = body?.name === undefined ? found.name : String(body.name).trim().slice(0, 40)
  if (!name) return apiError('이름을 적어주세요.', 400)
  const version = await putRecord(PLAN_VERSIONS, {
    ...found,
    name,
    doc,
    ...(overwrite ? { savedAt: new Date().toISOString(), savedBy: auth.user.displayName } : {}),
  })
  const detail = overwrite ? `보관한 도면 덮어쓰기: ${name}` : `보관한 도면 이름 변경: ${found.name} → ${name}`
  await appendAuditLog({ action: 'UPDATE', target: 'process-layout', detail, userId: auth.user.id, userName: auth.user.displayName })
  return NextResponse.json({ data: version })
}

export async function DELETE(request: NextRequest) {
  const auth = await editor(request)
  if ('response' in auth) return auth.response
  const body = await request.json().catch(() => null) as { id?: unknown } | null
  const removed = await deleteRecord<PlanVersion>(PLAN_VERSIONS, String(body?.id ?? ''))
  if (!removed) return apiError('보관한 도면을 찾을 수 없습니다.', 404)
  await appendAuditLog({ action: 'DELETE', target: 'process-layout', detail: `보관한 도면 삭제: ${removed.name}`, userId: auth.user.id, userName: auth.user.displayName })
  return NextResponse.json({ success: true })
}

export const dynamic = 'force-dynamic'
