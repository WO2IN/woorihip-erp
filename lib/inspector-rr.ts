/**
 * 검사원 평가 · R&R 게이지(도금두께). 평균-범위법(AIAG MSA 4판) 계산과 계측기 선정 자료.
 * 화면 서식은 components/quality/inspector-rr-sheet.tsx.
 */

export type RRPrinciple = 'XRF' | 'MI' | 'PH' | 'CO' | 'ETC'
export type RRMaker = { m: string; c?: string; models: string[] }

// 계측기 후보 (제조사 카탈로그로 사양·측정범위·분해능 확인 필요)
export const RR_CATALOG: Record<RRPrinciple, { label: string; note: string; makers: RRMaker[] }> = {
  XRF: {
    label: 'XRF(형광X선)식',
    note: '비파괴·비접촉. 다층(Cr/Ni/Cu 등)·합금도금(Zn-Ni) 두께와 조성 동시 측정. 콜리메이터 스폿 위치 고정 필요.',
    makers: [
      { m: 'Micro Pioneer', c: '한국', models: [] },
      { m: 'Helmut Fischer (독일)', models: ['FISCHERSCOPE X-RAY XDL', 'FISCHERSCOPE X-RAY XDV-SDD', 'FISCHERSCOPE X-RAY XAN'] },
      { m: 'Hitachi High-Tech (일본)', models: ['FT110A', 'FT150', 'FT230'] },
    ],
  },
  MI: {
    label: '자기유도·와전류 겸용(휴대형)',
    note: '철 소지 위 비자성 도금(Zn, Sn, Cr 등) 측정. 프로브 압착력·곡률·모서리 영향이 커서 측정 위치 고정 필요.',
    makers: [
      { m: 'Helmut Fischer (독일)', models: ['DUALSCOPE FMP100'] },
      { m: 'Elcometer (영국)', models: ['Elcometer 456'] },
      { m: 'DeFelsko (미국)', models: ['PosiTector 6000'] },
      { m: 'Kett (일본)', models: ['LZ-990', 'LZ-373'] },
    ],
  },
  PH: {
    label: '위상감응 와전류식',
    note: '철 소지 위 Ni 도금 등 자기유도식 적용이 어려운 조합에 사용. 적용 가능 조합은 제조사 확인 필요.',
    makers: [{ m: 'Helmut Fischer (독일)', models: ['PHASCOPE PMP10'] }],
  },
  CO: {
    label: '전해식(쿨로메트릭)',
    note: '파괴식 — 같은 위치를 반복 측정할 수 없음. R&R(반복성) 평가용으로 부적합, 기준값 검증·교차확인용.',
    makers: [{ m: 'Helmut Fischer (독일)', models: ['COULOSCOPE CMS2'] }],
  },
  ETC: { label: '기타(직접입력)', note: '측정 원리·사양을 직접 기재.', makers: [] },
}
export const RR_PRINCIPLES = Object.keys(RR_CATALOG) as RRPrinciple[]

/** 도금은 니켈 → 주석 → 은 → 금 순서 (도금사양 표기와 같다) */
export const RR_PLATING = ['니켈(Ni)', '주석(Sn)', '은(Ag)', '금(Au)']
export const RR_SUBSTRATES = ['알루미늄(AL)', 'SUS', '구리(Cu)']
export const APPRAISER_LETTERS = ['A', 'B', 'C', 'D', 'E']

const K1: Record<number, number> = { 2: 0.8862, 3: 0.5908 }
const K2: Record<number, number> = { 2: 0.7071, 3: 0.5231, 4: 0.4467, 5: 0.4030 }
const K3: Record<number, number> = { 2: 0.7071, 3: 0.5231, 4: 0.4467, 5: 0.4030, 6: 0.3742, 7: 0.3534, 8: 0.3375, 9: 0.3249, 10: 0.3146 }
const D4: Record<number, number> = { 2: 3.267, 3: 2.574 }

export type RRConfig = { k: number; r: number; n: number }
/** 측정값: 키는 `${평가자}-${회차}-${시료}` (모두 0부터) */
export type RRData = Record<string, number>
export const rrKey = (a: number, t: number, p: number) => `${a}-${t}-${p}`

export type RRSpec = { lsl: number; usl: number; resolution: number }
export type RRVerdict = { tone: 'ok' | 'w' | 'ng'; text: string }

