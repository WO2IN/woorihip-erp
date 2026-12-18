import { NextRequest, NextResponse } from 'next/server'
import { apiError, authorize, largeJson } from '@/lib/api-helpers'
import { appendAuditLog, appendProcessCheck, deleteProcessCheck, readProcessChecks, readProcessTemplates, updateProcessCheck } from '@/lib/storage'

import { canOperateFloor } from '@/lib/access'
import { notifySpecOut, specLine } from '@/lib/spec-alerts'
import {
  PROCESS_CHECK_FIELDS,
  PROCESS_CHECK_SECTIONS,
  PROCESS_LINES,
  choiceAllowsMultiple,
  isOutOfRange,
  ProcessAnswer,
  ProcessCheckRecord,
  ProcessFieldSpec,
  ProcessFloor,
  sectionsOf,
} from '@/lib/process-checklist'

export async function GET(request: NextRequest) {
  return largeJson(request, { data: await readProcessChecks() })
}

export async function DELETE(req: NextRequest) {
  const auth = await authorize(req, { editDenied: '공정 점검 삭제 권한이 없습니다.' })
  if ('response' in auth) return auth.response
  if (auth.user.role !== 'admin') return apiError('삭제는 관리자만 할 수 있습니다.', 403)
  const { user: requestUser } = auth
  const { id } = await req.json().catch(() => ({}))
  if (!id || typeof id !== 'string') {
    return apiError('삭제할 기록 ID가 필요합니다.', 400)
  }
  const target = (await readProcessChecks()).find((item) => item.id === id)
  if (target && !canOperateFloor(requestUser, target.floor)) {
    return apiError('다른 층 점검 기록은 삭제할 수 없습니다.', 403)
  }
  const removed = await deleteProcessCheck(id)
  if (!removed) return apiError('기록을 찾을 수 없습니다.', 404)
  await appendAuditLog({
    action: 'DELETE',
    target: 'process-check',
    detail: [
      `${removed.floor ?? '-'}층 · ${removed.product || '공정 점검'}`,
      `${removed.writtenDate} ${removed.writtenTime} · ${removed.author} 기록 삭제`,
    ].join('\n'),
    userId: requestUser.id,
    userName: requestUser.displayName,
  })
  return NextResponse.json({ success: true, data: removed })
}

function answerText(value: ProcessAnswer | undefined) {
  if (value === 'yes') return '예'
  if (value === 'no') return '아니오'
  if (value === '' || value == null) return '미입력'
  if (typeof value === 'string' && value.includes('\n')) return value.split('\n').filter(Boolean).join(' · ')
  return String(value)
}

async function diffCheck(before: ProcessCheckRecord, after: ProcessCheckRecord) {
  const lines: string[] = []
  if (before.writtenDate !== after.writtenDate || before.writtenTime !== after.writtenTime) {
    lines.push(`작성일시: ${before.writtenDate} ${before.writtenTime} → ${after.writtenDate} ${after.writtenTime}`)
  }
  if (before.author !== after.author) lines.push(`작성자: ${before.author} → ${after.author}`)
  const labels = new Map((await fieldsForLine(after.lineId)).map((field) => [field.id, field.label]))
  const changes: string[] = []
  for (const id of new Set([...Object.keys(before.answers), ...Object.keys(after.answers)])) {
    const previous = before.answers[id]
    const next = after.answers[id]
    if (String(previous ?? '') === String(next ?? '')) continue
    changes.push(`${labels.get(id) ?? '항목'}: ${answerText(previous)} → ${answerText(next)}`)
  }
  const shown = changes.slice(0, 4)
  if (shown.length) lines.push(...shown)
  if (changes.length > shown.length) lines.push(`외 ${changes.length - shown.length}항목`)
  if (lines.length === 0) lines.push('저장했지만 바뀐 내용은 없습니다.')
  return lines
}

