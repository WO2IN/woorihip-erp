import { NextRequest, NextResponse } from 'next/server'
import { canManageQualityRecords, listUsers } from '@/lib/auth'
import { EXAM_ASSIGNMENT_COLLECTION, assignPaper, sameExaminee, type AssignPaperId, type ExamAssignment } from '@/lib/exam-assignment'
import { cleanSetup } from '@/lib/inspector-skill'
import { VISUAL_QUESTIONS, shuffledOrder } from '@/lib/inspector-visual'
import { isIsoDate } from '@/lib/date-nav'
import { pushNotification } from '@/lib/notifications'
import { qualificationExamKind, type QualificationLedgerRow } from '@/lib/qualification-ledger'
import { deleteRecord, getSetting, insertRecord, listRecords } from '@/lib/records'
import { appendAuditLog } from '@/lib/storage'
import { apiError, authorize } from '@/lib/api-helpers'
import { cleanText } from '@/lib/text'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

async function manager(request: NextRequest) {
  const auth = await authorize(request)
  if ('response' in auth) return auth
  return canManageQualityRecords(auth.user.role) ? auth : { response: apiError('관리자만 이용할 수 있습니다.', 403) }
}

/** 시험을 볼 수 있는 계정 이름 (담당자 이상, 사용 중) */
async function accountNames() {
  return (await listUsers()).filter((user) => (user.role === 'editor' || user.role === 'admin') && user.status !== 'pending').map((user) => user.displayName)
}

export async function GET(request: NextRequest) {
  const auth = await manager(request)
  if ('response' in auth) return auth.response
  const [data, accounts] = await Promise.all([listRecords<ExamAssignment>(EXAM_ASSIGNMENT_COLLECTION), accountNames()])
  return NextResponse.json({ data, accounts })
}

export async function POST(request: NextRequest) {
  const auth = await manager(request)
  if ('response' in auth) return auth.response
  const { user } = auth
  const body = await request.json().catch(() => null) as Record<string, unknown> | null
  const examineeIds = Array.isArray(body?.examineeIds) ? body.examineeIds.map(String) : []
  const paperIds = Array.isArray(body?.paperIds) ? body.paperIds.map(String).filter((id) => assignPaper(id)) as AssignPaperId[] : []
  const supervisor = cleanText(body?.supervisor, 40)
  const dueDate = cleanText(body?.dueDate, 10)
  if (!examineeIds.length || !paperIds.length) return apiError('응시자와 시험을 골라 주세요.', 400)
  if (!supervisor) return apiError('감독자를 골라 주세요.', 400)
  if (dueDate && !isIsoDate(dueDate)) return apiError('응시 기한을 확인해 주세요.', 400)

  const ledger = await getSetting<QualificationLedgerRow[]>('qualification-ledger', [])
  const people = ledger.filter((row) => examineeIds.includes(row.id) && row.status !== 'cancelled' && qualificationExamKind(row.qualification) === 'inspector')
  if (!people.length) return apiError('자격인증 대장에서 응시자를 찾지 못했습니다.', 400)

  const setups = (body?.setups ?? {}) as Record<string, unknown>
  const open = (await listRecords<ExamAssignment>(EXAM_ASSIGNMENT_COLLECTION)).filter((row) => !row.submittedAt)
  const accounts = await accountNames()
  const assignedAt = new Date().toISOString()
  const made: ExamAssignment[] = []
  let skipped = 0
  for (const person of people) {
    const titles: string[] = []
    for (const paperId of paperIds) {
      // 아직 안 낸 같은 시험이 있으면 또 배정하지 않는다
      if (open.some((row) => row.paperId === paperId && row.examineeId === person.id)) { skipped += 1; continue }
      const row: ExamAssignment = {
        id: crypto.randomUUID(), paperId, examineeId: person.id, examinee: person.name.trim(), supervisor, dueDate,
        setup: cleanSetup(setups[paperId]),
        ...(paperId === 'visual' ? { questions: VISUAL_QUESTIONS, order2: shuffledOrder(VISUAL_QUESTIONS.length) } : {}),
        stages: [], assignedById: user.id, assignedByName: user.displayName, assignedAt,
      }
      made.push(await insertRecord(EXAM_ASSIGNMENT_COLLECTION, row, 'first'))
      const paper = assignPaper(paperId)!
      titles.push(`${paper.step} ${paper.title}`)
    }
    if (!titles.length) continue
    await appendAuditLog({ action: 'CREATE', target: 'inspector-exam', detail: `검사원 시험 배정: ${person.name} · ${titles.join(', ')}`, userId: user.id, userName: user.displayName })
    await pushNotification({
      title: '검사원 시험이 배정되었습니다',
      body: [titles.join('\n'), dueDate ? `응시 기한 ${dueDate}` : '', '품질관리 > 내 시험에서 볼 수 있습니다.'].filter(Boolean).join('\n'),
      recipients: accounts.filter((name) => sameExaminee(name, person.name)),
    }).catch(() => undefined)
  }
  if (!made.length) return apiError('이미 배정되어 아직 제출하지 않은 시험입니다.', 409)
  return NextResponse.json({ data: made, skipped })
}

/** 배정 취소. 이미 제출한 시험은 기록이 남아 있으므로 지우지 않는다. */
export async function DELETE(request: NextRequest) {
  const auth = await manager(request)
  if ('response' in auth) return auth.response
  const { user } = auth
  const id = request.nextUrl.searchParams.get('id') ?? ''
  const row = (await listRecords<ExamAssignment>(EXAM_ASSIGNMENT_COLLECTION)).find((item) => item.id === id)
  if (!row) return apiError('배정을 찾지 못했습니다.', 404)
  if (row.submittedAt) return apiError('이미 제출한 시험은 취소할 수 없습니다.', 409)
  await deleteRecord(EXAM_ASSIGNMENT_COLLECTION, id)
  await appendAuditLog({ action: 'DELETE', target: 'inspector-exam', detail: `검사원 시험 배정 취소: ${row.examinee} · ${assignPaper(row.paperId)?.title}`, userId: user.id, userName: user.displayName })
  return NextResponse.json({ ok: true })
}
