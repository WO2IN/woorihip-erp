import { NextRequest, NextResponse } from 'next/server'
import { apiError, authorize } from '@/lib/api-helpers'
import { putStoredFile } from '@/lib/stored-files'

export const dynamic = 'force-dynamic'

/** 교육일지 사진 올리기 (form-data file). 작성 창이 줄여서(JPEG) 보낸다. 돌려준 fileId 를 일지 images 에 넣어 저장한다. */
export async function POST(request: NextRequest) {
  const auth = await authorize(request, { editDenied: '사진을 올릴 권한이 없습니다.' })
  if ('response' in auth) return auth.response
  const file = (await request.formData().catch(() => null))?.get('file')
  if (!(file instanceof File)) return apiError('사진 파일이 없습니다.', 400)
  if (!file.type.startsWith('image/')) return apiError('사진 파일만 올릴 수 있습니다.', 400)
  if (file.size > 10 * 1024 * 1024) return apiError('사진이 너무 큽니다 (10MB 이하).', 400)
  const ext = file.type === 'image/png' ? 'png' : 'jpg'
  const stored = await putStoredFile({
    domain: 'quality',
    category: 'education-photo',
    buffer: Buffer.from(await file.arrayBuffer()),
    mime: file.type,
    ext,
    originalName: file.name || `photo.${ext}`,
    ownerType: 'edu-journal',
    uploadedBy: auth.user.id,
    uploadedByName: auth.user.displayName,
  })
  return NextResponse.json({ fileId: stored.id })
}
