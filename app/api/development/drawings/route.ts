import { NextRequest, NextResponse } from 'next/server'
import { canManageQualityRecords } from '@/lib/auth'
import { apiError, authorize } from '@/lib/api-helpers'
import { DRAWING_ACCEPT, DRAWING_MAX_BYTES, type Drawing, type DrawingRevision } from '@/lib/drawings'
import { fileExtension, fileKind } from '@/lib/file-types'
import { findRecords, listRecords, patchRecord, putRecord } from '@/lib/records'
import { appendAuditLog } from '@/lib/storage'
import { putStoredFile } from '@/lib/stored-files'

const COLLECTION = 'drawings'

async function admin(request: NextRequest) {
  const auth = await authorize(request)
  if ('response' in auth) return auth
  if (!canManageQualityRecords(auth.user.role)) return { response: apiError('관리자만 사용할 수 있습니다.', 403) }
  return auth
}

export async function GET(request: NextRequest) {
  const auth = await admin(request)
  if ('response' in auth) return auth.response
  const rows = await listRecords<Drawing>(COLLECTION)
  return NextResponse.json({ data: rows.filter((row) => !row.deletedAt) })
}

const textOf = (form: FormData) => (name: string) => String(form.get(name) ?? '').trim().slice(0, 500)

function fileError(file: File) {
  if (!DRAWING_ACCEPT.split(',').includes(`.${fileExtension(file.name)}`)) return 'PDF, 이미지, DWG, DXF 파일만 올릴 수 있습니다.'
  if (file.size > DRAWING_MAX_BYTES) return '파일은 30MB까지 올릴 수 있습니다.'
  return ''
}

async function storeFile(file: File, drawing: { id: string; company: string; product: string }, user: { id: string; displayName: string }) {
  return putStoredFile({
    domain: 'development',
    category: 'drawing',
    buffer: Buffer.from(await file.arrayBuffer()),
    mime: fileKind(file.name)?.mime ?? 'application/octet-stream',
    ext: fileExtension(file.name),
    originalName: file.name,
    ownerType: 'drawing',
    ownerId: drawing.id,
    company: drawing.company,
    product: drawing.product,
    uploadedBy: user.id,
    uploadedByName: user.displayName,
  })
}

async function findDrawing(id: string) {
  const [row] = id ? await findRecords<Drawing>(COLLECTION, (item) => item.id === id && !item.deletedAt, 1) : []
  return row
}

async function log(user: { id: string; displayName: string }, action: 'CREATE' | 'UPDATE' | 'DELETE', drawing: { company: string; product: string }, what: string) {
  await appendAuditLog({ action, target: 'drawing', detail: `${drawing.company} · ${drawing.product}\n${what}`, userId: user.id, userName: user.displayName })
}

/** 새 도면 등록, 또는 drawingId 가 있으면 그 도면에 개정을 추가한다. */
export async function POST(request: NextRequest) {
  const auth = await admin(request)
  if ('response' in auth) return auth.response
  const { user } = auth

  const form = await request.formData().catch(() => null)
  if (!form) return apiError('올린 내용을 읽지 못했습니다.', 400)
  const text = textOf(form)
  const file = form.get('file')
  if (!(file instanceof File) || !file.size) return apiError('도면 파일을 넣어 주세요.', 400)
  const invalid = fileError(file)
  if (invalid) return apiError(invalid, 400)

  const drawingId = text('drawingId')
  const existing = await findDrawing(drawingId)
  if (drawingId && !existing) return apiError('도면을 찾을 수 없습니다.', 404)
  const company = existing?.company ?? text('company')
  const product = existing?.product ?? text('product')
  if (!company || !product) return apiError('업체명과 품명을 입력해 주세요.', 400)
  const rev = text('rev')
  if (!rev) return apiError('개정번호를 입력해 주세요.', 400)

  const id = existing?.id ?? crypto.randomUUID()
  const stored = await storeFile(file, { id, company, product }, user)
  const revision: DrawingRevision = {
    id: crypto.randomUUID(),
    rev,
    changeDate: text('changeDate'),
    note: text('note'),
    owner: text('owner'),
    remark: text('remark'),
    material: text('material'),
    platingSpec: text('platingSpec'),
    fileId: stored.id,
    fileName: file.name,
    registeredAt: new Date().toISOString(),
    registeredBy: user.displayName,
  }
  const saved = existing
    ? await patchRecord<Drawing>(COLLECTION, id, (current) => ({ revisions: [...current.revisions, revision] }))
    : await putRecord<Drawing>(COLLECTION, { id, company, product, drawingNo: text('drawingNo'), revisions: [revision] })

  await log(user, existing ? 'UPDATE' : 'CREATE', { company, product }, `도면 ${existing ? '개정' : '등록'} Rev.${rev}`)
  return NextResponse.json({ data: saved })
}

