import { NextRequest, NextResponse } from 'next/server'
import { canManageQualityRecords, getUserFromHeaders } from '@/lib/auth'
import { NC_DOC_SLOTS, type CountermeasureFile, type CustomerNonconformity, type NcDocSlot, type ProcessNonconformity } from '@/lib/non-conformity'
import {
  readCustomerNonconformities,
  readProcessNonconformities,
  updateCustomerNonconformity,
  updateProcessNonconformity,
} from '@/lib/storage'
import { getStoredFile, putStoredFile, removeStoredFileObject, softDeleteStoredFile } from '@/lib/stored-files'

const MAX_BYTES = 20 * 1024 * 1024

/** 대책서로 받는 파일: PDF, 엑셀, 파워포인트 */
const ALLOWED: Record<string, string> = {
  pdf: 'application/pdf',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
}

/** customer·incoming·outgoing 은 같은 양식(고객 부적합 형식), process 는 공정 부적합 */
type Kind = 'customer' | 'incoming' | 'outgoing' | 'process'

function isKind(value: unknown): value is Kind {
  return value === 'customer' || value === 'incoming' || value === 'outgoing' || value === 'process'
}

async function findRow(kind: Kind, id: string) {
  // 숨긴 항목도 id 로 찾는다 (숨김 모드에서 보이는 항목의 서류를 받을 수 있게)
  const rows = kind === 'process' ? await readProcessNonconformities(true) : await readCustomerNonconformities(kind, true)
  return rows.find((row) => row.id === id) ?? null
}

function isSlot(value: unknown): value is NcDocSlot {
  return typeof value === 'string' && value in NC_DOC_SLOTS
}

/** 서류 칸(대책서·CAR·고객 회신서·유효성 확인 기록)에 저장된 파일 */
function fileOf(row: CustomerNonconformity | ProcessNonconformity, slot: NcDocSlot) {
  return (row as unknown as Record<string, CountermeasureFile | null | undefined>)[NC_DOC_SLOTS[slot].field]
}

async function saveFile(kind: Kind, id: string, slot: NcDocSlot, file: CountermeasureFile | null) {
  const updates = { [NC_DOC_SLOTS[slot].field]: file, updatedAt: new Date().toISOString() }
  return kind === 'process'
    ? updateProcessNonconformity(id, updates)
    : updateCustomerNonconformity(id, updates, kind)
}

async function discard(file: CountermeasureFile | null | undefined) {
  if (!file?.id) return
  const row = await getStoredFile(file.id)
  if (!row) return
  await removeStoredFileObject(row)
  await softDeleteStoredFile(row.id)
}

export async function POST(req: NextRequest) {
  const user = await getUserFromHeaders(req.headers)
  if (!user || !canManageQualityRecords(user.role)) {
    return NextResponse.json({ error: '관리자만 등록할 수 있습니다.' }, { status: 403 })
  }
  const form = await req.formData().catch(() => null)
  const kind = form?.get('kind')
  const id = typeof form?.get('id') === 'string' ? form.get('id') as string : ''
  const file = form?.get('file')
  // slot 이 없으면 예전처럼 대책서
  const slot = form?.get('slot') ?? 'countermeasure'
  if (!isSlot(slot)) return NextResponse.json({ error: '서류 종류가 올바르지 않습니다.' }, { status: 400 })
  if (!isKind(kind) || !id) return NextResponse.json({ error: '대상 항목이 없습니다.' }, { status: 400 })
  if (!(file instanceof File)) return NextResponse.json({ error: '파일이 없습니다.' }, { status: 400 })
  const name = file.name.trim() || `${NC_DOC_SLOTS[slot].label}.pdf`
  const ext = name.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1] ?? ''
  if (!ALLOWED[ext]) {
    return NextResponse.json({ error: 'PDF, 엑셀(xls·xlsx), 파워포인트(ppt·pptx) 파일만 올릴 수 있습니다.' }, { status: 400 })
  }
  if (file.size <= 0 || file.size > MAX_BYTES) {
    return NextResponse.json({ error: '파일은 20MB까지 올릴 수 있습니다.' }, { status: 400 })
  }
  const current = await findRow(kind, id)
  if (!current) return NextResponse.json({ error: '항목을 찾을 수 없습니다.' }, { status: 404 })

  const stored = await putStoredFile({
    domain: 'quality',
    category: slot === 'countermeasure' ? 'countermeasure' : `nc-${slot}`,
    buffer: Buffer.from(await file.arrayBuffer()),
    mime: ALLOWED[ext],
    ext,
    originalName: name,
    ownerType: `${kind}-nonconformity`,
    ownerId: id,
    uploadedBy: user.id,
    uploadedByName: user.displayName,
  })
  const saved: CountermeasureFile = { id: stored.id, name }
  const updated = await saveFile(kind, id, slot, saved)
  if (!updated) {
    await discard(saved)
    return NextResponse.json({ error: '항목을 찾을 수 없습니다.' }, { status: 404 })
  }
  const previous = fileOf(current, slot)
  if (previous?.id && previous.id !== stored.id) await discard(previous)
  return NextResponse.json({ data: saved })
}

export async function DELETE(req: NextRequest) {
  const user = await getUserFromHeaders(req.headers)
  if (!user || !canManageQualityRecords(user.role)) {
    return NextResponse.json({ error: '관리자만 삭제할 수 있습니다.' }, { status: 403 })
  }
  const body = await req.json().catch(() => ({}))
  const kind = body.kind
  const id = typeof body.id === 'string' ? body.id : ''
  const slot = body.slot ?? 'countermeasure'
  if (!isSlot(slot)) return NextResponse.json({ error: '서류 종류가 올바르지 않습니다.' }, { status: 400 })
  if (!isKind(kind) || !id) return NextResponse.json({ error: '대상 항목이 없습니다.' }, { status: 400 })
  const current = await findRow(kind, id) as (CustomerNonconformity | ProcessNonconformity) | null
  if (!current) return NextResponse.json({ error: '항목을 찾을 수 없습니다.' }, { status: 404 })
  const updated = await saveFile(kind, id, slot, null)
  if (!updated) return NextResponse.json({ error: '항목을 찾을 수 없습니다.' }, { status: 404 })
  await discard(fileOf(current, slot))
  return NextResponse.json({ data: null })
}
