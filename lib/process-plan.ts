/**
 * 공정 LAY-OUT 배치도를 직접 고칠 수 있게 하는 도면 데이터.
 * 도면은 층(구역)마다 하나이고, 저장 전에는 lib/process-layout 의 공정 순서로 만든 기본 도면을 쓴다.
 */
import { hazardItems } from '@/lib/hazard-store'
import { stepKind, type LayoutArea, type StepKind } from '@/lib/process-layout'

export type StairArrow = 'right' | 'off'
/** 수조의 순서 번호들 (같은 수조를 여러 번 들를 수 있다). 번호 하나로 저장한 것도 읽는다 */
export const seqOf = (item: { seq?: unknown }): number[] => (Array.isArray(item.seq) ? item.seq : [item.seq]).filter((value): value is number => Number(value) > 0)
export const DOOR_KINDS = { swing: '여닫이', double: '양여닫이', both: '양방향', auto: '자동문', hanger: '행거', jamb: '문틀', opening: '트임' } as const
export type DoorKind = keyof typeof DOOR_KINDS
/** 문 모양: 고른 값이 있으면 그것, 없으면 이름과 생김새(넓적하면 양여닫이)로 */
export function doorKind(item: PlanItem): DoorKind {
  if (item.door) return item.door
  if (item.name.includes('트임')) return 'opening'
  if (item.name.includes('문틀')) return 'jamb'
  if (item.name.includes('자동문')) return 'auto'
  if (item.name.includes('행거')) return 'hanger'
  const turned = item.rotate === 90 || item.rotate === 270
  const wide = (turned ? item.h : item.w) >= (turned ? item.w : item.h) * 1.6
  return !wide ? 'swing' : item.name.includes('양방향') ? 'both' : 'double'
}
export type Corner = 'tl' | 'tr' | 'bl' | 'br'
/** 'tl'~'bl' 은 모서리를, 't'·'r'·'b'·'l' 은 그 변의 가운데를 판다 (off 는 왼쪽 · 위에서부터의 자리) */
export type PlanCut = { at: Corner | Side; w: number; h: number; off?: number }
export type Side = 't' | 'r' | 'b' | 'l'
const CORNERS: Corner[] = ['tl', 'tr', 'br', 'bl']
const SIDES: Side[] = ['t', 'r', 'b', 'l']
const CUT_AT: string[] = [...CORNERS, ...SIDES]
/** 방 왼쪽 위에서 잰 네모 (파낸 자리) */
export type Hole = { x: number; y: number; w: number; h: number }
const tenth = (value: number) => Math.round(value * 10) / 10

/** 방에서 파낸 자리들. 예전 방식(cut 하나)으로 저장한 것도 네모 하나로 바꿔 읽는다 */
export function holesOf({ w, h, cut, holes }: PlanItem): Hole[] {
  if (holes) return holes
  if (!cut) return []
  const [cw, ch] = [Math.min(cut.w, w), Math.min(cut.h, h)]
  const at = cut.at
  const x = at.endsWith('r') ? w - cw : at === 't' || at === 'b' ? cut.off ?? 0 : 0
  const y = at.startsWith('b') ? h - ch : at === 'l' || at === 'r' ? cut.off ?? 0 : 0
  return [{ x, y, w: cw, h: ch }]
}

/** 90° 돌릴 때 파낸 자리도 시계 방향으로 함께 돈다. height 는 돌리기 전 방 높이 */
export const turnHoles = (holes: Hole[], height: number): Hole[] => holes.map((hole) => ({ x: tenth(height - hole.y - hole.h), y: hole.x, w: hole.h, h: hole.w }))

/** 겹쳐 놓인 방 · 구역의 모양 그대로 파낼 자리들. 겹친 것이 없으면 null. 3칸 안쪽으로 어긋난 선은 방 테두리나 서로에게 맞춘다 */
export function overlapCut(room: PlanItem, items: PlanItem[]): Hole[] | null {
  const parts = items
    .filter((item) => item.id !== room.id && (item.type === 'room' || item.type === 'zone') && item.w * item.h < room.w * room.h)
    .map((item) => [Math.max(item.x, room.x) - room.x, Math.max(item.y, room.y) - room.y, Math.min(item.x + item.w, room.x + room.w) - room.x, Math.min(item.y + item.h, room.y + room.h) - room.y])
    .filter(([x1, y1, x2, y2]) => x2 - x1 > 2 && y2 - y1 > 2)
  if (!parts.length) return null
  const snapper = (size: number, values: number[]) => {
    const lines = [0, size]
    for (const value of [...values].sort((a, b) => a - b)) if (!lines.some((line) => Math.abs(line - value) <= 3)) lines.push(value)
    return (value: number) => tenth(lines.find((line) => Math.abs(line - value) <= 3) ?? value)
  }
  const sx = snapper(room.w, parts.flatMap(([x1, , x2]) => [x1, x2]))
  const sy = snapper(room.h, parts.flatMap(([, y1, , y2]) => [y1, y2]))
  return parts.slice(0, 40).map(([x1, y1, x2, y2]) => ({ x: sx(x1), y: sy(y1), w: tenth(sx(x2) - sx(x1)), h: tenth(sy(y2) - sy(y1)) }))
}
export const PLAN_SETTING_KEY = 'process-layout-plans'
export const PLAN_WIDTH = 1000
/** 격자 한 칸. 격자 맞춤이 켜져 있으면 옮기고 늘릴 때 이 칸에 딱 맞춘다. */
export const PLAN_GRID = 10

/** 도면 1칸(그림 단위)이 실제 몇 mm 인지. 건물 폭 810칸 = 축 간격 합 43,000 mm (원도면 기준, 대략값) */
export const PLAN_MM_PER_UNIT = 43000 / 810

export type PlanItemType = 'wall' | 'room' | 'zone' | 'door' | 'column' | 'tank' | 'equip' | 'pipe' | 'dim' | 'text'

export const PLAN_ITEM_TYPES: Record<PlanItemType, string> = {
  tank: '공정조(탱크)',
  equip: '설비',
  room: '실(방)',
  zone: '구역(점선)',
  wall: '건물 벽',
  door: '출입문',
  column: '기둥',
  pipe: '배관·덕트',
  dim: '치수선',
  text: '글자',
}