/** 수정: 도면 기본 정보와 개정 내용(파일 교체 포함) */
export async function PATCH(request: NextRequest) {
  const auth = await admin(request)
  if ('response' in auth) return auth.response
  const { user } = auth

  const form = await request.formData().catch(() => null)
  if (!form) return apiError('올린 내용을 읽지 못했습니다.', 400)
  const text = textOf(form)
  const drawing = await findDrawing(text('drawingId'))
  if (!drawing) return apiError('도면을 찾을 수 없습니다.', 404)

  // 도면 정보(업체명이 오면)와 개정(revisionId 가 오면)을 함께 또는 따로 고친다.
  const info = form.has('company') ? { company: text('company'), product: text('product'), drawingNo: text('drawingNo') } : null
  if (info && (!info.company || !info.product)) return apiError('업체명과 품명을 입력해 주세요.', 400)
  const revisionId = text('revisionId')
  const before = drawing.revisions.find((item) => item.id === revisionId)
  if (revisionId && !before) return apiError('개정을 찾을 수 없습니다.', 404)
  if (!info && !before) return apiError('고칠 내용이 없습니다.', 400)
  const rev = text('rev')
  if (before && !rev) return apiError('개정번호를 입력해 주세요.', 400)
  const file = form.get('file')
  let replaced: { fileId: string; fileName: string } | null = null
  if (before && file instanceof File && file.size) {
    const invalid = fileError(file)
    if (invalid) return apiError(invalid, 400)
    replaced = { fileId: (await storeFile(file, { ...drawing, ...info }, user)).id, fileName: file.name }
  }
  const saved = await patchRecord<Drawing>(COLLECTION, drawing.id, (current) => ({
    ...info,
    ...(before ? { revisions: current.revisions.map((item) => (item.id === revisionId ? { ...item, rev, changeDate: text('changeDate'), note: text('note'), owner: text('owner'), remark: text('remark'), material: text('material'), platingSpec: text('platingSpec'), ...replaced } : item)) } : {}),
    ...(before && replaced ? { removedRevisions: [...(current.removedRevisions ?? []), before] } : {}),
  }))
  const changes = [
    info && `도면 정보 수정 (이전: ${drawing.company} · ${drawing.product} · ${drawing.drawingNo || '-'})`,
    before && `Rev.${before.rev} 수정${replaced ? ` · 파일 교체 (${before.fileName} → ${replaced.fileName})` : ''}`,
  ].filter(Boolean).join('\n')
  await log(user, 'UPDATE', { ...drawing, ...info }, changes)
  return NextResponse.json({ data: saved })
}

/** 삭제: revisionId 가 있으면 그 개정만, 없으면 도면 전체. 기록과 파일은 지우지 않고 목록에서만 뺀다. */
export async function DELETE(request: NextRequest) {
  const auth = await admin(request)
  if ('response' in auth) return auth.response
  const { user } = auth

  const body = await request.json().catch(() => null)
  const drawing = await findDrawing(String(body?.drawingId ?? ''))
  if (!drawing) return apiError('도면을 찾을 수 없습니다.', 404)
  const revisionId = String(body?.revisionId ?? '')
  if (!revisionId) {
    await patchRecord<Drawing>(COLLECTION, drawing.id, { deletedAt: new Date().toISOString() })
    await log(user, 'DELETE', drawing, '도면 삭제')
    return NextResponse.json({ ok: true })
  }
  const target = drawing.revisions.find((item) => item.id === revisionId)
  if (!target) return apiError('개정을 찾을 수 없습니다.', 404)
  if (drawing.revisions.length < 2) return apiError('개정이 하나뿐이면 도면을 삭제해 주세요.', 400)
  await patchRecord<Drawing>(COLLECTION, drawing.id, (current) => ({
    revisions: current.revisions.filter((item) => item.id !== revisionId),
    removedRevisions: [...(current.removedRevisions ?? []), target],
  }))
  await log(user, 'DELETE', drawing, `Rev.${target.rev} 삭제`)
  return NextResponse.json({ ok: true })
}

export const dynamic = 'force-dynamic'
