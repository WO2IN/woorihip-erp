import { NextRequest, NextResponse } from 'next/server'
import { readConfig, writeConfig, appendAuditLog } from '@/lib/storage'
import { normalizeProductName } from '@/lib/product-name'
import { normalizeSpecification } from '@/lib/specification'
import { findSameName } from '@/lib/same-name'
import { countUsage, RENAME_TARGETS, renameConfigValue } from '@/lib/config-rename'

import { readMetadata } from '@/lib/storage'
import { apiError, authorize } from '@/lib/api-helpers'

const VALID_CONFIGS = ['companies', 'document-types', 'materials', 'specifications', 'products', 'shipment-categories', 'thickness-funcs', 'defect-types', 'defect-types-hidden', 'work-defect-types', 'work-defect-types-hidden']
const CONFIG_ALIASES: Record<string, string> = {
  'shipment-category': 'shipment-categories',
}

const SAME_NAME_LISTS = ['companies', 'products', 'materials']

function normalizeConfigName(name: unknown) {
  const value = typeof name === 'string' ? name.trim() : ''
  return CONFIG_ALIASES[value] ?? value
}

const CONFIG_FIELD_MAP: Record<string, keyof import('@/lib/types').DocumentMetadata> = {
  companies: 'company',
  'document-types': 'documentType',
  materials: 'material',
  specifications: 'specification',
  products: 'product',
  'shipment-categories': 'shipmentCategory',
}

function normalizeConfigEntry(value: string): string {
  return value.trim()
}

/** 문서 메타에 실제로 쓰인 값만 사용 중으로 본다 (-, 빈값 제외) */
function isConfigValueInUse(
  metadata: import('@/lib/types').DocumentMetadata[],
  field: keyof import('@/lib/types').DocumentMetadata,
  rawValue: string,
): boolean {
  const target = normalizeConfigEntry(rawValue)
  if (!target) return false
  return metadata.some((doc) => {
    const raw = doc[field]
    if (typeof raw !== 'string') return false
    const entry = normalizeConfigEntry(raw)
    if (!entry || entry === '-') return false
    return entry === target
  })
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url)
  const name = normalizeConfigName(searchParams.get('name'))
  if (!name || !VALID_CONFIGS.includes(name)) {
    return apiError('유효하지 않은 설정 파일입니다.', 400)
  }
  const data = await readConfig(name)
  return NextResponse.json({ data })
}

export async function POST(req: NextRequest) {
  const auth = await authorize(req, { editDenied: '권한이 없습니다.' })
  if ('response' in auth) return auth.response
  const { user } = auth
  const body = await req.json().catch(() => ({}))
  const name = normalizeConfigName(body.name)
  const { value } = body

  if (!name || !VALID_CONFIGS.includes(name) || !value?.trim()) {
    return apiError('유효하지 않은 요청입니다.', 400)
  }

  const data = await readConfig(name)
  // 품목은 0.15x91 처럼 입력해도 0.15*91 로 저장한다.
  // 도금사양은 'ni 1~3' 처럼 적어도 정해진 표기로 저장한다. 이미 목록에 있는 값은 그대로 둔다(예전 표기가 두 개로 늘지 않게).
  const typed = name === 'products'
    ? normalizeProductName(value)
    : name === 'specifications' && !data.includes(value.trim())
      ? normalizeSpecification(value) ?? value.trim()
      : value.trim()
  // 업체·품목·재질은 공백·하이픈·괄호·대소문자 차이만 있으면 이미 있는 이름을 쓴다
  const trimmed = SAME_NAME_LISTS.includes(name) && !data.includes(typed) ? findSameName(data, typed) ?? typed : typed
  const existed = data.some((item) => item.trim() === trimmed)

  // 기존 값 제거 후 맨 앞으로 이동
  const updated = [
    trimmed,
    ...data.filter(v => v !== trimmed),
  ]

  await writeConfig(name, updated)
  if (!existed && body.quiet !== true) {
    await appendAuditLog({ action: 'CREATE', target: 'config', detail: `${name}: ${trimmed}`, userId: user.id, userName: user.displayName })
  }

  return NextResponse.json({ data: updated })
}

/** 문서 등록의 층별 기본값이 이 이름을 그대로 쓰므로 바꾸지 않는다 */
const FIXED_CATEGORIES = ['판재', '커넥터', '랙']

/** 이름 수정: 선택 목록과 기존 기록의 값을 함께 바꾼다. preview 면 바뀔 기록 수만 알려 준다. */
export async function PATCH(req: NextRequest) {
  const auth = await authorize(req, { editDenied: '권한이 없습니다.' })
  if ('response' in auth) return auth.response
  const { user } = auth
  if (user.role !== 'admin') return apiError('이름 수정은 관리자만 할 수 있습니다.', 403)

  const body = await req.json().catch(() => ({}))
  const name = normalizeConfigName(body.name)
  const value = typeof body.value === 'string' ? body.value : ''
  const raw = typeof body.newValue === 'string' ? body.newValue.trim() : ''
  const next = name === 'products' ? normalizeProductName(raw) : name === 'specifications' ? normalizeSpecification(raw) ?? raw : raw
  if (!RENAME_TARGETS[name] || !value || !next || next === value) return apiError('바뀐 내용이 없거나 유효하지 않은 요청입니다.', 400)
  if (name === 'shipment-categories' && FIXED_CATEGORIES.includes(value)) {
    return apiError(`'${value}'은(는) 문서 등록의 층별 기본값이라 이름을 바꿀 수 없습니다.`, 400)
  }

  const data = await readConfig(name)
  if (!data.includes(value)) return apiError('목록에 없는 항목입니다.', 404)
  // 두 항목을 합치면 되돌릴 수 없으므로 이미 있는 이름으로는 바꾸지 않는다
  const same = SAME_NAME_LISTS.includes(name) ? findSameName(data.filter((item) => item !== value), next) : data.find((item) => item === next)
  if (same) return apiError(`이미 등록된 이름입니다: ${same}`, 409)

  const preview = body.preview === true
  const count = await renameConfigValue(name, value, next, preview)
  if (preview) return NextResponse.json({ count, value: next })

  await appendAuditLog({ action: 'UPDATE', target: 'config', detail: `${name}: ${value} → ${next} (기록 ${count}건)`, userId: user.id, userName: user.displayName })
  return NextResponse.json({ data: await readConfig(name), count })
}

export async function DELETE(req: NextRequest) {
  const auth = await authorize(req, { editDenied: '권한이 없습니다.' })
  if ('response' in auth) return auth.response
  const { user } = auth
  const body = await req.json().catch(() => ({}))
  const name = normalizeConfigName(body.name)
  const { value: rawValue, force } = body
  const value = typeof rawValue === 'string' ? normalizeConfigEntry(rawValue) : ''
  if (!name || !VALID_CONFIGS.includes(name) || !value) {
    return apiError('유효하지 않은 요청입니다.', 400)
  }

  const metadata = await readMetadata()
  const field = CONFIG_FIELD_MAP[name]
  if (field && isConfigValueInUse(metadata, field, value) && !force) {
    return NextResponse.json(
      {
        error: '등록된 문서에서 사용 중입니다.',
        used: true,
        usage: await countUsage(name, value),
      },
      { status: 409 },
    )
  }

  const data = await readConfig(name)
  const updated = data.filter((v) => normalizeConfigEntry(v) !== value)
  await writeConfig(name, updated)
  await appendAuditLog({ action: 'DELETE', target: 'config', detail: `${name}: ${value}`, userId: user.id, userName: user.displayName })
  return NextResponse.json({ data: updated })
}
