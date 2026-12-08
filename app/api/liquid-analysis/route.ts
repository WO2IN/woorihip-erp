import { NextRequest, NextResponse } from 'next/server'
import { notifySpecOut, specLine } from '@/lib/spec-alerts'
import { isLiquidLine, liquidLinesOf } from '@/lib/liquid-lines'
import { canOperateFloor } from '@/lib/access'
import { apiError, authorize } from '@/lib/api-helpers'
import { deleteRecord, listRecords, putRecord } from '@/lib/records'
import {
  LIQUID_ITEMS_COLLECTION,
  LIQUID_RESULTS_COLLECTION,
  LIQUID_SIGNS_COLLECTION,
  isIsoDate,
  isLiquidFloor,
  judgeValue,
  liquidLineName,
  refillText,
  resultId,
  toNumberOrNull,
  type LiquidEntry,
  type LiquidItem,
  type LiquidResult,
  type LiquidSignRecord,
} from '@/lib/liquid-analysis'

export const dynamic = 'force-dynamic'

/** 한 층의 항목 전체와, date 를 주면 그 날짜의, from·to 를 주면 그 기간의 측정값. */
export async function GET(request: NextRequest) {
  const auth = await authorize(request)
  if ('response' in auth) return auth.response
  const { searchParams } = new URL(request.url)
  const floor = Number(searchParams.get('floor'))
  const date = searchParams.get('date')
  if (!isLiquidFloor(floor)) return apiError('층이 올바르지 않습니다.', 400)
  const from = date ?? searchParams.get('from')
  const to = date ?? searchParams.get('to')
  if ((from !== null && !isIsoDate(from)) || (to !== null && !isIsoDate(to))) return apiError('날짜가 올바르지 않습니다.', 400)

  const items = (await listRecords<LiquidItem>(LIQUID_ITEMS_COLLECTION))
    .filter((item) => item.floor === floor)
    // 예전에 저장한 '계수' 관련 확인 표시는 계산식을 없앴으므로 뺀다.
    .map((item) => ({ ...item, note: item.note?.split(' / ').filter((note) => !note.startsWith('계수')).join(' / ') }))
    .sort((a, b) => a.lineNo - b.lineNo || a.order - b.order)
  const results = from && to
    ? (await listRecords<LiquidResult>(LIQUID_RESULTS_COLLECTION))
        .filter((row) => row.floor === floor && row.date >= from && row.date <= to)
        .sort((a, b) => a.date.localeCompare(b.date))
    : []
  const sheet = date
    ? (await listRecords<LiquidSignRecord>(LIQUID_SIGNS_COLLECTION)).find((row) => row.id === `${floor}-${date}`)
    : undefined
  const lines = await liquidLinesOf(floor)
  return NextResponse.json({ lines, items, results, signs: sheet?.signs ?? {}, writer: sheet?.writer ?? '' })
}

/** 한 라인·하루치 측정값을 통째로 저장한다. 측정값과 조치사항이 모두 비어 있으면 그 날 기록을 지운다. */
export async function PUT(request: NextRequest) {
  const auth = await authorize(request, { editDenied: '액분석 기록을 저장할 권한이 없습니다.' })
  if ('response' in auth) return auth.response
  const body = await request.json().catch(() => null)
  const floor = Number(body?.floor)
  const lineNo = Number(body?.lineNo)
  const date = body?.date
  if (!isLiquidFloor(floor) || !(await isLiquidLine(floor, lineNo)) || !isIsoDate(date)) {
    return apiError('층·라인·날짜가 올바르지 않습니다.', 400)
  }

  if (!canOperateFloor(auth.user, floor)) return apiError(`${floor}층 담당만 ${floor}층 액분석을 기록할 수 있습니다.`, 403)

  const items = (await listRecords<LiquidItem>(LIQUID_ITEMS_COLLECTION)).filter(
    (item) => item.floor === floor && item.lineNo === lineNo,
  )
  const raw = (body?.entries ?? {}) as Record<string, { input?: unknown; confirm?: unknown }>
  const inputs = Object.fromEntries(items.map((item) => [item.id, toNumberOrNull(raw[item.id]?.input)]))

  const id = resultId(floor, lineNo, date)
  const previous = (await listRecords<LiquidResult>(LIQUID_RESULTS_COLLECTION)).find((row) => row.id === id)?.entries
  const entries: Record<string, LiquidEntry> = {}
  for (const item of items) {
    const input = inputs[item.id]
    const confirm = typeof raw[item.id]?.confirm === 'string' ? (raw[item.id].confirm as string).trim().slice(0, 40) : ''
    if (input === null && !confirm) continue
    const value = input
    entries[item.id] = { value, judge: judgeValue(value, item), refill: refillText(value, item), confirm }
    // 임시 값을 그대로 둔 칸은 표시가 남는다.
    if (value !== null && previous?.[item.id]?.sample && previous[item.id].value === value) entries[item.id].sample = true
    // 분석값을 그대로 두면 보충 후 재분석 값도 남는다.
    const after = previous?.[item.id]?.after
    if (value !== null && after !== undefined && previous?.[item.id]?.value === value) entries[item.id].after = after
  }

  if (Object.keys(entries).length === 0) {
    await deleteRecord<LiquidResult>(LIQUID_RESULTS_COLLECTION, id)
    return NextResponse.json({ data: null })
  }
  // 규격(관리범위) 이탈 알림: 이번에 새로 벗어났거나 값이 바뀐 채 벗어난 칸만. 임시(sample) 값은 빼고.
  const outLines = items.flatMap((item) => {
    const entry = entries[item.id]
    if (!entry || entry.value === null || entry.sample || (entry.judge !== 'low' && entry.judge !== 'high')) return []
    if (previous?.[item.id]?.value === entry.value) return []
    return [specLine(item.name, entry.value, item.min, item.max, item.unit)]
  })
  const saved = await putRecord<LiquidResult>(LIQUID_RESULTS_COLLECTION, {
    id,
    floor,
    lineNo,
    date,
    entries,
    updatedBy: auth.user.displayName,
    updatedAt: new Date().toISOString(),
  })
  await notifySpecOut({ kind: '액분석', floor, where: `${liquidLineName(floor, await liquidLinesOf(floor), lineNo)} · ${date}`, lines: outLines, by: auth.user.displayName })
  return NextResponse.json({ data: saved })
}
