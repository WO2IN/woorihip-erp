import { NextRequest, NextResponse } from 'next/server'
import { PassThrough } from 'stream'
import { ZipArchive } from 'archiver'
import { readMetadata } from '@/lib/storage'
import { loadDocumentFile } from '@/lib/object-storage'
import { documentDownloadName } from '@/lib/file-types'
import { apiError, authorize } from '@/lib/api-helpers'

export const runtime = 'nodejs'

export async function POST(req: NextRequest) {
  const auth = await authorize(req)
  if ('response' in auth) return auth.response
  const { ids } = await req.json().catch(() => ({}))

  if (!Array.isArray(ids) || ids.length === 0) {
    return apiError('파일 없음', 400)
  }

  const metadata = await readMetadata()

  const stream = new PassThrough()

  const archive = new ZipArchive({
    zlib: { level: 9 }
  })

  archive.pipe(stream)

  for (const id of ids) {
    const doc = metadata.find(
      (item: any) => item.id === id
    )

    if (!doc) continue

    if (!doc.storagePath || doc.storagePath === 'INVENTORY' || doc.storagePath === 'MANUAL') continue
    const file = await loadDocumentFile(doc.storagePath)
    if (file) {
      archive.append(file, { name: documentDownloadName(doc) })
    }
  }

  archive.finalize()

  return new NextResponse(stream as any, {
    headers: {
      'Content-Type': 'application/zip',
      'Content-Disposition':
        'attachment; filename="documents.zip"',
    },
  })
}
