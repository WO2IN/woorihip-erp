import { NextRequest, NextResponse } from 'next/server'
import { canOperateFloor } from '@/lib/access'
import { apiError, authorize } from '@/lib/api-helpers'
import { isIsoDate, isLiquidFloor, type LiquidFloor } from '@/lib/liquid-analysis'
import { deleteSamples, fillSamples, getAutoFill, koreaToday, setAutoFill } from '@/lib/liquid-sample'
import { shiftIsoDate } from '@/lib/date-nav'

export const dynamic = 'force-dynamic'

const DENIED = '액분석 임시 데이터를 다룰 권한이 없습니다.'
/** 작성자 이름 (서명 API 의 작성자와 같은 길이 제한) */
const writerOf = (body: { writer?: unknown } | null) => (typeof body?.writer === 'string' ? body.writer.trim().slice(0, 40) : '')

async function authorizeFloor(request: NextRequest, floor: number) {
  const auth = await authorize(request, { editDenied: DENIED })
  if ('response' in auth) return auth
  if (!isLiquidFloor(floor)) return { response: apiError('층이 올바르지 않습니다.', 400) }
  if (!canOperateFloor(auth.user, floor)) return { response: apiError(DENIED, 403) }
  return { floor: floor as LiquidFloor }
}

export async function GET(request: NextRequest) {
  const auth = await authorize(request)
  if ('response' in auth) return auth.response
  const floor = Number(new URL(request.url).searchParams.get('floor'))
  if (!isLiquidFloor(floor)) return apiError('층이 올바르지 않습니다.', 400)
  return NextResponse.json(await getAutoFill(floor))
}

/** 기간(비우면 오늘)을 채운다. */
export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null)
  const checked = await authorizeFloor(request, Number(body?.floor))
  if ('response' in checked) return checked.response
  const from = body?.from || body?.to || koreaToday()
  const to = body?.to || from
  if (!isIsoDate(from) || !isIsoDate(to) || from > to) return apiError('기간이 올바르지 않습니다.', 400)
  if (to > shiftIsoDate(from, 365)) return apiError('기간은 1년까지 고를 수 있습니다.', 400)
  const process = typeof body.process === 'string' ? body.process : ''
  return NextResponse.json(await fillSamples(checked.floor, from, to, process, body.emptyOnly !== false, writerOf(body)))
}

/** 매일 자동 채우기 설정. 켜면 다음 날부터 채운다. */
export async function PUT(request: NextRequest) {
  const body = await request.json().catch(() => null)
  const checked = await authorizeFloor(request, Number(body?.floor))
  if ('response' in checked) return checked.response
  const setting = {
    enabled: body.enabled === true,
    process: typeof body.process === 'string' ? body.process : '',
    emptyOnly: body.emptyOnly !== false,
    lastDate: koreaToday(),
    weekend: body.weekend !== false,
    writer: writerOf(body),
  }
  await setAutoFill(checked.floor, setting)
  return NextResponse.json(setting)
}

/** 그 층의 임시 값을 모두 지우고 자동 채우기도 끈다. */
export async function DELETE(request: NextRequest) {
  const body = await request.json().catch(() => null)
  const checked = await authorizeFloor(request, Number(body?.floor))
  if ('response' in checked) return checked.response
  await setAutoFill(checked.floor, { ...(await getAutoFill(checked.floor)), enabled: false })
  return NextResponse.json({ count: await deleteSamples(checked.floor) })
}
