import { NextRequest, NextResponse } from 'next/server'
import { fileKind } from '@/lib/file-types'
import { getStoredFile, readStoredFileBytes } from '@/lib/stored-files'
import { apiError, authorize } from '@/lib/api-helpers'

export async function GET(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const auth = await authorize(req)
  if ('response' in auth) return auth.response
  const { id } = await context.params
  if (!/^[a-f0-9-]{36}$/i.test(id)) {
    return apiError('잘못된 파일 ID입니다.', 400)
  }
  const row = await getStoredFile(id)
  if (!row) return apiError('파일을 찾을 수 없습니다.', 404)
  const buffer = await readStoredFileBytes(row)
  if (!buffer?.length) return apiError('파일을 찾을 수 없습니다.', 404)

  const kind = fileKind(row.original_name) ?? fileKind(row.object_key)
  const download = req.nextUrl.searchParams.get('download') === 'true' || !kind?.preview
  const safeName = row.original_name.replace(/[\\/:*?"<>|\r\n]/g, '_')

  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      'Content-Type': row.mime ?? kind?.mime ?? 'application/octet-stream',
      'Content-Disposition': download
        ? `attachment; filename*=UTF-8''${encodeURIComponent(safeName)}`
        : 'inline',
      'Cache-Control': 'private, no-store',
    },
  })
}

export const dynamic = 'force-dynamic'
