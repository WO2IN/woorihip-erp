import { NextRequest, NextResponse } from 'next/server'
import { canEdit, canManageQualityRecords } from '@/lib/auth'
import {
  APPROVAL_STEPS,
  INTERNAL_AUDITOR_EXAM_COLLECTION,
  scoreExam,
  type ApprovalStep,
  type InternalAuditorExamApproval,
  type InternalAuditorExamRecord,
} from '@/lib/internal-auditor-exam'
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

export async function GET(request: NextRequest) {
  const auth = await authorize(request)
  if ('response' in auth) return auth.response
  const { user } = auth
  const all = await listRecords<InternalAuditorExamRecord>(INTERNAL_AUDITOR_EXAM_COLLECTION)
  // 관리자가 아니면 본인 기록만 준다 (남의 답안이 정답지가 되지 않게)
  const data = canManageQualityRecords(user.role) ? all : all.filter((row) => row.examinee === user.displayName)
  return NextResponse.json({ data })
}

export async function POST(request: NextRequest) {
  const auth = await authorize(request)
  if ('response' in auth) return auth.response
  const { user } = auth
  if (!canEdit(user.role)) {
    return apiError('담당자 이상만 저장할 수 있습니다.', 403)
  }

  const body = await request.json().catch(() => null)
  if (!body || typeof body !== 'object') {
    return apiError('시험 기록이 올바르지 않습니다.', 400)
  }

  const examinee = cleanText((body as { examinee?: unknown }).examinee, 40)
  const examineeId = cleanText((body as { examineeId?: unknown }).examineeId, 80)
  const examDate = cleanText((body as { examDate?: unknown }).examDate, 10)
  const supervisor = cleanText((body as { supervisor?: unknown }).supervisor, 40)
  const paperId = cleanText((body as { paperId?: unknown }).paperId, 40)
  const rawAnswers = (body as { answers?: unknown }).answers
  const signed = approvals((body as { approvals?: unknown }).approvals)
  const basedOnId = cleanText((body as { basedOnId?: unknown }).basedOnId, 80)

  if (!examinee || !/^\d{4}-\d{2}-\d{2}$/.test(examDate) || !supervisor) {
    return apiError('응시자, 시험일, 감독자를 확인해 주세요.', 400)
  }
  if (!Array.isArray(rawAnswers) || rawAnswers.some((value) => typeof value !== 'number') || !signed) {
    return apiError('답안이 올바르지 않습니다.', 400)
  }

  // 담당자는 본인 시험만 저장하고, 결재 서명은 넣지 못한다
  const manager = canManageQualityRecords(user.role)
  if (!manager && examinee !== user.displayName) {
    return apiError('본인 시험만 저장할 수 있습니다.', 403)
  }

  const graded = scoreExam(paperId, rawAnswers)
  if (!graded) {
    return apiError('모든 문항을 고른 뒤 저장해 주세요.', 400)
  }

  const mergedApprovals = manager ? await mergeExamApprovalsForSave(
    INTERNAL_AUDITOR_EXAM_COLLECTION,
    graded.paper.id,
    examineeId,
    examinee,
    signed,
    basedOnId,
  ) : []

  const record: InternalAuditorExamRecord = {
    id: crypto.randomUUID(),
    ...(examineeId ? { examineeId } : {}),
    examinee,
    examDate,
    supervisor,
    paperId: graded.paper.id,
    paperStep: graded.paper.step,
    paperTitle: graded.paper.title,
    answers: rawAnswers,
    correct: graded.correct,
    total: graded.total,
    score: graded.score,
    passed: graded.passed,
    approvals: mergedApprovals,
    savedById: user.id,
    savedByName: user.displayName,
    savedAt: new Date().toISOString(),
  }

  await insertRecord(INTERNAL_AUDITOR_EXAM_COLLECTION, record, 'first')
  await appendAuditLog({
    action: 'CREATE',
    target: 'internal-auditor-exam',
    detail: `내부심사원 시험 저장: ${examinee} · ${graded.paper.step} ${graded.score}점`,
    userId: user.id,
    userName: user.displayName,
  })

  const data = await listRecords<InternalAuditorExamRecord>(INTERNAL_AUDITOR_EXAM_COLLECTION)
  return NextResponse.json({ data: record, count: data.length })
}
