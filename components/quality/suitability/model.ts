import { cn } from '@/lib/utils'

export type Scores = {
  academic: number
  education: number
  skills: number[]
  career: number
  /** 검사원/내부심사원 평가 (10문항 · 1점×10, 추후 문항 UI 연동) */
  evalExam: number
}

export type EvalSheetKind = 'inspector' | 'internal-audit'

export const EVAL_SHEET_TABS: { id: 'all' | EvalSheetKind; label: string }[] = [
  { id: 'all', label: '전체' },
  { id: 'internal-audit', label: '내부심사원' },
  { id: 'inspector', label: '검사원' },
]

export const EVAL_FORM_OPTIONS: { id: EvalSheetKind; label: string; basis: string; passDoc: string }[] = [
  { id: 'inspector', label: '검사원', basis: 'WR-MP-1002 [부표3]', passDoc: 'WR-MP-1002 [부표3]' },
  { id: 'internal-audit', label: '내부심사원', basis: 'WR-MP-1001 [부표2]', passDoc: 'WR-MP-1001 [부표2]' },
]

export const GRANT_MANAGEMENT_ROWS: Record<EvalSheetKind, { term: string; detail: string }[]> = {
  inspector: [
    { term: '재평가', detail: '연 1회 정기 · 6개월 이상 \n검사 미수행 시' },
    { term: '정지', detail: '판정 오류로 고객 유출 · 불만 → 즉시 정지 → 재교육 → 재평가 합격 시 복귀' },
    { term: '기록', detail: '적격성 평가표 · 자격자 명단 · 교육일지' },
  ],
  'internal-audit': [],
}

/** 내부심사원 적격성평가서 — 사이드 「자격 관리 기준」(WR-MP-1001 부표2) */
export const INTERNAL_AUDIT_QUAL_CRITERIA: { term: string; detail: string }[] = [
  { term: '단독심사', detail: '공동심사 2회 이상 수행 후 \n가능 · 자기 부서 심사 금지' },
  { term: '자격 유지', detail: '연 1회 이상 심사 참여 + \n연 1회 역량 재평가' },
  { term: '자격 정지', detail: '1년 이상 심사 미수행 시 \n재교육 후 재평가\n(IATF 16949 7.2.3)' },
]

export const GRANT_PIPELINE: Record<EvalSheetKind, { id: string; label: string }[]> = {
  inspector: [
    { id: 'ojt', label: 'OJT 완료' },
    { id: 'score', label: '점수 평가' },
    { id: 'practical', label: '실기 ①~④' },
    { id: 'approve', label: '부장 승인' },
    { id: 'register', label: '명단 등재' },
  ],
  'internal-audit': [
    { id: 'train', label: '교육·참관' },
    { id: 'score', label: '점수 평가' },
    { id: 'joint', label: '공동심사' },
    { id: 'approve', label: '부장 승인' },
    { id: 'register', label: '명단 등재' },
  ],
}

export const DEFAULT_PIPELINE_ACTIVE: Record<EvalSheetKind, string> = {
  inspector: 'practical',
  'internal-audit': 'joint',
}

export const APPROVAL_STEPS = ['작성', '검토', '승인'] as const

export type ApprovalStep = (typeof APPROVAL_STEPS)[number]

export type Person = {
  id: string
  evalType: EvalSheetKind
  name: string
  role: string
  certNo: string
  meta: string
  badge?: string
  note?: string
  dept: string
  title: string
  duty: string
  qual: string
  auditType: string
  requestDept: string
  issued: string
  requested: string
  expiryDate: string
  competencyReeval: string
  scores: Scores | null
}

export const ACADEMIC = [
  { label: '대졸 이상', point: 25 },
  { label: '초대졸', point: 20 },
  { label: '고졸', point: 15 },
]

export const EDUCATION = [
  { label: '20H 이상', point: 20 },
  { label: '20H 미만', point: 15 },
  { label: '10H 미만', point: 10 },
  { label: '5h 미만', point: 5 },
]

export const CAREER = [
  { label: '5년 이상', point: 25 },
  { label: '4년 미만', point: 20 },
  { label: '3년 미만', point: 15 },
  { label: '2년 미만', point: 10 },
  { label: '1년 미만', point: 5 },
]

