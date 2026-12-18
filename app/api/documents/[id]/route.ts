import { NextRequest, NextResponse } from 'next/server'
import {
  deleteMetadata,
  appendAuditLog,
  readMetadata,
  readConfig,
  writeConfig,
} from '@/lib/storage'
import { removeDocumentFile } from '@/lib/object-storage'
import { getStoredFile, removeStoredFileObject, softDeleteStoredFile } from '@/lib/stored-files'

import { canOperateFloor } from '@/lib/access'
import { apiError, authorize } from '@/lib/api-helpers'

const CONFIG_FIELDS = {
  companies: 'company',
  'document-types': 'documentType',
  materials: 'material',
  specifications: 'specification',
  products: 'product',
} as const

async function cleanupUnusedConfigValues() {
  const documents = await readMetadata()

  for (const [configName, field] of Object.entries(CONFIG_FIELDS)) {
    const configValues = await readConfig(configName)

    const usedValues = new Set(
      documents
        .map(doc => doc[field])
        .filter(
          (value): value is string =>
            typeof value === 'string' &&
            value.trim().length > 0
        )
    )

    const filtered = configValues.filter(value =>
      usedValues.has(value)
    )

    if (filtered.length !== configValues.length) {
      await writeConfig(configName, filtered)
    }
  }
}


export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await authorize(req, { editDenied: '문서 삭제 권한이 없습니다.' })
  if ('response' in auth) return auth.response
  const { user: requestUser } = auth

  const { id } = await params

  const existing = (await readMetadata()).find((doc) => doc.id === id)
  if (!existing) {
    return apiError('문서를 찾을 수 없습니다.', 404)
  }
  if (!canOperateFloor(requestUser, existing.floor)) {
    return apiError('다른 층 문서는 삭제할 수 없습니다.', 403)
  }

  try {
    if (existing.storedFileId) {
      const row = await getStoredFile(existing.storedFileId)
      if (row) {
        await softDeleteStoredFile(row.id)
        await removeStoredFileObject(row)
      }
    } else {
      await removeDocumentFile(existing.storagePath)
    }
  } catch (err) {
    console.error('파일 삭제 실패:', err)
    return apiError('파일 삭제에 실패했습니다.', 500)
  }

  const removed = await deleteMetadata(id)
  if (!removed) {
    return apiError('문서를 찾을 수 없습니다.', 404)
  }

  // 사용하지 않는 설정값 자동 제거
  await cleanupUnusedConfigValues()
  await appendAuditLog({
    action: 'DELETE',
    target: 'document',
    detail: `${removed.originalName} (문서 ID ${removed.id})`,
    userId: requestUser.id,
    userName: requestUser.displayName,
  })

  return NextResponse.json({
    success: true,
  })
}
