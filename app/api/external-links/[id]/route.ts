import { NextRequest, NextResponse } from 'next/server'
import { apiError, authorize } from '@/lib/api-helpers'
import {
  EXTERNAL_LINKS_COLLECTION,
  EXTERNAL_LINK_TITLE_MAX,
  normalizeExternalUrl,
  type ExternalLink,
} from '@/lib/external-links'
import { deleteRecord, patchRecord } from '@/lib/records'

export const dynamic = 'force-dynamic'

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await authorize(request, { editDenied: '링크를 수정할 권한이 없습니다.' })
  if ('response' in auth) return auth.response

  const body = await request.json().catch(() => null) as { title?: unknown; url?: unknown } | null
  const title = typeof body?.title === 'string' ? body.title.trim() : ''
  const url = normalizeExternalUrl(body?.url)
  if (!title) return apiError('이름을 입력해 주세요.', 400)
  if (title.length > EXTERNAL_LINK_TITLE_MAX) {
    return apiError(`이름은 ${EXTERNAL_LINK_TITLE_MAX}자 이내로 입력해 주세요.`, 400)
  }
  if (!url) return apiError('올바른 웹 주소(http, https)를 입력해 주세요.', 400)

  const { id } = await params
  const updated = await patchRecord<ExternalLink>(EXTERNAL_LINKS_COLLECTION, id, { title, url })
  if (!updated) return apiError('링크를 찾을 수 없습니다.', 404)
  return NextResponse.json({ data: updated })
}

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await authorize(request, { editDenied: '링크를 삭제할 권한이 없습니다.' })
  if ('response' in auth) return auth.response

  const { id } = await params
  const removed = await deleteRecord<ExternalLink>(EXTERNAL_LINKS_COLLECTION, id)
  if (!removed) return apiError('링크를 찾을 수 없습니다.', 404)
  return NextResponse.json({ ok: true })
}
