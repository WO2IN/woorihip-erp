import type { PoolClient } from 'pg'
import { query, transaction } from './db'
import { recordsReady } from './records'
import { METALS, readMetals, splitMetals } from './plating'

/**
 * 선택 목록(업체·품목·재질 …)의 이름을 고칠 때 기존 기록의 값도 함께 바꾼다.
 * fields 에 있는 칸의 값이 이름과 똑같을 때만 바꾼다. 작업 기록·알림(지난 일)과 파일 경로·파일명은 그대로 둔다.
 */
interface Target {
  /** 기록에서 이 값이 저장되는 칸 이름 (안쪽에 있어도 찾는다) */
  fields: string[]
  /** 도금 정보 CSV 에서 함께 바꿀 열 */
  csvColumn?: number
}

export const RENAME_TARGETS: Record<string, Target> = {
  companies: { fields: ['company', 'partner', 'occurrenceCompany', 'customerCompany', 'customer'], csvColumn: 0 },
  // answers·options: 공정점검에서 품목을 골라 적는 칸
  products: { fields: ['product', 'partNo', 'spec', 'answers', 'options'], csvColumn: 1 },
  materials: { fields: ['material'], csvColumn: 2 },
  specifications: { fields: ['specification', 'platingSpec'] },
  'shipment-categories': { fields: ['shipmentCategory'] },
}

const SKIP = ['auditLogs', 'notifications']

/** 바뀐 것이 있으면 새 값을, 없으면 같은 객체를 돌려준다. */
function replace(value: unknown, fields: string[], from: string, to: string, inField: boolean): unknown {
  if (typeof value === 'string') return inField && value.trim() === from ? to : value
  if (!value || typeof value !== 'object') return value
  let changed = false
  const entries = Object.entries(value).map(([key, item]) => {
    // 배열과 answers 안의 값은 바깥 칸 이름을 이어받는다
    const next = replace(item, fields, from, to, Array.isArray(value) ? inField : fields.includes(key) || key === 'answers' && fields.includes('answers') || inField)
    if (next !== item) changed = true
    return [key, next] as const
  })
  if (!changed) return value
  return Array.isArray(value) ? entries.map(([, item]) => item) : Object.fromEntries(entries)
}

async function findChanges(run: (sql: string, params: unknown[]) => Promise<{ collection: string; id: string; data: unknown }[]>, name: string, from: string, to: string, lock: boolean) {
  const { fields } = RENAME_TARGETS[name]
  // JSON 글자로 먼저 걸러 읽을 행을 줄인다
  const needle = JSON.stringify(from).slice(1, -1).replace(/[\\%_]/g, '\\$&')
  const rows = await run(
    `SELECT collection, id, data FROM records WHERE collection <> ALL($1::text[]) AND data::text LIKE $2${lock ? ' FOR UPDATE' : ''}`,
    [SKIP, `%${needle}%`],
  )
  return rows.flatMap((row) => {
    const next = replace(row.data, fields, from, to, false)
    return next === row.data ? [] : [{ ...row, data: next }]
  })
}

