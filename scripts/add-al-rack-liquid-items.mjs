/**
 * 3층 알루미늄 랙 라인(lineNo 3)의 액분석 항목을 넣는다. 관리계획서 V050-00193A (넥스플러스 BUSBAR NEG/POS) 의 농도 기준.
 * 보충 기준 칸은 비워 둔다: 기록시트의 '보충기준' 은 관리범위 중간값으로 나오고, 관리범위 밑이면 그 값까지 보충량을 계산한다.
 * 액용량은 아직 모르므로 비운다. 이미 그 라인에 항목이 있으면 아무것도 하지 않는다.
 *
 *   node scripts/add-al-rack-liquid-items.mjs [--dry-run]
 */
import fs from 'fs'
import path from 'path'
import { randomUUID } from 'crypto'
import { fileURLToPath } from 'url'
import pg from 'pg'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const COLLECTION = 'liquidAnalysisItems'
const FLOOR = 3
const LINE = 3
const NOTE = '관리계획서 V050-00193A 기준 / 액용량 입력 필요'
const dryRun = process.argv.includes('--dry-run')

// [공정, 약품명, 단위, 하한, 상한]  공정 '' = 전·후처리
const ITEMS = [
  ['', '침적탈지', 'g/L', 50, 60],
  ['', '전해탈지', 'g/L', 50, 60],
  ['', '에칭', 'g/L', 10, 20],
  ['', '디스먼트', 'g/L', 40, 60],
  ['', '징게이트 M981', 'g/L', 50, 75],
  ['', '징게이트 M982', 'g/L', 50, 75],
  ['Ni', '설파민산니켈', 'g/L', 500, 600],
  ['Ni', '염화니켈', 'g/L', 10, 20],
  ['Ni', '붕산', 'g/L', 40, 50],
  ['Ni', 'pH', '', 3.5, 5.5],
  ['Sn', 'Tin', 'g/L', 50, 90],
  ['Sn', 'Acid', 'g/L', 80, 200],
  ['', '후처리', '%', 10, 30],
]

const env = Object.fromEntries(fs.readFileSync(path.join(root, '.env.local'), 'utf8').split('\n')
  .map((line) => line.match(/^([A-Z0-9_]+)=(.*)$/)).filter(Boolean)
  .map((match) => [match[1], match[2].trim().replace(/^(['"])(.*)\1$/, '$2')]))
const db = new pg.Client({ connectionString: env.DATABASE_URL })
await db.connect()
try {
  const { rows } = await db.query(
    `SELECT count(*)::int AS n FROM records WHERE collection = $1 AND (data->>'floor')::int = $2 AND (data->>'lineNo')::int = $3`,
    [COLLECTION, FLOOR, LINE],
  )
  if (rows[0].n > 0) {
    console.log(`이미 항목 ${rows[0].n}개가 있어 넣지 않습니다.`)
  } else {
    console.log(`${FLOOR}층 라인 ${LINE} 항목 ${ITEMS.length}개${dryRun ? ' (시험 실행)' : ''}`)
    if (!dryRun) {
      await db.query('BEGIN')
      await db.query('INSERT INTO collection_versions (name) VALUES ($1) ON CONFLICT DO NOTHING', [COLLECTION])
      await db.query('UPDATE collection_versions SET version = version + 1 WHERE name = $1', [COLLECTION])
      for (const [index, [process, name, unit, min, max]] of ITEMS.entries()) {
        const item = { id: randomUUID(), floor: FLOOR, lineNo: LINE, order: index + 1, process, name, unit, min, max, refillMin: null, refillMax: null, volume: null, note: NOTE }
        await db.query(
          `INSERT INTO records (collection, id, position, data)
           VALUES ($1, $2, (SELECT coalesce(max(position), 0) + 1 FROM records WHERE collection = $1), $3)`,
          [COLLECTION, item.id, JSON.stringify(item)],
        )
      }
      await db.query('COMMIT')
    }
    for (const [process, name, unit, min, max] of ITEMS) console.log(`  ${process || '전·후처리'} · ${name} ${min}~${max} ${unit} (보충기준 ${(min + max) / 2})`)
  }
} catch (error) {
  await db.query('ROLLBACK').catch(() => undefined)
  throw error
} finally {
  await db.end()
}
