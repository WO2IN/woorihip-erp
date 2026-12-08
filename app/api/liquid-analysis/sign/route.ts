import { NextRequest, NextResponse } from 'next/server'
import { canOperateFloor } from '@/lib/access'
import { apiError, authorize } from '@/lib/api-helpers'
import { findUserById, readUserSignature } from '@/lib/auth'
import { deleteRecord, listRecords, putRecord } from '@/lib/records'
import {
  LIQUID_SIGNS_COLLECTION,
  LIQUID_SIGN_STEPS,
  isIsoDate,
  isLiquidFloor,
  type LiquidSignRecord,
  type LiquidSignStep,
} from '@/lib/liquid-analysis'
import { prepareSignature } from '@/lib/signature'

export const dynamic = 'force-dynamic'

const isStep = (value: unknown): value is LiquidSignStep => LIQUID_SIGN_STEPS.includes(value as LiquidSignStep)

async function find(floor: number, date: string) {
  return (await listRecords<LiquidSignRecord>(LIQUID_SIGNS_COLLECTION)).find((row) => row.id === `${floor}-${date}`)
}

/** 서명 칸의 그림. 그 칸에 서명한 사람의 서명만 내보낸다. */
export async function GET(request: NextRequest) {
  const auth = await authorize(request)
  if ('response' in auth) return auth.response
  const { searchParams } = new URL(request.url)
  const step = searchParams.get('step')
  const record = await find(Number(searchParams.get('floor')), searchParams.get('date') ?? '')
  const sign = isStep(step) ? record?.signs[step] : undefined
  const image = sign ? await readUserSignature(sign.userId) : null
  if (!image) return new NextResponse(null, { status: 404 })
  const prepared = await prepareSignature(image)
  return new NextResponse(new Uint8Array(prepared ?? image), { headers: { 'Content-Type': 'image/png', 'Cache-Control': 'private, no-store' } })
}

/** 서명하거나 지우고, 작성자 이름을 고친다. 작성은 그 층 담당만, 지우기는 서명한 본인이나 관리자만. */
export async function PUT(request: NextRequest) {
  const auth = await authorize(request, { editDenied: '액분석 기록에 서명할 권한이 없습니다.' })
  if ('response' in auth) return auth.response
  const body = await request.json().catch(() => null)
  const floor = Number(body?.floor)
  const date = body?.date
  const step = body?.step
  const isWriter = body?.action === 'writer'
  if (!isLiquidFloor(floor) || !isIsoDate(date) || (!isWriter && !isStep(step))) return apiError('서명 칸이 올바르지 않습니다.', 400)

  const record = await find(floor, date)
  const id = `${floor}-${date}`
  if (isWriter) {
    if (!canOperateFloor(auth.user, floor)) return apiError(`작성자는 ${floor}층 담당만 고칠 수 있습니다.`, 403)
    const writer = typeof body.writer === 'string' ? body.writer.trim().slice(0, 40) : ''
    await putRecord<LiquidSignRecord>(LIQUID_SIGNS_COLLECTION, { id, floor, date, signs: record?.signs ?? {}, writer })
    return NextResponse.json({ writer })
  }
  const signs = { ...record?.signs }
  const key = step as LiquidSignStep
  const existing = signs[key]
  if (body?.action === 'clear') {
    if (existing && existing.userId !== auth.user.id && auth.user.role !== 'admin') {
      return apiError('서명한 본인이나 관리자만 지울 수 있습니다.', 403)
    }
    delete signs[key]
  } else {
    if (key === '작성' && !canOperateFloor(auth.user, floor)) return apiError(`작성은 ${floor}층 담당만 서명할 수 있습니다.`, 403)
    if (existing) return apiError('이 칸에는 이미 서명이 있습니다.', 400)
    const account = await findUserById(auth.user.id)
    if (!account?.hasSignature) return apiError('오른쪽 위 내 정보에서 서명 그림을 먼저 올려 주세요.', 400)
    signs[key] = { userId: auth.user.id, name: auth.user.displayName, at: new Date().toISOString() }
  }

  if (Object.keys(signs).length === 0 && !record?.writer) await deleteRecord<LiquidSignRecord>(LIQUID_SIGNS_COLLECTION, id)
  else await putRecord<LiquidSignRecord>(LIQUID_SIGNS_COLLECTION, { id, floor, date, signs, writer: record?.writer })
  return NextResponse.json({ signs })
}