const csvCell = (value: string) => (/[",]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value)

function renameInCsv(csv: string, column: number, from: string, to: string) {
  return csv
    .split('\n')
    .map((line, index) => {
      if (index === 0) return line
      const cells = line.match(/("(?:[^"]|"")*"|[^,]*)(,|$)/g)?.map((cell) => cell.replace(/,$/, '')) ?? []
      const current = cells[column]?.replace(/^"(.*)"$/, '$1').replace(/""/g, '"')
      if (current?.trim() !== from) return line
      const values = line.split(/,(?=(?:[^"]*"[^"]*")*[^"]*$)/)
      values[column] = csvCell(to)
      return values.join(',')
    })
    .join('\n')
}

/** 도금 정보에서 금속 칸을 합친 사양이 from 인 줄만 to 로 바꾼다 */
function renameSpecificationInCsv(csv: string, from: string, to: string) {
  const split = (line: string) => line.split(/,(?=(?:[^"]*"[^"]*")*[^"]*$)/)
  const unquote = (cell: string) => cell.replace(/^"(.*)"$/, '$1').replace(/""/g, '"')
  const [first = '', ...lines] = csv.split('\n')
  const header = split(first).map(unquote)
  const split4 = header.includes('주석도금')
  return [first, ...lines.map((line) => {
    if (!line) return line
    const cells = split(line)
    const metals = readMetals(header, cells.map(unquote))
    if (METALS.map((metal) => metals[metal]).filter(Boolean).join(' / ') !== from) return line
    const next = splitMetals('', to)
    const values = split4
      ? [next.nickel, next.tin, next.silver, next.gold]
      : [[next.gold, next.silver, next.tin].filter(Boolean).join(' / '), next.nickel]
    cells.splice(3, values.length, ...values.map(csvCell))
    return cells.join(',')
  })].join('\n')
}

async function apply(client: PoolClient, name: string, from: string, to: string) {
  const changes = await findChanges(async (sql, params) => (await client.query(sql, params)).rows, name, from, to, true)
  for (const row of changes) {
    await client.query('UPDATE records SET data = $3 WHERE collection = $1 AND id = $2', [row.collection, row.id, JSON.stringify(row.data)])
  }
  for (const collection of new Set(changes.map((row) => row.collection))) {
    // 버전을 올려 서버 캐시를 버리게 한다
    await client.query(
      'INSERT INTO collection_versions (name, version) VALUES ($1, 1) ON CONFLICT (name) DO UPDATE SET version = collection_versions.version + 1',
      [collection],
    )
  }
  if (name === 'companies') await client.query('UPDATE stored_files SET company = $2 WHERE company = $1', [from, to])
  if (name === 'products') await client.query('UPDATE stored_files SET product = $2 WHERE product = $1', [from, to])

  const { csvColumn } = RENAME_TARGETS[name]
  const { rows: settings } = await client.query<{ key: string; value: unknown }>(
    "SELECT key, value FROM settings WHERE key = ANY($1::text[]) FOR UPDATE",
    [[`config:${name}`, 'platingInfoCsv', 'customer-audits']],
  )
  for (const { key, value } of settings) {
    let next = value
    if (key === `config:${name}` && Array.isArray(value)) next = value.map((item) => (item === from ? to : item))
    if (key === 'platingInfoCsv' && typeof value === 'string' && csvColumn !== undefined) next = renameInCsv(value, csvColumn, from, to)
    if (key === 'platingInfoCsv' && typeof value === 'string' && name === 'specifications') next = renameSpecificationInCsv(value, from, to)
    if (key === 'customer-audits' && name === 'companies') next = replace(value, ['company'], from, to, false)
    if (next !== value) await client.query('UPDATE settings SET value = $2, updated_at = now() WHERE key = $1', [key, JSON.stringify(next)])
  }
  return changes.length
}

class Preview extends Error {
  constructor(readonly count: number) {
    super('preview')
  }
}

/** 이름을 모든 기록에서 바꾸고 바뀐 기록 수를 돌려준다. dryRun 이면 세기만 하고 되돌린다. */
export async function renameConfigValue(name: string, from: string, to: string, dryRun: boolean) {
  await recordsReady()
  try {
    return await transaction(async (client) => {
      const count = await apply(client, name, from, to)
      if (dryRun) throw new Preview(count)
      return count
    })
  } catch (error) {
    if (error instanceof Preview) return error.count
    throw error
  }
}

const USAGE_LABELS: Record<string, string> = {
  metadata: '문서',
  inventory: '재고 입출고',
  floor3WorkLogs: '3층 작업일지',
  processChecks: '공정점검',
  processTemplates: '공정점검 양식',
  drawings: '도면',
  'lot-cards': 'LOT 이력카드',
  'incoming-inspections': '수입검사 성적서',
  'outgoing-reports': '출하성적서',
  'trace-barcodes': '바코드',
  customerNonconformities: '부적합',
  processNonconformities: '부적합',
  incomingNonconformities: '부적합',
}

/** 선택 목록의 값이 쓰인 기록 수를 종류별로 센다. */
export async function countUsage(name: string, value: string) {
  if (!RENAME_TARGETS[name]) return []
  await recordsReady()
  const rows = await findChanges((sql, params) => query(sql, params), name, value, `${value} `, false)
  const totals = new Map<string, number>()
  for (const row of rows) {
    const label = USAGE_LABELS[row.collection] ?? '기타'
    totals.set(label, (totals.get(label) ?? 0) + 1)
  }
  return [...totals].map(([label, count]) => ({ label, count })).sort((a, b) => b.count - a.count)
}