/** 레이어: 켜고 끄는 묶음 */
export type PlanLayer = 'building' | 'process' | 'equip' | 'utility' | 'note'
export const PLAN_LAYERS: Record<PlanLayer, string> = { building: '건축', process: '공정조', equip: '설비', utility: '배관·덕트', note: '글자·치수' }
export const LAYER_OF: Record<PlanItemType, PlanLayer> = {
  wall: 'building', room: 'building', zone: 'building', door: 'building', column: 'building',
  tank: 'process', equip: 'equip', pipe: 'utility', dim: 'note', text: 'note',
}

/** 설비 종류: 기호 · 설비번호 머리글자 · 처음 크기 */
export type EquipKind = 'rectifier' | 'pump' | 'filter' | 'heater' | 'chiller' | 'scrubber' | 'fan' | 'dryer' | 'hoist' | 'conveyor' | 'barrel' | 'chemTank' | 'sump' | 'panel' | 'bench'
export const EQUIP_KINDS: Record<EquipKind, { label: string; prefix: string; w: number; h: number }> = {
  rectifier: { label: '정류기', prefix: 'RT', w: 30, h: 20 },
  pump: { label: '펌프', prefix: 'P', w: 20, h: 20 },
  filter: { label: '여과기', prefix: 'F', w: 20, h: 20 },
  heater: { label: '히터', prefix: 'H', w: 30, h: 20 },
  chiller: { label: '칠러', prefix: 'CH', w: 40, h: 30 },
  scrubber: { label: '배기 정화설비', prefix: 'SC', w: 40, h: 40 },
  fan: { label: '송풍기', prefix: 'FAN', w: 30, h: 30 },
  dryer: { label: '건조기', prefix: 'D', w: 40, h: 30 },
  hoist: { label: '호이스트', prefix: 'HO', w: 200, h: 10 },
  conveyor: { label: '컨베이어', prefix: 'CV', w: 100, h: 20 },
  barrel: { label: '바렐', prefix: 'B', w: 30, h: 30 },
  chemTank: { label: '약품 탱크', prefix: 'T', w: 30, h: 30 },
  sump: { label: '집수조', prefix: 'S', w: 50, h: 30 },
  panel: { label: '분전반(MCC)', prefix: 'MCC', w: 40, h: 20 },
  bench: { label: '작업대', prefix: '', w: 60, h: 30 },
}

export interface PlanCondition {
  label: string
  value: string
}

export interface PlanItem {
  id: string
  type: PlanItemType
  x: number
  y: number
  w: number
  h: number
  name: string
  /** 탱크 색 (공정 종류) */
  kind?: StepKind
  /** 묶음 이름 (예: '1·2 LINE'). 라인째 고르고 옮길 때 쓴다. */
  group?: string
  note?: string
  /** 이 탱크·설비에 직접 적은 공정 조건 */
  conditions?: PlanCondition[]
  /** 설비 기호 종류 (type 'equip') */
  equip?: EquipKind
  /** 설비번호 (예: P-01) */
  tag?: string
  /** 사양 (예: 500A / 12V, 용량 2,000L) */
  spec?: string
  /** 기호 회전 (0 · 90 · 180 · 270). x·y·w·h 는 돌린 뒤의 바깥 상자다. */
  rotate?: number
  /** 계단: 오르는 방향을 반대로 */
  flip?: boolean
  /** 좌우 반전 (문 · 계단 · 엘리베이터) */
  mirror?: boolean
  /** UP·DN 계단의 화살표: 없으면 왼쪽, 'right' 는 오른쪽, 'off' 는 숨김 */
  up?: StairArrow
  down?: StairArrow
  /** 꺾어서 한 줄 계단: 'right' 면 발판 오른쪽에서 꺾는다 (없으면 왼쪽) */
  turn?: 'right'
  /** ㄱ자 방: 잘라낸 모서리와 그 크기 */
  cut?: PlanCut
  /** 겹친 방 모양대로 파낸 자리들 */
  holes?: Hole[]
  /** 방 이름 위치 (없으면 가운데) */
  nameAt?: 'top' | 'bottom'
  /** 수동 라인에서 랙이 들르는 순서 (1부터). 묶음에 하나라도 있으면 번호 있는 수조만 차례로 돈다 */
  seq?: number[]
  /** 직접 연결한 공정 점검표 구역들 ('점검표id|구역id'). 없으면 이름이 같은 구역을 자동으로 보여 주고, 빈 배열이면 아무것도 안 보여 준다 */
  links?: string[]
  /** 문 모양. 없으면 이름으로 정한다 (doorKind) */
  door?: DoorKind
  /** 겹칠 때 앞뒤. 클수록 앞. 없으면 0 (종류별 기본 순서) */
  z?: number
  /** 잠그면 끌어서 옮길 수 없다 */
  locked?: boolean
}

/** 같은 머리글자 설비번호 중 다음 번호. 예: P-01, P-02 가 있으면 P-03 */
export function nextTag(items: PlanItem[], prefix: string) {
  if (!prefix) return ''
  const used = items.flatMap((item) => {
    const match = item.tag?.match(new RegExp(`^${prefix}-(\\d+)$`))
    return match ? [Number(match[1])] : []
  })
  return `${prefix}-${String(Math.max(0, ...used) + 1).padStart(2, '0')}`
}

/** 그림 단위 길이를 mm 로 (10 mm 단위로 반올림) */
export const toMm = (units: number) => Math.round((units * PLAN_MM_PER_UNIT) / 10) * 10

export interface PlanDoc {
  height: number
  items: PlanItem[]
  updatedAt?: string
  updatedBy?: string
}

/** 도면 보관함의 저장 위치(records 묶음 이름)와 한 건 */
export const PLAN_VERSIONS = 'processPlanVersions'
export interface PlanVersion {
  id: string
  areaId: string
  name: string
  savedAt: string
  savedBy: string
  doc: PlanDoc
}

const BOX = { left: 70, right: 880, top: 60 }
const LABEL_W = 86

let seq = 0
export const newPlanId = (prefix = 'p') => `${prefix}${Date.now().toString(36)}${(seq++).toString(36)}${Math.random().toString(36).slice(2, 6)}`

type AddItem = (item: Omit<PlanItem, 'id'>) => void

