import path from 'node:path'
import { NextRequest, NextResponse } from 'next/server'
import { getUserFromHeaders } from '@/lib/auth'
import { putStoredFile, softDeleteStoredFile } from '@/lib/stored-files'
import { appendAuditLog } from '@/lib/storage'

export const dynamic = 'force-dynamic'

/** 절차서 원본으로 받는 파일 */
const TYPES: Record<string, string> = {
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  pdf: 'application/pdf',
}
const MAX_BYTES = 50 * 1024 * 1024

/** 개정 절차서에 원본 파일(PPT·PDF)을 올린다. 절차서와의 연결은 화면이 내부심사 데이터에 저장한다. */
export async function POST(req: NextRequest) {
  const user = await getUserFromHeaders(req.headers)
  if (!user || user.role !== 'admin') return NextResponse.json({ error: '관리자만 올릴 수 있습니다.' }, { status: 403 })
  const form = await req.formData().catch(() => null)
  const file = form?.get('file')
  if (!(file instanceof File)) return NextResponse.json({ error: '파일이 없습니다.' }, { status: 400 })
  const ext = path.extname(file.name).slice(1).toLowerCase()
  if (!TYPES[ext]) return NextResponse.json({ error: 'PPT(ppt·pptx) 또는 PDF 파일만 올릴 수 있습니다.' }, { status: 400 })
  if (file.size > MAX_BYTES) return NextResponse.json({ error: '50MB 이하 파일만 올릴 수 있습니다.' }, { status: 400 })
  const procId = String(form?.get('procId') ?? '')
  const buffer = Buffer.from(await file.arrayBuffer())
  const stored = await putStoredFile({
    domain: 'quality',
    category: 'iatf-procedure',
    buffer,
    mime: TYPES[ext],
    ext,
    originalName: file.name,
    ownerType: 'iatf-procedure',
    ownerId: procId || undefined,
    uploadedBy: user.id,
    uploadedByName: user.displayName,
  })
  await appendAuditLog({ action: 'UPLOAD', target: 'iatf-procedure-file', detail: `개정 절차서 파일 등록 (${file.name})`, userId: user.id, userName: user.displayName })
  return NextResponse.json({ data: { id: stored.id, name: file.name, size: buffer.length, uploadedAt: new Date().toISOString() } })
}

/** 바꾸거나 뺀 예전 파일을 지운다 (보관함에서 숨김). */
export async function DELETE(req: NextRequest) {
  const user = await getUserFromHeaders(req.headers)
  if (!user || user.role !== 'admin') return NextResponse.json({ error: '관리자만 지울 수 있습니다.' }, { status: 403 })
  const body = await req.json().catch(() => null)
  const id = String(body?.id ?? '')
  if (!/^[a-f0-9-]{36}$/i.test(id)) return NextResponse.json({ error: '잘못된 파일 ID입니다.' }, { status: 400 })
  await softDeleteStoredFile(id)
  await appendAuditLog({ action: 'DELETE', target: 'iatf-procedure-file', detail: `개정 절차서 파일 삭제 (${id})`, userId: user.id, userName: user.displayName })
  return NextResponse.json({ ok: true })
}
