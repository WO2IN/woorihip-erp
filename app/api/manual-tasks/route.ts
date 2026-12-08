import { randomUUID } from 'node:crypto'
import { NextRequest, NextResponse } from 'next/server'

import { MANUAL_TASKS_COLLECTION, parseManualTask, type ManualTask } from '@/lib/manual-tasks'
import { insertRecordPrepared, listRecords } from '@/lib/records'
import { apiError, authorize } from '@/lib/api-helpers'

export const dynamic = 'force-dynamic'

// 완료되지 않은 직접 등록 업무를 등록 순서대로 돌려준다.
export async function GET(request: NextRequest) {
  const auth = await authorize(request)
  if ('response' in auth) return auth.response

  const rows = await listRecords<ManualTask>(MANUAL_TASKS_COLLECTION)
  const open = rows
    .filter((row) => !row.done)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
  return NextResponse.json({ data: open })
}

// 편집 권한이 있는 사용자가 업무를 직접 등록한다.
export async function POST(request: NextRequest) {
  const auth = await authorize(request, { editDenied: '업무를 등록할 권한이 없습니다.' })
  if ('response' in auth) return auth.response
  const { user } = auth

  const parsed = parseManualTask(await request.json().catch(() => null))
  if ('error' in parsed) return apiError(parsed.error, 400)

  const created = await insertRecordPrepared<ManualTask>(MANUAL_TASKS_COLLECTION, () => ({
    id: randomUUID(),
    ...parsed.value,
    done: false,
    createdAt: new Date().toISOString(),
    createdBy: user.displayName,
    createdById: user.id,
  }))
  return NextResponse.json({ data: created }, { status: 201 })
}
