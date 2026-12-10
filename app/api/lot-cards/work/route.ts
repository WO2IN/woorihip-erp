import { NextRequest, NextResponse } from 'next/server'
import { canOperateFloor } from '@/lib/access'
import { isWorkerUser } from '@/lib/auth'
import { findRecords, patchRecord } from '@/lib/records'
import { linesOf, lineName } from '@/lib/production-lines'
import { pushNotification, workRecipients } from '@/lib/notifications'
import { appendAuditLog, updateInventory } from '@/lib/storage'
import { findTraceBarcode, stageForStatus, TRACE_BARCODE_COLLECTION } from '@/lib/trace-barcode'
import { type BarcodeStatus, type TraceBarcode } from '@/lib/trace'
import { apiError, authorize } from '@/lib/api-helpers'
import { cleanWorkDefectType } from '@/lib/work-defect'

export const dynamic = 'force-dynamic'

/** '' = 작업 전 (되돌리기). undefined 로 두면 응답 JSON 에서 빠져 화면이 이전 상태를 그대로 들고 있게 된다. */
type WorkStatus = 'working' | 'done' | ''
type WorkCard = {
  id: string
  floor?: string
  barcode?: string
  lotNo?: string
  partner?: string
  product?: string
  spec?: string
  workStatus?: WorkStatus
  workStartedAt?: string
  workStartedBy?: string
  workDoneAt?: string
  workDoneBy?: string
  /** 이 롤을 작업한 생산 라인 번호 (lib/production-lines). 0 = 안 고름 */
  workLine?: number
  /** 현장에서 체크한 불량 표시 */
  workDefect?: boolean
  /** 불량 종류 (lib/work-defect) */
  workDefectType?: string
  /** 현장 비고 */
  workNote?: string
  /** 도금 후 수량 ('26 EA' 처럼 숫자 + 단위). 작업 완료 때 작업자가 적는다. */
  platedQuantity?: string
}

/** 작업 완료 때 받은 도금 후 수량을 '26 EA' 꼴로 정리한다. 형식이 틀리면 빈 값. */
function cleanPlatedQuantity(value: unknown) {
  const match = str(value).replace(/,/g, '').match(/^(\d+(?:\.\d+)?)\s*(Kg|EA|R)$/i)
  if (!match || !(Number(match[1]) > 0)) return ''
  const unit = match[2].toUpperCase() === 'KG' ? 'Kg' : match[2].toUpperCase()
  return `${match[1]} ${unit}`
}

const str = (value: unknown) => (typeof value === 'string' ? value.trim() : '')
const ACTION_LABEL = { start: '작업 시작', done: '작업 완료', reset: '작업 취소' } as const

/** 공용 현장 계정(작업자)이 지우는 동작을 할 때 넣는 관리자 번호. .env 의 WORK_ADMIN_PIN */
function pinOk(pin: unknown) {
  const expected = (process.env.WORK_ADMIN_PIN ?? '').trim()
  return !!expected && str(pin) === expected
}

/**
 * 현장 작업: 이력카드 한 장(롤 하나)의 작업을 시작·완료·취소한다.
 * 같은 바코드의 이력카드(롤)들을 보고 바코드 상태를 맞춘다.
 *   작업 중인 롤이 있으면 '작업중', 몇 개만 끝나고 진행 중인 롤이 없으면 '대기',
 *   모두 끝나면 '작업완료'를 거쳐 바로 '출하대기'로 넘긴다. (출하완료된 바코드는 건드리지 않는다.)
 */
