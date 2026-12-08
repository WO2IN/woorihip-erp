import { ProcessNonconformity, WorkflowStatus } from '@/lib/non-conformity'
import { CUSTOMER_NC_RESPONSE_DAYS, PROCESS_NC_ACTIONS, addDaysToIsoDate, customerNcDefectType, emptyProcessNcActions, ncResponseDueDate, todayOccurrenceDate } from '@/lib/non-conformity'
import { FLOOR_OPTIONS, formatFloorLabel } from '@/lib/floor'

export const API = '/api/quality/process-nonconformities'
export const FILTER_ALL = '__all__'
export const PAGE_SIZE = 15
export const dateInputClass = 'h-7 min-w-0 border-0 bg-transparent px-0 text-[13px] shadow-none focus-visible:ring-0 [&::-webkit-calendar-picker-indicator]:ml-0'
export const selectTriggerClass = 'h-7 min-h-0 w-full border-0 bg-transparent px-0 py-0 text-[13px] shadow-none focus-visible:ring-0'

export type StatusFilter = 'all' | 'in_progress' | 'closed' | 'overdue'

export const STATUS_FILTERS: { key: StatusFilter; label: string }[] = [
  { key: 'all', label: '전체' },
  { key: 'in_progress', label: '진행중' },
  { key: 'closed', label: '종결' },
  { key: 'overdue', label: '기한 초과' },
]

export const STAGES = ['발견', '원인분석', '대책수립', '조치', '유효성 확인', '종결'] as const

export type ProcessNcSortKey = 'code' | 'date' | 'floor' | 'line' | 'process' | 'part' | 'type' | 'qty' | 'actions' | 'stage' | 'recurred'

export const SORT_COLUMNS: { key: ProcessNcSortKey; label: string }[] = [
  { key: 'code', label: 'No' },
  { key: 'date', label: '발생일' },
  { key: 'floor', label: '층' },
  { key: 'line', label: '라인' },
  { key: 'process', label: '공정' },
  { key: 'part', label: '품번' },
  { key: 'type', label: '불량유형' },
  { key: 'qty', label: '수량' },
  { key: 'actions', label: '처리' },
  { key: 'stage', label: '진행상태' },
  { key: 'recurred', label: '재발' },
]

export const TEXT_SORT_KEYS = new Set<ProcessNcSortKey>(['code', 'floor', 'line', 'process', 'part', 'type', 'actions'])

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

export function workflowOf(row: ProcessNonconformity) {
  if (row.countermeasurePlan || row.effectivenessVerification) {
    return {
      countermeasurePlan: row.countermeasurePlan ?? 'not_started',
      processingResult: row.processingResult,
      effectivenessVerification: row.effectivenessVerification ?? 'not_started',
    }
  }
  if (row.processingResult === 'done') {
    return { countermeasurePlan: 'done' as const, processingResult: 'done' as const, effectivenessVerification: 'done' as const }
  }
  if (row.processingResult === 'in_progress') {
    return { countermeasurePlan: 'done' as const, processingResult: 'in_progress' as const, effectivenessVerification: 'not_started' as const }
  }
  return { countermeasurePlan: 'not_started' as const, processingResult: 'not_started' as const, effectivenessVerification: 'not_started' as const }
}

export function isClosed(row: ProcessNonconformity) {
  const status = workflowOf(row)
  return status.countermeasurePlan === 'done' && status.processingResult === 'done' && status.effectivenessVerification === 'done'
}

export function isOverdue(row: ProcessNonconformity, today: string) {
  if (isClosed(row)) return false
  return today > ncResponseDueDate(row)
}

export function stageIndex(row: ProcessNonconformity) {
  const status = workflowOf(row)
  if (status.countermeasurePlan === 'done' && status.processingResult === 'done' && status.effectivenessVerification === 'done') return 5
  if (status.effectivenessVerification !== 'not_started') return 4
  if (status.processingResult !== 'not_started') return 3
  if (status.countermeasurePlan === 'done') return 2
  if (status.countermeasurePlan === 'in_progress') return 1
  return 0
}

