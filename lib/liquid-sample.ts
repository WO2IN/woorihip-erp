import { getSetting, deleteRecord, listRecords, putRecord, setSetting } from '@/lib/records'
import { shiftIsoDate } from '@/lib/date-nav'
import {
  LIQUID_ITEMS_COLLECTION,
  LIQUID_RESULTS_COLLECTION,
  LIQUID_SIGNS_COLLECTION,
  judgeValue,
  refillText,
  resultId,
  toNumberOrNull,
  valueText,
  type LiquidFloor,
  type LiquidItem,
  type LiquidResult,
  type LiquidSignRecord,
} from '@/lib/liquid-analysis'

// 시연·테스트용 임시 측정값. 만든 값에는 반드시 sample 표시를 남긴다.

/** writer: 채운 날짜의 작성자 이름 (비우면 작성자는 건드리지 않는다) */
export type LiquidAutoFill = { enabled: boolean; process: string; emptyOnly: boolean; lastDate: string; weekend?: boolean; writer?: string }

const AUTHOR = '자동채우기'
const settingKey = (floor: LiquidFloor) => `liquidAutoFill:${floor}`

/** 서버 시간대(컨테이너는 UTC)와 상관없이 한국 날짜. */
export const koreaToday = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' })

export const getAutoFill = (floor: LiquidFloor) =>
  getSetting<LiquidAutoFill>(settingKey(floor), { enabled: false, process: '', emptyOnly: true, lastDate: '' })

export const setAutoFill = (floor: LiquidFloor, value: LiquidAutoFill) => setSetting(settingKey(floor), value)

/**
 * 2025년 분석시트에서 뽑은 약품별 변화량(값 대비 %).
 * down: 하루에 줄어드는 양, jump: 보충했을 때 오르는 양. 위에서부터 이름이 처음 맞는 줄을 쓴다.
 */
const TRENDS: [RegExp, { down: number; jump: number }][] = [
  [/염산/, { down: 3.8, jump: 20 }],
  [/tin/i, { down: 0.7, jump: 17 }],
  [/acid/i, { down: 0.9, jump: 9 }],
  [/kcn/i, { down: 1.5, jump: 11 }],
  [/염화니켈/, { down: 0.95, jump: 10 }],
  [/붕산/, { down: 1, jump: 9 }],
  [/황산니켈|파민산/, { down: 0.7, jump: 7.5 }],
]
const OTHER_TREND = { down: 1.1, jump: 12 }
/**
 * pH 는 3.9~4.3 사이 톱니. 2025년 분석시트의 pH 는 하루 0.027 정도(0.015~0.055) 내려가고,
 * 보충하면 0.26 정도(0.20~0.38) 올랐으며 12일쯤마다 보충했다. 그 흐름을 이 범위에 맞췄다.
 */
const PH_LOW = 3.9
const PH_HIGH = 4.3
const PH_DROP: [number, number] = [0.015, 0.045]
const PH_JUMP: [number, number] = [0.22, 0.36]

const between = (low: number, high: number) => low + Math.random() * (high - low)

/** 보충한 날 조치사항에 남기는 글. 재분석 값은 측정값의 after 에 둔다. (예전 글은 뒤에 값이 붙어 있다) */
const REFILL_NOTE = '보충 후 재분석'
const isRefillNote = (text: string | undefined) => !!text?.startsWith(REFILL_NOTE)
/** 그 날의 마지막 값: 보충했으면 재분석 값, 아니면 분석값. 다음 날은 이 값에서 이어 간다. */
const lastValue = (entry: LiquidResult['entries'][string]) => entry.after ?? entry.value

/**
 * 직전 값에서 조금씩 내려가고, 보충하면 크게 오르는 난수. 항상 관리범위 안이다. 기준이 없으면 null.
 * 관리범위 아래쪽 10% 밑으로 내려간 날 보충한다: value 는 보충 전 분석값, after 는 보충 후 재분석 값.
 */
