import { NextRequest, NextResponse } from 'next/server'
import { EXAM_ASSIGNMENT_COLLECTION, assignPaper, examStatus, sameExaminee, type ExamAssignment } from '@/lib/exam-assignment'
import { cleanStage, gradeAssignment, stagePaper, toMyExam } from '@/lib/exam-assignment-grade'
import { INSPECTOR_EXAM_COLLECTION } from '@/lib/inspector-exam'
import { INSPECTOR_SKILL_COLLECTION } from '@/lib/inspector-skill'
import { seoulIsoDate } from '@/lib/date-nav'
import { pushNotification } from '@/lib/notifications'
import { findRecords, insertRecord, patchRecord } from '@/lib/records'
import { appendAuditLog } from '@/lib/storage'
import { apiError, authorize } from '@/lib/api-helpers'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

class ExamError extends Error {
  constructor(message: string, readonly status: number) { super(message) }
}

/** 본인에게 배정된 시험 목록 */
export async function GET(request: NextRequest) {
  const auth = await authorize(request)
  if ('response' in auth) return auth.response
  const today = seoulIsoDate()
  const rows = await findRecords<ExamAssignment>(EXAM_ASSIGNMENT_COLLECTION, (row) => sameExaminee(row.examinee, auth.user.displayName))
  return NextResponse.json({ data: rows.map((row) => toMyExam(row, today)) })
}

/**
 * { id }                  시험 열기(시작·이어하기): 지금 단계의 문제를 준다.
 * { id, stage, answers }  이번 단계 제출. 낸 단계는 다시 고칠 수 없고, 마지막 단계면 채점해서 기록을 남긴다.
 */
export async function POST(request: NextRequest) {
  const auth = await authorize(request, { editDenied: '담당자 이상만 시험을 볼 수 있습니다.' })
  if ('response' in auth) return auth.response
  const { user } = auth
  const body = await request.json().catch(() => null) as { id?: unknown; stage?: unknown; answers?: unknown } | null
  const id = typeof body?.id === 'string' ? body.id : ''
  const now = new Date().toISOString()
  const today = seoulIsoDate()
  const submitting = body?.answers !== undefined
  const before: { row?: ExamAssignment } = {}
  const made: { graded?: ReturnType<typeof gradeAssignment> } = {}

  try {
    const row = await patchRecord<ExamAssignment>(EXAM_ASSIGNMENT_COLLECTION, id, (current) => {
      if (!sameExaminee(current.examinee, user.displayName)) throw new ExamError('본인에게 배정된 시험만 볼 수 있습니다.', 403)
      const status = examStatus(current, today)
      if (status === 'submitted') throw new ExamError('이미 제출한 시험입니다.', 409)
      if (status === 'expired') throw new ExamError('응시 기한이 지났습니다. 관리자에게 문의해 주세요.', 403)
      if (!submitting) return current.startedAt ? {} : { startedAt: now }
      if (body?.stage !== current.stages.length) throw new ExamError('이미 제출한 단계입니다. 목록에서 다시 열어 주세요.', 409)
      const answer = cleanStage(current, body.answers)
      if (!answer) throw new ExamError('빠진 칸이 있습니다. 모두 입력한 뒤 제출해 주세요.', 400)
      before.row = current
      const next: ExamAssignment = { ...current, stages: [...current.stages, answer] as ExamAssignment['stages'] }
      if (next.stages.length < assignPaper(current.paperId)!.stages.length) return { stages: next.stages }
      const recordId = crypto.randomUUID()
      const graded = gradeAssignment(next, { id: recordId, examDate: today, savedById: user.id, savedAt: now })
      if (!graded) throw new ExamError('채점하지 못했습니다. 관리자에게 문의해 주세요.', 500)
      made.graded = graded
      return { stages: next.stages, submittedAt: now, recordId, result: graded.result }
    })
    if (!row) return apiError('배정된 시험을 찾지 못했습니다. 관리자가 취소했을 수 있습니다.', 404)

    const { graded } = made
    if (graded) {
      try {
        if (graded.kind === 'exam') await insertRecord(INSPECTOR_EXAM_COLLECTION, graded.record, 'first')
        else await insertRecord(INSPECTOR_SKILL_COLLECTION, graded.record, 'first')
      } catch (error) {
        // 기록을 못 남겼으면 제출 전으로 되돌려 다시 낼 수 있게 한다
        await patchRecord<ExamAssignment>(EXAM_ASSIGNMENT_COLLECTION, id, { stages: before.row!.stages, submittedAt: undefined, recordId: undefined, result: undefined })
        throw error
      }
      const paper = assignPaper(row.paperId)!
      const detail = `${row.examinee} · ${paper.step} ${paper.title} · ${graded.result.headline} · ${graded.result.verdict}`
      await appendAuditLog({ action: 'CREATE', target: 'inspector-exam', detail: `검사원 시험 제출: ${detail}`, userId: user.id, userName: user.displayName })
      await pushNotification({ title: '검사원 시험이 제출되었습니다', body: detail, recipients: [...new Set([row.assignedByName, row.supervisor])] }).catch(() => undefined)
    }
    return NextResponse.json({ data: toMyExam(row, today), paper: row.submittedAt ? null : stagePaper(row) })
  } catch (error) {
    if (error instanceof ExamError) return apiError(error.message, error.status)
    throw error
  }
}