/**
 * 1층 라인의 수조: 평면도(2015.11, 1쪽)를 확대해 잰 값. '오른쪽 끝:공정:수조번호'를 왼쪽(건조)부터 적었다.
 * '-' 는 수조 없는 빈자리. 숫자는 600dpi 그림의 가로 px 이고 라인 왼쪽 끝이 PLATE_LEFT, 1mm = PLATE_PX px.
 */
const PLATE_LEFT = 34
const PLATE_PX = 0.09652
/** 1층 라인 막대 두께 (글자가 보이게 다른 층보다 두껍게) */
const PLATE_BAR = 28
const PLATE_TANKS = [
  '128:건조 190:수세 248:수세 340:후처리:1111 404:수세 512:니켈#3:1110 543:수세 648:니켈#3:1110 680:수세 786:니켈#3:1110 851:수세 957:니켈#2:1109 989:수세 1092:니켈#2:1109 1125:수세 1232:니켈#2:1109 1264:수세 1368:니켈#2:1109 1433:수세 1540:니켈#1:1108 1571:수세 1676:니켈#1:1108 1709:수세 1815:니켈#1:1108 1872:수세 1932:수세 2064:염화니켈#2:1107 2102:수세 2236:염화니켈#1:1106 2320:수세 2399:산세#3:1105 2473:수세 2553:산세#2:1104 2628:수세 2710:산세#1:1103 2789:수세 2867:수세 2945:수세 3023:수세 3102:수세 3239:전해:1102 3335:초음파:1101',
  '118:건조 203:수세 315:수세 433:수세 501:수세 608:수세 638:수세 742:수세 773:수세 879:수세 938:수세 1000:수세 1108:전해연마(2):1205 1139:수세 1242:수세 1273:수세 1378:수세 1440:수세 1570:산세:1204 1605:수세 1727:산세:1203 1811:수세 1926:수세 2007:수세 2157:전해연마(1):1202 2256:탈지:1201',
  '153:건조 261:탕세 323:수세 447:후처리#2:1308 510:수세 615:후처리#1:1307 644:수세 750:후처리#1:1307 780:수세 886:후처리#1:1307 917:수세 1022:후처리#1:1307 1048:수세 1075:수세 1101:수세 1130:수세 1236:니켈#2:1306 1268:수세 1373:니켈#2:1306 1403:수세 1509:니켈#2:1306 1539:수세 1644:니켈#2:1306 1675:수세 1781:니켈#1:1305 1810:수세 1915:니켈#1:1305 1979:수세 2087:염화니켈#2:1304 2128:수세 2237:에칭:1303 2315:수세 2413:산세:1302 2492:수세 2602:전해:1301 2708:전해:1301',
  '147:건조 257:탕세 332:수세 433:후처리:1409 515:수세 619:주석:1408 649:수세 752:주석:1408 781:수세 885:주석:1408 914:수세 1018:주석:1408 1047:수세 1150:주석:1408 1179:수세 1283:주석:1408 1360:수세 1435:수세 1508:산세:1407 1573:수세 1678:수세 1742:수세 1870:금도금:1406 1938:수세 2045:니켈:1405 2076:수세 2181:니켈:1405 2211:수세 2316:니켈:1405 2346:수세 2448:니켈:1405 2495:수세 2601:염화니켈:1404 2663:수세 2738:산세:1403 2799:수세 2886:전해:1402 2971:전해:1402 3055:침적탈지:1401',
  '108:건조 216:탕세 282:수세 398:니켈:1505 435:수세 548:니켈:1505 582:수세 693:니켈:1505 727:수세 835:니켈:1505 861:수세 969:수세 998:수세 1107:수세 1137:수세 1236:수세 1265:수세 1368:징케이트:1504 1398:수세 1502:징케이트:1504 1564:수세 1669:수세 1710:수세 1820:디스머트:1503 1900:수세 1988:수세 2072:수세 2153:에칭:1502 2223:수세 2340:탈지:1501 2452:탈지:1501 2560:탈지:1501',
  '123:건조 214:수세 312:주석:1606 417:주석:1606 449:수세 548:주석:1606 650:주석:1606 684:수세 780:주석:1606 882:주석:1606 955:수세 1062:니켈:1605 1171:니켈:1605 1291:침적수세 1370:수세 1478:징케이트:1604 1518:수세 1630:징케이트:1604 1716:수세 1824:디스머트:1603 1864:수세 1975:디스머트:1603 2060:수세 2166:에칭:1602 2208:수세 2320:에칭:1602 2382:수세 2472:탈지:1601 2565:-',
  '153:건조 233:수세 356:후처리:1707 440:수세 551:주석:1706 587:수세 696:주석:1706 733:수세 842:주석:1706 915:수세 1025:니켈:1705 1060:수세 1172:니켈:1705 1291:침적수세 1370:수세 1478:징케이트:1704 1521:수세 1630:징케이트:1704 1708:수세 1792:수세 1898:디스머트:1703 1984:수세 2091:디스머트:1703 2132:수세 2243:디스머트:1703 2325:수세 2402:에칭:1702 2468:수세 2565:침적탈지:1701',
]

/** 평면도에서 잰 라인 한 줄: 이름표 · 수조 · 수조 번호. leftMm 는 라인 왼쪽 끝(X1 축부터), leftPx 는 잰 그림에서의 그 자리 */
function addDrawnLine(add: AddItem, line: LayoutArea['lines'][number], y: number, leftMm: number, leftPx: number, cells: string) {
  const u = (mm: number) => round((mm * 810) / 43000)
  add({ type: 'text', x: BOX.left + u(leftMm) - LABEL_W + 4, y, w: LABEL_W - 12, h: PLATE_BAR, name: line.name, group: line.name })
  const at = (px: number) => round(BOX.left + u(leftMm + (px - leftPx) / PLATE_PX))
  const labels: { name: string; from: number; to: number }[] = []
  let from = leftPx
  for (const cell of cells.split(' ')) {
    const [end, name, number] = cell.split(':')
    if (name === '-') { from = Number(end); continue }
    const x = at(from)
    const tag = number ? `TK-${number}` : undefined
    add({ type: 'tank', x, y, w: round(at(Number(end)) - x), h: PLATE_BAR, name, kind: stepKind(name), group: line.name, ...(tag ? { tag } : {}) })
    if (tag) {
      const label = labels.find((item) => item.name === number)
      if (label) label.to = Number(end)
      else labels.push({ name: number, from, to: Number(end) })
    }
    from = Number(end)
  }
  // 수조 번호는 같은 번호 수조들의 가운데 아래에 한 번만
  for (const label of labels) add({ type: 'text', x: round((at(label.from) + at(label.to)) / 2 - 9), y: y + PLATE_BAR + 1, w: 18, h: 9, name: label.name, group: line.name })
}

