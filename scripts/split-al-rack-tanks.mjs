/**
 * 3층 알루미늄 랙(lineNo 3): 배치도에 2개씩 있는 조(디스머트 · 본달=징게이트 · 주석도금)를 조마다 따로 관리하도록 나눈다.
 * 기존 항목은 이름 끝에 (1#) 을 붙이고(id·기록 유지), (2#) 항목을 새로 만든다. 순서는 공정 흐름대로 다시 매긴다.
 * 이미 (2#) 항목이 있으면 아무것도 하지 않는다.
 *
 *   node scripts/split-al-rack-tanks.mjs [--dry-run]
 */
import fs from 'fs'
import path from 'path'
import { randomUUID } from 'crypto'
import { fileURLToPath } from 'url'
import pg from 'pg'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const COLLECTION = 'liquidAnalysisItems'
const dryRun = process.argv.includes('--dry-run')
const NOTE = '관리계획서 V050-00193A 기준 / 액용량은 배치도 조 치수(조 높이 기준)로 계산'
const cm = (w, d, h) => Math.round((w * d * h) / 100) / 10

// 나눌 항목: 기존 이름 → [(1#) 액용량, (2#) 액용량, 배치도 설명]
const SPLIT = {
  디스먼트: [cm(60, 80, 80), cm(50, 50, 80), '디스머트 1# 60×80×80 · 2# 50×50×80'],
  '징게이트 M981': [cm(50, 50, 80), cm(60, 80, 80), '본달 1# 50×50×80 · 2# 60×80×80'],
  '징게이트 M982': [cm(50, 50, 80), cm(60, 80, 80), '본달 1# 50×50×80 · 2# 60×80×80'],
  Tin: [cm(70, 80, 200), cm(70, 80, 200), '주석도금 1#·2# 각 70×80×200'],
  Acid: [cm(70, 80, 200), cm(70, 80, 200), '주석도금 1#·2# 각 70×80×200'],
}
// 공정 흐름 순서 (이름 그대로)
const FLOW = [
  '침적탈지', '전해탈지', '에칭',
  '디스먼트 (1#)', '징게이트 M981 (1#)', '징게이트 M982 (1#)',
  '디스먼트 (2#)', '징게이트 M981 (2#)', '징게이트 M982 (2#)',
  '설파민산니켈', '염화니켈', '붕산', 'pH',
  'Tin (1#)', 'Acid (1#)', 'Tin (2#)', 'Acid (2#)',
  '후처리',
]

const env = Object.fromEntries(fs.readFileSync(path.join(root, '.env.local'), 'utf8').split('\n')
  .map((line) => line.match(/^([A-Z0-9_]+)=(.*)$/)).filter(Boolean)
  .map((match) => [match[1], match[2].trim().replace(/^(['"])(.*)\1$/, '$2')]))
const db = new pg.Client({ connectionString: env.DATABASE_URL })
await db.connect()
try {
  const { rows } = await db.query(
    `SELECT id, data FROM records WHERE collection = $1 AND (data->>'floor')::int = 3 AND (data->>'lineNo')::int = 3`,
    [COLLECTION],
  )
  if (rows.some((row) => /\(2#\)$/.test(row.data.name))) {
    console.log('이미 나눠져 있어 하지 않습니다.')
    process.exit(0)
  }
  const items = rows.map((row) => row.data)
  const created = []
  for (const item of items) {
    const split = SPLIT[item.name]
    if (!split) continue
    const [first, second, layout] = split
    const base = item.name
    Object.assign(item, { name: `${base} (1#)`, volume: first, note: `${NOTE} / ${layout}` })
    created.push({ ...item, id: randomUUID(), name: `${base} (2#)`, volume: second })
  }
  const all = [...items, ...created]
  for (const item of all) {
    const index = FLOW.indexOf(item.name)
    item.order = index >= 0 ? index + 1 : FLOW.length + item.order
  }
  all.sort((a, b) => a.order - b.order)
  for (const item of all) console.log(`  ${String(item.order).padStart(2)} ${item.process || '전·후처리'} · ${item.name} ${item.volume ?? '-'} L${created.includes(item) ? '  (새로)' : ''}`)

  if (!dryRun) {
    await db.query('BEGIN')
    await db.query('INSERT INTO collection_versions (name) VALUES ($1) ON CONFLICT DO NOTHING', [COLLECTION])
    await db.query('UPDATE collection_versions SET version = version + 1 WHERE name = $1', [COLLECTION])
    for (const item of items) {
      await db.query('UPDATE records SET data = $3::jsonb WHERE collection = $1 AND id = $2', [COLLECTION, item.id, JSON.stringify(item)])
    }
    for (const item of created) {
      await db.query(
        `INSERT INTO records (collection, id, position, data)
         VALUES ($1, $2, (SELECT coalesce(max(position), 0) + 1 FROM records WHERE collection = $1), $3)`,
        [COLLECTION, item.id, JSON.stringify(item)],
      )
    }
    await db.query('COMMIT')
  }
  console.log(`${dryRun ? '예정' : '완료'}: 이름 바꿈 ${created.length}개 · 새로 ${created.length}개 · 전체 ${all.length}개`)
} catch (error) {
  await db.query('ROLLBACK').catch(() => undefined)
  throw error
} finally {
  await db.end()
}
