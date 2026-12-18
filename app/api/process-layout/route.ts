import { NextRequest, NextResponse } from 'next/server'
import { apiError, authorize } from '@/lib/api-helpers'
import { canEditProcessLayout, PROCESS_LAYOUT } from '@/lib/process-layout'
import { cleanPlanDoc, PLAN_SETTING_KEY, type PlanDoc } from '@/lib/process-plan'
import { getSetting, setSetting } from '@/lib/records'
import { appendAuditLog } from '@/lib/storage'

/** 층(구역)별로 저장한 공정 배치도. 없으면 화면이 기본 도면을 그린다. */
export async function GET(request: NextRequest) {
  const auth = await authorize(request)
  if ('response' in auth) return auth.response
  return NextResponse.json({ data: await getSetting<Record<string, PlanDoc>>(PLAN_SETTING_KEY, {}) })
}

/** 한 구역의 도면을 저장한다. */
export async function PUT(request: NextRequest) {
  const auth = await authorize(request, { editDenied: '도면을 고칠 권한이 없습니다.' })
  if ('response' in auth) return auth.response
  const { user } = auth
  if (!canEditProcessLayout(user)) return apiError('도면은 관리자만 고칠 수 있습니다.', 403)

  const body = await request.json().catch(() => null) as { areaId?: unknown; doc?: unknown } | null
  const area = PROCESS_LAYOUT.find((item) => item.id === body?.areaId)
  if (!area) return apiError('층을 찾을 수 없습니다.', 400)
  const doc = cleanPlanDoc(body?.doc)
  if (!doc) return apiError('도면 내용이 올바르지 않습니다.', 400)
  const all = await getSetting<Record<string, PlanDoc>>(PLAN_SETTING_KEY, {})
  all[area.id] = { ...doc, updatedAt: new Date().toISOString(), updatedBy: user.displayName }
  await setSetting(PLAN_SETTING_KEY, all)
  await appendAuditLog({
    action: 'UPDATE',
    target: 'process-layout',
    detail: `${area.floor}층 ${area.title} 도면 저장 (항목 ${doc.items.length}개)`,
    userId: user.id,
    userName: user.displayName,
  })
  return NextResponse.json({ data: all[area.id] })
}
