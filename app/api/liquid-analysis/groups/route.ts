import { NextRequest, NextResponse } from 'next/server'
import { apiError, authorize } from '@/lib/api-helpers'
import { deleteRecord, listRecords, patchRecord } from '@/lib/records'
import { LIQUID_ITEMS_COLLECTION, isLiquidFloor, toNumberOrNull, type LiquidItem } from '@/lib/liquid-analysis'
import { isLiquidLine } from '@/lib/liquid-lines'

export const dynamic = 'force-dynamic'

const DENIED = '액분석 항목은 관리자만 고칠 수 있습니다.'

function splitName(name: string) {
  const match = name.match(/^(.*?)\s*\(([^)]*)\)\s*$/)
  return match ? { base: match[1], tank: match[2] } : { base: name, tank: '' }
}

const groupKeyOf = (item: Pick<LiquidItem, 'process' | 'name'>) => `${item.process}|${splitName(item.name).tank}`

function normalizeTank(value: unknown) {
  const text = typeof value === 'string' ? value.trim().slice(0, 10) : ''
  const digits = text.match(/^#?\s*(\d+)\s*#?$/)
  return digits ? `${digits[1]}#` : text
}

async function lineItems(floor: number, lineNo: number) {
  return (await listRecords<LiquidItem>(LIQUID_ITEMS_COLLECTION))
    .filter((item) => item.floor === floor && item.lineNo === lineNo)
    .sort((a, b) => a.order - b.order)
}

async function authorizeLine(request: NextRequest) {
  const auth = await authorize(request, { editDenied: DENIED })
  if ('response' in auth) return { response: auth.response }
  if (auth.user.role !== 'admin') return { response: apiError(DENIED, 403) }
  const body = await request.json().catch(() => null)
  const floor = Number(body?.floor)
  const lineNo = Number(body?.lineNo)
  if (!isLiquidFloor(floor) || !(await isLiquidLine(floor, lineNo))) return { response: apiError('층·라인이 올바르지 않습니다.', 400) }
  return { body, floor, lineNo }
}

export async function PUT(request: NextRequest) {
  const checked = await authorizeLine(request)
  if ('response' in checked) return checked.response
  const { body, floor, lineNo } = checked
  if (!Array.isArray(body?.groups)) return apiError('묶음 목록이 없습니다.', 400)

  type Change = { process: string; tank: string; volume?: number | null }
  const changes = new Map<string, Change>()
  for (const raw of body.groups as Record<string, unknown>[]) {
    const key = typeof raw?.key === 'string' ? raw.key : ''
    if (!key || changes.has(key)) continue
    const change: Change = {
      process: typeof raw.process === 'string' ? raw.process.trim().slice(0, 20) : '',
      tank: normalizeTank(raw.tank),
    }
    if ('volume' in raw) {
      const volume = toNumberOrNull(raw.volume)
      if (volume !== null && volume < 0) return apiError('액용량은 0 이상이어야 합니다.', 400)
      change.volume = volume
    }
    changes.set(key, change)
  }

  const items = await lineItems(floor, lineNo)
  const rank = new Map([...changes.keys()].map((key, index) => [key, index]))
  const ordered = [...items].sort((a, b) =>
    (rank.get(groupKeyOf(a)) ?? Infinity) - (rank.get(groupKeyOf(b)) ?? Infinity) || a.order - b.order)

  let updated = 0
  for (const [index, item] of ordered.entries()) {
    const change = changes.get(groupKeyOf(item))
    const patch: Partial<LiquidItem> = { order: index + 1 }
    if (change) {
      const { base } = splitName(item.name)
      patch.process = change.process
      patch.name = change.tank ? `${base} (${change.tank})` : base
      if (change.volume !== undefined) patch.volume = change.volume
    }
    const differs = Object.entries(patch).some(([key, value]) => item[key as keyof LiquidItem] !== value)
    if (!differs) continue
    await patchRecord<LiquidItem>(LIQUID_ITEMS_COLLECTION, item.id, patch)
    updated += 1
  }
  return NextResponse.json({ updated })
}

export async function DELETE(request: NextRequest) {
  const checked = await authorizeLine(request)
  if ('response' in checked) return checked.response
  const { body, floor, lineNo } = checked
  const key = typeof body?.key === 'string' ? body.key : ''
  const targets = (await lineItems(floor, lineNo)).filter((item) => groupKeyOf(item) === key)
  if (!targets.length) return apiError('묶음을 찾을 수 없습니다.', 404)
  for (const item of targets) await deleteRecord<LiquidItem>(LIQUID_ITEMS_COLLECTION, item.id)
  return NextResponse.json({ deleted: targets.length })
}