/**
 * 2층 라인의 수조: 평면도 2쪽. 적는 법은 PLATE_TANKS 와 같고 라인 왼쪽 끝이 REEL_LEFT.
 * 1,2 LINE 의 TK-2108 이 두 번(후처리 · 금도금) 나오는 것은 도면에 적힌 그대로다.
 */
const REEL_LEFT = 1170
const REEL_TANKS = [
  '1283:건조 1363:수세 1441:수세 1580:후처리:2109 1658:수세 1800:후처리:2108 1878:수세 2018:금도금:2108 2148:수세:2107 2262:수세 2370:니켈:2106 2405:수세 2515:니켈:2106 2553:수세 2668:니켈:2106 2703:수세 2815:니켈:2106 2853:수세 2970:염화니켈:2105 3050:수세 3160:산세:2104 3242:수세 3356:산탈지:2103 3436:수세 3589:전해:2102 3683:초음파:2101',
  '1294:건조 1373:수세 1451:수세 1590:후처리:2210 1668:수세 1808:후처리:2209 1888:수세 2030:금도금:2208 2160:수세:2207 2262:수세 2370:니켈:2206 2405:수세 2515:니켈:2206 2553:수세 2668:니켈:2206 2703:수세 2815:니켈:2206 2853:수세 2970:팔라듐:2205 3050:수세 3160:산세:2204 3242:수세 3356:산탈지:2203 3436:수세 3589:전해:2202 3683:초음파:2201',
  '1272:건조 1380:탕세 1458:수세 1585:후처리:2312 1638:수세 1778:전해봉공:2311 1857:수세 1930:금도금:2310 2045:수세 2090:산세:2309 2155:수세 2265:은도금:2308 2290:수세 2350:은S/T:2307 2455:수세 2600:니켈:2306 2640:수세 2750:니켈:2306 2800:수세 2910:산세:2305 2992:수세 3100:에칭:2304 3168:수세 3279:산세:2303 3358:수세 3506:전해:2302 3588:수세 3683:초음파:2301',
  '1272:건조 1380:탕세 1458:수세 1585:후처리:2410 1638:수세 1778:전해봉공:2409 1858:수세 1937:수세 2078:금도금#2:2408 2168:수세 2308:금도금#1:2407 2388:수세 2490:니켈:2406 2530:수세 2635:니켈:2406 2678:수세 2785:니켈:2406 2830:수세 2945:염화니켈:2405 3028:수세 3138:에칭#2:2404 3205:수세 3315:에칭#1:2403 3398:수세 3508:전해:2402 3589:수세 3683:초음파:2401',
  '1272:건조 1380:탕세 1458:수세 1585:후처리:2509 1638:수세 1778:주석:2508 1858:수세 2040:금도금:2507 2135:수세 2310:금도금(두께금):2506 2388:수세 2490:니켈:2505 2530:수세 2635:니켈:2505 2678:수세 2785:니켈:2505 2830:수세 2945:염화니켈:2504 3028:수세 3140:니켈S/T:2503 3298:수세 3411:산세:2502 3490:수세 3683:초음파:2501',
  '1294:건조 1400:탕세 1478:수세 1608:후처리:2610 1662:수세 1783:주석#2:2609 1862:수세 2000:수세 2148:수세:2608 2300:수세 2430:주석#1:2607 2475:수세 2600:니켈#1:2606 2638:수세 2757:니켈#1:2606 2848:수세 2965:염화니켈:2605 3045:수세 3320:동도금:2604 3393:수세 3505:산세:2603 3589:수세 3683:전해/초음파:2601',
]

/**
 * 2층 릴투릴 도금라인: 평면도 2쪽의 치수(mm). 위는 생산동(라인 · 검사실 · 포장실 · 보관창고), 아래 왼쪽은 사무동이다.
 * 라인은 오른쪽에서 풀어 왼쪽에서 건조·권취한다. 그림 높이를 돌려준다.
 */
function reelPlan(area: LayoutArea, add: AddItem) {
  const u = (mm: number) => round((mm * 810) / 43000)
  const box = (type: PlanItemType, name: string, x: number, y: number, w: number, h: number, rotate?: number) =>
    add({ type, name, x: BOX.left + u(x), y: BOX.top + u(y), w: u(w), h: u(h), ...(rotate ? { rotate } : {}) })

  upperShell(area, add, box)
  area.lines.forEach((line, row) => addDrawnLine(add, line, BOX.top + u(1000 + row * 2455), 9900, REEL_LEFT, REEL_TANKS[row]))

  // 아래 보관창고
  box('room', '출하제품 보관창고', 14350, 16100, 8960, 3900)
  box('room', '원자재 보관창고', 27100, 16100, 15900, 3900)
  box('door', '출하창고 출입문', 15350, 16100, 930, 930, 180)
  box('door', '원자재창고 출입문', 28300, 16100, 930, 930, 180)
  box('door', '행거도어', 23800, 19000, 3000, 1000)

  // 오른쪽 바깥 계단실
  box('room', '계단실', 35800, 20000, 7200, 2800)
  box('room', '계단', 35800, 20000, 7200, 2800)
  box('door', '계단실 출입문', 36500, 20000, 930, 930, 180)

  // 배기: 오른쪽 벽에서 나가 아래로 내려와 스크러버(PACKED TOWER)로
  add({ type: 'pipe', x: BOX.left + u(43000), y: BOX.top + u(11400), w: u(2000), h: 5, name: '배기 덕트' })
  add({ type: 'pipe', x: BOX.left + u(45000) - 5, y: BOX.top + u(11400), w: 5, h: u(21300), name: '배기 덕트' })
  add({ type: 'pipe', x: BOX.left + u(42750), y: BOX.top + u(32700), w: u(2250), h: 5, name: '배기 덕트' })
  add({ type: 'equip', equip: 'scrubber', x: BOX.left + u(42750) - 40, y: BOX.top + u(32700) - 18, w: 40, h: 40, name: 'P/T', tag: 'SC-02', spec: area.plan.exhaust, note: '배기 정화설비' })
  return BOX.top + u(35500) + 44
}

