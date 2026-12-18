import type { SkillSetup } from '@/lib/inspector-skill'
import type { VisualQuestion } from '@/lib/inspector-visual'

/**
 * 검사원 평가 배정: 관리자가 배정 → 응시자가 "내 시험"에서 단계별로 제출 → 서버가 채점해 기록을 남긴다.
 * 이 파일은 응시자 화면도 쓰므로 문제·정답을 가져오지 않는다 (채점은 lib/exam-assignment-grade.ts).
 */
export const EXAM_ASSIGNMENT_COLLECTION = 'inspectorExamAssignments'

export type AssignPaperId = 'basic' | 'practical' | 'rr' | 'visual'
export const ASSIGN_PAPERS: { id: AssignPaperId; step: string; title: string; stages: string[] }[] = [
  { id: 'basic', step: '1안', title: '기본 시험지', stages: ['답안'] },
  { id: 'practical', step: '2안', title: '실기 확인', stages: ['답안'] },
  { id: 'rr', step: '3안', title: 'R&R 게이지', stages: ['1회차 측정', '2회차 측정', '3회차 측정'] },
  { id: 'visual', step: '4안', title: '외관검사', stages: ['1차 판정', '2차 판정'] },
]
export const assignPaper = (id: string) => ASSIGN_PAPERS.find((item) => item.id === id) ?? null

export type VisualPick = { t: 'OK' | 'NG'; d: string }
/** 제출한 단계별 답. 1·2안: 고른 번호들, R&R: 시료별 측정값, 외관: 문항 원래 순서의 판정 */
export type StageAnswer = number[] | VisualPick[]
export type ExamResult = { headline: string; verdict: string; passed: boolean }

export type ExamAssignment = {
  id: string
  paperId: AssignPaperId
  examineeId: string
  examinee: string
  supervisor: string
  /** 응시 기한 (그날까지). 빈칸이면 기한 없음 */
  dueDate: string
  setup: SkillSetup
  /** 외관검사: 배정할 때의 문항·정답과 2차 순서 */
  questions?: VisualQuestion[]
  order2?: number[]
  stages: StageAnswer[]
  startedAt?: string
  submittedAt?: string
  recordId?: string
  result?: ExamResult
  assignedById: string
  assignedByName: string
  assignedAt: string
}

export type ExamStatus = 'waiting' | 'working' | 'expired' | 'submitted'
export const EXAM_STATUS_LABEL: Record<ExamStatus, string> = { waiting: '응시 전', working: '응시 중', expired: '기한 지남', submitted: '제출 완료' }
export function examStatus(row: Pick<ExamAssignment, 'submittedAt' | 'startedAt' | 'dueDate'>, today: string): ExamStatus {
  if (row.submittedAt) return 'submitted'
  if (row.dueDate && today > row.dueDate) return 'expired'
  return row.startedAt ? 'working' : 'waiting'
}

/** 대장 이름과 계정 이름은 띄어쓰기만 다를 수 있다 (예: '현 미') */
export const sameExaminee = (a: string, b: string) => a.replace(/\s/g, '') === b.replace(/\s/g, '') && a.trim() !== ''

/** 응시자에게 보내는 모양 (답안·정답은 뺀다) */
export type MyExam = {
  id: string
  paperId: AssignPaperId
  supervisor: string
  dueDate: string
  status: ExamStatus
  stage: number
  submittedAt: string
  result: ExamResult | null
}
/** 지금 풀 단계의 문제 (정답 없음) */
export type MyExamPaper =
  | { kind: 'choice'; questions: { prompt: string; options: string[] }[] }
  | { kind: 'measure'; count: number; info: [string, string][] }
  | { kind: 'visual'; questions: string[]; defects: { name: string; desc: string }[]; info: [string, string][] }
