import { NextRequest, NextResponse } from 'next/server'
import { readConfig, writeConfig, appendAuditLog } from '@/lib/storage'
import { normalizeProductName } from '@/lib/product-name'

import { readMetadata } from '@/lib/storage'
import { apiError, authorize } from '@/lib/api-helpers'

const VALID_CONFIGS = ['companies', 'document-types', 'materials', 'specifications', 'products', 'shipment-categories', 'thickness-funcs']
const CONFIG_ALIASES: Record<string, string> = {
  'shipment-category': 'shipment-categories',
}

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
  const trimmed = name === 'products' ? normalizeProductName(value) : value.trim()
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