type AddBox = (type: PlanItemType, name: string, x: number, y: number, w: number, h: number, rotate?: number) => void

/** 2·3층이 함께 쓰는 부분: 건물 벽 · 기둥 · 왼쪽 실 · 아래 사무동 */
function upperShell(area: LayoutArea, add: AddItem, box: AddBox) {
  const u = (mm: number) => round((mm * 810) / 43000)
  add({ type: 'wall', x: BOX.left, y: BOX.top, w: u(43000), h: u(20000), name: area.title })
  box('wall', '사무동', 0, 20000, 14350, 15500)
  for (const [x, y] of [...[0, 7200, 14350, 21500, 28650, 35800, 43000].flatMap((x) => [[x, 0], [x, 20000]]), [0, 10000], [43000, 10000], [0, 35500], [14350, 35500]]) {
    add({ type: 'column', name: '', x: BOX.left + u(x) - 3, y: BOX.top + u(y) - 3, w: 6, h: 6 })
  }
  box('room', '', 0, 0, 3700, 4450)
  box('room', '공정검사실', 0, 4450, 3700, 5550)
  box('room', '포장실', 0, 10000, 3700, 10000)
  box('door', '공정검사실 출입문', 1400, 4450, 930, 930, 180)
  box('door', '포장실 출입문', 2770, 18270, 930, 930, 270)
  box('door', '계단 출입문', 5220, 19070, 930, 930)

  // 사무동
  // 화장실은 왼쪽 남, 오른쪽 여. 좁은 칸에서 이름이 눕지 않게 글자를 두 줄로 따로 적는다
  box('room', '', 0, 20000, 2600, 3500)
  box('room', '', 2600, 20000, 1900, 3500)
  for (const [center, who] of [[1300, '(남)'], [3550, '(여)']] as const) {
    box('text', '화장실', center - 810, 21000, 1650, 640)
    box('text', who, center - 450, 21850, 900, 640)
  }
  box('room', '계단(우)', 4500, 20000, 6500, 3500)
  box('room', 'ELEV (15인승)', 11000, 20000, 3350, 3500)
  box('room', '홀', 0, 23500, 14350, 2500)
  box('text', '휴게실', 12000, 24400, 1300, 700)
  box('room', '사무실', 0, 26000, 9860, 6950)
  box('room', '회의실', 9860, 26000, 4490, 4150)
  box('room', '임원실', 9860, 30150, 4490, 5350)
  box('room', '탕비실', 0, 32950, 2600, 2550)
  box('room', '연구실', 2600, 32950, 7260, 2550)
  box('door', '자동문', 2900, 25300, 4100, 700)
  box('door', '탕비실 출입문', 700, 32950, 930, 930, 180)
  box('door', '연구실 출입문', 3000, 32950, 930, 930, 180)
  box('door', '회의실 출입문', 9860, 29050, 930, 930, 90)
  box('door', '임원실 출입문', 9860, 30300, 930, 930, 90)
}

/** 평면도 3쪽을 300dpi 로 잰 자리(px)를 mm 로: X1 축 · Y5(위 벽)가 0 */
const px3 = (x1: number, y1: number, x2: number, y2: number) => [(x1 - 19) / 0.04905, (y1 - 33) / 0.04915, (x2 - x1) / 0.04905, (y2 - y1) / 0.04915] as const

/**
 * 3층 수조. [왼쪽, 위, 오른쪽, 아래, 공정, 수조번호] 를 평면도 3쪽에서 쟀고, 라인 안에서는 번호(공정) 순서로 적는다.
 * 오른쪽 방의 수조는 글자가 보이게 도면보다 조금 넓게 그렸다.
 */
