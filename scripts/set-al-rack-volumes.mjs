/**
 * 3층 알루미늄 랙(lineNo 3) 액분석 항목의 액용량(L)을 배치도 조 치수(가로×세로×조 높이, cm ÷ 1000)로 넣는다.
 * 디스머트·본달은 배치도에 2개씩 있어 위쪽 조 값을 썼다 (디스먼트 60×80×80, 징게이트=본달 50×50×80).
 *
 *   node scripts/set-al-rack-volumes.mjs [--dry-run]
 */
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import pg from 'pg'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const COLLECTION = 'liquidAnalysisItems'
const dryRun = process.argv.includes('--dry-run')
const NOTE = '관리계획서 V050-00193A 기준 / 액용량은 배치도 조 치수(조 높이 기준)로 계산'
const NOTE_PAIR = `${NOTE} / 배치도에 같은 조가 2개라 위쪽 조 값`

const cm = (w, d, h) => Math.round((w * d * h) / 100) / 10
// 약품명 → [액용량, 메모]
const VOLUMES = {
  침적탈지: [cm(60, 70, 80), NOTE],
  전해탈지: [cm(58, 36, 78), NOTE],
  에칭: [cm(60, 80, 80), NOTE],
  디스먼트: [cm(60, 80, 80), NOTE_PAIR],
  '징게이트 M981': [cm(50, 50, 80), NOTE_PAIR],
  '징게이트 M982': [cm(50, 50, 80), NOTE_PAIR],
  설파민산니켈: [cm(70, 80, 200), NOTE],
  염화니켈: [cm(70, 80, 200), NOTE],
  붕산: [cm(70, 80, 200), NOTE],
  Tin: [cm(70, 80, 200), NOTE],
  Acid: [cm(70, 80, 200), NOTE],
  후처리: [cm(97, 70, 80), NOTE],
}

const env = Object.fromEntries(fs.readFileSync(path.join(root, '.env.local'), 'utf8').split('\n')
  .map((line) => line.match(/^([A-Z0-9_]+)=(.*)$/)).filter(Boolean)
  .map((match) => [match[1], match[2].trim().replace(/^(['"])(.*)\1$/, '$2')]))
const db = new pg.Client({ connectionString: env.DATABASE_URL })
await db.connect()
try {
  const { rows } = await db.query(
    `SELECT id, data FROM records WHERE collection = $1 AND (data->>'floor')::int = 3 AND (data->>'lineNo')::int = 3 ORDER BY (data->>'order')::float`,
    [COLLECTION],
  )
  const targets = rows.filter((row) => VOLUMES[row.data.name])
  for (const row of targets) console.log(`  ${row.data.name}: ${row.data.volume ?? '-'} → ${VOLUMES[row.data.name][0]} L`)
  const missing = Object.keys(VOLUMES).filter((name) => !rows.some((row) => row.data.name === name))
  if (missing.length) console.log('못 찾은 항목:', missing.join(', '))
  if (!dryRun && targets.length) {
    await db.query('BEGIN')
    await db.query('INSERT INTO collection_versions (name) VALUES ($1) ON CONFLICT DO NOTHING', [COLLECTION])
    await db.query('UPDATE collection_versions SET version = version + 1 WHERE name = $1', [COLLECTION])
    for (const row of targets) {
      const [volume, note] = VOLUMES[row.data.name]
      await db.query('UPDATE records SET data = data || $3::jsonb WHERE collection = $1 AND id = $2', [COLLECTION, row.id, JSON.stringify({ volume, note })])
    }
    await db.query('COMMIT')
  }
  console.log(`${dryRun ? '바꿀 예정' : '바꿈'}: ${targets.length}개`)
} catch (error) {
  await db.query('ROLLBACK').catch(() => undefined)
  throw error
} finally {
  await db.end()
}
