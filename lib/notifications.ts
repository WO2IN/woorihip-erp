import { deleteRecord, deleteRecordsWhere, listRecords, putRecord } from '@/lib/records'

/** 화면 위에 띄우는 알림 한 건. 받는 사람은 표시 이름(displayName)으로 정한다. */
export interface AppNotification {
  id: string
  at: string
  title: string
  body: string
  recipients: string[]
}

const COLLECTION = 'notifications'
const KEEP_DAYS = 7

/**
 * 현장 작업 알림(작업 시작·완료·취소)을 받을 사람 (표시 이름).
 * 모든 층 알림은 ALL 이 받고, 그 층 담당은 층별로 더 받는다. 사람을 늘리려면 여기에 이름을 더한다.
 */
const WORK_RECIPIENTS_ALL = ['나우인', '조승현', '강희권']
const WORK_RECIPIENTS_BY_FLOOR: Record<number, string[]> = { 1: ['심문경'], 3: ['고은채'] }

export function workRecipients(floor: number) {
  return [...WORK_RECIPIENTS_ALL, ...(WORK_RECIPIENTS_BY_FLOOR[floor] ?? [])]
}

export async function pushNotification(input: Omit<AppNotification, 'id' | 'at'>) {
  if (input.recipients.length === 0) return
  const now = new Date()
  await putRecord<AppNotification>(COLLECTION, { id: crypto.randomUUID(), at: now.toISOString(), ...input })
  // 오래된 알림은 지운다.
  const cutoff = new Date(now.getTime() - KEEP_DAYS * 86_400_000).toISOString()
  await deleteRecordsWhere<AppNotification>(COLLECTION, (row) => row.at < cutoff)
}

export async function notificationsFor(displayName: string, since: string) {
  return (await listRecords<AppNotification>(COLLECTION))
    .filter((row) => row.at > since && row.recipients.includes(displayName))
    .sort((a, b) => a.at.localeCompare(b.at))
}

/** 내 알림 지우기: 받는 사람 목록에서 나만 뺀다 (아무도 안 남으면 알림 자체를 지운다). ids 가 없으면 내 알림 전부. */
export async function removeNotificationsFor(displayName: string, ids?: string[]) {
  const targets = (await listRecords<AppNotification>(COLLECTION))
    .filter((row) => row.recipients.includes(displayName) && (!ids || ids.includes(row.id)))
  for (const row of targets) {
    const recipients = row.recipients.filter((name) => name !== displayName)
    if (recipients.length === 0) await deleteRecord(COLLECTION, row.id)
    else await putRecord<AppNotification>(COLLECTION, { ...row, recipients })
  }
  return targets.length
}