type Tank3 = [number, number, number, number, string, string]
const AUTO_TANKS: Tank3[] = [
  ...([[1260, 1317, '랙 박리'], [1201, 1258, '수세'], [1144, 1199, '수세'], [1086, 1141, '권취'], [1027, 1083, '수세'], [988, 1025, '전해탈지'], [939, 986, '수세'], [890, 936, '수세'], [833, 886, '수세'], [777, 829, '산세'], [723, 771, '수세']] as const)
    .map(([x1, x2, name], index): Tank3 => [x1, 70, x2, 102, name, `36${String([1, 3, 5, 7, 9, 11, 13, 15, 16, 18, 20][index]).padStart(2, '0')}`]),
  ...([[1257, 1302, '랙 박리'], [1201, 1246, '수세'], [1141, 1186, '수세'], [1083, 1128, '권취'], [1025, 1071, '수세'], [976, 1021, '전해탈지'], [926, 972, '수세'], [834, 880, '수세'], [777, 822, '산세'], [724, 770, '수세']] as const)
    .map(([x1, x2, name], index): Tank3 => [x1, 118, x2, 150, name, `36${String([2, 4, 6, 8, 10, 12, 14, 17, 19, 21][index]).padStart(2, '0')}`]),
  [756, 225, 813, 257, '설파민산니켈', '3622'], [815, 225, 871, 257, '설파민산니켈', '3623'], [873, 225, 929, 257, '설파민산니켈', '3624'], [931, 225, 988, 257, '설파민산니켈', '3625'],
  [813, 173, 929, 209, '설파민산니켈', '3626'],
  [990, 225, 1046, 257, '수세', '3627'], [1048, 225, 1104, 257, '수세', '3628'], [1106, 225, 1162, 257, '수세', '3629'], [1164, 225, 1220, 257, '탕세', '3630'], [1222, 225, 1279, 257, '열풍건조', '3631'],
]
const BARREL_TANKS: Tank3[] = [
  [1403, 946, 1551, 980, '세척', '3401'],
  [1725, 876, 1749, 900, '초음파탈지', '3501'], [1705, 977, 1729, 1001, '산세', '3502'],
  [1676, 881, 1701, 930, '니켈', '3503'], [1676, 826, 1701, 876, '니켈', '3504'], [1646, 881, 1670, 930, '니켈', '3505'], [1646, 826, 1670, 876, '니켈', '3506'],
  [1518, 818, 1567, 842, '니켈', '3507'], [1463, 818, 1512, 842, '니켈', '3508'], [1409, 818, 1458, 842, '니켈', '3509'], [1352, 818, 1402, 842, '니켈', '3510'], [1352, 777, 1402, 801, '니켈', '3511'],
  [1518, 777, 1567, 801, '산세', '3512'], [1733, 704, 1757, 728, '초음파탈지', '3513'], [1708, 704, 1732, 728, '초음파탈지', '3514'],
  [1610, 698, 1660, 721, '니켈', '3515'], [1555, 698, 1605, 721, '니켈', '3516'], [1503, 698, 1551, 721, '니켈', '3517'], [1448, 698, 1498, 721, '니켈', '3518'], [1393, 698, 1443, 721, '니켈', '3519'], [1337, 698, 1386, 721, '니켈', '3520'],
  [1677, 704, 1701, 728, '후처리', ''], [1604, 777, 1628, 801, '후처리', ''], [1604, 801, 1628, 825, '후처리', ''], [1432, 867, 1456, 891, '후처리', ''], [1482, 867, 1507, 891, '후처리', ''],
]
const RACK_TANKS: Tank3[] = [
  [1818, 375, 1862, 405, '초음파', '3101'], [1818, 318, 1862, 366, '전해', '3102'], [1818, 262, 1862, 310, '수세3단', ''], [1818, 225, 1862, 254, '산세', '3103'], [1818, 170, 1862, 218, '수세3단', ''],
  [1904, 170, 1948, 199, '니켈S/T', '3104'], [1904, 209, 1948, 258, '수세3단', ''], [1904, 268, 1948, 297, '탕세', ''], [1828, 83, 1926, 107, '니켈', '3105'],
  [1968, 170, 2012, 218, '수세3단', ''], [1968, 229, 2012, 258, '후처리', '3107'], [1968, 263, 2012, 311, '수세3단', ''], [1968, 316, 2012, 345, '탕세', ''],
  [1962, 83, 2013, 107, '주석(유광)', '3108'], [2062, 188, 2108, 365, '주석(무광)', '3109'],
]
/** 오른쪽 아래 방의 변경구역: 현장 배치 사진(2026-12)의 자리와 수조 크기(cm). 번호는 사진에 없다 */
const CHANGED_TANKS: [number, number, number, number, string, string][] = [
  [26, 23, 62, 115, '수세2단', '120*60*80'], [85, 42, 124, 82, '에칭', '60*80*80'], [134, 50, 281, 80, '수세4단', '140*60*80'], [292, 38, 330, 80, '디스머트', '60*80*80'], [341, 50, 488, 80, '수세4단', '140*60*80'], [507, 39, 537, 80, '본달', '50*50*80'],
  [11, 126, 61, 156, '침적탈지', '60*70*80'], [11, 165, 62, 218, '전해탈지', '58*36*78'], [85, 115, 122, 205, '수세3단', '120*60*80'], [145, 144, 257, 184, '주석도금', '70*80*200'], [268, 143, 380, 184, '니켈도금', '70*80*200'], [509, 133, 537, 175, '디스머트', '50*50*80'],
  [10, 230, 62, 352, '니켈도금', ''], [83, 229, 133, 327, '후처리', '97*70*80'], [134, 207, 268, 240, '수세4단', '140*60*80'], [294, 207, 428, 240, '수세4단', '140*60*80'], [513, 205, 550, 237, '', ''], [294, 249, 406, 294, '주석도금', '70*80*200'], [510, 262, 560, 290, '본달', '60*80*80'],
]

