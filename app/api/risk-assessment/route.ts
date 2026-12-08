import { NextRequest, NextResponse } from 'next/server'

import { buildSeed, type RiskAssessment, type RiskSettings } from '@/lib/risk/model'
import { deleteRiskAssessment, readRisk, replaceRisk, saveRiskAssessment, saveRiskSettings } from '@/lib/risk/store'
import { apiError, authorize } from '@/lib/api-helpers'

export async function GET(req: NextRequest) {
  const auth = await authorize(req)
  if ('response' in auth) return auth.response
  return NextResponse.json(await readRisk())
}

export async function POST(req: NextRequest) {
  const auth = await authorize(req, { editDenied: '수정 권한이 없습니다.' })
  if ('response' in auth) return auth.response
  const body = await req.json().catch(() => ({}))
  const action = String(body.action || '')
  if (action === 'save') {
    const assessment = body.assessment as RiskAssessment
    if (!assessment?.id || !assessment.method || !Array.isArray(assessment.rows)) {
      return apiError('평가 내용이 올바르지 않습니다.', 400)
    }
    return NextResponse.json({ assessment: await saveRiskAssessment(assessment) })
  }
  if (action === 'delete') {
    const id = String(body.id || '')
    if (!id) return apiError('평가를 지정해 주세요.', 400)
    await deleteRiskAssessment(id)
    return NextResponse.json({ ok: true })
  }
  if (action === 'settings') {
    const settings = body.settings as RiskSettings
    if (!settings?.biz) return apiError('사업자 정보가 올바르지 않습니다.', 400)
    return NextResponse.json({ settings: await saveRiskSettings(settings) })
  }
  if (action === 'reset') {
    const seeded = buildSeed()
    return NextResponse.json(await replaceRisk(seeded.settings, seeded.assessments))
  }
  if (action === 'import') {
    const settings = body.settings as RiskSettings
    const assessments = body.assessments as RiskAssessment[]
    if (!settings?.biz || !Array.isArray(assessments)) {
      return apiError('백업 형식이 올바르지 않습니다.', 400)
    }
    return NextResponse.json(await replaceRisk(settings, assessments))
  }
  return apiError('요청을 처리할 수 없습니다.', 400)
}
