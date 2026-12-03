import { localIsoDate } from '@/lib/date-nav'
/** QSA 품질심사 · QPA 공정심사 · SELF 자체 Audit (고객 요청으로 우리가 자체 점검하고 결과를 고객사에 메일로 보내는 것) */
export type AuditKind = 'QSA' | 'QPA' | 'SELF'

/** 화면에 보이는 구분 이름 */
export const AUDIT_KIND_LABEL: Record<AuditKind, string> = { QSA: 'QSA', QPA: 'QPA', SELF: '자체 Audit' }

export interface AuditRow {
  id: string
  kind: AuditKind
  company: string
  scope: string
  auditDate: string
  count: number
  done: number
  dueDate: string
  closeDate: string
  doneDate: string
  dept: string
  owner: string
}

export function openOf(row: Pick<AuditRow, 'count' | 'done'>) {
  return Math.max(0, row.count - row.done)
}

export function rateOf(row: Pick<AuditRow, 'count' | 'done'>) {
  return row.count ? Math.round((row.done / row.count) * 1000) / 10 : 0
}

export function statusOf(row: AuditRow) {
  const open = openOf(row)
  const today = localIsoDate()
  if (row.auditDate && row.auditDate > today) return '예정'
  if (open === 0 && row.closeDate) return '종결'
  if (open > 0 && row.dueDate && row.dueDate < today) return '지연'
  if (open > 0 && row.dueDate && row.dueDate >= today) return '진행'
  return '미진행'
}

export function asKind(kind: string): AuditKind {
  if (kind === 'SELF') return 'SELF'
  return kind === 'QPA' || kind === 'SPA' ? 'QPA' : 'QSA'
}
