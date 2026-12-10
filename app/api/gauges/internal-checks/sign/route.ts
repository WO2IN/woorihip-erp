import { NextRequest, NextResponse } from 'next/server'
import { canOperateFloor } from '@/lib/access'
import { apiError, authorize } from '@/lib/api-helpers'
import { findUserById, readUserSignature } from '@/lib/auth'
import {
  INTERNAL_CHECK_SIGNS_COLLECTION, checkSignId, isCheckFloor, isCheckMonth, isCheckSignStep, type CheckSignRecord,
} from '@/lib/gauge-internal-check'
import { deleteRecord, findRecords, putRecord } from '@/lib/records'
import { appendAuditLog } from '@/lib/storage'
import { prepareSignature } from '@/lib/signature'

export const dynamic = 'force-dynamic'

async function find(id: string) {
  const [record] = await findRecords<CheckSignRecord>(INTERNAL_CHECK_SIGNS_COLLECTION, (row) => row.id === id, 1)
  return record
}

// 서명 그림: ?floor=1&month=2026-12&step=작성
export async function GET(request: NextRequest) {
  const auth = await authorize(request)
  if ('response' in auth) return auth.response
  const params = request.nextUrl.searchParams
  const floor = params.get('floor')
  const month = params.get('month')
  const step = params.get('step')
  if (!isCheckFloor(floor) || !isCheckMonth(month) || !isCheckSignStep(step)) return new NextResponse(null, { status: 404 })
  const sign = (await find(checkSignId(floor, month)))?.signs[step]
  const image = sign ? await readUserSignature(sign.userId) : null
  if (!image) return new NextResponse(null, { status: 404 })
  const prepared = await prepareSignature(image)
  return new NextResponse(new Uint8Array(prepared ?? image), { headers: { 'Content-Type': 'image/png', 'Cache-Control': 'private, no-store' } })
}

// 서명하기 · 서명 지우기. body { floor, month, step, action: 'sign' | 'clear' }
export async function PUT(request: NextRequest) {
  const auth = await authorize(request, { editDenied: '사내 검교정 성적서에 서명할 권한이 없습니다.' })
  if ('response' in auth) return auth.response
  const { user } = auth
  const body = await request.json().catch(() => null)
  const floor = body?.floor
  const month = body?.month
  const step = body?.step
  if (!isCheckFloor(floor) || !isCheckMonth(month) || !isCheckSignStep(step)) return apiError('서명 칸이 올바르지 않습니다.', 400)

  const id = checkSignId(floor, month)
  const record = await find(id)
  const signs = { ...record?.signs }
  const existing = signs[step]
  if (body?.action === 'clear') {
    if (existing && existing.userId !== user.id && user.role !== 'admin') return apiError('서명한 본인이나 관리자만 지울 수 있습니다.', 403)
    delete signs[step]
  } else {
    if (step === '작성' && !canOperateFloor(user, floor)) return apiError(`작성은 ${floor}층 담당만 서명할 수 있습니다.`, 403)
    if (existing) return apiError('이 칸에는 이미 서명이 있습니다.', 400)
    const account = await findUserById(user.id)
    if (!account?.hasSignature) return apiError('오른쪽 위 내 정보에서 서명 그림을 먼저 올려 주세요.', 400)
    signs[step] = { userId: user.id, name: user.displayName, at: new Date().toISOString() }
  }

  if (Object.keys(signs).length === 0) await deleteRecord<CheckSignRecord>(INTERNAL_CHECK_SIGNS_COLLECTION, id)
  else await putRecord<CheckSignRecord>(INTERNAL_CHECK_SIGNS_COLLECTION, { id, floor, month, signs })

  await appendAuditLog({
    action: 'UPDATE',
    target: 'gauge',
    detail: `사내 검교정 ${floor}층 ${month} ${step} 서명 ${body?.action === 'clear' ? '해제' : ''}`.trim(),
    userId: user.id,
    userName: user.displayName,
  })
  return NextResponse.json({ signs })
}