export function stageStatuses(index: number): Pick<ProcessNonconformity, 'countermeasurePlan' | 'processingResult' | 'effectivenessVerification'> {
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

export function defectTypeOf(row: ProcessNonconformity) {
  return customerNcDefectType(row)
}

export function actionLabels(row: ProcessNonconformity) {
  return PROCESS_NC_ACTIONS.filter(({ key }) => row.actions[key]).map(({ label }) => label)
}

export function formatQty(value: number | null | undefined) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '—'
  return value.toLocaleString('ko-KR')
}

export function compareText(a: string, b: string) {
  return a.localeCompare(b, 'ko', { numeric: true, sensitivity: 'base' })
}

export function compareProcessNc(
  a: ProcessNonconformity,
  b: ProcessNonconformity,
  key: ProcessNcSortKey,
  order: 'asc' | 'desc',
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
    case 'floor':
      result = compareText(formatFloorLabel(a.occurrenceLine), formatFloorLabel(b.occurrenceLine))
      break
    case 'line':
      result = compareText(a.lineName ?? '', b.lineName ?? '')
      break
    case 'process':
      result = compareText(a.processName ?? '', b.processName ?? '')
      break
    case 'part':
      result = compareText(a.partNo ?? '', b.partNo ?? '')
      break
    case 'type':
      result = compareText(defectTypeOf(a), defectTypeOf(b))
      break
    case 'qty': {
      const left = typeof a.defectQty === 'number' ? a.defectQty : null
      const right = typeof b.defectQty === 'number' ? b.defectQty : null
      if (left == null || right == null) return left == null && right == null ? 0 : left == null ? 1 : -1
      result = left - right
      break
    }
    case 'actions':
      result = compareText(actionLabels(a).join(' · '), actionLabels(b).join(' · '))
      break
    case 'stage':
      result = stageIndex(a) - stageIndex(b)
      break
    case 'recurred':
      result = Number(a.recurred === true) - Number(b.recurred === true)
      break
  }
  if (result !== 0) return result * sign
  return b.occurrenceDate.localeCompare(a.occurrenceDate) || b.createdAt.localeCompare(a.createdAt)
}

export type ProcessNcForm = ReturnType<typeof emptyProcessNcForm>

export function emptyProcessNcForm() {
  return {
    occurrenceDate: todayOccurrenceDate(),
    responseDueDate: addDaysToIsoDate(todayOccurrenceDate(), CUSTOMER_NC_RESPONSE_DAYS),
    occurrenceLine: FLOOR_OPTIONS[0].label as string,
    lineName: '',
    processName: '',
    partNo: '',
    defectType: '',
    defectQty: '',
    customerCompany: '',
    description: '',
    assignee: '',
    responsible: '',
    remarks: '',
    recurred: false,
    countermeasurePlan: 'not_started' as WorkflowStatus,
    processingResult: 'not_started' as WorkflowStatus,
    effectivenessVerification: 'not_started' as WorkflowStatus,
    actions: emptyProcessNcActions(),
  }
}

export function processRowToForm(row: ProcessNonconformity): ProcessNcForm {
  return {
    occurrenceDate: row.occurrenceDate,
    responseDueDate: ncResponseDueDate(row),
    occurrenceLine: row.occurrenceLine,
    lineName: row.lineName ?? '',
    processName: row.processName ?? '',
    partNo: row.partNo ?? '',
    defectType: row.defectType ?? '',
    defectQty: typeof row.defectQty === 'number' ? String(row.defectQty) : '',
    customerCompany: row.customerCompany,
    description: row.description,
    assignee: row.assignee ?? '',
    responsible: row.responsible ?? '',
    remarks: row.remarks ?? '',
    recurred: row.recurred === true,
    countermeasurePlan: row.countermeasurePlan ?? workflowOf(row).countermeasurePlan,
    processingResult: row.processingResult,
    effectivenessVerification: row.effectivenessVerification ?? workflowOf(row).effectivenessVerification,
    actions: { ...row.actions },
  }
}

export function formPayload(form: ProcessNcForm) {
  return {
    ...form,
    defectType: form.defectType,
    defectQty: form.defectQty.trim() === '' ? null : Number(form.defectQty.replace(/,/g, '')),
  }
}

export function sortByOccurrence(rows: ProcessNonconformity[]) {
  return [...rows].sort(
    (a, b) => b.occurrenceDate.localeCompare(a.occurrenceDate) || b.createdAt.localeCompare(a.createdAt),
  )
}
