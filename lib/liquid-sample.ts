import { getSetting, deleteRecord, listRecords, putRecord, setSetting } from '@/lib/records'
import { shiftIsoDate } from '@/lib/date-nav'
import {
  LIQUID_ITEMS_COLLECTION,
  LIQUID_RESULTS_COLLECTION,
  LIQUID_SIGNS_COLLECTION,
  judgeValue,
  refillText,
  resultId,
  splitTank,
  toNumberOrNull,
  valueText,
  type LiquidFloor,
  type LiquidItem,
  type LiquidResult,
  type LiquidSignRecord,
} from '@/lib/liquid-analysis'


export type LiquidAutoFill = { enabled: boolean; process: string; emptyOnly: boolean; lastDate: string; weekend?: boolean; writer?: string }

const AUTHOR = '자동채우기'
const settingKey = (floor: LiquidFloor) => `liquidAutoFill:${floor}`

export const koreaToday = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' })

export const getAutoFill = (floor: LiquidFloor) =>
  getSetting<LiquidAutoFill>(settingKey(floor), { enabled: false, process: '', emptyOnly: true, lastDate: '' })

export const setAutoFill = (floor: LiquidFloor, value: LiquidAutoFill) => setSetting(settingKey(floor), value)

const TRENDS: [RegExp, { down: number }][] = [
  [/염산/, { down: 3.8 }],
  [/tin/i, { down: 0.7 }],
  [/acid/i, { down: 0.9 }],
  [/kcn/i, { down: 1.5 }],
  [/염화니켈/, { down: 0.95 }],
  [/붕산/, { down: 1 }],
  [/황산니켈|파민산/, { down: 0.7 }],
]
const OTHER_TREND = { down: 1.1 }
// 보충기준은 관리범위 30% 지점. 실제로는 20% 언저리까지 떨어졌을 때 보충해서 30~35% 지점까지 올린다.
const REFILL_AT: [number, number] = [0.18, 0.22]
const REFILL_TO: [number, number] = [0.3, 0.35]
const PH_LOW = 3.9
const PH_HIGH = 4.3
const PH_DROP: [number, number] = [0.015, 0.045]
const PH_JUMP: [number, number] = [0.22, 0.36]

const between = (low: number, high: number) => low + Math.random() * (high - low)

const REFILL_NOTE = '보충 후 재분석'
const isRefillNote = (text: string | undefined) => !!text?.startsWith(REFILL_NOTE)
const lastValue = (entry: LiquidResult['entries'][string]) => entry.after ?? entry.value

// Tin·Acid 는 보충할 때 같이 넣는 약품이라 같은 조(공정·괄호 이름이 같은 것)면 같은 날 함께 오른다.
const pairKey = (item: LiquidItem) => {
  const { name, tank } = splitTank(item.name)
  return /^(tin|acid)$/i.test(name.trim()) ? `${item.process}|${tank}` : null
}

function sampleValue(item: LiquidItem, previous: number | null, forceRefill = false): { value: number; after: number | null } | null {
  const { min, max } = item
  if (min === null && max === null) return null
  const bottom = min ?? max! * 0.7
  const top = max ?? bottom * 1.3
  const refillAt = bottom + (top - bottom) * between(...REFILL_AT)
  const digits = Math.max(...[bottom, top].map((n) => String(Number(n.toFixed(4))).split('.')[1]?.length ?? 0)) + 1
  const unit = 10 ** -digits
  const trend = TRENDS.find(([pattern]) => pattern.test(item.name))?.[1] ?? OTHER_TREND
  const fit = (value: number) => toNumberOrNull(valueText(Number(Math.min(top, Math.max(bottom, value)).toFixed(digits)), item.name))!

  if (/ph/i.test(item.name)) {
    const start = previous ?? between(PH_LOW + 0.1, PH_HIGH)
    const next = start - (between(...PH_DROP) + between(...PH_DROP)) / 2
    const refill = next < PH_LOW || (next < PH_LOW + 0.05 && Math.random() < 0.5)
    const measured = Math.max(next, PH_LOW)
    return { value: fit(measured), after: refill ? fit(Math.min(PH_HIGH, measured + between(...PH_JUMP))) : null }
  }

  // 이어 갈 값이 없으면 관리범위 중간값(50%)에서 시작한다.
  if (previous === null) return { value: fit(bottom + (top - bottom) * 0.5), after: null }
  const start = Math.min(top, Math.max(bottom, previous))
  const next = Math.min(start - unit, start * (1 - (trend.down / 100) * between(0.4, 1.6)))
  const value = fit(next)
  if (!forceRefill && value >= refillAt && next >= bottom) return { value, after: null }
  const after = Math.max(bottom + (top - bottom) * between(...REFILL_TO), value + unit)
  return { value, after: fit(after) }
}

