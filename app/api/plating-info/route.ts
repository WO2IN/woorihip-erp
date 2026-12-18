import { NextRequest, NextResponse } from 'next/server'
import { getSetting, setSetting } from '@/lib/records'
import { normalizeProductName } from '@/lib/product-name'
import { apiError, authorize } from '@/lib/api-helpers'
import { METALS, readMetals } from '@/lib/plating'
import { readConfig, writeConfig } from '@/lib/storage'
import { findSameSpecification, normalizeSpecification } from '@/lib/specification'
import { findSameName } from '@/lib/same-name'

export type PlatingInfo = {
  company: string
  product: string
  gold: string
  nickel: string
  tin: string
  silver: string
  material: string
  fullWidth: string
  gap: string
  plateWidth: string
}

function parseCsvLine(line: string) {
  const values: string[] = []
  let value = ''
  let quoted = false

  for (let index = 0; index < line.length; index += 1) {
    const character = line[index]
    const next = line[index + 1]

    if (character === '"' && quoted && next === '"') {
      value += '"'
      index += 1
    } else if (character === '"') {
      quoted = !quoted
    } else if (character === ',' && !quoted) {
      values.push(value.trim())
      value = ''
    } else {
      value += character
    }
  }

  values.push(value.trim())
  return values
}

function escapeCsv(value: string) {
  return /[\",\n\r]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value
}

function validateRows(rows: unknown): PlatingInfo[] {
  if (!Array.isArray(rows)) throw new Error('데이터 형식이 올바르지 않습니다.')
  const seen = new Set<string>()
  return rows.map((row) => {
    if (!row || typeof row !== 'object') throw new Error('행 형식이 올바르지 않습니다.')
    const item = row as Record<string, unknown>
    const normalized = {
      company: String(item.company ?? '').trim(),
      product: normalizeProductName(String(item.product ?? '')),
      gold: String(item.gold ?? '').trim(),
      nickel: String(item.nickel ?? '').trim(),
      tin: String(item.tin ?? '').trim(),
      silver: String(item.silver ?? '').trim(),
      material: String(item.material ?? '').trim(),
      fullWidth: String(item.fullWidth ?? '').trim(),
      gap: String(item.gap ?? '').trim(),
      plateWidth: String(item.plateWidth ?? '').trim(),
    }
    if (!normalized.company || !normalized.product) throw new Error('업체명과 품목은 필수입니다.')
    const key = [normalized.company, normalized.product, normalized.material, ...METALS.map(metal => normalized[metal])].join('\u0000')
    if (seen.has(key)) throw new Error(`동일한 도금 정보가 중복됩니다: ${normalized.company} / ${normalized.product} / ${normalized.material}`)
    seen.add(key)
    return normalized
  })
}

// 업체명·품목·재질은 앞의 세 열로 고정한다 (이름 수정이 열 위치로 찾는다)
const CSV_HEADER = ['업체명', '품목', '재질', '니켈도금', '주석도금', '은도금', '금도금', '전폭', '간격', '도금폭']

async function writePlatingInfo(rows: PlatingInfo[]) {
  const csv = [
    CSV_HEADER.join(','),
    ...rows.map(row => [row.company, row.product, row.material, row.nickel, row.tin, row.silver, row.gold, row.fullWidth, row.gap, row.plateWidth].map(escapeCsv).join(',')),
  ].join('\n') + '\n'
  await setSetting('platingInfoCsv', csv)
}

async function readPlatingInfo(): Promise<PlatingInfo[]> {
  const content = await getSetting<string>('platingInfoCsv', '')

  const [first = '', ...lines] = content.split(/\r?\n/)
  const header = parseCsvLine(first)
  // 주석 열이 없으면 예전 형식(금도금·니켈도금 두 칸): 읽을 때 금속에 맞게 나눈다
  const tail = header.includes('주석도금') ? 7 : 5

  return lines
    .filter(Boolean)
    .map(parseCsvLine)
    .filter(row => row.length >= 5 && row[0] && row[1])
    .map(row => ({
      company: row[0],
      product: row[1],
      material: row[2],
      ...readMetals(header, row),
      fullWidth: row[tail] ?? '',
      gap: row[tail + 1] ?? '',
      plateWidth: row[tail + 2] ?? '',
    }))
}

/**
 * 도금 정보의 업체·품목·재질·도금사양을 기준정보 목록과 맞춘다.
 * 목록에 사실상 같은 이름이 있으면 그 이름으로 바꾸고, 없으면 목록에 등록한다.
 */
async function linkToLists(rows: PlatingInfo[]) {
  const targets = [['companies', 'company'], ['products', 'product'], ['materials', 'material']] as const
  for (const [listName, key] of targets) {
    const list = await readConfig(listName)
    const size = list.length
    for (const row of rows) {
      if (!row[key]) continue
      const found = findSameName(list, row[key])
      if (found) row[key] = found
      else list.push(row[key])
    }
    if (list.length > size) await writeConfig(listName, list)
  }
  const specifications = await readConfig('specifications')
  const size = specifications.length
  for (const row of rows) {
    const specification = normalizeSpecification(METALS.map(metal => row[metal]).filter(Boolean).join(' / '))
    if (specification && !findSameSpecification(specifications, specification)) specifications.push(specification)
  }
  if (specifications.length > size) await writeConfig('specifications', specifications)
  return rows
}

/** 금속 칸을 합친 도금사양. 순서만 다른 값이 목록에 있으면 그 표기를 쓴다. */
function specificationOf(row: PlatingInfo, list: string[]) {
  const joined = METALS.map(metal => row[metal]).filter(Boolean).join(' / ')
  return joined ? findSameSpecification(list, joined) ?? joined : ''
}

export async function PUT(request: NextRequest) {
  const auth = await authorize(request, { editDenied: '권한이 없습니다.' })
  if ('response' in auth) return auth.response
  try {
    // 이름을 맞춘 뒤에 중복을 검사해야 표기만 다른 같은 줄이 걸러진다
    const rows = validateRows(await linkToLists(validateRows(await request.json())))
    await writePlatingInfo(rows)
    return NextResponse.json({ rows })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'CSV 저장에 실패했습니다.'
    return apiError(message, 400)
  }
}

/** 업체·품목 한 줄 추가 (출하성적서 품명 칸에서 새 품목을 만들 때). 이미 있으면 그대로 둔다. */
export async function POST(request: NextRequest) {
  const auth = await authorize(request, { editDenied: '권한이 없습니다.' })
  if ('response' in auth) return auth.response
  const body = await request.json().catch(() => null) as { company?: unknown; product?: unknown } | null
  const company = String(body?.company ?? '').trim()
  const product = normalizeProductName(String(body?.product ?? ''))
  if (!company || !product) return apiError('업체명과 품목은 필수입니다.', 400)

  const rows = await readPlatingInfo()
  const existing = rows.find((row) => row.company === company && row.product === product)
  const row = existing ?? { company, product, gold: '', nickel: '', tin: '', silver: '', material: '', fullWidth: '', gap: '', plateWidth: '' }
  if (!existing) await writePlatingInfo([...rows, ...(await linkToLists([row]))])
  return NextResponse.json({ row })
}

export async function GET(request: NextRequest) {
  const auth = await authorize(request)
  if ('response' in auth) return auth.response
  try {
    const searchParams = new URL(request.url).searchParams
    const company = searchParams.get('company')?.trim()
    const product = searchParams.get('product')?.trim()

    if (!company || !product) {
      const specifications = await readConfig('specifications')
      const rows = (await readPlatingInfo()).map(item => ({ ...item, specification: specificationOf(item, specifications) }))
      return NextResponse.json({ rows })
    }

    const matches = (await readPlatingInfo()).filter(
      item => item.company === company && item.product === product
    )

    const specifications = await readConfig('specifications')
    const formattedMatches = matches.map(item => ({
      material: item.material,
      specification: specificationOf(item, specifications),
    }))

    return NextResponse.json({
      matches: formattedMatches,
      match: formattedMatches[0] ?? null,
    })
  } catch (error) {
    console.error('[v0] 도금 정보 CSV 조회 실패:', error)
    return NextResponse.json({ matches: [], error: '도금 정보를 불러오지 못했습니다.' }, { status: 500 })
  }
}
