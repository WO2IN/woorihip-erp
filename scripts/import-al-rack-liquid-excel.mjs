/**
 * '3층 알루미늄.xlsx'(월별 시트) 의 액분석 값을 3층 알루미늄 랙(lineNo 3) 기록으로 넣는다. 기간: FROM ~ TO.
 * 엑셀에 없는 2# 조(징게이트 M981·M982, Tin·Acid)는 같은 날 1# 값의 ±2.5% 안에서 비슷한 값을 만든다(날짜·항목마다 고정).
 * 엑셀에 열이 없는 후처리는 줄었다가 보충하는 톱니 모양으로 만든다(10~30 이면 21.4 → 하루 0.2~0.4 감소 → 18.6 밑이면 21.6 근처로). 값은 모두 소수 첫째 자리까지.
 * 판정·보충량은 앱과 같은 방식(관리범위 · 보충 기준 없으면 관리범위 중간값까지)으로 계산해 저장한다.
 * 그 날짜에 이미 기록이 있으면 덮어쓴다.
 *
 *   node scripts/import-al-rack-liquid-excel.mjs "3층 알루미늄.xlsx" [--dry-run]
 */
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import pg from 'pg'
import ExcelJS from 'exceljs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const FLOOR = 3
const LINE = 3
const FROM = '2026-09-01'
const TO = '2026-12-07'
const AUTHOR = '3층 알루미늄.xlsx 이전'
const [file, ...flags] = process.argv.slice(2)
const dryRun = flags.includes('--dry-run')
if (!file) throw new Error('엑셀 파일 경로를 주세요.')

// 엑셀 열 번호(1=A) → 항목 이름
const COLUMNS = {
  3: '침적탈지', 4: '전해탈지', 5: '에칭', 6: '디스먼트 (1#)',
  7: '징게이트 M981 (1#)', 8: '징게이트 M982 (1#)',
  9: 'pH', 10: '설파민산니켈', 11: '염화니켈', 12: '붕산',
  13: 'Tin (1#)', 14: 'Acid (1#)', 15: '디스먼트 (2#)',
}
// 엑셀에 없는 2# 조: 1# 값을 따라 만든다
const MIRROR = { '징게이트 M981 (2#)': '징게이트 M981 (1#)', '징게이트 M982 (2#)': '징게이트 M982 (1#)', 'Tin (2#)': 'Tin (1#)', 'Acid (2#)': 'Acid (1#)' }
const WOBBLE = 0.025
// 엑셀에 없는 항목: 실제 액처럼 하루에 조금씩 줄다가 보충선 밑이면 보충해 다시 오른다(톱니). 관리범위 폭에 대한 비율.
const GENERATE = ['후처리']
const SAW = { start: 0.57, refillBelow: 0.43, refillTo: 0.58, dropMin: 0.01, dropMax: 0.02 }

const round = (value, digits = 1) => Math.round(value * 10 ** digits) / 10 ** digits
/** 날짜·항목마다 늘 같은 -1~1 값 */
function noise(key) {
  let hash = 2166136261
  for (const char of key) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619)
  return ((hash >>> 0) / 4294967295) * 2 - 1
}
const cellNumber = (cell) => {
  const value = cell.value && typeof cell.value === 'object' ? cell.value.result : cell.value
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}
const cellDate = (cell) => {
  const value = cell.value && typeof cell.value === 'object' && !(cell.value instanceof Date) ? cell.value.result : cell.value
  return value instanceof Date ? value.toISOString().slice(0, 10) : null
}

// 앱(lib/liquid-analysis.ts)과 같은 계산
function judge(value, item) {
  const { min, max, refillMin = null, refillMax = null } = item
  if (min !== null && value < min) return 'low'
  if (max !== null && value > max) return 'high'
  if (refillMin !== null && value < refillMin) return 'refill'
  if (refillMax !== null && value > refillMax) return 'dilute'
  return 'pass'
}
function refillText(value, item) {
  const low = item.refillMin ?? item.min
  if (low === null || low === undefined) return ''
  const high = item.refillMin != null ? item.refillMax ?? low : item.max ?? low
  const target = Number(((low + high) / 2).toFixed(4))
  if (value >= low || !item.volume) return ''
  return `${(((target - value) * item.volume) / 1000).toFixed(2)} L`
}