function sampleValue(item: LiquidItem, previous: number | null): { value: number; after: number | null } | null {
  const { min, max } = item
  if (min === null && max === null) return null
  // 한쪽 기준만 있으면 반대쪽은 그 값의 30% 폭으로 잡는다.
  const bottom = min ?? max! * 0.7
  const top = max ?? bottom * 1.3
  const refillAt = bottom + (top - bottom) * 0.1
  const ceiling = top
  // 기준보다 한 자리 더 적는다.
  const digits = Math.max(...[bottom, top].map((n) => String(Number(n.toFixed(4))).split('.')[1]?.length ?? 0)) + 1
  const unit = 10 ** -digits
  const trend = TRENDS.find(([pattern]) => pattern.test(item.name))?.[1] ?? OTHER_TREND
  const fit = (value: number) => toNumberOrNull(valueText(Number(Math.min(top, Math.max(bottom, value)).toFixed(digits)), item.name))!

  if (/ph/i.test(item.name)) {
    const start = previous ?? between(PH_LOW + 0.1, PH_HIGH)
    const next = start - (between(...PH_DROP) + between(...PH_DROP)) / 2
    // 3.95 밑이면 절반쯤 보충하고, 3.9 밑으로는 내려가지 않게 반드시 보충한다.
    const refill = next < PH_LOW || (next < PH_LOW + 0.05 && Math.random() < 0.5)
    const measured = Math.max(next, PH_LOW)
    return { value: fit(measured), after: refill ? fit(Math.min(PH_HIGH, measured + between(...PH_JUMP))) : null }
  }

  if (previous === null) return { value: fit(between((refillAt + ceiling) / 2, ceiling)), after: null }
  const start = Math.min(top, Math.max(bottom, previous))
  const next = Math.min(start - unit, start * (1 - (trend.down / 100) * between(0.4, 1.6)))
  const value = fit(next)
  // 반올림한 값으로 정해야 판정(보충 요청)과 맞는다. 관리범위 하한에 닿으면 보충 기준과 상관없이 보충한다.
  if (value >= refillAt && next >= bottom) return { value, after: null }
  const after = Math.min(ceiling, Math.max(refillAt, next) + start * (trend.jump / 100) * between(0.8, 1.3))
  return { value, after: fit(after) }
}

/**
 * from~to 의 측정값을 만든다. 서명한 날짜는 건너뛴다.
 * emptyOnly 가 아니면 직접 입력한 값을 포함해 모두 새로 만든다.
 * writer 를 주면 값을 채운 날짜의 작성자로 적는다. emptyOnly 면 작성자가 이미 있는 날은 그대로 둔다.
 */
export async function fillSamples(floor: LiquidFloor, from: string, to: string, process: string, emptyOnly: boolean, writer = '') {
  const items = (await listRecords<LiquidItem>(LIQUID_ITEMS_COLLECTION))
    .filter((item) => item.floor === floor && (!process || item.process === process))
  const results = new Map((await listRecords<LiquidResult>(LIQUID_RESULTS_COLLECTION)).map((row) => [row.id, row]))
  const signRecords = (await listRecords<LiquidSignRecord>(LIQUID_SIGNS_COLLECTION)).filter((row) => row.floor === floor)
  const signed = new Set(signRecords.filter((row) => Object.keys(row.signs).length > 0).map((row) => row.date))
  const signOf = new Map(signRecords.map((row) => [row.date, row]))
  let count = 0
  let skipped = 0
  // 항목별 직전 값(보충한 날은 재분석 값). 시작일 전의 가장 최근 값에서 이어 간다.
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
      for (const item of items.filter((candidate) => candidate.lineNo === lineNo)) {
        const current = entries[item.id]
        if (current && current.value !== null && emptyOnly) continue
        const made = sampleValue(item, latest.get(item.id) ?? null)
        if (made === null) continue
        const { value, after } = made
        // 직접 적은 조치사항은 두고, 예전에 자동으로 적은 재분석 글만 바꾼다.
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

/** 한 층의 임시 값만 모두 지운다. 조치사항을 적은 칸은 글만 남긴다(자동으로 적은 재분석 글은 지운다). */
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

export async function sheetHasSample(floor: number, date: string) {
  return (await listRecords<LiquidResult>(LIQUID_RESULTS_COLLECTION))
    .some((row) => row.floor === floor && row.date === date && Object.values(row.entries).some((entry) => entry.sample))
}

/** 날짜가 바뀐 뒤 처음 불릴 때 오늘 것을 채운다. 서버가 꺼져 있던 지난 날짜는 채우지 않는다. */
export async function runAutoFill() {
  const today = koreaToday()
  for (const floor of [1, 2, 3] as const) {
    const setting = await getAutoFill(floor)
    if (!setting.enabled || setting.lastDate >= today) continue
    // 예전에 저장한 설정에는 weekend 가 없으며 주말을 포함한다.
    const isWeekend = [0, 6].includes(new Date(`${today}T00:00:00`).getDay())
    if (!isWeekend || setting.weekend !== false) await fillSamples(floor, today, today, setting.process, setting.emptyOnly, setting.writer ?? '')
    await setAutoFill(floor, { ...setting, lastDate: today })
  }
}