export async function POST(request: NextRequest) {
  const auth = await authorize(request, { editDenied: '작업 상태를 바꿀 권한이 없습니다.' })
  if ('response' in auth) return auth.response
  const { user } = auth

  const body = await request.json().catch(() => ({}))
  const id = str(body.id)
  const action = body.action as keyof typeof ACTION_LABEL
  if (!id || !(action in ACTION_LABEL || body.action === 'line' || body.action === 'memo')) return apiError('요청이 올바르지 않습니다.', 400)

  const [card] = await findRecords<WorkCard>('lot-cards', (row) => row.id === id, 1)
  if (!card) return apiError('이력카드를 찾을 수 없습니다.', 404)
  if (!canOperateFloor(user, card.floor ?? '1')) return apiError('다른 층 작업은 바꿀 수 없습니다.', 403)

  // 작업자 계정은 지우는 동작(작업 취소 · 불량 표시 해제)에 관리자 번호가 필요하다.
  const erasing = action === 'reset' || (body.action === 'memo' && body.defect === false && card.workDefect === true)
  if (erasing && isWorkerUser(user) && !pinOk(body.pin)) {
    return NextResponse.json({ error: '관리자 번호가 맞지 않습니다.', needPin: true }, { status: 403 })
  }

  // 불량 체크 · 비고: 작업 상태는 그대로 두고 이 두 칸만 바꾼다.
  if (body.action === 'memo') {
    const memo: Partial<WorkCard> = {}
    if (typeof body.defect === 'boolean') {
      memo.workDefect = body.defect
      memo.workDefectType = body.defect ? cleanWorkDefectType(body.defectType) : ''
    }
    if (typeof body.note === 'string') memo.workNote = body.note.trim().slice(0, 500)
    const saved = await patchRecord<WorkCard>('lot-cards', id, memo)
    if (!saved) return apiError('이력카드를 찾을 수 없습니다.', 404)
    const what = [[str(card.partner), str(card.product) || str(card.spec)].filter(Boolean).join(' · '), `${card.floor ?? '1'}층 · LOT ${str(card.lotNo) || '-'}`].join('\n')
    if (memo.workDefect === true && !card.workDefect) {
      await pushNotification({
        title: `불량${str(saved.workDefectType) ? ` · ${str(saved.workDefectType)}` : ''} · ${user.displayName}`,
        body: [what, str(saved.workNote)].filter(Boolean).join('\n'),
        recipients: workRecipients(Number(card.floor ?? 1)),
      }).catch(() => undefined)
    }
    const changes = [
      ...(memo.workDefect !== undefined && memo.workDefect !== !!card.workDefect ? [memo.workDefect ? `불량 체크${memo.workDefectType ? ` (${memo.workDefectType})` : ''}` : '불량 해제'] : []),
      ...(memo.workNote !== undefined && memo.workNote !== str(card.workNote) ? [`비고: ${memo.workNote || '(지움)'}`] : []),
    ]
    if (changes.length) {
      await appendAuditLog({ action: 'UPDATE', target: 'lot-card', detail: `${what}\n${changes.join(' · ')}`, userId: user.id, userName: user.displayName })
    }
    return NextResponse.json({ data: saved })
  }

  // 라인 고르기: 작업 상태는 그대로 두고 라인만 바꾼다.
  if (body.action === 'line') {
    const floor = Number(card.floor ?? 1)
    const line = Number(body.line ?? 0)
    if (line && !linesOf(floor).some((item) => item.no === line)) return apiError('이 층에 없는 라인입니다.', 400)
    const saved = await patchRecord<WorkCard>('lot-cards', id, { workLine: line })
    if (!saved) return apiError('이력카드를 찾을 수 없습니다.', 404)
    await appendAuditLog({
      action: 'UPDATE',
      target: 'lot-card',
      detail: [[str(card.partner), str(card.product) || str(card.spec)].filter(Boolean).join(' · '), `LOT ${str(card.lotNo) || '-'} 라인: ${lineName(floor, line) || '안 고름'}`].join('\n'),
      userId: user.id,
      userName: user.displayName,
    })
    return NextResponse.json({ data: saved })
  }

  const now = new Date().toISOString()
  const patch: Partial<WorkCard> =
    action === 'start'
      ? { workStatus: 'working', workStartedAt: now, workStartedBy: user.displayName, workDoneAt: '', workDoneBy: '' }
      : action === 'done'
        ? { workStatus: 'done', workStartedAt: card.workStartedAt || now, workStartedBy: card.workStartedBy || user.displayName, workDoneAt: now, workDoneBy: user.displayName }
        // 되돌리기 · 작업 취소는 작업 완료 때 적은 도금 후 수량도 지운다.
        : { workStatus: '', workStartedAt: '', workStartedBy: '', workDoneAt: '', workDoneBy: '', platedQuantity: '' }
  // 작업 완료 때 적은 도금 후 수량은 이력카드의 '도금 후' 칸에 넣는다 (출하성적서가 이 값을 쓴다).
  const plated = action === 'done' ? cleanPlatedQuantity(body.platedQuantity) : ''
  if (action === 'done' && body.platedQuantity !== undefined && !plated) return apiError('도금 후 수량이 올바르지 않습니다.', 400)
  if (plated) patch.platedQuantity = plated
  const updated = await patchRecord<WorkCard>('lot-cards', id, patch)
  if (!updated) return apiError('이력카드를 찾을 수 없습니다.', 404)

  // 바코드 상태 맞추기
  const code = str(card.barcode).toUpperCase()
  if (code) {
    const siblings = await findRecords<WorkCard>('lot-cards', (row) => str(row.barcode).toUpperCase() === code)
    const all = siblings.map((row) => (row.id === id ? updated : row))
    const next: BarcodeStatus = all.every((row) => row.workStatus === 'done')
      ? 'shipReady'
      : all.some((row) => row.workStatus === 'working')
        ? 'working'
        : all.some((row) => row.workStatus === 'done')
          ? 'paused'
          : 'received'
    const record = await findTraceBarcode(code)
    if (record && record.status !== next && record.status !== 'shipped') {
      // 작업완료 → 출하대기를 한 번에 넘길 때도 작업완료 기록을 남긴다.
      const entries = next === 'shipReady'
        ? [{ status: 'done' as const, at: now, by: user.displayName }, { status: next, at: now, by: user.displayName }]
        : [{ status: next, at: now, by: user.displayName }]
      await patchRecord<TraceBarcode>(TRACE_BARCODE_COLLECTION, record.id, (current) => ({
        status: next,
        statusLog: [...(current.statusLog ?? []), ...entries].slice(-50),
      }))
      if (record.inventoryId) await updateInventory(record.inventoryId, { workStage: stageForStatus(next) })
    }
  }

  // 현장 작업 알림 (시작·완료·취소)
  const cardFloor = Number(card.floor ?? 1)
  const line = lineName(cardFloor, Number(card.workLine ?? 0))
  await pushNotification({
    title: `${ACTION_LABEL[action]} · ${user.displayName}`,
    body: [[str(card.partner), str(card.product) || str(card.spec)].filter(Boolean).join(' · '), [`${cardFloor}층`, line, `LOT ${str(card.lotNo) || '-'}`].filter(Boolean).join(' · ')].filter(Boolean).join('\n'),
    recipients: workRecipients(cardFloor),
  }).catch(() => undefined)

  await appendAuditLog({
    action: 'UPDATE',
    target: 'lot-card',
    detail: [[str(card.partner), str(card.product) || str(card.spec)].filter(Boolean).join(' · '), `LOT ${str(card.lotNo) || '-'} ${ACTION_LABEL[action]}${plated ? ` · 도금 후 ${plated}` : ''}`].join('\n'),
    userId: user.id,
    userName: user.displayName,
  })

  return NextResponse.json({ data: updated })
}
