import { NextRequest, NextResponse } from 'next/server'
import { canManageQualityRecords } from '@/lib/auth'
import { apiError, authorize } from '@/lib/api-helpers'
import { getStoredFile, putStoredFile, readStoredFileBytes, removeStoredFileObject, softDeleteStoredFile } from '@/lib/stored-files'

export const dynamic = 'force-dynamic'

const OWNER = 'customer_satisfaction'
const MAX_BYTES = 30 * 1024 * 1024
const MIME: Record<string, string> = {
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  xls: 'application/vnd.ms-excel',
  hwp: 'application/x-hwp',
  hwpx: 'application/hwp+zip',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
}
const extOf = (name: string) => name.split('.').pop()?.toLowerCase() ?? ''

/** 설문 회신 파일 받기. 사진 · PDF 는 바로 열고 나머지는 내려받는다. */
export async function GET(request: NextRequest) {
  const auth = await authorize(request)
  if ('response' in auth) return auth.response
  const id = new URL(request.url).searchParams.get('id') ?? ''
  const row = id ? await getStoredFile(id) : null
  if (!row || row.owner_type !== OWNER) return apiError('파일을 찾을 수 없습니다.', 404)
  const bytes = await readStoredFileBytes(row)
  if (!bytes) return apiError('파일을 읽지 못했습니다.', 404)
  const mime = row.mime || 'application/octet-stream'
  const inline = /^(application\/pdf|image\/)/.test(mime)
  return new NextResponse(new Uint8Array(bytes), {
    headers: {
      'Content-Type': mime,
      'Content-Disposition': `${inline ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(row.original_name || '회신파일')}`,
      'Cache-Control': 'private, no-store',
    },
  })
}

/** 설문 회신 파일 올리기 (관리자). form: file, surveyId */
export async function POST(request: NextRequest) {
  const auth = await authorize(request)
  if ('response' in auth) return auth.response
  const { user } = auth
  if (!canManageQualityRecords(user.role)) return apiError('관리자만 올릴 수 있습니다.', 403)
  const form = await request.formData().catch(() => null)
  const file = form?.get('file')
  const surveyId = String(form?.get('surveyId') ?? '').replace(/[^\w-]/g, '').slice(0, 40)
  if (!(file instanceof File) || !surveyId) return apiError('올릴 파일이 없습니다.', 400)
  if (file.size > MAX_BYTES) return apiError('30MB 를 넘는 파일은 올릴 수 없습니다.', 400)
  const name = file.name.replace(/[\\/]/g, '_').slice(0, 160) || '회신파일'
  const ext = extOf(name)
  const saved = await putStoredFile({
    domain: 'quality',
    category: 'customer-satisfaction',
    buffer: Buffer.from(await file.arrayBuffer()),
    mime: MIME[ext] ?? (file.type || 'application/octet-stream'),
    ext: ext || 'bin',
    originalName: name,
    ownerType: OWNER,
    ownerId: surveyId,
    uploadedBy: user.id,
    uploadedByName: user.displayName,
  })
  return NextResponse.json({ data: { id: saved.id, name, size: file.size, date: new Date().toISOString().slice(0, 10) } })
}

/** 설문 회신 파일 지우기 (관리자) */
export async function DELETE(request: NextRequest) {
  const auth = await authorize(request)
  if ('response' in auth) return auth.response
  if (!canManageQualityRecords(auth.user.role)) return apiError('관리자만 지울 수 있습니다.', 403)
  const id = new URL(request.url).searchParams.get('id') ?? ''
  const row = id ? await getStoredFile(id) : null
  if (!row || row.owner_type !== OWNER) return NextResponse.json({ ok: true })
  await softDeleteStoredFile(row.id)
  await removeStoredFileObject(row)
  return NextResponse.json({ ok: true })
}