export type RRAnalysis = {
  filled: number
  total: number
  complete: boolean
  /** 시료별 평균·범위 (그 칸의 회차가 모두 들어왔을 때만, 아니면 NaN) */
  avg: number[][]
  rng: number[][]
  /** 평가자 평균 X̄ · 평균 범위 R̄ · 시료 평균 */
  Xa: number[]
  Ra: number[]
  pa: number[]
  /** 범위가 관리한계(UCL_R)를 넘은 칸 "평가자-시료" */
  over: Set<string>
  result: null | {
    Rp: number
    EV: number
    AV: number
    GRR: number
    PV: number
    TV: number
    UCL: number
    pEV: number
    pAV: number
    pGRR: number
    pPV: number
    pTol: number
    ndc: number
    resRef: number
    resOK: boolean | null
    overCount: number
    verdict: RRVerdict
    gm: number
  }
}

const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length
const isNum = (value: unknown): value is number => typeof value === 'number' && !Number.isNaN(value)

export function analyzeRR(data: RRData, config: RRConfig, spec: RRSpec): RRAnalysis {
  const { k, r, n } = config
  const total = k * r * n
  let filled = 0
  const avg: number[][] = []
  const rng: number[][] = []
  const Xa: number[] = []
  const Ra: number[] = []
  const partValues: number[][] = Array.from({ length: n }, () => [])
  const cellRanges: [number, number, number][] = []
  for (let a = 0; a < k; a += 1) {
    const all: number[] = []
    const ranges: number[] = []
    avg[a] = []
    rng[a] = []
    for (let p = 0; p < n; p += 1) {
      const values: number[] = []
      for (let t = 0; t < r; t += 1) {
        const value = data[rrKey(a, t, p)]
        if (isNum(value)) {
          values.push(value)
          filled += 1
        }
      }
      if (values.length === r) {
        const range = Math.max(...values) - Math.min(...values)
        avg[a][p] = mean(values)
        rng[a][p] = range
        ranges.push(range)
        cellRanges.push([a, p, range])
        all.push(...values)
        partValues[p].push(...values)
      } else {
        avg[a][p] = NaN
        rng[a][p] = NaN
      }
    }
    Xa[a] = all.length === n * r ? mean(all) : NaN
    Ra[a] = ranges.length === n ? mean(ranges) : NaN
  }
  const pa = partValues.map((values) => (values.length === k * r ? mean(values) : NaN))
  const base: RRAnalysis = { filled, total, complete: filled === total, avg, rng, Xa, Ra, pa, over: new Set(), result: null }
  if (filled < total) return base

  const Rbb = mean(Ra)
  // 평가자가 1명이면 평가자 간 차이가 없어 재현성(AV)은 0으로 두고 반복성(EV)만 본다.
  const Xdiff = k > 1 ? Math.max(...Xa) - Math.min(...Xa) : 0
  const Rp = Math.max(...pa) - Math.min(...pa)
  const UCL = D4[r] * Rbb
  for (const [a, p, range] of cellRanges) if (Rbb > 0 && range > UCL + 1e-9) base.over.add(`${a}-${p}`)
  const EV = Rbb * K1[r]
  const avSquared = k > 1 ? (Xdiff * K2[k]) ** 2 - EV ** 2 / (n * r) : 0
  const AV = avSquared > 0 ? Math.sqrt(avSquared) : 0
  const GRR = Math.sqrt(EV ** 2 + AV ** 2)
  const PV = Rp * K3[n]
  const TV = Math.sqrt(GRR ** 2 + PV ** 2)
  const pc = (x: number) => (TV > 0 ? (100 * x) / TV : NaN)
  const pGRR = pc(GRR)
  const ndc = GRR > 0 ? Math.floor((1.41 * PV) / GRR) : NaN
  const tol = !Number.isNaN(spec.lsl) && !Number.isNaN(spec.usl) && spec.usl > spec.lsl ? spec.usl - spec.lsl : NaN
  const pTol = !Number.isNaN(tol) ? (100 * 6 * GRR) / tol : NaN
  const resRef = !Number.isNaN(tol) ? tol / 10 : (6 * TV) / 10
  const resOK = !Number.isNaN(spec.resolution) ? spec.resolution <= resRef : null
  let verdict: RRVerdict
  if (pGRR <= 10 && ndc >= 5) verdict = { tone: 'ok', text: '적합' }
  else if (pGRR <= 30) verdict = { tone: 'w', text: '조건부 적합' }
  else verdict = { tone: 'ng', text: '부적합' }
  if (base.over.size > 0 && verdict.tone === 'ok') verdict = { tone: 'w', text: '재측정 확인' }
  base.result = {
    Rp, EV, AV, GRR, PV, TV, UCL, pEV: pc(EV), pAV: pc(AV), pGRR, pPV: pc(PV), pTol, ndc, resRef, resOK,
    overCount: base.over.size, verdict, gm: mean(Xa),
  }
  return base
}