export async function fillSamples(floor: LiquidFloor, from: string, to: string, process: string, emptyOnly: boolean, writer = '') {
  const items = (await listRecords<LiquidItem>(LIQUID_ITEMS_COLLECTION))
    .filter((item) => item.floor === floor && (!process || item.process === process))
  const results = new Map((await listRecords<LiquidResult>(LIQUID_RESULTS_COLLECTION)).map((row) => [row.id, row]))
  const signRecords = (await listRecords<LiquidSignRecord>(LIQUID_SIGNS_COLLECTION)).filter((row) => row.floor === floor)
  const signed = new Set(signRecords.filter((row) => Object.keys(row.signs).length > 0).map((row) => row.date))
  const signOf = new Map(signRecords.map((row) => [row.date, row]))
  let count = 0
  let skipped = 0
  const latest = new Map<string, number>()
  const remember = (entries: LiquidResult['entries']) => {
    for (const [itemId, entry] of Object.entries(entries)) {
      const value = lastValue(entry)
      if (value !== null) latest.set(itemId, value)
    }
  }
  for (const row of [...results.values()].sort((a, b) => a.date.localeCompare(b.date))) {
    if (row.floor === floor && row.date < from) remember(row.entries)
  }
  for (let date = from; date <= to; date = shiftIsoDate(date, 1)) {
    if (signed.has(date)) {
      for (const row of results.values()) if (row.floor === floor && row.date === date) remember(row.entries)
      skipped += 1
      continue
    }
    let dayAdded = 0
    for (const lineNo of new Set(items.map((item) => item.lineNo))) {
      const id = resultId(floor, lineNo, date)
      const entries = { ...results.get(id)?.entries }
      let added = 0
      const lineItems = items.filter((candidate) => candidate.lineNo === lineNo)
        .filter((item) => !(entries[item.id] && entries[item.id].value !== null && emptyOnly))
      const made = new Map(lineItems.map((item) => [item.id, sampleValue(item, latest.get(item.id) ?? null)]))
      const refilledPairs = new Set(lineItems.filter((item) => made.get(item.id)?.after != null).map(pairKey).filter(Boolean))
      for (const item of lineItems) {
        const key = pairKey(item)
        if (key && refilledPairs.has(key) && made.get(item.id)?.after == null) made.set(item.id, sampleValue(item, latest.get(item.id) ?? null, true))
      }
      for (const item of lineItems) {
        const current = entries[item.id]
        const sample = made.get(item.id)
        if (!sample) continue
        const { value, after } = sample
        const kept = isRefillNote(current?.confirm) ? '' : current?.confirm ?? ''
        const confirm = after === null ? kept : kept || REFILL_NOTE
        entries[item.id] = {
          value, judge: judgeValue(value, item), refill: refillText(value, item), confirm, sample: true,
          ...(after === null ? {} : { after }),
        }
        added += 1
      }
      remember(entries)
      if (!added) continue
      count += added
      dayAdded += added
      await putRecord<LiquidResult>(LIQUID_RESULTS_COLLECTION, {
        id, floor, lineNo, date, entries, updatedBy: AUTHOR, updatedAt: new Date().toISOString(),
      })
    }
    const sign = signOf.get(date)
    if (writer && dayAdded && !(emptyOnly && sign?.writer) && sign?.writer !== writer) {
      await putRecord<LiquidSignRecord>(LIQUID_SIGNS_COLLECTION, { id: `${floor}-${date}`, floor, date, signs: sign?.signs ?? {}, writer })
    }
  }
  return { count, skipped }
}

export async function deleteSamples(floor: LiquidFloor) {
  let count = 0
  for (const row of await listRecords<LiquidResult>(LIQUID_RESULTS_COLLECTION)) {
    if (row.floor !== floor) continue
    const samples = Object.entries(row.entries).filter(([, entry]) => entry.sample)
    if (!samples.length) continue
    count += samples.length
    for (const [id, entry] of samples) {
      if (entry.confirm && !isRefillNote(entry.confirm)) row.entries[id] = { value: null, judge: 'none', refill: '', confirm: entry.confirm }
      else delete row.entries[id]
    }
    if (Object.keys(row.entries).length) await putRecord<LiquidResult>(LIQUID_RESULTS_COLLECTION, row)
    else await deleteRecord<LiquidResult>(LIQUID_RESULTS_COLLECTION, row.id)
  }
  return count
}

export async function runAutoFill() {
  const today = koreaToday()
  for (const floor of [1, 2, 3] as const) {
    const setting = await getAutoFill(floor)
    if (!setting.enabled || setting.lastDate >= today) continue
    const isWeekend = [0, 6].includes(new Date(`${today}T00:00:00`).getDay())
    if (!isWeekend || setting.weekend !== false) await fillSamples(floor, today, today, setting.process, setting.emptyOnly, setting.writer ?? '')
    await setAutoFill(floor, { ...setting, lastDate: today })
  }
}
