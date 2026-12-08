/** 업무 진행: 완료 / 진행중 / 미진행 (양식의 색 점) */
export type WorkflowStatus = 'done' | 'in_progress' | 'not_started'

export const WORKFLOW_STATUS_ORDER: WorkflowStatus[] = ['done', 'in_progress', 'not_started']

export const WORKFLOW_STATUS_LABEL: Record<WorkflowStatus, string> = {
  done: '완료',
  in_progress: '진행중',
  not_started: '미진행',
}

/** YYYY-MM-DD (로컬 날짜) */
export function todayOccurrenceDate(): string {
  const d = new Date()
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function parseOccurrenceDate(value: unknown, fallbackIso?: string): string {
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value.trim())) {
    return value.trim()
  }
  if (fallbackIso) {
    const part = fallbackIso.slice(0, 10)
    if (/^\d{4}-\d{2}-\d{2}$/.test(part)) return part
  }
  return todayOccurrenceDate()
}

/**
 * 고객 부적합과 같은 양식으로 기록하는 부적합 구분. 각자 따로 저장된다.
 * (고객 부적합만 KPI·대시보드 미결 수에 들어간다.)
 */
export const NC_VARIANTS = {
  customer: { label: '고객 부적합', short: '고객부적합', collection: 'customerNonconformities' },
  incoming: { label: '입고 부적합', short: '입고부적합', collection: 'incomingNonconformities' },
  outgoing: { label: '출고 부적합', short: '출고부적합', collection: 'outgoingNonconformities' },
} as const
export type NcVariant = keyof typeof NC_VARIANTS

export function ncVariantOf(value: unknown): NcVariant {
  return typeof value === 'string' && value in NC_VARIANTS ? (value as NcVariant) : 'customer'
}

/** 부적합 건에 붙이는 서류 칸 */
export const NC_DOC_SLOTS = {
  countermeasure: { field: 'countermeasureFile', label: '대책서' },
  phenomenon: { field: 'phenomenonFile', label: '불량현상' },
  car: { field: 'carFile', label: 'CAR' },
  reply: { field: 'replyFile', label: '고객 회신서' },
  validity: { field: 'validityFile', label: '유효성 확인 기록' },
} as const
export type NcDocSlot = keyof typeof NC_DOC_SLOTS

export interface CountermeasureFile {
  id: string
  name: string
}

export interface CustomerNonconformity {
  /** true 이면 숨김 처리: 목록·KPI·대시보드에 나오지 않는다. 지우지 않았으니 값을 false 로 돌리면 다시 나온다. */
  hidden?: boolean
  id: string
  /** 발생일 YYYY-MM-DD */
  occurrenceDate: string
  occurrenceCompany: string
  /** 불량 유형 (미입력 시 내용 키워드로 추정) */
  defectType?: string
  /** 품번 */
  partNo?: string
  /** 불량 수량 */
  defectQty?: number | null
  description: string
  /** 회신기한 YYYY-MM-DD. 없으면 접수일+14일 */
  responseDueDate?: string
  countermeasurePlan: WorkflowStatus
  processingResult: WorkflowStatus
  effectivenessVerification: WorkflowStatus
  remarks?: string
  /** 대책서 PDF */
  countermeasureFile?: CountermeasureFile | null
  /** 불량현상 파일 (입고 부적합) */
  phenomenonFile?: CountermeasureFile | null
  /** CAR · 고객 회신서 · 유효성 확인 기록 파일 (대책서와 같은 방식으로 올린다) */
  carFile?: CountermeasureFile | null
  replyFile?: CountermeasureFile | null
  validityFile?: CountermeasureFile | null
  createdAt: string
  updatedAt?: string
  createdBy?: string
  createdById?: string
}

export const CUSTOMER_NC_DEFECT_TYPES = [
  '외관',
  '치수',
  '성능',
  '포장',
  '수량',
  '이종혼입',
  '기타',
] as const

/** 접수일 기준 회신 기한(일). 미종결 건의 기한 초과 판정에 사용 */
export const CUSTOMER_NC_RESPONSE_DAYS = 14

export type CustomerNcStatusFilter = 'all' | 'in_progress' | 'closed' | 'overdue'

export function parseOptionalIsoDate(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  const trimmed = value.trim()
  return /^\d{4}-\d{2}-\d{2}$/.test(trimmed) ? trimmed : undefined
}

export function ncResponseDueDate(row: { occurrenceDate: string; responseDueDate?: string }): string {
  return parseOptionalIsoDate(row.responseDueDate) ?? addDaysToIsoDate(row.occurrenceDate, CUSTOMER_NC_RESPONSE_DAYS)
}