/** 3층: 평면도 3쪽(건물 · 방 · 자동화 · 바렐 · 랙 라인)과, 오른쪽 아래 방의 변경구역. 그림 높이를 돌려준다. */
function thirdPlan(area: LayoutArea, add: AddItem) {
  const u = (mm: number) => round((mm * 810) / 43000)
  const box: AddBox = (type, name, x, y, w, h, rotate) =>
    add({ type, name, x: BOX.left + u(x), y: BOX.top + u(y), w: u(w), h: u(h), ...(rotate ? { rotate } : {}) })
  const room = (name: string, x1: number, y1: number, x2: number, y2: number) => box('room', name, ...px3(x1, y1, x2, y2))
  const door = (name: string, x1: number, y1: number, x2: number, y2: number, rotate?: number) => box('door', name, ...px3(x1, y1, x2, y2), rotate)
  /** 라인 이름표: 누르면 그 라인이 움직인다 */
  const chip = (group: string, x1: number, y1: number, x2: number, y2: number) => {
    const [x, y, w, h] = px3(x1, y1, x2, y2)
    add({ type: 'text', name: group, group, x: BOX.left + u(x), y: BOX.top + u(y), w: u(w), h: u(h) })
  }
  const tank = (group: string, [x, y, w, h]: readonly [number, number, number, number], name: string, extra: Partial<PlanItem> = {}) =>
    add({ type: 'tank', group, name, kind: stepKind(name), x: BOX.left + u(x), y: BOX.top + u(y), w: u(w), h: u(h), z: 1, ...extra })
  const drawn = (group: string, rows: Tank3[], numbered: boolean) => {
    for (const [x1, y1, x2, y2, name, number] of rows) {
      tank(group, px3(x1, y1, x2, y2), name, { ...(name === '세척' ? { kind: 'rinse' } : {}), ...(number ? { tag: `TK-${number}` } : {}) })
      // 번호는 옆 칸과 겹치지 않는 가로 수조에만 아래에 적는다 (나머지는 눌러서 본다)
      if (numbered && number && x2 - x1 > 40) add({ type: 'text', name: number, group, x: round(BOX.left + u(px3((x1 + x2) / 2, y2, x2, y2)[0]) - 9), y: round(BOX.top + u(px3(x1, y2, x2, y2)[1])), w: 18, h: 8 })
    }
  }

  upperShell(area, add, box)

  // 가운데가 비어 있어 이름은 거기에 작게 따로 적는다
  room('', 376, 35, 719, 281)
  box('text', '유해화학물질 보관소', ...px3(432, 151, 602, 171))
  {
    const [x, y, w, h] = px3(376, 35, 719, 281)
    for (const item of hazardItems(BOX.left + u(x), BOX.top + u(y), u(w), u(h))) add(item)
  }
  room('', 719, 35, 1326, 280)
  door('자동화라인 출입문', 804, 280, 850, 326, 180)
  door('자동화라인 출입문', 1150, 280, 1196, 326, 180)
  room('검사실', 1163, 685, 1327, 937)
  room('', 1163, 937, 1327, 1016)
  // 아래 행거도어와 겹치지 않게 이름은 위쪽에 따로 적는다
  box('text', '자재대기실', ...px3(1196, 942, 1296, 970))
  room('', 1327, 685, 1770, 1016)
  door('', 1113, 700, 1163, 795, 270)
  door('', 1277, 700, 1327, 795, 270)
  door('자재대기실 출입문', 1117, 955, 1163, 1001, 270)
  door('자재대기실 출입문', 1281, 955, 1327, 1001, 270)
  door('', 1727, 720, 1777, 812, 270)
  room('', 1777, 40, 2128, 524)
  room('', 1777, 524, 2128, 1016)
  door('', 1727, 420, 1777, 515, 270)
  door('', 1727, 540, 1777, 632, 270)
  door('랙 라인 출입문', 1800, 524, 1846, 570, 180)
  door('행거도어', 1175, 966, 1325, 1016)

  chip('수동 라인', 1010, 170, 1170, 212)
  drawn('수동 라인', AUTO_TANKS, true)
  chip('바렐 라인', 1375, 743, 1505, 773)
  drawn('바렐 라인', BARREL_TANKS, true)
  chip('랙 라인 A', 1840, 430, 2000, 472)
  drawn('랙 라인 A', RACK_TANKS, false)
  chip('변경구역', 1860, 570, 2010, 612)
  // 사진의 자리를 방에 맞춰 놓는다. 글자가 보이게 세로를 더 늘리고, 좁은 수조는 700mm 까지 넓힌다
  for (const [x1, y1, x2, y2, name, size] of CHANGED_TANKS) {
    const width = Math.max((x2 - x1) * 12.6, 700)
    tank('변경구역', [35880 + ((x1 + x2) / 2) * 12.6 - width / 2, 12300 + (y1 - 23) * 19, width, (y2 - y1) * 19], name, {
      ...(name ? {} : { kind: 'rinse' as const }),
      ...(size ? { spec: size } : {}),
    })
  }

  // 배기: 랙 라인에서 모아 아래로 내려와 스크러버(PACKED TOWER)로
  const pipe = (x1: number, y1: number, x2: number, y2: number) => box('pipe', '배기 덕트', ...px3(x1, y1, x2, y2))
  pipe(1857, 65, 2050, 75)
  pipe(2040, 65, 2050, 975)
  pipe(2040, 965, 2170, 975)
  pipe(2160, 965, 2170, 1200)
  pipe(2105, 1190, 2170, 1200)
  const [sx, sy] = px3(2085, 1195, 2085, 1195)
  add({ type: 'equip', equip: 'scrubber', x: BOX.left + u(sx) - 20, y: BOX.top + u(sy) - 20, w: 40, h: 40, name: 'P/T', tag: 'SC-03', spec: area.plan.exhaust, note: '배기 정화설비' })
  const [rx, ry, rw, rh] = px3(1785, 1027, 1871, 1062)
  add({ type: 'equip', equip: 'chiller', x: BOX.left + u(rx), y: BOX.top + u(ry), w: u(rw), h: u(rh), name: '냉동기', tag: 'RF-101' })
  return BOX.top + u(35500) + 44
}

/**
 * 1층 판재 도금라인: 평면도(2015.11, 증빙자료#3 1쪽)의 치수(mm)를 그대로 옮긴다.
 * 가로는 X1 축부터, 세로는 Y5(위 벽)부터 잰다. 검사실 · 화장실이 있는 줄(Y2)까지만 그리고 그 아래 차량 진출입로 · 폐수처리조는 그리지 않는다.
 * 라인은 오른쪽에서 투입해 왼쪽(검사실 쪽)에서 건조한다. 그림 높이를 돌려준다.
 */
function platePlan(area: LayoutArea, add: AddItem) {
  const u = (mm: number) => round((mm * 810) / 43000)
  const box = (type: PlanItemType, name: string, x: number, y: number, w: number, h: number) =>
    add({ type, name, x: BOX.left + u(x), y: BOX.top + u(y), w: u(w), h: u(h) })

  const turnedDoor = (name: string, x: number, y: number, w: number, h: number, rotate: number) =>
    add({ type: 'door', name, x: BOX.left + u(x), y: BOX.top + u(y), w: u(w), h: u(h), rotate })

  add({ type: 'wall', x: BOX.left, y: BOX.top, w: u(43000), h: u(20000), name: area.title })
  // 기둥 (축 X1~X7)
  for (const x of [0, 7200, 14350, 21500, 28650, 35800, 43000]) {
    for (const y of [0, 10000, 20000]) if (y !== 10000 || x === 0 || x === 43000) add({ type: 'column', name: '', x: BOX.left + u(x) - 3, y: BOX.top + u(y) - 3, w: 6, h: 6 })
  }
  // 라인 왼쪽 끝은 모두 7,450mm, 위에서 2,455mm 간격
  area.lines.forEach((line, row) => addDrawnLine(add, line, BOX.top + u(1000 + row * 2455), 7450, PLATE_LEFT, PLATE_TANKS[row]))

  // 공장 안 아래 벽(Y3)쪽. 여닫이문은 안으로 열리고, 큰 문은 옆으로 미는 행거도어다.
  box('door', '출입문', 9570, 19070, 930, 930)
  box('zone', '출하 대기', 12400, 17600, 9000, 2400)
  box('door', '행거도어', 21700, 19000, 5000, 1000)
  box('room', '원자재 창고', 39400, 15000, 3600, 5000)

  // 벽 아래 줄 (Y3 ~ Y2). 평면도에 '창고'로 적힌 곳이 검사실이고, 왼쪽 위 구석이 화장실이다.
  box('room', '검사실', 0, 20000, 4500, 6000)
  box('room', '화장실', 0, 20000, 1900, 2400)
  turnedDoor('검사실 출입문', 2850, 20000, 930, 930, 180)
  // 계단 오른쪽은 홀로 트여 있다. 홀 이름은 계단에 가리지 않게 따로 적는다.
  box('room', '홀', 4500, 20000, 6500, 6000)
  box('room', '계단', 4500, 20000, 6500, 3500)
  box('text', '홀', 7450, 24400, 600, 700)
  box('room', 'ELEV (15인승)', 11000, 20000, 3350, 3500)
  box('room', '현관', 11000, 23500, 3350, 2500)
  turnedDoor('자동문', 10300, 23600, 700, 2300, 270)
  turnedDoor('현관 양방향문', 13450, 23850, 900, 1800, 270)
  box('room', '계단실', 35800, 20000, 7200, 2800)
  box('room', '계단', 35800, 20000, 7200, 2800)

  // 배기: 오른쪽 벽에서 나가 아래 스크러버(PACKED TOWER)로
  add({ type: 'pipe', x: BOX.left + u(43000), y: BOX.top + u(12500), w: u(1700), h: 5, name: '배기 덕트' })
  add({ type: 'pipe', x: BOX.left + u(44700) - 5, y: BOX.top + u(12500), w: 5, h: u(11400), name: '배기 덕트' })
  add({ type: 'equip', equip: 'scrubber', x: BOX.left + u(44700) - 22, y: BOX.top + u(23900), w: 40, h: 40, name: 'P/T', tag: 'SC-01', spec: area.plan.exhaust, note: '배기 정화설비' })
  return BOX.top + u(26000) + 44
}