export type RRNotice = { tone: 'n' | 'w' | 'o'; text: string }

/** 계측기·도금·소지 조합에 대한 경고 (선정 조건 점검) */
export function gaugeNotices(input: { principle: RRPrinciple; plating: string; substrate: string }): RRNotice[] {
  const { principle, plating, substrate } = input
  const list: RRNotice[] = []
  if (principle === 'CO') list.push({ tone: 'n', text: '전해식은 파괴 측정 → 동일 위치 반복 불가. R&R 평가 계측기로 선정 불가.' })
  if (principle === 'MI' && plating.startsWith('니켈')) list.push({ tone: 'n', text: 'Ni(자성) 도금 → 자기유도식 측정 부적합. XRF 또는 위상감응 와전류식 검토.' })
  if (principle === 'MI' && (substrate.startsWith('알루미늄') || substrate.startsWith('구리'))) list.push({ tone: 'w', text: '비철 소지 위 금속도금은 자기유도식으로 측정 불가 → XRF 검토.' })
  if (principle === 'MI' && substrate === 'SUS') list.push({ tone: 'w', text: 'SUS는 종류에 따라 자성이 달라 자기유도식 적용 여부 확인 필요 → XRF 검토.' })
  if (!list.length) list.push({ tone: 'o', text: '선정 조건상 특이사항 없음' })
  return list
}

/** 검사원 소견 자동 문장 */
export function rrOpinion(analysis: RRAnalysis, names: string[]): string {
  const result = analysis.result
  if (!result) return '—'
  const { Xa, Ra, over } = analysis
  const nameOf = (a: number) => names[a] || APPRAISER_LETTERS[a]
  const worstR = Ra.indexOf(Math.max(...Ra))
  const worstX = Xa.map((x) => Math.abs(x - result.gm)).reduce((best, value, index, list) => (value > list[best] ? index : best), 0)
  let text = `%GRR ${result.pGRR.toFixed(1)}%, ndc ${result.ndc} → ${result.verdict.text}. `
  if (analysis.Xa.length < 2) text += '평가자 1명 평가 — 재현성(AV)은 0으로 두고 반복성(EV)만 본다. '
  text += result.EV >= result.AV
    ? '변동 주요인은 반복성(EV) — 계측기 고정·측정 위치·프로브 압착 등 장비/방법 점검. '
    : '변동 주요인은 재현성(AV) — 평가자 간 측정방법 차이, 측정 표준 재교육. '
  text += `반복성 최대: ${APPRAISER_LETTERS[worstR]}(${nameOf(worstR)}), 평균 편차 최대: ${APPRAISER_LETTERS[worstX]}(${nameOf(worstX)}).`
  if (over.size) text += ` 범위 관리한계 초과 ${over.size}건은 원인 확인 후 재측정.`
  return text
}

/** 예시 데이터 (화면의 [예시 데이터] 버튼) */
export function exampleRRData(config: RRConfig): RRData {
  const { k, r, n } = config
  let seed = 7
  const random = () => {
    seed = (seed * 9301 + 49297) % 233280
    return seed / 233280
  }
  const truth = [8.6, 9.4, 10.1, 8.9, 11.2, 9.8, 10.6, 9.1, 10.9, 9.5]
  const bias = [0, 0.1, -0.07, 0.05, -0.03]
  const data: RRData = {}
  for (let a = 0; a < k; a += 1) for (let t = 0; t < r; t += 1) for (let p = 0; p < n; p += 1) data[rrKey(a, t, p)] = +(truth[p] + bias[a] + (random() - 0.5) * 0.3).toFixed(2)
  return data
}
