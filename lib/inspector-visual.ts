/**
 * 검사원 평가 · 외관검사(도금제품). 20문항 · 1차(순서대로) → 2차(순서 섞음) 재판정, 계수형 일치성.
 * 화면 서식은 components/quality/inspector-visual-sheet.tsx.
 */

export const VISUAL_DEFECTS = ['얼룩·변색', '미도금', '부분도금', '긁힘·찍힘', '스크래치', '이물흡착', '광택도 불량', '기포·박리', '거칠음·버닝', '핀홀·흑점']
export const VISUAL_DEFECT_DESC: Record<string, string> = {
  '얼룩·변색': '물자국·건조얼룩·황변·변색',
  미도금: '피막 없이 소지 노출',
  부분도금: '오목부·홀 피막 미달, 도금 범위 이탈',
  '긁힘·찍힘': '충돌·취급에 의한 눌림·뜯김',
  스크래치: '선 모양 흠집',
  이물흡착: '분진·섬유 부착, 도금층 내 이물 돌기',
  '광택도 불량': '한도견본 대비 광택 저하·흐림',
  '기포·박리': '부풀음·피막 들뜸',
  '거칠음·버닝': '고전류부 거칠음·탄 자국',
  '핀홀·흑점': '작은 구멍·검은 점',
}
export const VISUAL_CHECKS = ['검사기준서·한도견본 비치', '조명·조도 확인', '유효면(검사면) 지정 확인', '장갑 착용(지문 방지)', '이전 판정 결과 비공개', '2차 순서 섞음 확인']
export const VISUAL_PASS_SCORE = 80

export type Judge = '' | 'OK' | 'NG'
/** 문항(문제 내용)과 정답 — 사내 검사기준서 한도와 대조 후 확정 필요 */
export type VisualQuestion = { q: string; a: Judge; d: string }
export type VisualRow = { t1: Judge; d1: string; t2: Judge; d2: string }

export const VISUAL_QUESTIONS: VisualQuestion[] = [
  { q: '유효면 전체 색조·광택이 균일하고 육안상 이상 없음', a: 'OK', d: '' },
  { q: '수세·건조 후 유효면에 둥근 물방울 자국이 남아 있음', a: 'NG', d: '얼룩·변색' },
  { q: '제품 전체가 누렇게(황변) 또는 갈색으로 색이 변함', a: 'NG', d: '얼룩·변색' },
  { q: '유효면 일부에 도금 피막이 없어 소지(모재) 색이 그대로 드러남', a: 'NG', d: '미도금' },
  { q: '오목부·홀 안쪽 피막이 얇아 경계가 생기고 소지 색이 비침', a: 'NG', d: '부분도금' },
  { q: '마스킹 경계선을 넘어 지정 범위 밖까지 도금됨', a: 'NG', d: '부분도금' },
  { q: '랙(지그) 접점 자국이 있으나 도면 허용 위치·크기 이내', a: 'OK', d: '' },
  { q: '취급 중 모서리가 눌려 움푹 패인 자국이 있음', a: 'NG', d: '긁힘·찍힘' },
  { q: '유효면을 가로지르는 선 모양 흠집이 있고 손톱에 걸림', a: 'NG', d: '스크래치' },
  { q: '검사거리에서 잘 보이지 않는 미세 헤어라인, 한도견본 이내', a: 'OK', d: '' },
  { q: '표면에 분진·섬유가 붙어 있고 에어블로 후에도 떨어지지 않음', a: 'NG', d: '이물흡착' },
  { q: '이물이 도금층에 묻혀 작은 돌기로 만져짐', a: 'NG', d: '이물흡착' },
  { q: '한도견본보다 광택이 떨어져 뿌옇고 흐리게 보임', a: 'NG', d: '광택도 불량' },
  { q: '로트 간 광택 차이가 약간 있으나 한도견본 범위 이내', a: 'OK', d: '' },
  { q: '도금면에 작은 물집처럼 부풀어 오른 부분이 있음', a: 'NG', d: '기포·박리' },
  { q: '피막 가장자리가 들떠 벗겨져 있음', a: 'NG', d: '기포·박리' },
  { q: '모서리(고전류부)가 거칠고 검게 탄 것처럼 보임', a: 'NG', d: '거칠음·버닝' },
  { q: '바늘구멍 같은 작은 구멍·검은 점이 흩어져 있음', a: 'NG', d: '핀홀·흑점' },
  { q: '비유효면(뒷면)의 경미한 얼룩으로 검사기준서상 허용 범위', a: 'OK', d: '' },
  { q: '제품끼리 부딪혀 표면이 눌리고 뜯긴 자국이 있음', a: 'NG', d: '긁힘·찍힘' },
]
/** 2차 판정 순서 (1차 문항 번호 − 1) */
export const VISUAL_ORDER2 = [7, 14, 2, 19, 11, 5, 16, 1, 10, 18, 4, 13, 20, 8, 3, 17, 9, 15, 6, 12].map((x) => x - 1)

export const emptyVisualRows = (count = VISUAL_QUESTIONS.length): VisualRow[] => Array.from({ length: count }, () => ({ t1: '', d1: '', t2: '', d2: '' }))

export function shuffledOrder(count: number, random: () => number = Math.random) {
  const order = Array.from({ length: count }, (_, index) => index)
  for (let i = order.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1))
    ;[order[i], order[j]] = [order[j], order[i]]
  }
  return order
}

