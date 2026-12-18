import type { InternalAuditorExamApproval } from '@/lib/internal-auditor-exam'
import { RR_PRINCIPLES, analyzeRR, type RRConfig, type RRData, type RRPrinciple } from '@/lib/inspector-rr'
import { VISUAL_DEFECTS, analyzeVisual, type Judge, type VisualQuestion, type VisualRow } from '@/lib/inspector-visual'

/** 검사원 평가의 R&R 게이지·외관검사 기록 (기존 1·2안 시험 기록과 따로 보관한다) */
export const INSPECTOR_SKILL_COLLECTION = 'inspectorSkillExams'
export type SkillSheet = 'rr' | 'visual'

/** 화면에 적은 설정값 (글자·숫자만). 계측기 이름, 품명, 평가자 이름 등. */
export type SkillSetup = Record<string, string>

export type RRInput = { config: RRConfig; data: RRData; setup: SkillSetup }
export type VisualInput = { questions: VisualQuestion[]; order2: number[]; rows: VisualRow[]; setup: SkillSetup; checks: boolean[] }

export type InspectorSkillRecord = {
  id: string
  paperId: SkillSheet
  examineeId?: string
  examinee: string
  examDate: string
  supervisor: string
  /** 목록에 보일 판정 (예: '조건부 적합', 'OK (합격)') */
  verdict: string
  passed: boolean
  /** 목록에 보일 핵심 수치 (예: '%GRR 12.4%', '92.5점') */
  headline: string
  input: RRInput | VisualInput
  approvals: InternalAuditorExamApproval[]
  savedById: string
  savedByName: string
  savedAt: string
}

const text = (value: unknown, max: number) => (typeof value === 'string' ? value.trim().slice(0, max) : '')

export function cleanSetup(value: unknown): SkillSetup {
  const out: SkillSetup = {}
  if (!value || typeof value !== 'object') return out
  for (const [key, item] of Object.entries(value as Record<string, unknown>).slice(0, 40)) {
    if (/^[\w-]{1,24}$/.test(key)) out[key] = text(item, 200)
  }
  return out
}

export function cleanRRInput(raw: unknown): RRInput | null {
  if (!raw || typeof raw !== 'object') return null
  const { config, data, setup } = raw as { config?: Partial<RRConfig>; data?: unknown; setup?: unknown }
  const k = Number(config?.k)
  const r = Number(config?.r)
  const n = Number(config?.n)
  if (!Number.isInteger(k) || k < 1 || k > 5 || !Number.isInteger(r) || r < 2 || r > 3 || !Number.isInteger(n) || n < 5 || n > 10) return null
  const clean: RRData = {}
  if (data && typeof data === 'object') {
    for (const [key, value] of Object.entries(data as Record<string, unknown>)) {
      const match = /^(\d)-(\d)-(\d{1,2})$/.exec(key)
      if (!match || typeof value !== 'number' || !Number.isFinite(value)) continue
      if (Number(match[1]) < k || Number(match[2]) < r || Number(match[3]) < n) continue
      clean[key] = value
    }
  }
  const cleaned = cleanSetup(setup)
  if (!RR_PRINCIPLES.includes(cleaned.principle as RRPrinciple)) cleaned.principle = 'XRF'
  return { config: { k, r, n }, data: clean, setup: cleaned }
}

const judgeOf = (value: unknown): Judge => (value === 'OK' || value === 'NG' ? value : '')
const defectOf = (value: unknown) => (typeof value === 'string' && VISUAL_DEFECTS.includes(value) ? value : '')

export function cleanVisualInput(raw: unknown): VisualInput | null {
  if (!raw || typeof raw !== 'object') return null
  const { questions, order2, rows, setup, checks } = raw as Record<string, unknown>
  if (!Array.isArray(questions) || questions.length < 1 || questions.length > 40) return null
  const cleanQuestions: VisualQuestion[] = questions.map((item) => {
    const q = item as Partial<VisualQuestion> | null
    const a = judgeOf(q?.a)
    return { q: text(q?.q, 200), a, d: a === 'NG' ? defectOf(q?.d) : '' }
  })
  const count = cleanQuestions.length
  if (!Array.isArray(rows) || rows.length !== count) return null
  const cleanRows: VisualRow[] = rows.map((item) => {
    const row = item as Partial<VisualRow> | null
    const t1 = judgeOf(row?.t1)
    const t2 = judgeOf(row?.t2)
    return { t1, d1: t1 === 'NG' ? defectOf(row?.d1) : '', t2, d2: t2 === 'NG' ? defectOf(row?.d2) : '' }
  })
  const order = Array.isArray(order2) ? order2.map(Number) : []
  const valid = order.length === count && [...order].sort((a, b) => a - b).every((value, index) => value === index)
  return {
    questions: cleanQuestions,
    order2: valid ? order : Array.from({ length: count }, (_, index) => index),
    rows: cleanRows,
    setup: cleanSetup(setup),
    checks: Array.isArray(checks) ? checks.slice(0, 12).map(Boolean) : [],
  }
}

/** 저장할 때 서버가 다시 계산해 판정을 정한다 (화면에서 보낸 판정은 믿지 않는다). 다 입력하지 않았으면 null. */
export function judgeSkillInput(sheet: SkillSheet, input: RRInput | VisualInput): { verdict: string; passed: boolean; headline: string } | null {
  if (sheet === 'rr') {
    const rr = input as RRInput
    const num = (key: string) => {
      const value = parseFloat(rr.setup[key] ?? '')
      return Number.isNaN(value) ? NaN : value
    }
    const result = analyzeRR(rr.data, rr.config, { lsl: num('lsl'), usl: num('usl'), resolution: num('resolution') }).result
    if (!result) return null
    return { verdict: result.verdict.text, passed: result.verdict.tone !== 'ng', headline: `%GRR ${result.pGRR.toFixed(1)}% · ndc ${result.ndc}` }
  }
  const visual = input as VisualInput
  const result = analyzeVisual(visual.questions, visual.rows).result
  if (!result) return null
  return { verdict: result.pass ? 'OK (합격)' : 'NG (재교육)', passed: result.pass, headline: `${result.score.toFixed(1)}점` }
}
