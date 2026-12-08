import { NextRequest, NextResponse } from 'next/server'

import type { RecognitionCertificateInput } from '@/lib/recognition-certificate-excel'
import { readQualificationIdPhotoBase64 } from '@/lib/qualification-id-photo'
import { buildRecognitionCertificatePdf } from '@/lib/recognition-certificate-pdf'
import { apiError, authorize } from '@/lib/api-helpers'

export const runtime = 'nodejs'

type PersonPayload = {
  name?: string
  certNo?: string
  department?: string
  duty?: string
  joinDate?: string
  renewalDate?: string
  issueDate?: string
  photoBase64?: string
  photoMime?: string
  photoFileId?: string
  includePhoto?: boolean
  includeSeal?: boolean
}

async function toInput(person: PersonPayload): Promise<RecognitionCertificateInput | null> {
  const name = String(person.name ?? '').trim()
  if (!name) return null

  let photoBase64 = person.photoBase64
  let photoMime = person.photoMime
  const photoFileId = String(person.photoFileId ?? '').trim()
  if (!photoBase64 && photoFileId) {
    const loaded = await readQualificationIdPhotoBase64(photoFileId)
    if (loaded) {
      photoBase64 = loaded.data
      photoMime = loaded.mime
    }
  }

  return {
    name,
    certNo: String(person.certNo ?? '').trim(),
    department: String(person.department ?? '').trim(),
    joinDate: String(person.joinDate ?? '').trim(),
    renewalDate: String(person.renewalDate ?? '').trim(),
    duty: String(person.duty ?? '').trim(),
    issueDate: String(person.issueDate ?? '').trim(),
    photoBase64,
    photoMime,
    includePhoto: person.includePhoto,
    includeSeal: person.includeSeal,
  }
}

export async function POST(request: NextRequest) {
  const auth = await authorize(request)
  if ('response' in auth) return auth.response

  let body: { people?: PersonPayload[] }
  try {
    body = await request.json()
  } catch {
    return apiError('요청 형식이 올바르지 않습니다.', 400)
  }

  const people = (
    await Promise.all((Array.isArray(body.people) ? body.people : []).slice(0, 30).map(toInput))
  ).filter((item): item is RecognitionCertificateInput => Boolean(item))

  if (!people.length) {
    return apiError('출력할 인원을 선택하세요.', 400)
  }

  if (people.length > 1) {
    return apiError('인쇄는 한 명씩 출력해 주세요. (체크 대상은 순서대로 인쇄 대화상자가 열립니다.)', 400)
  }

  try {
    const bytes = await buildRecognitionCertificatePdf(people[0])
    const filename = `자격인정서_${people[0].name}.pdf`
    return new NextResponse(new Uint8Array(bytes), {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `inline; filename*=UTF-8''${encodeURIComponent(filename)}`,
        'Cache-Control': 'no-store',
      },
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'PDF 출력에 실패했습니다.'
    return apiError(message.slice(0, 500), 500)
  }
}
