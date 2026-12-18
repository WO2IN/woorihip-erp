import { NextRequest, NextResponse } from 'next/server'
import { canEdit, canManageQualityRecords } from '@/lib/auth'
import { APPROVAL_STEPS, type ApprovalStep, type InternalAuditorExamApproval } from '@/lib/internal-auditor-exam'
import { INSPECTOR_SKILL_COLLECTION, cleanRRInput, cleanVisualInput, judgeSkillInput, type InspectorSkillRecord, type SkillSheet } from '@/lib/inspector-skill'
import { mergeExamApprovalsForSave } from '@/lib/approval-apply'
import { insertRecord, listRecords } from '@/lib/records'
import { appendAuditLog } from '@/lib/storage'
import { apiError, authorize } from '@/lib/api-helpers'
import { cleanText } from '@/lib/text'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function approvals(value: unknown): InternalAuditorExamApproval[] | null {
  if (value == null) return []
  if (!Array.isArray(value)) return null
  const steps = new Set<string>()
  const rows: InternalAuditorExamApproval[] = []
  for (const item of value) {
    if (!item || typeof item !== 'object') return null
    const step = (item as { step?: unknown }).step
    if (typeof step !== 'string' || !APPROVAL_STEPS.includes(step as ApprovalStep) || steps.has(step)) return null
    steps.add(step)
    rows.push({
      step: step as ApprovalStep,
      signedById: cleanText((item as { signedById?: unknown }).signedById, 80),
      signedByName: cleanText((item as { signedByName?: unknown }).signedByName, 40),
    })
  }
  return rows
}

const LABEL: Record<SkillSheet, string> = { rr: 'R&R 게이지', visual: '외관검사' }

export async function GET(request: NextRequest) {
  const auth = await authorize(request)
  if ('response' in auth) return auth.response
  const { user } = auth
  const all = await listRecords<InspectorSkillRecord>(INSPECTOR_SKILL_COLLECTION)
  // 관리자가 아니면 본인 기록만 준다
  const data = canManageQualityRecords(user.role) ? all : all.filter((row) => row.examinee === user.displayName)
  return NextResponse.json({ data })
}

export async function POST(request: NextRequest) {
  const auth = await authorize(request)
  if ('response' in auth) return auth.response
  const { user } = auth
  if (!canEdit(user.role)) return apiError('담당자 이상만 저장할 수 있습니다.', 403)

  const body = await request.json().catch(() => null)
  if (!body || typeof body !== 'object') return apiError('평가 기록이 올바르지 않습니다.', 400)
  const b = body as Record<string, unknown>

  const sheet = b.paperId === 'rr' || b.paperId === 'visual' ? (b.paperId as SkillSheet) : null
  const examinee = cleanText(b.examinee, 40)
  const examineeId = cleanText(b.examineeId, 80)
  const examDate = cleanText(b.examDate, 10)
  const supervisor = cleanText(b.supervisor, 40)
  const basedOnId = cleanText(b.basedOnId, 80)
  const signed = approvals(b.approvals)
  if (!sheet) return apiError('평가 종류가 올바르지 않습니다.', 400)
  if (!examinee || !/^\d{4}-\d{2}-\d{2}$/.test(examDate) || !supervisor) return apiError('응시자, 시험일, 감독자를 확인해 주세요.', 400)
  if (!signed) return apiError('결재 정보가 올바르지 않습니다.', 400)

  const manager = canManageQualityRecords(user.role)
  if (!manager && examinee !== user.displayName) return apiError('본인 평가만 저장할 수 있습니다.', 403)

  const input = sheet === 'rr' ? cleanRRInput(b.input) : cleanVisualInput(b.input)
  if (!input) return apiError('입력한 내용이 올바르지 않습니다.', 400)
  const judged = judgeSkillInput(sheet, input)
  if (!judged) return apiError('모든 칸을 입력한 뒤 저장해 주세요.', 400)

  const mergedApprovals = manager ? await mergeExamApprovalsForSave(INSPECTOR_SKILL_COLLECTION, sheet, examineeId, examinee, signed, basedOnId) : []

  const record: InspectorSkillRecord = {
    id: crypto.randomUUID(),
    paperId: sheet,
    ...(examineeId ? { examineeId } : {}),
    examinee,
    examDate,
    supervisor,
    ...judged,
    input,
    approvals: mergedApprovals,
    savedById: user.id,
    savedByName: user.displayName,
    savedAt: new Date().toISOString(),
  }
  await insertRecord(INSPECTOR_SKILL_COLLECTION, record, 'first')
  await appendAuditLog({
    action: 'CREATE',
    target: 'inspector-exam',
    detail: `검사원 평가(${LABEL[sheet]}) 저장: ${examinee} · ${judged.headline} · ${judged.verdict}`,
    userId: user.id,
    userName: user.displayName,
  })
  return NextResponse.json({ data: record })
}
