import type { CustomerNcStatusFilter, CustomerNonconformity, WorkflowStatus } from '@/lib/non-conformity'
import { CUSTOMER_NC_RESPONSE_DAYS, addDaysToIsoDate, customerNcDefectType, isCustomerNcClosed, ncResponseDueDate, todayOccurrenceDate } from '@/lib/non-conformity'

export const FILTER_ALL = '__all__'
export const PAGE_SIZE = 15
export const dateInputClass = 'h-7 min-w-0 border-0 bg-transparent px-0 text-[13px] shadow-none focus-visible:ring-0 [&::-webkit-calendar-picker-indicator]:ml-0'
export const selectTriggerClass = 'h-7 min-h-0 w-full border-0 bg-transparent px-0 py-0 text-[13px] shadow-none focus-visible:ring-0'

export const STATUS_FILTERS: { key: CustomerNcStatusFilter; label: string }[] = [
  { key: 'all', label: '전체' },
  { key: 'in_progress', label: '진행중' },
  { key: 'closed', label: '종결' },
  { key: 'overdue', label: '기한 초과' },
]

export const STAGES = ['접수', '원인분석', '대책수립', '고객 회신', '유효성 확인', '종결'] as const

export type CustomerNcSortKey = 'code' | 'date' | 'company' | 'part' | 'type' | 'qty' | 'description' | 'due' | 'stage'

export const SORT_COLUMNS: { key: CustomerNcSortKey; label: string }[] = [
  { key: 'code', label: 'No' },
  { key: 'stage', label: '진행상태' },
  { key: 'date', label: '접수일' },
  { key: 'company', label: '고객사' },
  { key: 'part', label: '품번' },
  { key: 'type', label: '불량유형' },
  { key: 'qty', label: '불량 수량' },
  { key: 'description', label: '부적합 내용' },
  { key: 'due', label: '회신기한' },
]

export const STAGE_BADGE = [
  'bg-slate-100 text-slate-600',
  'bg-sky-50 text-sky-700',
  'bg-amber-50 text-amber-800',
  'bg-violet-50 text-violet-700',
  'bg-blue-50 text-blue-700',
  'bg-emerald-50 text-emerald-700',
]


export function yearStartIso() {
  return `${new Date().getFullYear()}-01-01`
}

export function stageIndex(row: CustomerNonconformity) {
  if (isCustomerNcClosed(row)) return 5
  if (row.effectivenessVerification !== 'not_started') return 4
  if (row.processingResult !== 'not_started') return 3
  if (row.countermeasurePlan === 'done') return 2
  if (row.countermeasurePlan === 'in_progress') return 1
  return 0
}

export function stageStatuses(index: number): Pick<CustomerNonconformity, 'countermeasurePlan' | 'processingResult' | 'effectivenessVerification'> {
  const steps: Array<[WorkflowStatus, WorkflowStatus, WorkflowStatus]> = [
    ['not_started', 'not_started', 'not_started'],
    ['in_progress', 'not_started', 'not_started'],
    ['done', 'not_started', 'not_started'],
    ['done', 'in_progress', 'not_started'],
    ['done', 'done', 'in_progress'],
    ['done', 'done', 'done'],
  ]
  const [countermeasurePlan, processingResult, effectivenessVerification] = steps[index] ?? steps[0]
  return { countermeasurePlan, processingResult, effectivenessVerification }
}

export function formatQty(value: number | null | undefined) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '—'
  return value.toLocaleString('ko-KR')
}

function compareText(a: string, b: string) {
  return a.localeCompare(b, 'ko', { numeric: true, sensitivity: 'base' })
}

export function compareCustomerNc(
  a: CustomerNonconformity,
  b: CustomerNonconformity,
  key: CustomerNcSortKey,
  order: 'asc' | 'desc',
  today: string,
  codeById: Map<string, string>,
) {
  const sign = order === 'asc' ? 1 : -1
  let result = 0
  switch (key) {
    case 'code':
      result = compareText(codeById.get(a.id) ?? '', codeById.get(b.id) ?? '')
      break
    case 'date':
      result = a.occurrenceDate.localeCompare(b.occurrenceDate) || a.createdAt.localeCompare(b.createdAt)
      break
    case 'company':
      result = compareText(a.occurrenceCompany, b.occurrenceCompany)
      break
    case 'part':
      result = compareText(a.partNo ?? '', b.partNo ?? '')
      break
    case 'type':
      result = compareText(customerNcDefectType(a), customerNcDefectType(b))
      break
    case 'qty': {
      const left = typeof a.defectQty === 'number' ? a.defectQty : null
      const right = typeof b.defectQty === 'number' ? b.defectQty : null
      if (left == null || right == null) return left == null && right == null ? 0 : left == null ? 1 : -1
      result = left - right
      break
    }
    case 'description':
      result = compareText(a.description, b.description)
      break
    case 'due':
      result = ncResponseDueDate(a).localeCompare(ncResponseDueDate(b))
      break
    case 'stage':
      result = stageIndex(a) - stageIndex(b)
      break
  }
  if (result !== 0) return result * sign
  return b.occurrenceDate.localeCompare(a.occurrenceDate) || b.createdAt.localeCompare(a.createdAt)
}

export type CustomerNcForm = ReturnType<typeof emptyCustomerNcForm>

export const emptyCustomerNcForm = () => ({
  occurrenceDate: todayOccurrenceDate(),
  responseDueDate: addDaysToIsoDate(todayOccurrenceDate(), CUSTOMER_NC_RESPONSE_DAYS),
  occurrenceCompany: '',
  partNo: '',
  defectQty: '',
  defectType: '',
  description: '',
  remarks: '',
  countermeasurePlan: 'not_started' as WorkflowStatus,
  processingResult: 'not_started' as WorkflowStatus,
  effectivenessVerification: 'not_started' as WorkflowStatus,
})

export function customerRowToForm(row: CustomerNonconformity): CustomerNcForm {
  return {
    occurrenceDate: row.occurrenceDate,
    responseDueDate: ncResponseDueDate(row),
    occurrenceCompany: row.occurrenceCompany,
    partNo: row.partNo ?? '',
    defectQty: typeof row.defectQty === 'number' ? String(row.defectQty) : '',
    defectType: row.defectType ?? customerNcDefectType(row),
    description: row.description,
    remarks: row.remarks ?? '',
    countermeasurePlan: row.countermeasurePlan,
    processingResult: row.processingResult,
    effectivenessVerification: row.effectivenessVerification,
  }
}

export function formPayload(form: CustomerNcForm) {
  return {
    ...form,
    defectQty: form.defectQty.trim() === '' ? null : Number(form.defectQty.replace(/,/g, '')),
  }
}


export function sortByOccurrence(rows: CustomerNonconformity[]) {
  return [...rows].sort(
    (a, b) =>
      b.occurrenceDate.localeCompare(a.occurrenceDate) || b.createdAt.localeCompare(a.createdAt),
  )
}

export function productsForCompany(productsByCompany: Record<string, string[]>, company: string) {
  const name = company.trim().replace(/\s+/g, ' ')
  if (!name) return []
  const key = Object.keys(productsByCompany).find((item) => item.trim().replace(/\s+/g, ' ') === name)
  const list = key ? productsByCompany[key] : []
  return [...new Set(list.map((item) => item.trim()).filter(Boolean))]
}