const env = Object.fromEntries(fs.readFileSync(path.join(root, '.env.local'), 'utf8').split('\n')
  .map((line) => line.match(/^([A-Z0-9_]+)=(.*)$/)).filter(Boolean)
  .map((match) => [match[1], match[2].trim().replace(/^(['"])(.*)\1$/, '$2')]))
const db = new pg.Client({ connectionString: env.DATABASE_URL })
await db.connect()
try {
  const items = (await db.query(
    `SELECT data FROM records WHERE collection = 'liquidAnalysisItems' AND (data->>'floor')::int = $1 AND (data->>'lineNo')::int = $2`,
    [FLOOR, LINE],
  )).rows.map((row) => row.data)
  const byName = new Map(items.map((item) => [item.name, item]))
  for (const name of [...Object.values(COLUMNS), ...Object.keys(MIRROR), ...GENERATE]) if (!byName.has(name)) throw new Error(`항목이 없습니다: ${name}`)

  const workbook = new ExcelJS.Workbook()
  await workbook.xlsx.readFile(file)
  const days = new Map()
  for (const sheet of workbook.worksheets) {
    sheet.eachRow((row) => {
      const date = cellDate(row.getCell(2))
      if (!date || date < FROM || date > TO) return
      const values = {}
      for (const [column, name] of Object.entries(COLUMNS)) {
        const value = cellNumber(row.getCell(Number(column)))
        if (value !== null) values[name] = round(value)
      }
      if (Object.keys(values).length) days.set(date, values)
    })
  }

  // 생성 항목의 직전 값 (날짜순으로 이어 간다)
  const last = new Map()
  const now = new Date().toISOString()
  const records = []
  const counts = { excel: 0, made: 0, out: [] }
  for (const [date, values] of [...days].sort(([a], [b]) => a.localeCompare(b))) {
    for (const [target, source] of Object.entries(MIRROR)) {
      if (values[source] === undefined) continue
      const item = byName.get(target)
      let value = round(values[source] * (1 + noise(`${date}|${target}`) * WOBBLE))
      if (item.min !== null) value = Math.max(item.min, value)
      if (item.max !== null) value = Math.min(item.max, value)
      values[target] = value
      counts.made += 1
    }
    for (const name of GENERATE) {
      const item = byName.get(name)
      if (item.min === null || item.max === null) continue
      const span = item.max - item.min
      const at = (ratio) => item.min + span * ratio
      const shake = noise(`${date}|${name}`)
      let value = last.has(name)
        ? last.get(name) - span * (SAW.dropMin + ((shake + 1) / 2) * (SAW.dropMax - SAW.dropMin))
        : at(SAW.start)
      if (value < at(SAW.refillBelow)) value = at(SAW.refillTo) + shake * span * 0.005
      last.set(name, value)
      values[name] = round(value)
      counts.made += 1
    }
    const entries = {}
    for (const [name, value] of Object.entries(values)) {
      const item = byName.get(name)
      const result = judge(value, item)
      if (result !== 'pass') counts.out.push(`${date} ${name} ${value} (${result})`)
      entries[item.id] = { value, judge: result, refill: refillText(value, item), confirm: '' }
      if (!MIRROR[name] && !GENERATE.includes(name)) counts.excel += 1
    }
    records.push({ id: `${FLOOR}-${LINE}-${date}`, floor: FLOOR, lineNo: LINE, date, entries, updatedBy: AUTHOR, updatedAt: now })
  }

  console.log(`날짜 ${records.length}일 (${records[0]?.date} ~ ${records.at(-1)?.date}) · 엑셀 값 ${counts.excel}개 · 만든 값(2# · 후처리) ${counts.made}개`)
  console.log(`관리범위 밖: ${counts.out.length ? counts.out.join(', ') : '없음'}`)
  if (!dryRun) {
    await db.query('BEGIN')
    await db.query(`INSERT INTO collection_versions (name) VALUES ('liquidAnalysisResults') ON CONFLICT DO NOTHING`)
    await db.query(`UPDATE collection_versions SET version = version + 1 WHERE name = 'liquidAnalysisResults'`)
    for (const record of records) {
      await db.query(
        `INSERT INTO records (collection, id, position, data)
         VALUES ('liquidAnalysisResults', $1, (SELECT coalesce(max(position), 0) + 1 FROM records WHERE collection = 'liquidAnalysisResults'), $2)
         ON CONFLICT (collection, id) DO UPDATE SET data = EXCLUDED.data`,
        [record.id, JSON.stringify(record)],
      )
    }
    await db.query('COMMIT')
    console.log('넣었습니다.')
  }
} catch (error) {
  await db.query('ROLLBACK').catch(() => undefined)
  throw error
} finally {
  await db.end()
}
