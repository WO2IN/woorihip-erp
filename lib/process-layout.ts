/**
 * 공정 LAY-OUT (초안): 층별 도금라인과 라인마다의 공정 순서.
 * 원본은 '공정LAY-OUT 상세 2안 공정시트형' (WHP-PL-01 ~ 03, 2026.12). 공정 순서는 투입 → 배출.
 */

/** 도면은 로그인한 누구나 볼 수 있고, 고치는 것은 관리자만 할 수 있다. */
export function canEditProcessLayout(user: { role?: string } | null | undefined) {
  return user?.role === 'admin'
}

export type StepKind = 'pre' | 'rinse' | 'hot' | 'ni' | 'au' | 'pd' | 'sn' | 'post' | 'dry' | 'ag' | 'cu' | 'rack'

export const STEP_KINDS: Record<StepKind, { label: string; className: string; hex: string; symbol?: string }> = {
  pre: { label: '전처리', className: 'bg-slate-500 text-white', hex: '#64748b' },
  rinse: { label: '수세', className: 'bg-sky-100 text-sky-900 ring-1 ring-sky-300', hex: '#e0f2fe' },
  hot: { label: '탕세', className: 'bg-orange-100 text-orange-900 ring-1 ring-orange-300', hex: '#ffedd5' },
  ni: { label: '니켈', className: 'bg-blue-700 text-white', hex: '#1d4ed8', symbol: 'Ni' },
  au: { label: '금', className: 'bg-amber-500 text-white', hex: '#f59e0b', symbol: 'Au' },
  pd: { label: '팔라듐', className: 'bg-purple-600 text-white', hex: '#9333ea', symbol: 'Pd' },
  sn: { label: '주석', className: 'bg-cyan-600 text-white', hex: '#0891b2', symbol: 'Sn' },
  post: { label: '후처리·봉공', className: 'bg-emerald-700 text-white', hex: '#047857' },
  dry: { label: '건조', className: 'bg-zinc-400 text-white', hex: '#a1a1aa' },
  ag: { label: '은', className: 'bg-slate-400 text-white', hex: '#94a3b8', symbol: 'Ag' },
  cu: { label: '동', className: 'bg-orange-700 text-white', hex: '#c2410c', symbol: 'Cu' },
  rack: { label: '랙·투입', className: 'bg-yellow-700/80 text-white', hex: '#a16207' },
}

/** 공정 이름으로 색 종류를 정한다. 순서가 중요하다 (염화니켈은 니켈, 은 스트라이크는 은). */
export function stepKind(name: string): StepKind {
  if (/수세/.test(name)) return 'rinse'
  if (/탕세/.test(name)) return 'hot'
  if (/건조/.test(name)) return 'dry'
  if (/팔라듐/.test(name)) return 'pd'
  if (/금도금|^금$|^금 /.test(name)) return 'au'
  if (/^은|은도금/.test(name)) return 'ag'
  if (/동도금|^동$/.test(name)) return 'cu'
  if (/주석/.test(name)) return 'sn'
  if (/니켈/.test(name)) return 'ni'
  if (/후처리|봉공/.test(name)) return 'post'
  if (/랙|권취|바렐|배출/.test(name)) return 'rack'
  return 'pre'
}

export interface LayoutLine {
  id: string
  name: string
  /** 품목·길이 같은 한 줄 설명 */
  note: string
  tanks: string
  steps: string[]
  /** 이 라인을 맡는 생산 라인 번호 (lib/production-lines). 공정 점검표를 찾는 데 쓴다. */
  lineNo?: number
  /** 관리 항목 (원본에 적힌 것) */
  checks?: string[]
}

export interface LayoutArea {
  id: string
  floor: 1 | 2 | 3
  code: string
  title: string
  flow: string
  /** 배치도 그림: 배기 정화설비, 라인 끝 표시(투입 화살표 · 릴) */
  plan: {
    exhaust: string
    ends: 'arrow' | 'reel'
  }
  /** 수동 라인: 작업자가 수조마다 랙을 담갔다 뺀다 (애니메이션이 수조마다 멈춰 담근다) */
  manual?: boolean
  lines: LayoutLine[]
}

const steps = (text: string) => text.split('›').map((part) => part.trim()).filter(Boolean)