/** 평면도를 옮긴 기본 도면 (층마다) */
export function defaultPlan(area: LayoutArea): PlanDoc {
  const items: PlanItem[] = []
  const add: AddItem = (item) => items.push({ id: `${area.id}-${items.length}`, ...item })
  const plan = area.id === 'plate' ? platePlan : area.id === 'reel' ? reelPlan : thirdPlan
  return { height: plan(area, add), items }
}

const round = (value: number) => Math.round(value * 10) / 10

const clip = (value: unknown, max: number) => (typeof value === 'string' ? value.trim().slice(0, max) : '')
const num = (value: unknown, min: number, max: number) => {
  const n = Number(value)
  return Number.isFinite(n) ? Math.min(max, Math.max(min, round(n))) : min
}

const KINDS: StepKind[] = ['pre', 'rinse', 'hot', 'ni', 'au', 'pd', 'sn', 'post', 'dry', 'ag', 'cu', 'rack']

/** 저장하러 온 도면을 정리한다. 모르는 값은 버리고 크기·글자 길이를 제한한다. */
export function cleanPlanDoc(raw: unknown): PlanDoc | null {
  if (!raw || typeof raw !== 'object') return null
  const body = raw as { height?: unknown; items?: unknown }
  if (!Array.isArray(body.items) || body.items.length > 3000) return null
  const height = num(body.height, 200, 3000)
  const items: PlanItem[] = []
  for (const value of body.items) {
    if (!value || typeof value !== 'object') continue
    const item = value as Record<string, unknown>
    const type = item.type as PlanItemType
    if (!(type in PLAN_ITEM_TYPES)) continue
    const kind = KINDS.includes(item.kind as StepKind) ? (item.kind as StepKind) : undefined
    const conditions = Array.isArray(item.conditions)
      ? item.conditions.slice(0, 40).flatMap((row) => {
        const label = clip((row as PlanCondition)?.label, 60)
        return label ? [{ label, value: clip((row as PlanCondition)?.value, 60) }] : []
      })
      : []
    items.push({
      id: clip(item.id, 60) || newPlanId(),
      type,
      x: num(item.x, -200, PLAN_WIDTH + 200),
      y: num(item.y, -200, height + 200),
      w: num(item.w, 1, PLAN_WIDTH),
      h: num(item.h, 1, height),
      name: clip(item.name, 80),
      ...(kind ? { kind } : {}),
      ...(clip(item.group, 40) ? { group: clip(item.group, 40) } : {}),
      ...(clip(item.note, 200) ? { note: clip(item.note, 200) } : {}),
      ...(conditions.length ? { conditions } : {}),
      ...(type === 'equip' && (item.equip as string) in EQUIP_KINDS ? { equip: item.equip as EquipKind } : {}),
      ...(clip(item.tag, 30) ? { tag: clip(item.tag, 30) } : {}),
      ...(clip(item.spec, 120) ? { spec: clip(item.spec, 120) } : {}),
      ...([90, 180, 270].includes(Number(item.rotate)) ? { rotate: Number(item.rotate) } : {}),
      ...(item.locked === true ? { locked: true } : {}),
      ...(item.flip === true ? { flip: true } : {}),
      ...(item.mirror === true ? { mirror: true } : {}),
      ...(item.up === 'right' || item.up === 'off' ? { up: item.up } : {}),
      ...(item.down === 'right' || item.down === 'off' ? { down: item.down } : {}),
      ...(item.turn === 'right' ? { turn: item.turn } : {}),
      ...((type === 'tank' || type === 'equip') && Array.isArray(item.links) ? { links: item.links.slice(0, 30).map((link) => clip(link, 140)).filter(Boolean) } : {}),
      ...(type === 'tank' && seqOf(item as { seq?: unknown }).length ? { seq: seqOf(item as { seq?: unknown }).slice(0, 40).map((value) => Math.round(num(value, 1, 999))) } : {}),
      ...(type === 'door' && (item.door as string) in DOOR_KINDS ? { door: item.door as DoorKind } : {}),
      ...(item.nameAt === 'top' || item.nameAt === 'bottom' ? { nameAt: item.nameAt } : {}),
      ...(type === 'room' && Array.isArray(item.holes) ? { holes: item.holes.slice(0, 40).map((hole: Hole) => ({ x: num(hole?.x, 0, PLAN_WIDTH), y: num(hole?.y, 0, height), w: num(hole?.w, 1, PLAN_WIDTH), h: num(hole?.h, 1, height) })) } : {}),
      ...(type === 'room' && CUT_AT.includes((item.cut as PlanCut)?.at) ? { cut: { at: (item.cut as PlanCut).at, w: num((item.cut as PlanCut).w, 1, PLAN_WIDTH), h: num((item.cut as PlanCut).h, 1, height), ...(SIDES.includes((item.cut as PlanCut).at as Side) ? { off: num((item.cut as PlanCut).off, 0, PLAN_WIDTH) } : {}) } } : {}),
      // 한 칸씩 옮긴 순서는 소수 둘째 자리까지 쓴다
      ...(Number(item.z) ? { z: Math.round(Math.min(10000, Math.max(-10000, Number(item.z))) * 100) / 100 } : {}),
    })
  }
  return { height, items }
}