export type VisualItem = { done: boolean; same: boolean; both: boolean }
export type VisualAnalysis = {
  n: number
  done: number
  complete: boolean
  items: VisualItem[]
  result: null | {
    score: number
    full: number
    total: number
    pass: boolean
    eff: number
    missRate: number
    falseRate: number
    kappa: number
    typeRate: number
    repeatRate: number
    repeat: number
    bothRate: number
    miss: number
    falseAlarm: number
    levels: [number, number, number]
    wrong: number[]
  }
}

const level = (value: number, a: number, b: number, higherBetter: boolean) => {
  if (Number.isNaN(value)) return 2
  return higherBetter ? (value >= a ? 2 : value >= b ? 1 : 0) : value <= a ? 2 : value <= b ? 1 : 0
}
export const LEVEL_TEXT = ['불가', '조건부', '수용'] as const

export function analyzeVisual(questions: VisualQuestion[], rows: VisualRow[]): VisualAnalysis {
  const n = questions.length
  let done = 0
  let full = 0
  let correct = 0
  let ngOpp = 0
  let miss = 0
  let okOpp = 0
  let falseAlarm = 0
  let repeat = 0
  let bothAll = 0
  let typeOpp = 0
  let typeHit = 0
  let inspectorNG = 0
  let standardNG = 0
  const items: VisualItem[] = []
  rows.forEach((row, i) => {
    const std = questions[i]?.a
    const stdType = questions[i]?.d
    const ready = !!std && !!row.t1 && !!row.t2 && (std !== 'NG' || !!stdType)
    if (!ready) {
      items.push({ done: false, same: false, both: false })
      return
    }
    done += 1
    const same = row.t1 === row.t2 && (row.t1 !== 'NG' || row.d1 === row.d2)
    const both = row.t1 === std && row.t2 === std
    items.push({ done: true, same, both })
    if (same) repeat += 1
    if (both) bothAll += 1
    for (const [t, d] of [[row.t1, row.d1], [row.t2, row.d2]] as const) {
      if (t === std) correct += 1
      if (t === std && (std !== 'NG' || d === stdType)) full += 1
      if (t === 'NG') inspectorNG += 1
      if (std === 'NG') standardNG += 1
      if (std === 'NG') {
        ngOpp += 1
        if (t === 'OK') miss += 1
        else {
          typeOpp += 1
          if (d === stdType) typeHit += 1
        }
      } else {
        okOpp += 1
        if (t === 'NG') falseAlarm += 1
      }
    }
  })
  if (done < n) return { n, done, complete: false, items, result: null }
  const total = 2 * n
  const eff = (100 * correct) / total
  const missRate = ngOpp ? (100 * miss) / ngOpp : NaN
  const falseRate = okOpp ? (100 * falseAlarm) / okOpp : NaN
  const pi = inspectorNG / total
  const ps = standardNG / total
  const po = correct / total
  const pe = pi * ps + (1 - pi) * (1 - ps)
  const kappa = pe < 1 ? (po - pe) / (1 - pe) : NaN
  const score = (100 * full) / total
  const wrong: number[] = []
  rows.forEach((row, i) => {
    const q = questions[i]
    const ok = row.t1 === q.a && row.t2 === q.a && (q.a !== 'NG' || (row.d1 === q.d && row.d2 === q.d))
    if (!ok) wrong.push(i + 1)
  })
  return {
    n, done, complete: true, items,
    result: {
      score, full, total, pass: score >= VISUAL_PASS_SCORE, eff, missRate, falseRate, kappa,
      typeRate: typeOpp ? (100 * typeHit) / typeOpp : NaN,
      repeatRate: (100 * repeat) / n, repeat, bothRate: (100 * bothAll) / n, miss, falseAlarm,
      levels: [level(eff, 90, 80, true), level(missRate, 2, 5, false), level(falseRate, 5, 10, false)],
      wrong,
    },
  }
}

export function visualOpinion(analysis: VisualAnalysis): string {
  const result = analysis.result
  if (!result) return '—'
  const verdict = result.pass ? 'OK (합격)' : 'NG (재교육)'
  let text = `환산점수 ${result.score.toFixed(1)}점(정답 ${result.full}/${result.total}) → ${verdict}. 미검출 ${result.miss}건, 과검출 ${result.falseAlarm}건. `
  if (result.miss) text += '미검출 발생 — 해당 결함 한도견본 재교육. '
  if (result.falseAlarm) text += '과검출 발생 — 허용 한도(경계) 기준 재설명. '
  if (result.repeatRate < 100) text += `1·2차 불일치 ${analysis.n - result.repeat}건 — 판정 일관성 보완. `
  if (result.wrong.length) text += `오답·유형 오분류 문항: ${result.wrong.join(', ')}번.`
  return text
}

/** 예시 답안 (화면의 [예시 답안] 버튼) */
export function exampleVisualRows(questions: VisualQuestion[]): VisualRow[] {
  const rows: VisualRow[] = questions.map((q) => ({ t1: q.a, d1: q.d, t2: q.a, d2: q.d }))
  // 4번 2차 미검출 · 10번 1차 과검출 · 5번 2차 유형 오분류
  if (rows[3]) rows[3] = { ...rows[3], t2: 'OK', d2: '' }
  if (rows[9]) rows[9] = { ...rows[9], t1: 'NG', d1: '스크래치' }
  if (rows[4]) rows[4] = { ...rows[4], d2: '미도금' }
  return rows
}
