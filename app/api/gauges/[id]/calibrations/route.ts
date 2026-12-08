import { randomUUID } from 'node:crypto'
import { NextRequest, NextResponse } from 'next/server'

import { fileExtension } from '@/lib/file-types'
import { GAUGES_COLLECTION, parseCalibrationInput, type Calibration, type Gauge } from '@/lib/gauges'
import { findRecords, patchRecord } from '@/lib/records'
import { putStoredFile, softDeleteStoredFile } from '@/lib/stored-files'
import { appendAuditLog } from '@/lib/storage'
import { apiError, authorize } from '@/lib/api-helpers'

export const dynamic = 'force-dynamic'

const MAX_FILE_BYTES = 20 * 1024 * 1024

// 교정 이력 추가 (multipart: 교정 정보 + 선택적으로 교정 성적서 파일)
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await authorize(request, { editDenied: '교정 이력을 등록할 권한이 없습니다.' })
  if ('response' in auth) return auth.response
  const { user } = auth

  const form = await request.formData().catch(() => null)
  if (!form) return apiError('요청 형식이 올바르지 않습니다.', 400)
  const parsed = parseCalibrationInput(Object.fromEntries([...form.entries()].filter(([, value]) => typeof value === 'string')))
  if ('error' in parsed) return apiError(parsed.error, 400)

  const file = form.get('file')
  if (file instanceof File && file.size > MAX_FILE_BYTES) {
    return apiError('성적서 파일은 20MB 이하만 올릴 수 있습니다.', 400)
  }

  const { id } = await params
  const [gauge] = await findRecords<Gauge>(GAUGES_COLLECTION, (row) => row.id === id, 1)
  if (!gauge) return apiError('계측기를 찾을 수 없습니다.', 404)

  let stored: { id: string } | null = null
  if (file instanceof File && file.size > 0) {
    stored = await putStoredFile({
      domain: 'gauge',
      category: 'calibration-cert',
      buffer: Buffer.from(await file.arrayBuffer()),
      mime: file.type || 'application/octet-stream',
      ext: fileExtension(file.name) || 'bin',
      originalName: file.name,
      ownerType: 'gauge',
      ownerId: gauge.id,
      uploadedBy: user.id,
      uploadedByName: user.displayName,
    })
  }

  const now = new Date().toISOString()
  const calibration: Calibration = {
    id: randomUUID(),
    ...parsed.value,
    ...(stored && file instanceof File ? { fileId: stored.id, fileName: file.name } : {}),
    createdAt: now,
    createdBy: user.displayName,
  }
  const updated = await patchRecord<Gauge>(GAUGES_COLLECTION, id, (current) => ({
    calibrations: [...current.calibrations, calibration],
    updatedAt: now,
  }))
  if (!updated) {
    if (stored) await softDeleteStoredFile(stored.id)
    return apiError('계측기를 찾을 수 없습니다.', 404)
  }

  await appendAuditLog({
    action: 'CREATE',
    target: 'gauge',
    detail: `교정 이력 등록 (${updated.no} ${updated.name}, ${calibration.date} ${calibration.result})`,
    userId: user.id,
    userName: user.displayName,
  })
  return NextResponse.json({ data: updated }, { status: 201 })
}