export function addDaysToIsoDate(iso: string, days: number): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso
  const date = new Date(`${iso}T12:00:00`)
  date.setDate(date.getDate() + days)
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function isCustomerNcClosed(row: Pick<CustomerNonconformity, 'countermeasurePlan' | 'processingResult' | 'effectivenessVerification'>) {
  return (
    row.countermeasurePlan === 'done' &&
    row.processingResult === 'done' &&
    row.effectivenessVerification === 'done'
  )
}

export function isCustomerNcOverdue(
  row: Pick<CustomerNonconformity, 'occurrenceDate' | 'responseDueDate' | 'countermeasurePlan' | 'processingResult' | 'effectivenessVerification'>,
  today = todayOccurrenceDate(),
) {
  if (isCustomerNcClosed(row)) return false
  return today > ncResponseDueDate(row)
}

const DEFECT_TYPE_KEYWORDS: { type: (typeof CUSTOMER_NC_DEFECT_TYPES)[number]; tokens: string[] }[] = [
  { type: '외관', tokens: ['외관', '얼룩', 'scratch', '흠집', '오염'] },
  { type: '치수', tokens: ['치수', '공차', '두께'] },
  { type: '성능', tokens: ['성능', '특성', '전기', 'function'] },
  { type: '포장', tokens: ['포장', '라벨', '식별'] },
  { type: '수량', tokens: ['수량', '부족', '과다'] },
  { type: '이종혼입', tokens: ['이종', '혼입', '오조립'] },
]

export function customerNcDefectType(row: Pick<CustomerNonconformity, 'defectType' | 'description'>): string {
  const explicit = row.defectType?.trim()
  if (explicit) return explicit
  const text = row.description.toLowerCase()
  for (const { type, tokens } of DEFECT_TYPE_KEYWORDS) {
    if (tokens.some((token) => text.includes(token.toLowerCase()))) return type
  }
  return '기타'
}

export type ProcessNcActionKey = 'specialAcceptance' | 'quarantine' | 'rework' | 'scrap' | 'return'

export const PROCESS_NC_ACTIONS: { key: ProcessNcActionKey; label: string }[] = [
  { key: 'specialAcceptance', label: '특채' },
  { key: 'quarantine', label: '격리' },
  { key: 'rework', label: '재작업' },
  { key: 'scrap', label: '폐기' },
  { key: 'return', label: '반품' },
]

export function emptyProcessNcActions(): Record<ProcessNcActionKey, boolean> {
  return {
    specialAcceptance: false,
    quarantine: false,
    rework: false,
    scrap: false,
    return: false,
  }
}

export interface ProcessNonconformity {
  /** true 이면 숨김 처리: 목록·KPI·대시보드에 나오지 않는다. 지우지 않았으니 값을 false 로 돌리면 다시 나온다. */
  hidden?: boolean
  id: string
  /** 발생일 YYYY-MM-DD */
  occurrenceDate: string
  /** 층 (1층, 2층, 3층) */
  occurrenceLine: string
  /** 라인 */
  lineName?: string
  /** 공정 */
  processName?: string
  partNo?: string
  defectType?: string
  defectQty?: number | null
  customerCompany: string
  description: string
  /** 회신기한 YYYY-MM-DD. 없으면 발생일+14일 */
  responseDueDate?: string
  actions: Record<ProcessNcActionKey, boolean>
  /** 동일 불량 재발 */
  recurred?: boolean
  remarks?: string
  /** 대책서 PDF */
  countermeasureFile?: CountermeasureFile | null
  /** CAR · 고객 회신서 · 유효성 확인 기록 파일 (대책서와 같은 방식으로 올린다) */
  carFile?: CountermeasureFile | null
  replyFile?: CountermeasureFile | null
  validityFile?: CountermeasureFile | null
  assignee?: string
  responsible?: string
  /** 없으면 처리결과만으로 단계를 잡는다 */
  countermeasurePlan?: WorkflowStatus
  processingResult: WorkflowStatus
  effectivenessVerification?: WorkflowStatus
  createdAt: string
  updatedAt?: string
  createdBy?: string
  createdById?: string
}

/** 두 YYYY-MM-DD 사이의 일수 (to - from). 날짜가 잘못되면 0 */
export function daysUntil(fromIso: string, toIso: string) {
  const from = Date.parse(`${fromIso}T12:00:00`)
  const to = Date.parse(`${toIso}T12:00:00`)
  if (!Number.isFinite(from) || !Number.isFinite(to)) return 0
  return Math.round((to - from) / 86_400_000)
}