/** 학력 25 · 교육 20 · 숙련도 20 · 경력 25 · 평가구분 10 */
export const SCORE_TOTAL_MAX = 100

export const SKILL_ROWS_BY_EVAL: Record<EvalSheetKind, string[]> = {
  inspector: ['제품 도면 해독', '제품 도금두께 측정', '측정기 운영', '제품 목시검사'],
  'internal-audit': [
    'ISO 9001 · IATF 16949 요구사항 이해',
    '고객 및 Core Tools 요구사항 이해',
    '내부심사 운영 및 종결 방법 이해',
    '제품 요구사항 및 적합성 검증 방법 이해',
  ],
}

export function skillRowsFor(evalType: EvalSheetKind) {
  return SKILL_ROWS_BY_EVAL[evalType]
}

export const SKILL_SCALE = [5, 4, 3, 2, 1]

export const EVAL_EXAM_MAX = 10

export const EVAL_EXAM_SCALE = [10, 9, 8, 7, 6, 5, 4, 3, 2, 1]

export function evalExamItemLabel(evalType: EvalSheetKind) {
  return evalType === 'inspector' ? '검사원 평가' : '내부심사원 평가'
}

export type GrantStepStatus = 'check' | 'done' | 'wait'

export const GRANT_STEP_STATUS: Record<GrantStepStatus, { label: string; className: string }> = {
  check: { label: '확인필요', className: 'border-amber-200 bg-amber-50 text-amber-800' },
  done: { label: '완료', className: 'border-emerald-200 bg-emerald-50 text-emerald-800' },
  wait: { label: '대기', className: 'border-slate-200 bg-slate-100 text-slate-600' },
}

export const GRANT_STATUS_CYCLE: GrantStepStatus[] = ['check', 'done', 'wait']

export const DEFAULT_GRANT_STATUSES: GrantStepStatus[] = ['check', 'done', 'check', 'check', 'check', 'wait']

export const GRANT_STEP_AUTO_INDEX = 4

export type PracticalGate = 'unevaluated' | 'pass' | 'fail'

export const PRACTICAL_GATE_CYCLE: PracticalGate[] = ['unevaluated', 'pass', 'fail']

export type InspectorPracticalItemId = 'standard' | 'visual' | 'thickness' | 'recording'

export type InspectorPracticalItemState = {
  verdict: PracticalGate
  score: string
  effectiveness: string
  deviation: string
  grr: string
  errors: string
}

export const INSPECTOR_PRACTICAL_ITEM_IDS: InspectorPracticalItemId[] = ['standard', 'visual', 'thickness', 'recording']

export const INSPECTOR_PRACTICAL_ITEMS: {
  id: InspectorPracticalItemId
  no: string
  title: string
  subtitle: string
  core?: boolean
  fields: 'score' | 'effectiveness' | 'thickness' | 'errors'
  basis: string
}[] = [
  {
    id: 'standard',
    no: '①',
    title: '검사기준서·한도견본',
    subtitle: '필기 또는 구술',
    fields: 'score',
    basis: '기준: 80점 이상 (확정 필요)',
  },
  {
    id: 'visual',
    no: '②',
    title: '외관 판정 능력',
    subtitle: '양품·불량 혼합 시편 반복 판정',
    core: true,
    fields: 'effectiveness',
    basis: '기준: 판정 유효성 90% 이상 (AIAG MSA 계수형)',
  },
  {
    id: 'thickness',
    no: '③',
    title: '도금두께 측정',
    subtitle: '표준시편 측정 · Gage R&R',
    core: true,
    fields: 'thickness',
    basis: '기준: 허용오차 이내 · GR&R 수용',
  },
  {
    id: 'recording',
    no: '④',
    title: '기록·판정 절차',
    subtitle: '실습: 성적서·표찰·대장',
    fields: 'errors',
    basis: '기준: 누락·오기 0건',
  },
]