/**
 * 규격 이탈 알림용: 이번 저장에서 새로 기준을 벗어난 숫자 칸. (화면 경고와 같은 기준: ℃·A 칸은 실측 공개 때만 보므로 빼고)
 * before 를 주면 그때도 같은 값으로 이미 벗어나 있던 칸은 빼서, 다른 칸만 고쳐 저장할 때 또 알리지 않는다.
 */
async function specOutLines(lineId: string | undefined, answers: Record<string, ProcessAnswer>, before?: Record<string, ProcessAnswer>) {
  const resolved = lineId || 'busbar-mtm'
  const template = (await readProcessTemplates()).find((item) => item.id === resolved)
  const sections = template ? sectionsOf(template) : resolved === 'busbar-mtm' ? PROCESS_CHECK_SECTIONS : []
  return sections.flatMap((section) => section.fields
    .filter((field) => isOutOfRange(field, answers[field.id]) && !(before && before[field.id] === answers[field.id]))
    .map((field) => specLine(`${section.title} ${field.label}`.trim(), answers[field.id] as number, field.min, field.max, field.unit)))
}

async function fieldsForLine(lineId: string | undefined): Promise<ProcessFieldSpec[]> {
  const resolved = lineId || 'busbar-mtm'
  const template = (await readProcessTemplates()).find((item) => item.id === resolved)
  if (template) return sectionsOf(template).flatMap((section) => section.fields)
  if (resolved === 'busbar-mtm') return PROCESS_CHECK_FIELDS
  return []
}

function parseAnswers(incoming: unknown, fields: ProcessFieldSpec[]): Record<string, ProcessAnswer> {
  const answers: Record<string, ProcessAnswer> = {}
  const source = incoming && typeof incoming === 'object' ? incoming as Record<string, unknown> : {}
  for (const field of fields) {
    const raw = source[field.id]
    if (raw === '' || raw == null) {
      answers[field.id] = ''
      continue
    }
    if (field.type === 'yesno') {
      answers[field.id] = raw === 'yes' || raw === 'no' ? raw : ''
      continue
    }
    if (field.type === 'choice') {
      const allowed = new Set(field.options ?? [])
      if (choiceAllowsMultiple(field)) {
        const parts = Array.isArray(raw) ? raw : String(raw).split('\n')
        const picked: string[] = []
        for (const part of parts) {
          const label = String(part).trim()
          if (!allowed.has(label) || picked.includes(label)) continue
          picked.push(label)
        }
        answers[field.id] = picked.join('\n')
        continue
      }
      const choice = String(raw).trim()
      answers[field.id] = allowed.has(choice) ? choice : ''
      continue
    }
    const quantity = Number(raw)
    answers[field.id] = Number.isFinite(quantity) ? quantity : ''
  }
  return answers
}

function parseFloor(value: unknown): ProcessFloor | null {
  const floor = Number(value)
  return floor === 1 || floor === 2 || floor === 3 ? floor : null
}

function parseLineId(value: unknown): string | null {
  const id = String(value || '').trim()
  return id ? id : null
}

function parseHeader(body: Record<string, unknown>) {
  const author = String(body.author || '').trim()
  const writtenDate = String(body.writtenDate || '').trim()
  const writtenTime = String(body.writtenTime || '').trim()
  if (!author || !writtenDate || !writtenTime) {
    return { error: '작성일자, 시간, 작성자는 필수입니다.' as const }
  }
  return { author, writtenDate, writtenTime }
}