export const PROCESS_LAYOUT: LayoutArea[] = [
  {
    id: 'plate', floor: 1, code: 'WHP-PL-01', title: '판재 도금라인', flow: '투입(우) → 건조·배출(좌) · 각 LINE A·B 2열 병렬',
    // 도면은 lib/process-plan 의 platePlan (평면도 치수 그대로)
    plan: { exhaust: '200CMM', ends: 'arrow' },
    lines: [
      { id: '1-1', lineNo: 1, name: '1·2 LINE', note: 'NI 광폭 · 34.2 m', tanks: 'TK-1101~1111', steps: steps('초음파 › 전해 › 수세×4 › 산세#1 › 수세 › 산세#2 › 수세 › 산세#3 › 수세 › 염화니켈#1 › 수세 › 염화니켈#2 › 수세×2 › 니켈#1 › 니켈#2 › 니켈#3 › 수세 › 후처리 › 수세×2 › 건조') },
      { id: '1-2', lineNo: 2, name: '3·4 LINE', note: '커넥터 주석 · 23.0 m', tanks: 'TK-1201~1205', steps: steps('탈지 › 전해연마(1) › 수세×3 › 산세 › 산세 › 수세×3 › 전해연마(2) › 수세×11 › 건조') },
      { id: '1-3', lineNo: 3, name: '5·6 LINE', note: '팔라듐 판재 · 27.7 m', tanks: 'TK-1301~1308', steps: steps('전해 › 수세 › 산세 › 수세 › 에칭 › 수세 › 염화니켈 › 수세 › 니켈#1 › 수세 › 니켈#2 › 수세×4 › 후처리#1 › 수세 › 후처리#2 › 수세 › 탕세 › 건조') },
      { id: '1-4', lineNo: 4, name: '7·8 LINE', note: 'AU 판재 · 31.3 m', tanks: 'TK-1401~1409', steps: steps('침적탈지 › 전해 › 수세 › 산세 › 수세 › 염화니켈 › 수세 › 니켈 › 수세 › 금도금 › 수세×2 › 산세 › 수세×2 › 주석 › 수세 › 후처리 › 수세 › 탕세 › 건조') },
      { id: '1-5', lineNo: 5, name: '9·10 LINE', note: 'AU 판재 · 26.2 m', tanks: 'TK-1501~1505', steps: steps('탈지 › 수세 › 에칭 › 수세 › 디스머트 › 수세 › 징케이트 › 수세×3 › 니켈 › 수세 › 탕세 › 건조') },
      { id: '1-6', lineNo: 6, name: '11·12 LINE', note: 'NI 판재 · 26.2 m', tanks: 'TK-1601~1606', steps: steps('탈지 › 수세 › 에칭 › 수세 › 디스머트 › 수세×2 › 징케이트 › 수세×2 › 니켈 › 수세 › 주석 › 수세 › 건조') },
      { id: '1-7', lineNo: 7, name: '13·14 LINE', note: 'NI 판재 · 26.2 m', tanks: 'TK-1701~1707', steps: steps('침적탈지 › 수세 › 에칭 › 수세 › 디스머트 › 수세×2 › 징케이트 › 수세×2 › 니켈 › 수세 › 주석 › 수세 › 후처리 › 수세 › 건조') },
    ],
  },
  {
    id: 'reel', floor: 2, code: 'WHP-PL-02', title: '릴투릴(Reel to Reel) 도금라인', flow: '풀림(우) → 권취(좌) 연속 이송',
    // 도면은 lib/process-plan 의 reelPlan (평면도 치수 그대로)
    plan: { exhaust: '250CMM', ends: 'reel' },
    lines: [
      { id: '2-1', lineNo: 1, name: '1·2 LINE', note: '커넥터 · 26.1 m', tanks: 'TK-2101~2109', steps: steps('초음파 › 전해 › 수세 › 산탈지 › 수세 › 산세 › 수세 › 염화니켈 › 수세 › 니켈 › 수세×2 › 금도금 › 수세 › 후처리#1 › 수세 › 후처리#2 › 수세×2 › 건조') },
      { id: '2-2', lineNo: 2, name: '3·4 LINE', note: '커넥터 · 26.1 m', tanks: 'TK-2201~2210', steps: steps('초음파 › 전해 › 수세 › 산탈지 › 수세 › 산세 › 수세 › 팔라듐 › 수세 › 니켈 › 수세×2 › 금도금 › 수세 › 후처리#1 › 수세 › 후처리#2 › 수세×2 › 건조') },
      { id: '2-3', lineNo: 3, name: '5·6 LINE', note: '커넥터 · 26.1 m', tanks: 'TK-2301~2312', steps: steps('초음파 › 수세 › 전해 › 수세 › 산세 › 수세 › 에칭 › 수세 › 산세 › 수세 › 니켈 › 수세 › 은 스트라이크 › 수세 › 은도금 › 수세 › 산세 › 수세 › 금도금 › 수세 › 전해봉공 › 수세 › 후처리 › 수세 › 탕세 › 건조') },
      { id: '2-4', lineNo: 4, name: '7·8 LINE', note: '커넥터 · 26.1 m', tanks: 'TK-2401~2410', steps: steps('초음파 › 수세 › 전해 › 수세 › 에칭#1 › 수세 › 에칭#2 › 수세 › 염화니켈 › 수세 › 니켈 › 수세 › 금도금#1 › 수세 › 금도금#2 › 수세×2 › 전해봉공 › 수세 › 후처리 › 수세 › 탕세 › 건조') },
      { id: '2-5', lineNo: 5, name: '9·10 LINE', note: '커넥터 · 26.1 m', tanks: 'TK-2501~2509', steps: steps('초음파 › 산세 › 수세 › 니켈 스트라이크 › 수세 › 염화니켈 › 수세 › 니켈 › 수세 › 금도금(두께금) › 수세 › 금도금 › 수세 › 주석 › 수세 › 후처리 › 수세 › 탕세 › 건조') },
      { id: '2-6', lineNo: 6, name: '11·12 LINE', note: '커넥터 · 26.1 m', tanks: 'TK-2601~2610', steps: steps('전해/초음파 › 수세 › 산세 › 수세 › 동도금 › 수세 › 염화니켈 › 니켈#1 › 수세 › 주석#1 › 수세×4 › 주석#2 › 수세 › 후처리 › 수세 › 탕세 › 건조') },
    ],
  },
  {
    id: 'third', floor: 3, code: 'WHP-PL-03', title: '수동 · 바렐 · 랙 도금라인', flow: '라인마다 투입 → 배출', manual: true,
    // 도면은 lib/process-plan 의 thirdPlan (평면도 치수 그대로)
    plan: { exhaust: '350CMM', ends: 'arrow' },
    lines: [
      { id: '3-auto', name: '수동 라인', note: '작업자가 수조에 직접 담갔다 뺌 · 상·하부 2단 조', tanks: 'TK-3601~3631', steps: steps('랙 박리 › 수세×2 › 권취 › 수세 › 전해탈지 › 수세×3 › 산세 › 수세 › 설파민산니켈 › 수세×3 › 탕세 › 열풍건조'), checks: ['Ni·붕산·pH·온도', '전류밀도·두께', '건조 얼룩·랙 접점'] },
      { id: '3-barrel', lineNo: 1, name: '바렐 라인', note: '초음파탈지 3조 · 산세 2조 · 니켈 15조 · 후처리 6조', tanks: 'TK-3401, 3501~3520', steps: steps('바렐 투입 › 초음파탈지 › 산세 › 니켈도금 › 후처리 › 배출'), checks: ['바렐 적재량 · 회전수 · 도금시간', '니켈 두께 산포 (조간 편차)', '엉킴 · 변형 · 타흔 방지'] },
      { id: '3-rack-a', lineNo: 2, name: '랙 라인 A', note: '니켈 하지 + 주석', tanks: 'TK-3101~3109', steps: steps('초음파 › 전해 › 수세 › 산세 › 수세 › 니켈 S/T › 니켈 › 수세 › 주석(유광/무광) › 수세 › 후처리 › 수세 › 탕세'), checks: ['주석 두께 · 외관 · 휘스커'] },
      { id: '3-rack-b', lineNo: 2, name: '랙 라인 B', note: '다품종 사양', tanks: 'TK-3201~3214', steps: steps('초음파 › 수세 › 산탈지 › 수세 › 염화니켈 › 수세 › 유광니켈 › 수세 › 금 / 무전해니켈 / 동 / 주석 › 수세 › 후처리 › 수세'), checks: ['금 두께 · 인 함량 · 욕 수명'] },
    ],
  },
]

/** 공정 이름 맞추기용: 번호·괄호·'도금' 같은 꼬리를 떼고 비슷한 철자를 하나로 모은다. */
export function stepKey(name: string) {
  return name
    .replace(/×\d+|#\d+|\(.*?\)|\s+/g, '')
    .replace(/도금$|조\d*$/, '')
    .replace('디스먼트', '디스머트')
    .replace('징게이트', '징케이트')
}
