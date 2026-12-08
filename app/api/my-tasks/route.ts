import { NextRequest, NextResponse } from 'next/server'

import { canOperateFloor } from '@/lib/access'
import { localIsoDate } from '@/lib/date-nav'
import { writeMyTaskCheck } from '@/lib/my-tasks'
import { apiError, authorize } from '@/lib/api-helpers'

const TASK_KEY = /^[123]:(daily|5s|temp|process|worklog)$/

export async function POST(req: NextRequest) {
  const auth = await authorize(req)
  if ('response' in auth) return auth.response
  const { user } = auth

  const body = await req.json().catch(() => ({}))
  const key = String(body.key ?? '')
  if (!TASK_KEY.test(key)) return apiError('잘못된 업무입니다.', 400)

  const floor = key.charAt(0)
  if (user.role === 'admin' || !canOperateFloor(user, floor)) {
    return apiError('담당 층의 업무만 완료 처리할 수 있습니다.', 403)
  }

  await writeMyTaskCheck(user.id, localIsoDate(), key, Boolean(body.done))
  return NextResponse.json({ ok: true })
}
