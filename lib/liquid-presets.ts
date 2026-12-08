import type { LiquidFloor } from '@/lib/liquid-analysis'

/**
 * 액보충기준서.xlsx 의 관리범위·보충기준을 라인별 항목으로 옮긴 것.
 * 액용량은 vlook 계산표에서 가져왔고, 파일에서 찾지 못한 액용량은 비움.
 * 불러온 뒤에는 화면(기준정보)에서 고친 값이 기준이며, 이 목록은 빈 라인을 처음 채울 때만 쓴다.
 */
export type PresetItem = {
  process: string
  name: string
  unit: string
  min: number | null
  max: number | null
  refillMin: number | null
  refillMax: number | null
  volume: number | null
  note?: string
}

type Range = [number, number] | null

function item(process: string, name: string, unit: string, spec: Range, refill: Range, volume: number | null = null): PresetItem {
  return {
    process,
    name,
    unit,
    min: spec?.[0] ?? null,
    max: spec?.[1] ?? null,
    refillMin: refill?.[0] ?? null,
    refillMax: refill?.[1] ?? null,
    volume,
  }
}

const pH = (process: string, spec: [number, number] = [3.5, 5.5], name = 'pH') => item(process, name, '', spec, null)

/** 황산니켈 도금조 한 벌. */
function sulfateBath(suffix: string, volume: number | null): PresetItem[] {
  return [
    pH('Ni', [3.5, 5.5], `pH${suffix}`),
    item('Ni', `황산니켈${suffix}`, 'g/L', [200, 400], [270, 380], volume),
    item('Ni', `염화니켈${suffix}`, 'g/L', [30, 50], [36, 44], volume),
    item('Ni', `붕산${suffix}`, 'g/L', [30, 50], [36, 44], volume),
  ]
}

const strike = (volume: number | null, max240: [number, number], hclSpec: [number, number], suffix = '') => [
  item('Ni S/T', `염화니켈${suffix}`, 'g/L', max240, [216, 264], volume),
  item('Ni S/T', `염산${suffix}`, 'ml/L', hclSpec, [108, 132], volume),
]

// ── 1층 ─────────────────────────────────────────────
const floor1Line12: PresetItem[] = [
  ...sulfateBath(' (1#)', 800),
  ...sulfateBath(' (2#)', 800),
  ...sulfateBath(' (3#)', 800),
  ...strike(200, [190, 290], [70, 170], ' (1차)'),
  item('Ni S/T', '염화니켈 (2차)', 'g/L', [190, 290], [216, 264], 200),
  pH('Ni S/T', [3.5, 5.5], 'pH (2차)'),
]

/** 1층 5-6, 7-8 라인 (기준서 '1층' + 한빛 기록시트 구성) */
const floor1Sulfamate = (tin: boolean): PresetItem[] => [
  item('', '탈지', 'ml/L', [40, 60], [45, 55], 400),
  pH('Ni'),
  item('Ni', '썰파민산니켈', 'g/L', [400, 600], [450, 550], 600),
  item('Ni', '염화니켈', 'g/L', [5, 15], [8, 12], 600),
  item('Ni', '붕산', 'g/L', [35, 55], [40, 50], 600),
  item('Ni S/T', '염화니켈', 'g/L', [190, 290], [216, 264], 200),
  pH('Ni S/T', [3, 5]),
  ...(tin
    ? [
        item('Sn', 'Tin (유광)', 'g/L', [20, 60], [48, 60], 300),
        item('Sn', 'Acid (유광)', 'g/L', [120, 220], [161, 178], 300),
      ]
    : []),
  item('', '후처리', 'ml/L', [60, 140], [112, 140], 200),
]

const aluminiumPretreat = (degrease: PresetItem): PresetItem[] => [
  degrease,
  item('', '에칭', 'ml/L', [25, 50], [36, 44], 340),
  item('', '디스머트', 'ml/L', [40, 60], [45, 55], 340),
  item('', '징게이트 M981', 'g/L', [55, 75], [58, 72], 340),
  item('', '징게이트 M982', 'g/L', [80, 120], [90, 110], 340),
]

