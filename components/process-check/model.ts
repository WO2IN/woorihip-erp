import {
  PROCESS_CHECK_FIELDS,
  PROCESS_CHECK_SECTIONS,
  PROCESS_LINES,
  ProcessAnswer,
  ProcessCheckRecord,
  ProcessFieldSpec,
  ProcessFloor,
  ProcessTemplate,
  answersForDisplay,
  isOutOfRange,
  processValuesRevealed,
  displayProcessAnswer,
  sectionsOf,
} from '@/lib/process-checklist'

export type Screen = 'board' | 'form' | 'template'

export const hubHref = (floor?: ProcessFloor | null) => (floor ? `/checksheets?floor=${floor}&tab=process` : '/checksheets?tab=process')

export type LineModel = {
  id: string
  name: string
  company: string
  summary: string
  custom: boolean
  /** DB에 저장된 점검표인지 (기본 제공 라인은 부서·점검자를 저장할 수 없다). */
  saved: boolean
  department: string
  inspector: string
  sections: { id: string; title: string; fields: ProcessFieldSpec[] }[]
  fields: ProcessFieldSpec[]
  chartFields: { id: string; label: string; unit: string }[]
}

export function lineModel(id: string, templates: ProcessTemplate[]): LineModel | null {
  const template = templates.find((item) => item.id === id)
  const builtin = template ? undefined : PROCESS_LINES.find((item) => item.id === id)
  if (builtin) {
    return {
      id: builtin.id,
      name: builtin.product,
      company: builtin.company,
      summary: builtin.summary,
      custom: true,
      saved: false,
      department: '',
      inspector: '',
      sections: PROCESS_CHECK_SECTIONS,
      fields: PROCESS_CHECK_FIELDS,
      chartFields: PROCESS_CHECK_SECTIONS.flatMap((section) =>
        section.fields
          .filter((item) => item.type === 'number')
          .map((item) => ({ id: item.id, label: `${section.title} ${item.label}`, unit: item.unit || '' })),
      ),
    }
  }
  if (!template) return null
  const sections = sectionsOf(template)
  const fields = sections.flatMap((section) => section.fields)
  const chartFields = sections.flatMap((section) =>
    section.fields
      .filter((item) => item.type === 'number')
      .map((item) => ({ id: item.id, label: `${section.title} ${item.label}`, unit: item.unit || '' })),
  )
  return {
    id: template.id,
    name: template.name,
    company: '',
    summary: `직접 만든 점검 · 큰 항목 ${sections.length}개 · 항목 ${fields.length}개`,
    custom: true,
    saved: true,
    department: template.department?.trim() ?? '',
    inspector: template.inspector?.trim() ?? '',
    sections,
    fields,
    chartFields,
  }
}

export function seoulClock(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Seoul',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now)
  const pick = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? ''
  const hour = pick('hour') === '24' ? '00' : pick('hour')
  return { date: `${pick('year')}-${pick('month')}-${pick('day')}`, time: `${hour}:${pick('minute')}` }
}

export function nowDate() {
  return seoulClock().date
}

export function nowTime() {
  return seoulClock().time
}

export function sortDesc(records: ProcessCheckRecord[]) {
  return [...records].sort((a, b) => `${b.writtenDate} ${b.writtenTime}`.localeCompare(`${a.writtenDate} ${a.writtenTime}`))
}

export function recordIssues(record: ProcessCheckRecord, fields: ProcessFieldSpec[], secretReveal = false) {
  const answers = answersForDisplay(record, fields, secretReveal)
  const revealed = processValuesRevealed(record, secretReveal)
  let out = 0
  let no = 0
  for (const field of fields) {
    const value = answers[field.id]
    if (revealed && isOutOfRange(field, record.answers[field.id], true)) out += 1
    if (field.type === 'yesno' && value === 'no') no += 1
  }
  return { out, no }
}

export function recordIssuesFromAnswers(answers: Record<string, ProcessAnswer>, fields: ProcessFieldSpec[], checkDeviation = true) {
  let out = 0
  let no = 0
  for (const field of fields) {
    const value = answers[field.id]
    if (checkDeviation && isOutOfRange(field, value, true)) out += 1
    if (field.type === 'yesno' && value === 'no') no += 1
  }
  return { out, no }
}

export const KPI_TONE = {
  emerald: { tile: 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400', value: 'text-emerald-600 dark:text-emerald-400', bar: 'bg-emerald-500' },
  amber: { tile: 'bg-amber-500/15 text-amber-600 dark:text-amber-400', value: 'text-amber-600 dark:text-amber-400', bar: 'bg-amber-500' },
  rose: { tile: 'bg-rose-500/12 text-rose-600 dark:text-rose-400', value: 'text-rose-600 dark:text-rose-400', bar: 'bg-rose-500' },
  violet: { tile: 'bg-violet-500/12 text-violet-600 dark:text-violet-400', value: 'text-foreground', bar: 'bg-violet-500' },
  slate: { tile: 'bg-muted text-muted-foreground', value: 'text-foreground', bar: 'bg-foreground/40' },
} as const

/** 규격 준수율 색: 100% 초록 → 노랑 → 주황 → 70% 이하 빨강으로 연속 변화 */
export const PASS_RATE_RED_AT = 70

export function passRateColor(rate: number) {
  const ratio = Math.min(1, Math.max(0, (rate - PASS_RATE_RED_AT) / (100 - PASS_RATE_RED_AT)))
  const hue = Math.round(ratio * 140)
  return { main: `hsl(${hue} 78% 40%)`, soft: `hsl(${hue} 78% 45% / 0.14)` }
}

export const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토']

export const ACTIVITY_DAYS = 30

export function shiftDate(date: string, days: number) {
  const value = new Date(`${date}T00:00:00Z`)
  value.setUTCDate(value.getUTCDate() + days)
  return value.toISOString().slice(0, 10)
}

export function weekdayOf(date: string) {
  return new Date(`${date}T00:00:00Z`).getUTCDay()
}

export type ActivityDay = { date: string; count: number; out: number; no: number; weekend: boolean }

export const RECORDS_PER_PAGE = 10

export function formatSpecNumber(value: number) {
  return String(Math.round(value * 1000) / 1000)
}

export function numberRangeHint(field: ProcessFieldSpec) {
  if (field.type !== 'number' || field.min == null || field.max == null) return ''
  const unitSuffix = field.unit ? ` ${field.unit}` : ''
  const min = formatSpecNumber(field.min)
  const max = formatSpecNumber(field.max)
  if (field.label.includes('±') || field.label.includes('~')) {
    return `입력 가능: ${min} ~ ${max}${unitSuffix}`
  }
  const center = field.target ?? (field.min + field.max) / 2
  const minus = center - field.min
  const plus = field.max - center
  if (Math.abs(minus - plus) < 0.0005) {
    return `입력 가능: ${min} ~ ${max}${unitSuffix} (기준 ${formatSpecNumber(center)} ± ${formatSpecNumber(plus)})`
  }
  return `입력 가능: ${min} ~ ${max}${unitSuffix} (기준 ${formatSpecNumber(center)}, 허용 −${formatSpecNumber(minus)} · +${formatSpecNumber(plus)})`
}

export function specText(field: ProcessFieldSpec) {
  if (field.type !== 'number' || field.min == null || field.max == null) return ''
  return `${formatSpecNumber(field.min)} ~ ${formatSpecNumber(field.max)}${field.unit ? ` ${field.unit}` : ''}`
}

export const ORG_EMPTY = '__org_empty__'

export function formatAnswer(field: ProcessFieldSpec, value: ProcessAnswer) {
  return displayProcessAnswer(field, value)
}