export function emptyInspectorPracticalState(): Record<InspectorPracticalItemId, InspectorPracticalItemState> {
  return {
    standard: { verdict: 'unevaluated', score: '', effectiveness: '', deviation: '', grr: '', errors: '' },
    visual: { verdict: 'unevaluated', score: '', effectiveness: '', deviation: '', grr: '', errors: '' },
    thickness: { verdict: 'unevaluated', score: '', effectiveness: '', deviation: '', grr: '', errors: '' },
    recording: { verdict: 'unevaluated', score: '', effectiveness: '', deviation: '', grr: '', errors: '' },
  }
}

export function inspectorPracticalGateFromItems(items: Record<InspectorPracticalItemId, InspectorPracticalItemState>): PracticalGate {
  const verdicts = INSPECTOR_PRACTICAL_ITEM_IDS.map((id) => items[id]?.verdict ?? 'unevaluated')
  if (verdicts.some((v) => v === 'fail')) return 'fail'
  if (verdicts.every((v) => v === 'pass')) return 'pass'
  return 'unevaluated'
}

export function grantProcedureStepDefs(formKind: EvalSheetKind, total: number | null) {
  const passLine = passThreshold(formKind)
  const listRecord = formKind === 'internal-audit' ? '내부심사원 명단' : '검사원 명단'
  return [
    { no: '①', title: '선정', requirement: '경력 1년 이상', record: '명단(후보)' },
    { no: '②', title: '교육', requirement: 'IATF · Core Tools', record: '교육일지 20HR' },
    { no: '③', title: '참관', requirement: '심사 1회 이상 참관', record: '참관 기록' },
    { no: '④', title: '공동심사', requirement: '심사원과 1회 이상', record: '심사보고서' },
    {
      no: '⑤',
      title: '평가',
      requirement: `평가표 ${passLine}점 이상`,
      record: total != null ? `평가서 ${total}점` : '평가서 —',
    },
    { no: '⑥', title: '자격부여', requirement: '품질관리부장 승인', record: listRecord },
  ]
}

export function mergeGrantSteps(
  defs: ReturnType<typeof grantProcedureStepDefs>,
  statuses: GrantStepStatus[],
  writtenOk: boolean,
) {
  return defs.map((def, index) => {
    const status =
      index === GRANT_STEP_AUTO_INDEX ? ((writtenOk ? 'done' : 'check') as GrantStepStatus) : statuses[index]
    return {
      ...def,
      status,
      statusEditable: index !== GRANT_STEP_AUTO_INDEX,
    }
  })
}

export function grantProcedureRef(formKind: EvalSheetKind) {
  return formKind === 'internal-audit' ? 'WR-MP-1001 [부표2]' : 'WR-MP-1002 [부표3]'
}

export function practicalCriterionLabel(formKind: EvalSheetKind) {
  return formKind === 'inspector' ? '② 실기 ①~④ 전 항목 합격' : '② 참관·공동심사 절차 완료'
}

export function finalGrantVerdict(hasScores: boolean, scoreMet: boolean, practical: PracticalGate) {
  if (!hasScores || !scoreMet || practical === 'unevaluated') {
    return { label: '보류', className: 'text-sm font-bold text-amber-600' }
  }
  if (practical === 'fail') {
    return { label: '부적격', className: 'text-sm font-bold text-rose-600' }
  }
  return { label: '적격', className: 'text-sm font-bold text-emerald-700' }
}

export function totalOf(scores: Scores | null) {
  if (!scores) return null
  return (
    scores.academic +
    scores.education +
    scores.skills.reduce((sum, value) => sum + value, 0) +
    scores.career +
    (scores.evalExam ?? 0)
  )
}

export const SCORE_TABLE_HEAD =
  'border border-slate-300 bg-sky-100 px-2 py-2 text-xs font-bold text-slate-800 dark:border-slate-600 dark:bg-sky-950/40 dark:text-slate-100'

export const SCORE_TABLE_CELL =
  'border border-slate-200 px-2 py-2.5 align-middle text-[13px] text-slate-800 dark:border-slate-600'

export const SCORE_TABLE_GROUP =
  'border border-slate-200 bg-slate-50/60 px-1.5 py-2.5 align-middle text-center text-[13px] font-bold leading-snug text-slate-800 dark:border-slate-600 dark:bg-muted/20'

export const SCORE_TABLE_SCORE =
  'border border-slate-200 bg-slate-50/80 px-1.5 py-2.5 text-center text-base font-bold tabular-nums text-slate-900 dark:border-slate-600 dark:bg-muted/20'

