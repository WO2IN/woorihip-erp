import { assignPaper, examStatus, type ExamAssignment, type ExamResult, type MyExam, type MyExamPaper, type StageAnswer, type VisualPick } from '@/lib/exam-assignment'
import { INSPECTOR_PAPERS, scoreInspectorExam, type InspectorExamRecord } from '@/lib/inspector-exam'
import { rrKey, type RRData } from '@/lib/inspector-rr'
import { judgeSkillInput, type InspectorSkillRecord, type RRInput, type VisualInput } from '@/lib/inspector-skill'
import { VISUAL_DEFECTS, VISUAL_DEFECT_DESC } from '@/lib/inspector-visual'

/** 문제·정답을 다루는 서버 전용 계산. 응시자 화면에서는 가져오지 않는다. */
export const RR_SAMPLES = 10

export function toMyExam(row: ExamAssignment, today: string): MyExam {
  return {
    id: row.id,
    paperId: row.paperId,
    supervisor: row.supervisor,
    dueDate: row.dueDate,
    status: examStatus(row, today),
    stage: row.stages.length,
    submittedAt: row.submittedAt ?? '',
    result: row.result ?? null,
  }
}

const filled = (pairs: [string, string | undefined][]) => pairs.filter((pair): pair is [string, string] => !!pair[1]?.trim())

/** 지금 풀 단계의 문제. 정답과 앞 단계의 답은 넣지 않는다. */
export function stagePaper(row: ExamAssignment): MyExamPaper | null {
  const { setup } = row
  if (row.paperId === 'rr') {
    const spec = setup.lsl && setup.usl ? `${setup.lsl} ~ ${setup.usl} μm` : setup.lsl ? `${setup.lsl} μm 이상` : setup.usl ? `${setup.usl} μm 이하` : ''
    return {
      kind: 'measure',
      count: RR_SAMPLES,
      info: filled([
        ['계측기', [setup.modelCustom, setup.gaugeNo].filter(Boolean).join(' · ')], ['품명', setup.part],
        ['도금 / 소지', [setup.plating, setup.substrate].filter(Boolean).join(' / ')], ['규격', spec], ['측정 위치', setup.position],
      ]),
    }
  }
  if (row.paperId === 'visual') {
    const questions = (row.questions ?? []).map((item) => item.q)
    const order = row.stages.length === 1 ? row.order2 ?? [] : questions.map((_, index) => index)
    return {
      kind: 'visual',
      questions: order.map((index) => questions[index]),
      defects: VISUAL_DEFECTS.map((name) => ({ name, desc: VISUAL_DEFECT_DESC[name] ?? '' })),
      info: filled([['품명', setup.part], ['검사기준서', setup.std], ['조도', setup.lux && `${setup.lux} lx`], ['검사거리', setup.dist && `${setup.dist} mm`]]),
    }
  }
  const paper = INSPECTOR_PAPERS.find((item) => item.id === row.paperId)
  return paper ? { kind: 'choice', questions: paper.questions.map(({ prompt, options }) => ({ prompt, options })) } : null
}

/** 이번 단계 답을 확인해 저장할 모양으로 바꾼다. 빠진 칸이 있으면 null. */
export function cleanStage(row: ExamAssignment, raw: unknown): StageAnswer | null {
  const paper = stagePaper(row)
  if (!paper || !Array.isArray(raw)) return null
  if (paper.kind === 'measure') {
    return raw.length === paper.count && raw.every((value) => typeof value === 'number' && Number.isFinite(value) && value > 0) ? raw as number[] : null
  }
  if (raw.length !== paper.questions.length) return null
  if (paper.kind === 'choice') {
    return raw.every((value, index) => Number.isInteger(value) && value >= 0 && value < paper.questions[index].options.length) ? raw as number[] : null
  }
  const picks: VisualPick[] = []
  for (const item of raw as Partial<VisualPick>[]) {
    if (item?.t === 'OK') picks.push({ t: 'OK', d: '' })
    else if (item?.t === 'NG' && VISUAL_DEFECTS.includes(item.d ?? '')) picks.push({ t: 'NG', d: item.d! })
    else return null
  }
  if (row.stages.length === 0) return picks
  // 2차는 섞인 순서로 답했으므로 원래 문항 순서로 되돌린다
  const back: VisualPick[] = []
  ;(row.order2 ?? []).forEach((original, index) => { back[original] = picks[index] })
  return back
}

type Made = { result: ExamResult } & ({ kind: 'exam'; record: InspectorExamRecord } | { kind: 'skill'; record: InspectorSkillRecord })

/** 마지막 단계까지 낸 배정을 채점해, 기존 시험 기록과 같은 모양으로 만든다. 덜 냈으면 null. */
export function gradeAssignment(row: ExamAssignment, meta: { id: string; examDate: string; savedById: string; savedAt: string }): Made | null {
  if (row.stages.length !== assignPaper(row.paperId)?.stages.length) return null
  const base = {
    id: meta.id, examineeId: row.examineeId, examinee: row.examinee, examDate: meta.examDate, supervisor: row.supervisor,
    approvals: [], savedById: meta.savedById, savedByName: row.examinee, savedAt: meta.savedAt,
  }
  if (row.paperId === 'basic' || row.paperId === 'practical') {
    const answers = row.stages[0] as number[]
    const graded = scoreInspectorExam(row.paperId, answers)
    if (!graded) return null
    const { paper, ...score } = graded
    return {
      kind: 'exam',
      record: { ...base, paperId: paper.id, paperStep: paper.step, paperTitle: paper.title, answers, ...score },
      result: { headline: `${score.score}점`, verdict: score.passed ? '합격' : '불합격', passed: score.passed },
    }
  }
  let input: RRInput | VisualInput
  if (row.paperId === 'rr') {
    const data: RRData = {}
    ;(row.stages as number[][]).forEach((values, round) => values.forEach((value, sample) => { data[rrKey(0, round, sample)] = value }))
    input = { config: { k: 1, r: row.stages.length, n: RR_SAMPLES }, data, setup: row.setup }
  } else {
    const [first, second] = row.stages as VisualPick[][]
    input = {
      questions: row.questions ?? [],
      order2: row.order2 ?? [],
      rows: first.map((pick, index) => ({ t1: pick.t, d1: pick.d, t2: second[index].t, d2: second[index].d })),
      setup: row.setup,
      // 앞의 4개는 감독자가 현장에서 확인한다. '이전 판정 비공개'와 '2차 순서 섞음'은 화면이 지켜 준다.
      checks: [false, false, false, false, true, true],
    }
  }
  const result = judgeSkillInput(row.paperId, input)
  return result ? { kind: 'skill', record: { ...base, paperId: row.paperId, ...result, input }, result } : null
}