/** 1층 9-10, 11-12 라인 (기준서 '1층 1112') */
const floor1Aluminium: PresetItem[] = [
  ...aluminiumPretreat(item('', '탈지', 'ml/L', [50, 60], [52, 58], 270)),
  pH('Ni'),
  item('Ni', '썰파민산니켈', 'g/L', [500, 600], [520, 580], 720),
  item('Ni', '염화니켈', 'g/L', [30, 50], [36, 44], 720),
  item('Ni', '붕산', 'g/L', [35, 55], [40, 50], 720),
  item('', '후처리', 'ml/L', [60, 140], [112, 140]),
]

/** 1층 13-14 라인 (기준서 '1층 1314') */
const floor1Line1314: PresetItem[] = [
  ...aluminiumPretreat(item('', '탈지', 'ml/L', [25, 40], [24, 36], 270)),
  pH('Ni'),
  item('Ni', '썰파민산니켈', 'g/L', [300, 500], [360, 440], 720),
  item('Ni', '염화니켈', 'g/L', [5, 15], [8, 12], 720),
  item('Ni', '붕산', 'g/L', [35, 55], [40, 50], 720),
  item('Sn', 'Tin', 'g/L', [40, 60], [45, 55], 720),
  item('Sn', 'Acid', 'g/L', [160, 200], [171, 189], 720),
  item('', '후처리', 'ml/L', [60, 140], [112, 140], 250),
]

// ── 2층 (기준서 '2층') ───────────────────────────────
const floor2Ni = [
  pH('Ni', [3.8, 4.8]),
  item('Ni', '썰파민산니켈', 'g/L', [300, 500], [360, 440], 600),
  item('Ni', '염화니켈', 'g/L', [5, 15], [8, 12], 600),
  item('Ni', '붕산', 'g/L', [40, 60], [45, 55], 600),
]
const floor2Post = item('', '후처리', 'ml/L', [80, 200], [160, 200], 200)
const floor2Degrease = item('', '탈지', 'g/L', [40, 60], null)
const floor2Tin = (label: string) => [
  item('Sn', `Tin (${label})`, 'g/L', [20, 60], [48, 60], 200),
  item('Sn', `Acid (${label})`, 'g/L', [120, 220], [171, 189], 200),
]

const floor2Line56: PresetItem[] = [
  ...floor2Ni,
  item('Ag', 'S/T KCN', 'g/L', [80, 120], [90, 110], 200),
  item('Ag', 'KCN', 'g/L', [80, 120], [90, 110], 200),
  floor2Post,
]
const floor2Line910: PresetItem[] = [
  floor2Degrease,
  ...floor2Ni,
  item('Ni S/T', '염화니켈 (1차)', 'g/L', [200, 280], [216, 264], 200),
  item('Ni S/T', '염산 (1차)', 'ml/L', [100, 140], [108, 132], 200),
  item('Ni S/T', '염화니켈 (2차)', 'g/L', [200, 280], [216, 264], 200),
  ...floor2Tin('무광'),
  floor2Post,
]
const floor2Line1112: PresetItem[] = [
  floor2Degrease,
  pH('Ni'),
  item('Ni', '황산니켈', 'g/L', [200, 400], [270, 380], 600),
  item('Ni', '염화니켈', 'g/L', [30, 50], [36, 44], 600),
  item('Ni', '붕산', 'g/L', [30, 50], [36, 44], 600),
  ...floor2Tin('무광'),
  ...floor2Tin('유광'),
  floor2Post,
]

// ── 3층 ─────────────────────────────────────────────
const floor3Pretreat = [
  item('', '전해탈지', 'ml/L', [40, 60], [45, 55]),
  item('', '산세 황산', 'ml/L', [80, 100], [81, 99]),
  item('', '에칭 PS-16', 'ml/L', [10, 30], [16, 24]),
  item('', '에칭 황산', 'ml/L', [5, 15], [8, 12]),
]