export const SCORE_TABLE_ITEM =
  'font-semibold leading-snug text-slate-700 whitespace-normal break-keep dark:text-slate-200'

export const SCORE_TABLE_CRITERIA =
  'border border-slate-200 px-1.5 py-2.5 align-middle text-[13px] text-slate-800 dark:border-slate-600'

/** 숙련도 5·4·3·2·1 — 열 정렬용 */
export const SCORE_SKILL_GRID = 'grid grid-cols-5 gap-1 print:hidden'

/** 학력·교육·경력 — 가변 너비 pill */
export const SCORE_OPTION_ROW = 'flex flex-wrap items-center gap-1.5 print:hidden'

export function scoreSkillChoiceTone(point: number, selected: number) {
  return cn(
    'inline-flex size-9 shrink-0 items-center justify-center rounded-md border text-sm font-bold tabular-nums transition-colors',
    point === selected
      ? 'border-transparent bg-[#00875A] text-white shadow-sm'
      : 'border-slate-300 bg-white text-slate-800 hover:border-emerald-600/45 dark:border-slate-500 dark:bg-background',
  )
}

export function scoreOptionChoiceTone(point: number, selected: number) {
  return cn(
    'rounded-md border px-2 py-2 text-center text-xs font-semibold leading-tight whitespace-nowrap transition-colors',
    point === selected
      ? 'border-transparent bg-[#00875A] text-white shadow-sm'
      : 'border-slate-300 bg-white text-slate-800 hover:border-emerald-600/45 dark:border-slate-500 dark:bg-background',
  )
}

export function evalRoleBadgeClass(evalType: EvalSheetKind) {
  return evalType === 'internal-audit'
    ? 'bg-violet-100 text-violet-800 ring-1 ring-violet-200/80 dark:bg-violet-500/15 dark:text-violet-300 dark:ring-violet-500/30'
    : 'bg-sky-100 text-sky-800 ring-1 ring-sky-200/80 dark:bg-sky-500/15 dark:text-sky-300 dark:ring-sky-500/30'
}

export function toDateInput(value: string) {
  const trimmed = value.trim()
  if (!trimmed) return ''
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed
  const match = trimmed.match(/^(\d{4})[./-](\d{1,2})[./-](\d{1,2})$/)
  if (!match) return ''
  return `${match[1]}-${match[2].padStart(2, '0')}-${match[3].padStart(2, '0')}`
}

export function formatSheetDate(value: string) {
  const iso = toDateInput(value)
  return iso ? iso.replaceAll('-', '.') : ''
}

export function formatListExpiry(expiryDate: string) {
  return formatSheetDate(expiryDate) || '(미기재)'
}

export function withCurrentOption(options: readonly string[], current: string) {
  const trimmed = current.trim()
  if (trimmed && !options.includes(trimmed)) return [trimmed, ...options]
  return [...options]
}

export const AUDIT_TYPE_OPTIONS = ['신규', '재평가', '정기', '특별'] as const

export function evalRoleFromKind(kind: EvalSheetKind) {
  return kind === 'inspector'
    ? { role: '검사원', qual: '검사원' }
    : { role: '내부심사원', qual: '내부심사원' }
}

export function passThreshold(evalType: EvalSheetKind) {
  return evalType === 'internal-audit' ? 80 : 60
}

export function writtenVerdict(evalType: EvalSheetKind, total: number | null): '적격' | '미달' | null {
  if (total == null) return null
  return total >= passThreshold(evalType) ? '적격' : '미달'
}

export const APPROVAL_STATUS_BADGE = {
  emerald:
    'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-500/10 dark:text-emerald-300',
  blue: 'border-blue-200 bg-blue-50 text-blue-800 dark:border-blue-500/40 dark:bg-blue-500/10 dark:text-blue-300',
  amber:
    'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200',
} as const

export function sheetApprovalStatus(signs: Partial<Record<ApprovalStep, string>>) {
  if (signs['승인']) return { label: '승인 완료', tone: 'emerald' as const }
  if (signs['검토']) return { label: '결재 진행', tone: 'blue' as const }
  return { label: '결재 대기', tone: 'amber' as const }
}
