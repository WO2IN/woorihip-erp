import { NextRequest, NextResponse } from 'next/server'

import { normalizeChangeRequest } from '@/lib/change-request'
import { renderChangeRequestDownload } from '@/lib/change-request-excel'
import { decodeAttachments, filesForRow, loadStoredAttachments } from '@/lib/change-request-files'
import { apiError, authorize } from '@/lib/api-helpers'

export async function POST(request: NextRequest) {
  const auth = await authorize(request)
  if ('response' in auth) return auth.response

  const body = await request.json().catch(() => null)
  const row = normalizeChangeRequest(body?.row)
  if (!row) return apiError('변경요청 내용이 올바르지 않습니다.', 400)

  let uploaded
  try {
    uploaded = decodeAttachments(body?.files)
  } catch (error) {
    return apiError(error instanceof Error ? error.message : '첨부는 png, jpg 사진만 올릴 수 있습니다.', 400)
  }
  const files = filesForRow(row, uploaded, await loadStoredAttachments(row))
  const download = await renderChangeRequestDownload(row, files)
  return new NextResponse(new Uint8Array(download.buffer), {
    headers: {
      'Content-Type': download.type,
      'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(download.filename)}`,
    },
  })
}

export const dynamic = 'force-dynamic'