/** 바렐 #1 + #2 (기준서 '3층 바렐#1', '3층 바렐#2') */
const floor3Barrel: PresetItem[] = [
  ...floor3Pretreat,
  ...strike(null, [190, 290], [70, 170]),
  ...sulfateBath('', null),
  item('Sn', 'Tin (무광)', 'g/L', [40, 60], [48, 60]),
  item('Sn', 'Acid (무광)', 'g/L', [160, 200], [171, 189]),
  item('Ni', '무전해 니켈', 'g/L', [5.7, 6.3], [5.7, 6.3]),
  item('Ni', '차인산나트륨', 'g/L', [24, 34], [24.5, 33.5]),
  item('', 'CuCN', 'g/L', [60, 80], [63, 77]),
  item('', 'KCN', 'g/L', [20, 60], [40.5, 49.5]),
  item('', '후처리', 'ml/L', [60, 140], [112, 140]),
  item('', '침적탈지 (#2)', 'ml/L', [40, 60], [45, 55]),
  item('', '초음파탈지 (#2)', 'ml/L', [40, 60], [45, 55]),
  item('Ni', '썰파민산니켈 (#2)', 'g/L', [350, 450], [380, 420]),
  item('Ni', '염화니켈 (#2)', 'g/L', [30, 50], [32, 48]),
  item('Ni', '붕산 (#2)', 'g/L', [30, 50], [36, 44]),
  item('', '후처리 (#2)', 'ml/L', [50, 100], [60, 90]),
]

/** 랙 (기준서 '3층 랙') */
const floor3Rack: PresetItem[] = [
  ...floor3Pretreat,
  ...strike(null, [190, 290], [70, 170]),
  ...sulfateBath('', null),
  item('Sn', 'Tin', 'g/L', [30, 70], [40, 60]),
  item('Sn', 'Acid', 'g/L', [150, 210], [171, 189]),
  item('', '후처리', 'ml/L', [60, 140], [112, 140]),
]

/** [층, 라인 번호, 항목들]. 라인 번호는 lib/production-lines 의 no. */
const BASE_PRESETS: [LiquidFloor, number, PresetItem[]][] = [
  [1, 1, floor1Line12],
  [1, 2, sulfateBath('', 800)],
  [1, 3, floor1Sulfamate(false)],
  [1, 4, floor1Sulfamate(true)],
  [1, 5, floor1Aluminium],
  [1, 6, floor1Aluminium],
  [1, 7, floor1Line1314],
  [2, 1, [...floor2Ni, floor2Post]],
  [2, 2, [...floor2Ni, floor2Post]],
  [2, 3, floor2Line56],
  [2, 4, [...floor2Ni, floor2Post]],
  [2, 5, floor2Line910],
  [2, 6, floor2Line1112],
  [3, 1, floor3Barrel],
  [3, 2, floor3Rack],
]

// ── 임시값과 확인 필요 표시 ─────────────────────────
/** 3층 랙 액용량: 같은 랙의 예전 기록시트(썰파 정진)에 적힌 값. */
function rackVolume(preset: PresetItem) {
  if (preset.process === 'Ni S/T') return 210
  if (preset.process === 'Ni') return 800
  if (preset.process === 'Sn') return 700
  return preset.name.startsWith('후처리') ? 500 : 210
}

/** 파일에서 확실히 확인하지 못한 값을 임시로 채우고, 무엇을 확인해야 하는지 적는다. */
function withProvisional(floor: LiquidFloor, lineNo: number, preset: PresetItem): PresetItem {
  const next = { ...preset }
  const notes: string[] = []
  const isRack = floor === 3 && lineNo === 2
  const isPh = next.name.startsWith('pH')

  if (isRack && !isPh && next.volume === null) {
    next.volume = rackVolume(next)
    notes.push('액용량은 예전 랙 기록 값')
  }
  // 바렐 액용량은 근거가 없어 비워 둔다. 짐작한 값으로 보충량이 나오면 약품을 잘못 넣게 된다.
  if (floor === 3 && lineNo === 1 && !isPh) notes.push('액용량 입력 필요')
  if (floor === 2 && next.name === '썰파민산니켈') notes.push('분석시트 기준(500±100)과 다름')

  return notes.length ? { ...next, note: notes.join(' / ') } : next
}

export const LIQUID_PRESETS: [LiquidFloor, number, PresetItem[]][] = BASE_PRESETS.map(([floor, lineNo, presets]) => [
  floor,
  lineNo,
  presets.map((preset) => withProvisional(floor, lineNo, preset)),
])