export async function POST(req: NextRequest) {
  const auth = await authorize(req, { editDenied: '공정 점검 등록 권한이 없습니다.' })
  if ('response' in auth) return auth.response
  const { user: requestUser } = auth

  const body = await req.json().catch(() => ({}))
  const header = parseHeader(body)
  if (header.error) {
    return apiError(header.error, 400)
  }
  const floor = parseFloor(body.floor)
  const lineId = parseLineId(body.lineId)
  const builtin = PROCESS_LINES.find((item) => item.id === lineId)
  const template = lineId ? (await readProcessTemplates()).find((item) => item.id === lineId) : undefined
  if (!floor || !lineId || (!builtin && !template)) {
    return apiError('층과 라인을 선택해주세요.', 400)
  }
  if (template && template.floor !== floor) {
    return apiError('이 점검은 다른 층에 있습니다.', 400)
  }
  if (builtin && !builtin.floors.includes(floor)) {
    return apiError('이 점검은 다른 층에 있습니다.', 400)
  }
  if (!canOperateFloor(requestUser, floor)) {
    return apiError('다른 층 점검은 기록할 수 없습니다.', 403)
  }

  const now = new Date().toISOString()
  const record: ProcessCheckRecord = {
    id: crypto.randomUUID(),
    company: builtin?.company ?? '',
    product: builtin?.product ?? template?.name ?? lineId,
    floor,
    lineId,
    writtenDate: header.writtenDate,
    writtenTime: header.writtenTime,
    author: header.author,
    answers: parseAnswers(body.answers, await fieldsForLine(lineId)),
    createdAt: now,
    createdBy: requestUser.displayName,
    createdById: requestUser.id,
  }

  await appendProcessCheck(record)
  await notifySpecOut({
    kind: '공정점검', floor, where: `${record.product} · ${record.writtenDate} ${record.writtenTime}`,
    lines: await specOutLines(lineId, record.answers), by: requestUser.displayName,
  })
  const filled = Object.values(record.answers).filter((value) => value !== '' && value != null).length
  await appendAuditLog({
    action: 'CREATE',
    target: 'process-check',
    detail: [
      `${floor}층 · ${record.product}`,
      `${record.writtenDate} ${record.writtenTime} · ${record.author}`,
      `입력 ${filled}항목`,
    ].join('\n'),
    userId: requestUser.id,
    userName: requestUser.displayName,
  })
  return NextResponse.json({ success: true, data: record })
}

export async function PATCH(req: NextRequest) {
  const auth = await authorize(req, { editDenied: '공정 점검 수정 권한이 없습니다.' })
  if ('response' in auth) return auth.response
  const { user: requestUser } = auth

  const body = await req.json().catch(() => ({}))
  if (!body.id || typeof body.id !== 'string') {
    return apiError('수정할 기록 ID가 필요합니다.', 400)
  }
  const header = parseHeader(body)
  if (header.error) {
    return apiError(header.error, 400)
  }

  const existing = (await readProcessChecks()).find((item) => item.id === body.id)
  if (!existing) return apiError('기록을 찾을 수 없습니다.', 404)
  if (!canOperateFloor(requestUser, existing.floor)) {
    return apiError('다른 층 점검 기록은 수정할 수 없습니다.', 403)
  }

  const updated = await updateProcessCheck(body.id, {
    writtenDate: header.writtenDate,
    writtenTime: header.writtenTime,
    author: header.author,
    answers: parseAnswers(body.answers, await fieldsForLine(existing.lineId)),
    updatedAt: new Date().toISOString(),
    updatedBy: requestUser.displayName,
    updatedById: requestUser.id,
  })
  if (!updated) return apiError('기록을 찾을 수 없습니다.', 404)
  await notifySpecOut({
    kind: '공정점검', floor: updated.floor ?? 1, where: `${updated.product} · ${updated.writtenDate} ${updated.writtenTime} (수정)`,
    lines: await specOutLines(existing.lineId, updated.answers, existing.answers), by: requestUser.displayName,
  })

  await appendAuditLog({
    action: 'UPDATE',
    target: 'process-check',
    detail: [
      `${updated.floor ?? '-'}층 · ${updated.product || '공정 점검'}`,
      ...(await diffCheck(existing, updated)),
    ].join('\n'),
    userId: requestUser.id,
    userName: requestUser.displayName,
  })
  return NextResponse.json({ success: true, data: updated })
}

