/**
 * 교육관리시스템_우리하이피_2026.html 에서 뽑은 교육일지(journals.json)와 사진을 앱 DB·사진 저장소로 옮긴다. 한 번만 쓰는 이전 스크립트.
 *
 *   node scripts/import-edu-journals.mjs <뽑은 폴더> [--dry-run]
 *   node scripts/import-edu-journals.mjs <뽑은 폴더> --patch [--dry-run]   이미 넣은 일지에 양식 칸(EXTRA)만 덧붙인다
 *
 * - 교육일지: records 의 'edu-journals' 컬렉션 (앱의 putRecord 와 같은 방식, 컬렉션 버전도 올려 서버 캐시를 비운다)
 * - 사진: MinIO media 버킷 quality/education-journal/<일지 id>/<파일명>, stored_files 에 등록 (보기: /api/files/<id>)
 * 이미 들어간 일지(같은 id)는 건너뛰므로 여러 번 돌려도 겹치지 않는다.
 */
import fs from 'fs'
import path from 'path'
import { createHash, randomUUID } from 'crypto'
import { fileURLToPath } from 'url'
import pg from 'pg'
import { Client as MinioClient } from 'minio'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const COLLECTION = 'edu-journals'
const [seedDir, ...flags] = process.argv.slice(2)
const dryRun = flags.includes('--dry-run')
const patch = flags.includes('--patch')
if (!seedDir) throw new Error('사용법: node scripts/import-edu-journals.mjs <뽑은 폴더> [--dry-run]')

function env() {
  const values = {}
  for (const line of fs.readFileSync(path.join(root, '.env.local'), 'utf8').split('\n')) {
    const match = line.match(/^([A-Z0-9_]+)=(.*)$/)
    if (match) values[match[1]] = match[2].trim().replace(/^(['"])(.*)\1$/, '$2')
  }
  return values
}

/** 원본 일지의 양식용 칸 (산업안전보건교육일지 · 교육일지 첨부 양식). 처음 이전 때 빠뜨려 --patch 로 덧붙인다. */
const EXTRA = ['flag', 'writer', 'kind', 'kindEtc', 'cnt', 'reason', 'conductors', 'special']
function extraOf(journal) {
  const out = {}
  for (const key of EXTRA) if (journal[key] !== undefined) out[key] = journal[key]
  // 원본 HTML 은 열 때 모든 일지를 첨부 양식(ed)으로 바꾸고 원래 양식을 formOld 에 남긴다. 같게 맞춘다.
  out.form = 'ed'
  out.formOld = journal.form || 'rec'
  return out
}

const MIME = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png' }
const str = (value) => (value == null ? '' : String(value))

const config = env()
const journals = JSON.parse(fs.readFileSync(path.join(seedDir, 'journals.json'), 'utf8'))
const db = new pg.Client({ connectionString: config.DATABASE_URL })
const minio = new MinioClient({
  endPoint: config.MINIO_ENDPOINT || '192.168.0.210',
  port: Number(config.MINIO_PORT || 9000),
  useSSL: config.MINIO_USE_SSL === 'true',
  accessKey: config.MINIO_ACCESS_KEY,
  secretKey: config.MINIO_SECRET_KEY,
})
const bucket = config.MINIO_MEDIA_BUCKET || 'woorihip-media'

await db.connect()
try {
  if (!(await minio.bucketExists(bucket))) throw new Error(`사진 버킷이 없습니다: ${bucket}`)
  const { rows: existing } = await db.query('SELECT id FROM records WHERE collection = $1', [COLLECTION])
  const have = new Set(existing.map((row) => row.id))
  if (patch) {
    const targets = journals.filter((journal) => have.has(journal.id))
    console.log(`양식 칸 덧붙이기: ${targets.length}건${dryRun ? ' · 시험 실행' : ''}`)
    if (!dryRun) {
      await db.query('BEGIN')
      await db.query('INSERT INTO collection_versions (name) VALUES ($1) ON CONFLICT DO NOTHING', [COLLECTION])
      await db.query('UPDATE collection_versions SET version = version + 1 WHERE name = $1', [COLLECTION])
      for (const journal of targets) {
        await db.query('UPDATE records SET data = data || $3::jsonb WHERE collection = $1 AND id = $2', [COLLECTION, journal.id, JSON.stringify(extraOf(journal))])
      }
      await db.query('COMMIT')
    }
    console.log('끝')
    process.exit(0)
  }
  const todo = journals.filter((journal) => !have.has(journal.id))
  console.log(`교육일지 ${journals.length}건 중 새로 넣을 것 ${todo.length}건 (이미 있음 ${journals.length - todo.length}건)${dryRun ? ' · 시험 실행' : ''}`)

  let photos = 0
  for (const journal of todo) {
    const images = []
    for (const image of journal.images) {
      const buffer = fs.readFileSync(path.join(seedDir, image.file))
      const ext = image.file.split('.').pop().toLowerCase()
      const objectKey = `quality/education-journal/${journal.id}/${image.file}`
      const fileId = randomUUID()
      if (!dryRun) {
        await minio.putObject(bucket, objectKey, buffer, buffer.length, { 'Content-Type': MIME[ext] ?? 'application/octet-stream' })
        await db.query(
          `INSERT INTO stored_files (id, bucket_scope, object_key, domain, category, owner_type, owner_id, original_name, mime, size_bytes, sha256, meta, uploaded_by_name)
           VALUES ($1, 'media', $2, 'quality', 'education-photo', 'edu-journal', $3, $4, $5, $6, $7, $8, '교육관리 이전')`,
          [fileId, objectKey, journal.id, image.file, MIME[ext] ?? null, buffer.length, createHash('sha256').update(buffer).digest('hex'), JSON.stringify({ caption: image.cap })],
        )
      }
      images.push({ fileId, caption: str(image.cap), page: Number(image.page) || 0 })
      photos += 1
    }

    const record = {
      id: journal.id,
      cat: journal.cat || 'general',
      no: str(journal.no),
      type: str(journal.type),
      subject: str(journal.subject),
      instType: str(journal.instType),
      inst: str(journal.inst),
      date: str(journal.date),
      dateEnd: str(journal.dateEnd),
      time: str(journal.time),
      hours: journal.hours === '' || journal.hours == null ? null : Number(journal.hours),
      attend: str(journal.attend),
      target: str(journal.target),
      prep: str(journal.prep),
      place: str(journal.place),
      pages: Array.isArray(journal.pages) ? journal.pages.map(str) : [],
      participants: str(journal.participants),
      evalTxt: str(journal.evalTxt),
      suggest: str(journal.suggest),
      images,
      ...extraOf(journal),
      sourceFile: str(journal.src),
      createdAt: new Date().toISOString(),
      createdBy: '교육관리 이전',
    }
    if (!dryRun) {
      await db.query('BEGIN')
      await db.query('INSERT INTO collection_versions (name) VALUES ($1) ON CONFLICT DO NOTHING', [COLLECTION])
      await db.query('UPDATE collection_versions SET version = version + 1 WHERE name = $1', [COLLECTION])
      await db.query(
        `INSERT INTO records (collection, id, position, data)
         VALUES ($1, $2, (SELECT coalesce(max(position), 0) + 1 FROM records WHERE collection = $1), $3)`,
        [COLLECTION, record.id, JSON.stringify(record)],
      )
      await db.query('COMMIT')
    }
  }
  console.log(`${dryRun ? '넣을 예정' : '넣음'}: 교육일지 ${todo.length}건 · 사진 ${photos}장`)
} catch (error) {
  await db.query('ROLLBACK').catch(() => undefined)
  throw error
} finally {
  await db.end()
}
