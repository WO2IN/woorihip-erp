'use client'

import { STEP_KINDS } from '@/lib/process-layout'
import { toMm, type EquipKind, type PlanItem, doorKind, holesOf } from '@/lib/process-plan'
import { cn } from '@/lib/utils'

/** 설비 기호 색 (선 · 바탕) */
const EQUIP_TONE: Record<EquipKind, { stroke: string; fill: string }> = {
  rectifier: { stroke: '#b45309', fill: '#fffbeb' },
  pump: { stroke: '#1d4ed8', fill: '#eff6ff' },
  filter: { stroke: '#0f766e', fill: '#f0fdfa' },
  heater: { stroke: '#dc2626', fill: '#fef2f2' },
  chiller: { stroke: '#0284c7', fill: '#f0f9ff' },
  scrubber: { stroke: '#15803d', fill: '#f0fdf4' },
  fan: { stroke: '#15803d', fill: '#f0fdf4' },
  dryer: { stroke: '#a16207', fill: '#fefce8' },
  hoist: { stroke: '#475569', fill: '#f8fafc' },
  conveyor: { stroke: '#475569', fill: '#f8fafc' },
  barrel: { stroke: '#7c3aed', fill: '#f5f3ff' },
  chemTank: { stroke: '#be123c', fill: '#fff1f2' },
  sump: { stroke: '#0369a1', fill: '#f0f9ff' },
  panel: { stroke: '#ca8a04', fill: '#fefce8' },
  bench: { stroke: '#64748b', fill: '#f8fafc' },
}

/** SVG 자체 애니메이션(SMIL). 브라우저가 따로 그리므로 React 다시 그리기가 없다. */
const spin = (cx: number, cy: number, seconds: number) => <animateTransform attributeName="transform" type="rotate" from={`0 ${cx} ${cy}`} to={`360 ${cx} ${cy}`} dur={`${seconds}s`} repeatCount="indefinite" />
const pulse = (attribute: string, values: string, seconds: number) => <animate attributeName={attribute} values={values} dur={`${seconds}s`} repeatCount="indefinite" />

/**
 * 설비 기호 한 개. (0,0)~(w,h) 상자 안에 그린다. 회전은 바깥에서 한다.
 * 실제 P&ID 기호를 쉽게 알아볼 수 있게 줄인 모양이다.
 */
function EquipSymbol({ kind, w, h, animate }: { kind: EquipKind; w: number; h: number; animate: boolean }) {
  const { stroke, fill } = EQUIP_TONE[kind]
  const line = { stroke, strokeWidth: 1.4, fill: 'none' } as const
  const r = Math.min(w, h) / 2
  const cx = w / 2
  const cy = h / 2
  switch (kind) {
    case 'pump':
      return <><circle cx={cx} cy={cy} r={r - 0.7} fill={fill} {...{ stroke, strokeWidth: 1.4 }} /><path d={`M ${cx - r * 0.45} ${cy - r * 0.55} L ${cx + r * 0.6} ${cy} L ${cx - r * 0.45} ${cy + r * 0.55} Z`} fill={stroke}>{animate && pulse('opacity', '1;0.35;1', 0.9)}</path></>
    case 'fan':
      return (
        <>
          <circle cx={cx} cy={cy} r={r - 0.7} fill={fill} stroke={stroke} strokeWidth={1.4} />
          <g>
            {[0, 120, 240].map((angle) => <path key={angle} d={`M ${cx} ${cy} q ${r * 0.5} ${-r * 0.2} ${r * 0.62} ${-r * 0.62}`} {...line} transform={`rotate(${angle} ${cx} ${cy})`} />)}
            {animate && spin(cx, cy, 1.1)}
          </g>
          <circle cx={cx} cy={cy} r={1.6} fill={stroke} />
        </>
      )
    case 'scrubber':
    case 'chemTank':
      return (
        <>
          <circle cx={cx} cy={cy} r={r - 0.7} fill={fill} stroke={stroke} strokeWidth={1.6} />
          <circle cx={cx} cy={cy} r={r * 0.72} {...line} strokeDasharray={kind === 'scrubber' ? '2 2' : undefined}>{animate && kind === 'scrubber' && spin(cx, cy, 6)}</circle>
          {animate && kind === 'chemTank' && <circle cx={cx} cy={cy} r={r * 0.4} fill={stroke} opacity={0.15}>{pulse('r', `${r * 0.3};${r * 0.6};${r * 0.3}`, 3)}</circle>}
        </>
      )
    case 'barrel':
      return <><rect x={0.7} y={0.7} width={w - 1.4} height={h - 1.4} rx={3} fill={fill} stroke={stroke} strokeWidth={1.4} /><polygon points={[0, 60, 120, 180, 240, 300].map((a) => `${cx + r * 0.6 * Math.cos((a * Math.PI) / 180)},${cy + r * 0.6 * Math.sin((a * Math.PI) / 180)}`).join(' ')} {...line}>{animate && spin(cx, cy, 2.5)}</polygon></>
    case 'hoist':
      return <><line x1={0} x2={w} y1={cy} y2={cy} stroke={stroke} strokeWidth={1.2} strokeDasharray="6 3" /><rect x={w * 0.42} y={0.7} width={Math.min(16, w * 0.16)} height={h - 1.4} fill={stroke}>{animate && <animateTransform attributeName="transform" type="translate" values={`0 0;${-w * 0.38} 0;${w * 0.4} 0;0 0`} dur="9s" repeatCount="indefinite" />}</rect></>
    case 'conveyor':
      return (
        <>
          <rect x={0.7} y={0.7} width={w - 1.4} height={h - 1.4} rx={h / 2} fill={fill} stroke={stroke} strokeWidth={1.4} />
          {Array.from({ length: Math.max(2, Math.floor(w / 18)) }, (_, index) => <circle key={index} cx={(w / (Math.max(2, Math.floor(w / 18)) + 1)) * (index + 1)} cy={cy} r={Math.min(3.5, h / 4)} {...line} strokeDasharray="2 1.5">{animate && pulse('stroke-dashoffset', '0;-7', 0.8)}</circle>)}
          {animate && <line x1={h / 2} x2={w - h / 2} y1={2.5} y2={2.5} stroke={stroke} strokeWidth={0.8} strokeDasharray="3 3">{pulse('stroke-dashoffset', '0;-12', 1)}</line>}
        </>
      )
    default: {
      const box = <rect x={0.7} y={0.7} width={w - 1.4} height={h - 1.4} rx={2} fill={fill} stroke={stroke} strokeWidth={1.4} strokeDasharray={kind === 'sump' ? '4 2' : undefined} />
      const inner = {
        rectifier: <><path d={`M ${w * 0.22} ${cy - 2} h ${w * 0.56}`} {...line}>{animate && pulse('stroke-opacity', '1;0.3;1', 1.6)}</path><path d={`M ${w * 0.22} ${cy + 2.5} h ${w * 0.12} m ${w * 0.1} 0 h ${w * 0.12} m ${w * 0.1} 0 h ${w * 0.12}`} {...line} /></>,
        filter: <path d={`M 2 ${h - 2} L ${w - 2} 2 M 2 ${cy} L ${cx} 2 M ${cx} ${h - 2} L ${w - 2} ${cy}`} {...line} strokeWidth={1} />,
        heater: <path d={`M ${w * 0.12} ${cy} ${Array.from({ length: 6 }, (_, i) => `L ${w * (0.12 + (i + 0.5) * 0.127)} ${cy + (i % 2 ? 1 : -1) * h * 0.25}`).join(' ')} L ${w * 0.88} ${cy}`} {...line}>{animate && pulse('stroke', `${stroke};#f97316;${stroke}`, 1.4)}</path>,
        chiller: <path d={`M ${cx} ${cy - h * 0.3} v ${h * 0.6} M ${cx - h * 0.26} ${cy - h * 0.15} l ${h * 0.52} ${h * 0.3} M ${cx - h * 0.26} ${cy + h * 0.15} l ${h * 0.52} ${-h * 0.3}`} {...line}>{animate && spin(cx, cy, 8)}</path>,
        dryer: <path d={[0.35, 0.65].map((t) => `M ${w * 0.15} ${h * t} q ${w * 0.12} ${-h * 0.15} ${w * 0.23} 0 t ${w * 0.23} 0 t ${w * 0.23} 0`).join(' ')} {...line} strokeDasharray="5 2">{animate && pulse('stroke-dashoffset', '0;-14', 1.2)}</path>,
        sump: null,
        panel: <path d={`M ${cx + 1} ${h * 0.15} L ${cx - 3} ${cy + 1} h 4 L ${cx - 1} ${h * 0.85}`} {...line} strokeWidth={1.6}>{animate && pulse('opacity', '1;1;0.2;1', 2.2)}</path>,
        bench: <path d={`M 4 4 h ${w - 8} v ${h - 8} h ${-(w - 8)} Z`} {...line} strokeWidth={0.6} />,
      }[kind]
      return <>{box}{inner}</>
    }
  }
}

/** 기호 이름표 (설비번호 · 이름) 를 기호 아래 · 안에 단다. 글자는 돌리지 않는다. */
function Label({ item, color }: { item: PlanItem; color: string }) {
  const text = item.tag || item.name
  if (!text) return null
  const size = Math.max(6, Math.min(9, item.w / Math.max(text.length, 3) * 1.7))
  const below = item.type === 'equip' && item.equip !== 'bench' && item.equip !== 'sump' && Math.min(item.w, item.h) < 34
  return (
    <text x={item.x + item.w / 2} y={below ? item.y + item.h + size + 1 : item.y + item.h / 2 + size * 0.35} textAnchor="middle" fontSize={size} fill={color} className="pointer-events-none font-bold" paintOrder="stroke" stroke={below ? 'white' : 'none'} strokeWidth={below ? 2.5 : 0}>
      {text}
    </text>
  )
}

/** 도면 항목 하나를 그린다. */
/** 물결 한 파장(그림 단위) */
const WAVE_LENGTH = 14

type Box = { id: string; x: number; y: number; w: number; h: number }
type Liquid = {
  /** 뒤 · 앞 물결 색과 진하기 */
  back: [string, number]
  front: [string, number]
  /** 물결 꼭대기 반짝임 진하기 */
  crest: number
  /** 수면 높이 (수조 높이 대비) */
  surface: number
  /** 물방울 간격(그림 단위). 작을수록 많다 */
  bubbleGap: number
}

/** 물결은 물로 씻는 칸(수세 · 탕세)에만 */
const LIQUIDS: Partial<Record<string, Liquid>> = {
  rinse: { back: ['#7dd3fc', 0.55], front: ['#38bdf8', 0.7], crest: 0.85, surface: 0.3, bubbleGap: 16 },
  hot: { back: ['#fdba74', 0.5], front: ['#fb923c', 0.55], crest: 0.8, surface: 0.38, bubbleGap: 18 },
}
const METALS = new Set(['ni', 'au', 'pd', 'sn', 'ag', 'cu'])

/** 수조 안을 그 칸에만 보이게 자른다 */
function Clipped({ id, x, y, w, h, children }: Box & { children: React.ReactNode }) {
  return (
    <g className="pointer-events-none" clipPath={`url(#${id})`}>
      <clipPath id={id}><rect x={x} y={y} width={w} height={h} /></clipPath>
      {children}
    </g>
  )
}

/**
 * 수조 속 물: 뒤·앞 두 겹의 물결이 서로 반대로 흐르며 수면이 살짝 오르내리고,
 * 물결 꼭대기는 반짝이며, 물속에서 물방울이 올라온다. 수조마다 박자를 조금씩 어긋나게 한다.
 */
function LiquidFill({ x, y, w, h, liquid }: Omit<Box, 'id'> & { liquid: Liquid }) {
  const halves = Math.ceil((w + WAVE_LENGTH * 2) / (WAVE_LENGTH / 2))
  // 물결 모양 (top: 수면 높이, height: 물결 높이). fill 이면 수조 바닥까지 채운 물 덩어리
  const wave = (top: number, height: number, fill: boolean) =>
    `M ${x - WAVE_LENGTH} ${top} q ${WAVE_LENGTH / 4} ${-height} ${WAVE_LENGTH / 2} 0` + ` t ${WAVE_LENGTH / 2} 0`.repeat(halves) + (fill ? ` V ${y + h + 1} H ${x - WAVE_LENGTH} Z` : '')
  const begin = `${-((x * 7) % 23) / 10}s`
  const top = y + h * liquid.surface
  const layers = [
    { top, height: 2.2, to: WAVE_LENGTH, seconds: 3.4, color: liquid.back },
    { top: top + h * 0.1, height: 2.6, to: -WAVE_LENGTH, seconds: 2.2, color: liquid.front },
  ]
  const front = layers[1]
  return (
    <>
      {/* 수면이 살짝 오르내린다 */}
      <g>
        <animateTransform attributeName="transform" type="translate" values="0 0;0 -1.2;0 0" dur="3s" begin={begin} repeatCount="indefinite" />
        {layers.map((layer) => (
          <path key={layer.seconds} d={wave(layer.top, layer.height, true)} fill={layer.color[0]} opacity={layer.color[1]}>
            <animateTransform attributeName="transform" type="translate" values={`0 0;${layer.to} 0`} dur={`${layer.seconds}s`} begin={begin} repeatCount="indefinite" />
          </path>
        ))}
        <path d={wave(front.top, front.height, false)} fill="none" stroke="#ffffff" strokeWidth={0.8} strokeLinecap="round" opacity={liquid.crest}>
          <animateTransform attributeName="transform" type="translate" values={`0 0;${front.to} 0`} dur={`${front.seconds}s`} begin={begin} repeatCount="indefinite" />
        </path>
      </g>
      <Bubbles x={x} y={y} w={w} h={h} gap={liquid.bubbleGap} top={top + 2} seconds={2.4} />
    </>
  )
}

/** 기포: 바닥에서 top 까지 올라오며 사라진다. gap 이 작을수록 많다 */
function Bubbles({ x, y, w, h, gap, top, seconds, r = 0.9 }: Omit<Box, 'id'> & { gap: number; top: number; seconds: number; r?: number }) {
  const count = Math.min(10, Math.max(1, Math.round(w / gap)))
  return Array.from({ length: count }, (_, index) => {
    const cx = x + (w / (count + 1)) * (index + 1)
    const begin = `${((index * 0.7 + (x % 5) * 0.3) % seconds).toFixed(2)}s`
    return (
      <circle key={index} cx={cx} cy={y + h - 2} r={r} fill="#ffffff" opacity={0}>
        <animate attributeName="cy" values={`${y + h - 2};${top}`} dur={`${seconds}s`} begin={begin} repeatCount="indefinite" />
        <animate attributeName="opacity" values="0;0.9;0" dur={`${seconds}s`} begin={begin} repeatCount="indefinite" />
      </circle>
    )
  })
}

/** 도금조: 양쪽 전극이 전기가 흐르듯 깜빡이고, 칸이 은은하게 빛난다 */
function Current({ x, y, w, h }: Omit<Box, 'id'>) {
  const begin = `${-((x * 3) % 11) / 10}s`
  return (
    <>
      <rect x={x} y={y} width={w} height={h} fill="#ffffff" opacity={0}>
        <animate attributeName="opacity" values="0;0.12;0.02;0.16;0" keyTimes="0;0.2;0.35;0.5;1" dur="1.8s" begin={begin} repeatCount="indefinite" />
      </rect>
      {[x + 1.6, x + w - 1.6].map((ex) => (
        <line key={ex} x1={ex} x2={ex} y1={y + 2} y2={y + h - 2} stroke="#fde047" strokeWidth={1.2} strokeLinecap="round" opacity={0.3}>
          <animate attributeName="opacity" values="0.3;1;0.4;0.9;0.3" keyTimes="0;0.2;0.35;0.5;1" dur="1.8s" begin={begin} repeatCount="indefinite" />
        </line>
      ))}
    </>
  )
}

/** 탕세: 수면 위로 김이 피어오른다 */
function Steam({ x, y, w, h }: Omit<Box, 'id'>) {
  const count = Math.min(4, Math.max(1, Math.round(w / 18)))
  return Array.from({ length: count }, (_, index) => {
    const cx = x + (w / (count + 1)) * (index + 1)
    return (
      <path key={index} d={`M ${cx} ${y + h * 0.45} q -2 -2.5 0 -5 q 2 -2.5 0 -5`} fill="none" stroke="#ffffff" strokeWidth={1} strokeLinecap="round" opacity={0}>
        <animateTransform attributeName="transform" type="translate" values="0 3;0 -3" dur="2.6s" begin={`${index * 0.8}s`} repeatCount="indefinite" />
        <animate attributeName="opacity" values="0;0.9;0" dur="2.6s" begin={`${index * 0.8}s`} repeatCount="indefinite" />
      </path>
    )
  })
}

/** 초음파: 가운데에서 떨림 고리가 계속 퍼진다 */
function Ultrasonic({ x, y, w, h }: Omit<Box, 'id'>) {
  return [0, 0.6].map((delay) => (
    <ellipse key={delay} cx={x + w / 2} cy={y + h / 2} rx={1} ry={1} fill="none" stroke="#ffffff" strokeWidth={0.8} opacity={0}>
      <animate attributeName="rx" values={`1;${w / 2}`} dur="1.2s" begin={`${delay}s`} repeatCount="indefinite" />
      <animate attributeName="ry" values={`1;${h / 2}`} dur="1.2s" begin={`${delay}s`} repeatCount="indefinite" />
      <animate attributeName="opacity" values="0.8;0" dur="1.2s" begin={`${delay}s`} repeatCount="indefinite" />
    </ellipse>
  ))
}

/** 건조: 아지랑이(열풍)가 아래에서 위로 일렁인다 */
function HeatHaze({ x, y, w, h }: Omit<Box, 'id'>) {
  const count = Math.min(5, Math.max(2, Math.round(w / 12)))
  return Array.from({ length: count }, (_, index) => {
    const cx = x + (w / (count + 1)) * (index + 1)
    return (
      <path key={index} d={`M ${cx} ${y + h} q -2.5 -3 0 -6 t 0 -6 t 0 -6 t 0 -6`} fill="none" stroke="#ffffff" strokeWidth={1} strokeLinecap="round" strokeDasharray="5 4" opacity={0.7}>
        <animate attributeName="stroke-dashoffset" values="0;18" dur="1.4s" begin={`${-index * 0.35}s`} repeatCount="indefinite" />
      </path>
    )
  })
}

/** 랙·투입 칸: 바렐은 통이 돌고, 권취는 릴이 감기고, 나머지는 랙이 위아래로 오르내린다 */
function RackMotion({ name, x, y, w, h }: Omit<Box, 'id'> & { name: string }) {
  const cx = x + w / 2
  const cy = y + h / 2
  const r = Math.min(w, h) * 0.38
  if (/바렐/.test(name)) {
    return (
      <polygon points={[0, 60, 120, 180, 240, 300].map((a) => `${cx + r * Math.cos((a * Math.PI) / 180)},${cy + r * Math.sin((a * Math.PI) / 180)}`).join(' ')} fill="none" stroke="#ffffff" strokeWidth={1.2} opacity={0.45}>
        {spin(cx, cy, 2.5)}
      </polygon>
    )
  }
  if (/권취/.test(name)) {
    return (
      <g opacity={0.45} fill="none" stroke="#ffffff" strokeWidth={1.2}>
        <circle cx={cx} cy={cy} r={r} />
        <path d={`M ${cx - r} ${cy} H ${cx + r} M ${cx} ${cy - r} V ${cy + r}`}>{spin(cx, cy, 2)}</path>
      </g>
    )
  }
  return (
    <g opacity={0.4} stroke="#ffffff" strokeWidth={1.2} fill="none">
      <animateTransform attributeName="transform" type="translate" values="0 -2;0 2;0 -2" dur="2.4s" repeatCount="indefinite" />
      <path d={`M ${x + w * 0.2} ${y + h * 0.3} H ${x + w * 0.8} M ${x + w * 0.3} ${y + h * 0.3} V ${y + h * 0.8} M ${x + w * 0.5} ${y + h * 0.3} V ${y + h * 0.8} M ${x + w * 0.7} ${y + h * 0.3} V ${y + h * 0.8}`} />
    </g>
  )
}

/** 칸 안에 점을 흩어 놓는다. 자리는 순서로 정해 다시 그려도 그대로다 */
const scatter = ({ x, y, w, h }: Omit<Box, 'id'>, count: number) => Array.from({ length: count }, (_, index) => ({
  index,
  px: x + 1.5 + ((index * 0.618 + (x % 7) / 7) % 1) * Math.max(w - 3, 1),
  py: y + 3 + ((index * 0.377 + 0.15) % 1) * Math.max(h - 6, 1),
}))

/** 탈지: 떨어져 나온 기름방울(노랑)이 떠올라 수면에 거품이 인다 */
function Degrease(box: Omit<Box, 'id'>) {
  const { x, y, w, h } = box
  return (
    <>
      {scatter(box, 5).map(({ index, px }) => (
        <circle key={index} cx={px} cy={y + h} r={1.3} fill="#fde68a" opacity={0}>
          <animate attributeName="cy" values={`${y + h - 2};${y + 3}`} dur="3s" begin={`${index * 0.6}s`} repeatCount="indefinite" />
          <animate attributeName="opacity" values="0;0.95;0.6" dur="3s" begin={`${index * 0.6}s`} repeatCount="indefinite" />
        </circle>
      ))}
      {Array.from({ length: Math.max(2, Math.round(w / 5)) }, (_, index) => (
        <circle key={index} cx={x + 2 + index * 5} cy={y + 2.5} r={2} fill="#ffffff" opacity={0.5}>
          <animate attributeName="r" values="1.2;2.6;1.2" dur="2s" begin={`${(index * 0.37) % 2}s`} repeatCount="indefinite" />
        </circle>
      ))}
    </>
  )
}

/** 산세 · 에칭: 표면이 녹으며 자잘한 거품이 여기저기서 터진다. 에칭은 더 빽빽하고 빠르게 */
function Fizz({ strong, ...box }: Omit<Box, 'id'> & { strong: boolean }) {
  const seconds = strong ? 0.8 : 1.4
  return scatter(box, strong ? 14 : 8).map(({ index, px, py }) => (
    <circle key={index} cx={px} cy={py} r={0.4} fill="none" stroke="#ffffff" strokeWidth={0.6} opacity={0}>
      <animate attributeName="r" values="0.3;1.8" dur={`${seconds}s`} begin={`${((index * 0.23) % seconds).toFixed(2)}s`} repeatCount="indefinite" />
      <animate attributeName="opacity" values="0;1;0" dur={`${seconds}s`} begin={`${((index * 0.23) % seconds).toFixed(2)}s`} repeatCount="indefinite" />
    </circle>
  ))
}

/** 디스머트: 표면에 남은 검은 찌꺼기가 벗겨져 가라앉는다 */
function Desmut(box: Omit<Box, 'id'>) {
  const { y, h } = box
  return scatter(box, 8).map(({ index, px }) => (
    <rect key={index} x={px} y={y} width={1.6} height={1.6} fill="#0f172a" opacity={0}>
      <animate attributeName="y" values={`${y + 4};${y + h - 3}`} dur="2.8s" begin={`${(index * 0.35).toFixed(2)}s`} repeatCount="indefinite" />
      <animate attributeName="opacity" values="0;0.85;0" dur="2.8s" begin={`${(index * 0.35).toFixed(2)}s`} repeatCount="indefinite" />
    </rect>
  ))
}

/** 징케이트: 아연 입자가 달라붙고, 입혀진 면이 훑듯이 반짝인다 */
function Zincate(box: Omit<Box, 'id'>) {
  const { x, y, w, h } = box
  return (
    <>
      {scatter(box, 7).map(({ index, py }) => (
        <circle key={index} cx={x + w / 2} cy={py} r={0.9} fill="#e2e8f0" opacity={0}>
          <animate attributeName="cx" values={`${index % 2 ? x + w - 2 : x + 2};${x + w / 2}`} dur="1.8s" begin={`${(index * 0.26).toFixed(2)}s`} repeatCount="indefinite" />
          <animate attributeName="opacity" values="0;1;0.2" dur="1.8s" begin={`${(index * 0.26).toFixed(2)}s`} repeatCount="indefinite" />
        </circle>
      ))}
      <rect x={x} y={y} width={2.5} height={h} fill="#ffffff" opacity={0.3}>
        <animate attributeName="x" values={`${x - 3};${x + w}`} dur="2.4s" begin={`${-((x * 3) % 17) / 10}s`} repeatCount="indefinite" />
      </rect>
    </>
  )
}

/** 전처리조: 공정 이름으로 움직임을 고른다. 전해(연마)는 전기 + 가스 */
function PreMotion({ name, ...box }: Omit<Box, 'id'> & { name: string }) {
  if (/초음파/.test(name)) return <Ultrasonic {...box} />
  if (/전해/.test(name)) return <><Current {...box} /><Bubbles {...box} gap={4} top={box.y + 2} seconds={1.1} r={1} /></>
  if (/디스머트/.test(name)) return <Desmut {...box} />
  if (/징케이트/.test(name)) return <Zincate {...box} />
  if (/에칭|산세/.test(name)) return <Fizz {...box} strong={/에칭/.test(name)} />
  if (/탈지/.test(name)) return <Degrease {...box} />
  return <Bubbles {...box} gap={10} top={box.y + 2} seconds={2.6} />
}

/** 후처리 · 봉공: 보호 피막이 아래에서 위로 덮이고 군데군데 반짝인다 */
function Coating(box: Omit<Box, 'id'>) {
  const { x, y, w, h } = box
  return (
    <>
      <rect x={x} y={y + h} width={w} height={0} fill="#a7f3d0" opacity={0.3}>
        <animate attributeName="y" values={`${y + h};${y};${y}`} keyTimes="0;0.7;1" dur="3.2s" repeatCount="indefinite" />
        <animate attributeName="height" values={`0;${h};${h}`} keyTimes="0;0.7;1" dur="3.2s" repeatCount="indefinite" />
        <animate attributeName="opacity" values="0.35;0.35;0" keyTimes="0;0.7;1" dur="3.2s" repeatCount="indefinite" />
      </rect>
      {scatter(box, 4).map(({ index, px, py }) => (
        <path key={index} d={`M ${px - 2} ${py} H ${px + 2} M ${px} ${py - 2} V ${py + 2}`} stroke="#ffffff" strokeWidth={0.7} strokeLinecap="round" opacity={0}>
          <animate attributeName="opacity" values="0;1;0;0" keyTimes="0;0.15;0.3;1" dur="2.4s" begin={`${(index * 0.6).toFixed(1)}s`} repeatCount="indefinite" />
        </path>
      ))}
    </>
  )
}

/**
 * 공정조 안 움직임: 종류마다 다르게.
 * 수세 · 탕세는 물결, 도금조는 전기 깜빡임 + 기포 많이, 전처리는 공정마다 다르게(PreMotion), 건조는 아지랑이, 랙·투입은 랙 동작, 후처리는 피막.
 */
function TankMotion({ item, ...box }: Box & { item: PlanItem }) {
  const kind = item.kind ?? 'pre'
  const liquid = LIQUIDS[kind]
  return (
    <Clipped {...box} id={`tank-${box.id}`}>
      {liquid && <LiquidFill {...box} liquid={liquid} />}
      {kind === 'hot' && <Steam {...box} />}
      {METALS.has(kind) && <><Current {...box} /><Bubbles {...box} gap={6} top={box.y + 2} seconds={1.6} r={0.8} /></>}
      {kind === 'pre' && <PreMotion {...box} name={item.name} />}
      {kind === 'dry' && <HeatHaze {...box} />}
      {kind === 'post' && <Coating {...box} />}
      {kind === 'rack' && <RackMotion {...box} name={item.name} />}
    </Clipped>
  )
}

/** 눌렀을 때 한 번 도는 시간(초). 부품은 이 시간 뒤 다시 멈춘다. */
export const RUN_SECONDS = 5
// 눌린 순간부터 돌도록 begin 을 비워 두고, 화면에서 beginElement() 로 시작한다.
const ONCE = { dur: `${RUN_SECONDS}s`, begin: 'indefinite', keyTimes: '0;0.35;0.65;1' } as const

/** 문짝 미닫이: 열림 → 열린 채 → 닫힘. to 는 열렸을 때 옮겨간 거리 */
const slide = (to: number) => <animateTransform attributeName="transform" type="translate" values={`0 0;${to} 0;${to} 0;0 0`} {...ONCE} />

/** 여닫이 문짝: 열린 그림에서 경첩(x, y)을 중심으로 닫혔다가 다시 열린다 */
const swing = (angle: number, x: number, y: number) => <animateTransform attributeName="transform" type="rotate" values={`0 ${x} ${y};${angle} ${x} ${y};${angle} ${x} ${y};0 ${x} ${y}`} {...ONCE} />

/** 출입문. 이름에 '행거'가 있으면 행거도어, '자동문'이면 자동문, 넓적하면 양여닫이('양방향'이면 안팎으로), 아니면 외여닫이. 아래 변이 벽에 붙는 쪽이다. */
/**
 * 양여닫이 문짝: 열림(깊이만큼) → 닫힘(폭의 절반, 가운데서 딱 만남) → 다시 열림.
 * 깊이와 폭 절반이 달라도 맞도록 돌리지 않고 문짝 끝을 호를 따라 옮긴다. reach 는 닫혔을 때 가로, depth 는 열렸을 때 세로 길이
 */
function swingLeaf(x: number, y: number, reach: number, depth: number) {
  const at = (closed: number) => `M ${x} ${y} l ${reach * Math.sin((closed * Math.PI) / 2)} ${depth * Math.cos((closed * Math.PI) / 2)}`
  return <animate attributeName="d" values={[0, 0.5, 1, 1, 0.5, 0].map(at).join(';')} {...ONCE} keyTimes="0;0.175;0.35;0.65;0.825;1" />
}

const mirrorAt = (x: number) => `translate(${2 * x} 0) scale(-1 1)`
/** 돌린 다음 화면 기준 좌우로 뒤집는다 */
const shapeTransform = (item: PlanItem, cx: number, cy: number) =>
  [item.mirror && mirrorAt(cx), item.rotate && `rotate(${item.rotate} ${cx} ${cy})`].filter(Boolean).join(' ') || undefined

function DoorShape({ item, animate, editing }: { item: PlanItem; animate: boolean; editing: boolean }) {
  const { name } = item
  const cx = item.x + item.w / 2
  const cy = item.y + item.h / 2
  // 좌우로 뒤집은 문의 이름은 다시 뒤집어 바로 읽히게 한다
  const readable = item.mirror ? mirrorAt(cx) : undefined
  // 옆으로 돌린 문은 바깥 상자의 가로세로가 바뀌어 있다
  const turned = item.rotate === 90 || item.rotate === 270
  const w = turned ? item.h : item.w
  const h = turned ? item.w : item.h
  const x = cx - w / 2
  const y = cy - h / 2
  // 트임: 벽 선을 지운 자리. 겹친 선을 방 바탕색으로 덮는다. 편집 중에만 찾을 수 있게 옅게 표시한다.
  const variant = doorKind(item)
  if (variant === 'opening') {
    const marked = editing || item.id === 'preview'
    return <rect x={item.x} y={item.y} width={item.w} height={item.h} strokeWidth={0.6} strokeDasharray="3 2" className={cn('fill-slate-100 dark:fill-slate-900', marked ? 'stroke-sky-500' : 'stroke-none')} />
  }
  // 문틀: 벽 가운데를 뚫고 양옆만 남긴다 (|--    --|). 상자의 가운데 높이가 벽선이다
  if (variant === 'jamb') {
    const stub = w * 0.18
    return (
      <g transform={shapeTransform(item, cx, cy)}>
        <rect x={x} y={y} width={w} height={h} fill="transparent" />
        <rect x={x + stub} y={cy - 2} width={w - stub * 2} height={4} className="fill-slate-100 dark:fill-slate-900" />
        <path d={`M ${x} ${cy} h ${stub} M ${x + w - stub} ${cy} h ${stub}`} strokeWidth={3} className="stroke-slate-700 dark:stroke-slate-300" />
        <path d={`M ${x} ${cy - 3.5} v 7 M ${x + w} ${cy - 3.5} v 7`} strokeWidth={1.5} className="stroke-slate-700 dark:stroke-slate-300" />
      </g>
    )
  }
  // 자동문: 고정 문짝 하나와 그 옆으로 미끄러지는 문짝 하나
  if (variant === 'auto') {
    const bottom = y + h
    return (
      <g transform={shapeTransform(item, cx, cy)}>
        <rect x={x} y={y} width={w} height={h} fill="transparent" />
        <line x1={x} x2={x + w} y1={bottom} y2={bottom} strokeWidth={4} className="stroke-white dark:stroke-slate-900" />
        <rect x={x} y={bottom - 2} width={w / 2} height={4} className="fill-blue-600 dark:fill-blue-400" />
        <rect x={cx} y={bottom - 1.5} width={w / 2} height={3} strokeWidth={0.8} className="fill-sky-100 stroke-sky-500 dark:fill-slate-800">{animate && slide(3 - w / 2)}</rect>
        <path d={`M ${x + w - 3} ${bottom - 5} h ${-w * 0.35} m 3 -2.5 l -3 2.5 l 3 2.5`} fill="none" strokeWidth={0.9} className="stroke-sky-600 dark:stroke-sky-400" />
        <text x={cx} y={bottom - 11} transform={readable} textAnchor="middle" fontSize={9} className="pointer-events-none fill-slate-600 font-bold dark:fill-slate-300">{name}</text>
      </g>
    )
  }
  // 행거도어: 벽을 따라 양옆으로 미는 문. 이름에 '행거'가 있으면 이 모양으로 그린다.
  if (variant === 'hanger') {
    const bottom = y + h
    const rail = bottom - 4
    return (
      <g transform={shapeTransform(item, cx, cy)}>
        <rect x={x} y={y} width={w} height={h} fill="transparent" />
        <line x1={x} x2={x + w} y1={bottom} y2={bottom} strokeWidth={4} className="stroke-white dark:stroke-slate-900" />
        <path d={`M ${x} ${bottom - 2.5} v 5 M ${x + w} ${bottom - 2.5} v 5`} strokeWidth={1.5} className="stroke-slate-700 dark:stroke-slate-300" />
        {/* 레일과 문짝 두 장, 미는 방향 */}
        <line x1={x - w * 0.3} x2={x + w * 1.3} y1={rail} y2={rail} strokeWidth={0.8} strokeDasharray="4 3" className="stroke-slate-400 dark:stroke-slate-500" />
        <rect x={x} y={rail - 1.2} width={w / 2 - 1} height={2.4} strokeWidth={0.6} className="fill-slate-300 stroke-slate-700 dark:fill-slate-600 dark:stroke-slate-300">{animate && slide(-w * 0.3)}</rect>
        <rect x={cx + 1} y={rail - 1.2} width={w / 2 - 1} height={2.4} strokeWidth={0.6} className="fill-slate-300 stroke-slate-700 dark:fill-slate-600 dark:stroke-slate-300">{animate && slide(w * 0.3)}</rect>
        <path d={`M ${cx - 5} ${rail - 4} h ${-w * 0.2} m 2.5 -1.8 l -2.5 1.8 l 2.5 1.8 M ${cx + 5} ${rail - 4} h ${w * 0.2} m -2.5 -1.8 l 2.5 1.8 l -2.5 1.8`} fill="none" strokeWidth={0.7} className="stroke-slate-500 dark:stroke-slate-400" />
        <text x={cx} y={bottom + 14} transform={readable} textAnchor="middle" fontSize={11} className="pointer-events-none fill-slate-600 font-bold dark:fill-slate-300">{name}</text>
      </g>
    )
  }
  // 넓적한 문은 양여닫이(공장 큰 문): 양쪽 문짝이 안으로 열리는 호 두 개 + 이름
  if (variant === 'double' || variant === 'both') {
    const leaf = w / 2
    const both = variant === 'both'
    const bottom = y + h
    return (
      <g transform={shapeTransform(item, cx, cy)}>
        <rect x={x} y={y} width={w} height={h} fill="transparent" />
        <line x1={x} x2={x + w} y1={bottom} y2={bottom} strokeWidth={4} className="stroke-white dark:stroke-slate-900" />
        {/* 문짝이 지나가는 자리는 옅은 점선, 열린 문짝은 굵은 선 */}
        <path d={`M ${x} ${bottom - h} A ${leaf} ${h} 0 0 1 ${x + leaf} ${bottom} M ${x + w} ${bottom - h} A ${leaf} ${h} 0 0 0 ${x + leaf} ${bottom}`} fill="none" strokeWidth={0.9} strokeDasharray="4 3" className="stroke-slate-400 dark:stroke-slate-500" />
        {[[x, leaf], [x + w, -leaf]].map(([hinge, reach]) => (
          <path key={hinge} d={`M ${hinge} ${bottom} v ${-h}`} strokeWidth={3} strokeLinecap="round" className="stroke-slate-700 dark:stroke-slate-300">{animate && swingLeaf(hinge, bottom, reach, -h)}</path>
        ))}
        {/* 안팎 양쪽으로 열리는 문 */}
        {both && (
          <>
            <path d={`M ${x} ${bottom + h} A ${leaf} ${h} 0 0 0 ${x + leaf} ${bottom} M ${x + w} ${bottom + h} A ${leaf} ${h} 0 0 1 ${x + leaf} ${bottom}`} fill="none" strokeWidth={0.9} strokeDasharray="4 3" className="stroke-slate-400 dark:stroke-slate-500" />
            {[[x, leaf], [x + w, -leaf]].map(([hinge, reach]) => (
              <path key={hinge} d={`M ${hinge} ${bottom} v ${h}`} strokeWidth={3} strokeLinecap="round" className="stroke-slate-700 dark:stroke-slate-300">{animate && swingLeaf(hinge, bottom, reach, h)}</path>
            ))}
          </>
        )}
        {/* 이름은 벽 바깥 아래에 */}
        {name && !both && <text x={cx} y={bottom + 14} transform={readable} textAnchor="middle" fontSize={Math.min(11, w / Math.max(name.length, 1))} className="pointer-events-none fill-slate-600 font-bold dark:fill-slate-300">{name} ▲</text>}
      </g>
    )
  }
  // 문 열림 방향을 보여 주는 호. 회전으로 방향을 바꾼다.
  const size = Math.min(w, h)
  return (
    <g transform={shapeTransform(item, cx, cy)}>
      <rect x={x} y={y} width={w} height={h} fill="transparent" />
      <path d={`M ${cx - size / 2} ${cy - size / 2} A ${size} ${size} 0 0 1 ${cx + size / 2} ${cy + size / 2}`} fill="none" strokeWidth={1.2} className="stroke-slate-700 dark:stroke-slate-300" />
      <line x1={cx - size / 2 - 2} x2={cx + size / 2 + 2} y1={cy + size / 2} y2={cy + size / 2} strokeWidth={3} className="stroke-white dark:stroke-slate-900" />
      <line x1={cx - size / 2} x2={cx - size / 2} y1={cy + size / 2} y2={cy - size / 2} strokeWidth={1.2} className="stroke-slate-700 dark:stroke-slate-300">{animate && swing(90, cx - size / 2, cy + size / 2)}</line>
    </g>
  )
}

/** 계단: 왼쪽 참에서 꺾어 올라가는 발판과 오르는 방향. 발판 옆에만 벽을 긋고, 오른쪽은 위아래 모두 트여 있어 이름을 적는다. 돌려도 글자는 똑바로 둔다. */
function StairShape({ item, animate }: { item: PlanItem; animate: boolean }) {
  // 이름이 '계단(우)' 이면 중간층 계단: 도면처럼 올라가는 줄(UP)과 내려가는 줄(DN)을 따로 그린다
  const twoWay = item.name === '계단(우)'
  const name = twoWay ? '계단' : item.name
  const midX = item.x + item.w / 2
  const cy = item.y + item.h / 2
  const angle = item.rotate ?? 0
  // 옆으로 돌리면 바깥 상자의 가로세로가 바뀌어 있다
  const turned = angle === 90 || angle === 270
  const w = turned ? item.h : item.w
  const h = turned ? item.w : item.h
  const x = midX - w / 2
  const y = cy - h / 2
  const labelX = midX + (item.mirror ? -1 : 1) * Math.round(Math.cos((angle * Math.PI) / 180)) * w * 0.26
  const labelY = cy + Math.round(Math.sin((angle * Math.PI) / 180)) * w * 0.26
  const from = x + w * 0.2
  const to = x + w * 0.46
  const treads = Array.from({ length: 8 }, (_, index) => from + ((to - from) * index) / 7)
  const turnsRight = item.turn === 'right'
  const turn = turnsRight ? to + w * 0.04 : x + w * 0.1
  const start = turnsRight ? from + 2 : to - 2
  // UP · DN 줄의 높이 (방향을 바꾸면 맞바꾼다)와, 글자를 둘 화면 자리
  const rows = [['UP', y + h * (item.flip ? 0.75 : 0.25), item.up], ['DN', y + h * (item.flip ? 0.25 : 0.75), item.down]] as const
  const onScreen = (px: number, py: number) => {
    const rad = (angle * Math.PI) / 180
    const sx = midX + (px - midX) * Math.cos(rad) - (py - cy) * Math.sin(rad)
    return { x: item.mirror ? 2 * midX - sx : sx, y: cy + (px - midX) * Math.sin(rad) + (py - cy) * Math.cos(rad) }
  }
  // 시작(점)과 끝(화살표)의 높이. 방향을 바꾸면 서로 맞바꾼다.
  const startY = y + h * (item.flip ? 0.25 : 0.75)
  const endY = y + h * (item.flip ? 0.75 : 0.25)
  return (
    <>
      <g transform={shapeTransform(item, midX, cy)}>
        <rect x={x} y={y} width={w} height={h} className="fill-slate-100 dark:fill-slate-900" />
        <path d={`M ${to + 8} ${y + h} H ${x} V ${y} H ${to + 2}`} fill="none" strokeWidth={1} className="stroke-slate-500" />
        <path d={treads.map((at) => `M ${at} ${y + 2} V ${y + h - 2}`).join(' ')} strokeWidth={0.8} className="stroke-slate-500" />
        <rect x={from - 2} y={cy - 1.5} width={to - from + 4} height={3} className="fill-slate-400" />
        <path d={`M ${to + 2} ${y} l 3 ${h * 0.44} l -5 ${h * 0.06} l 10 ${h * 0.06} l -5 ${h * 0.06} l 3 ${h * 0.38}`} fill="none" strokeWidth={0.8} className="stroke-slate-500" />
        {twoWay ? (
          rows.map(([label, row, arrow]) => {
            if (arrow === 'off') return null
            const right = arrow === 'right'
            const line = `M ${right ? from - 3 : to - 2} ${row} H ${right ? to - 2 : from - 3}`
            return (
              <g key={label}>
                <path d={`${line} ${right ? 'm -4 -3 l 4 3 l -4 3' : 'm 4 -3 l -4 3 l 4 3'}`} fill="none" strokeWidth={1.2} className="stroke-blue-600 dark:stroke-blue-400" />
                <circle cx={right ? from - 3 : to - 2} cy={row} r={1.6} className="fill-blue-600 dark:fill-blue-400" />
                {animate && (
                  <path d={line} fill="none" stroke="#ffffff" strokeWidth={1.2} strokeDasharray="4 8" className="pointer-events-none">
                    {pulse('stroke-dashoffset', '0;-24', 1.4)}
                  </path>
                )}
              </g>
            )
          })
        ) : (
          <>
            <path d={`M ${start} ${startY} H ${turn} V ${endY} H ${start} ${turnsRight ? 'm 4 -3 l -4 3 l 4 3' : 'm -4 -3 l 4 3 l -4 3'}`} fill="none" strokeWidth={1.2} className="stroke-blue-600 dark:stroke-blue-400" />
            <circle cx={start} cy={startY} r={1.6} className="fill-blue-600 dark:fill-blue-400" />
            {animate && (
              <path d={`M ${start} ${startY} H ${turn} V ${endY} H ${start}`} fill="none" stroke="#ffffff" strokeWidth={1.2} strokeDasharray="4 8" className="pointer-events-none">
                {pulse('stroke-dashoffset', '0;-24', 1.4)}
              </path>
            )}
          </>
        )}
      </g>
      <text x={labelX} y={labelY + 1} textAnchor="middle" fontSize={11} className="pointer-events-none fill-slate-600 font-bold dark:fill-slate-300">{name}</text>
      {twoWay ? (
        rows.map(([label, row, arrow]) => {
          if (arrow === 'off') return null
          // 글자는 화살표가 출발하는 쪽에
          const at = onScreen(arrow === 'right' ? from - 13 : to + 14, row)
          return <text key={label} x={at.x} y={at.y + 2.7} textAnchor="middle" fontSize={7.5} className="pointer-events-none fill-blue-600 font-bold dark:fill-blue-400">{label}</text>
        })
      ) : (
        <text x={labelX} y={labelY + 11} textAnchor="middle" fontSize={7.5} className="pointer-events-none fill-blue-600 font-bold dark:fill-blue-400">UP</text>
      )}
    </>
  )
}

/** 엘리베이터: 승강로 안에 X 친 칸. 이름의 뒤쪽 글자(인승)는 둘째 줄에 적는다. */
function ElevatorShape({ item, animate }: { item: PlanItem; animate: boolean }) {
  const { name } = item
  const midX = item.x + item.w / 2
  const midY = item.y + item.h / 2
  const angle = item.rotate ?? 0
  // 문 위치가 따라 돌게 돌리기 전 크기로 그린 뒤 돌린다. 글자는 똑바로 둔다.
  const turned = angle === 90 || angle === 270
  const w = turned ? item.h : item.w
  const h = turned ? item.w : item.h
  const x = midX - w / 2
  const y = midY - h / 2
  const inset = Math.min(w, h) * 0.12
  const [title, ...rest] = name.split(' ')
  const halo = 'pointer-events-none fill-slate-700 stroke-slate-100 font-bold dark:fill-slate-200 dark:stroke-slate-900'
  return (
    <>
      <g transform={shapeTransform(item, midX, midY)}>
        <rect x={x} y={y} width={w} height={h} className="fill-slate-100/90 stroke-slate-500 dark:fill-white/5" strokeWidth={1} />
        <rect x={x + inset} y={y + inset} width={w - inset * 2} height={h - inset * 2} strokeWidth={1.4} className="fill-white stroke-slate-600 dark:fill-slate-900 dark:stroke-slate-300" />
        <path d={`M ${x + inset} ${y + inset} L ${x + w - inset} ${y + h - inset} M ${x + w - inset} ${y + inset} L ${x + inset} ${y + h - inset}`} strokeWidth={0.7} className="stroke-slate-400" />
        {[0, 1].map((side) => (
          <rect key={side} x={x + inset + side * (w / 2 - inset)} y={y + h - inset - 1.5} width={w / 2 - inset} height={3} className="fill-blue-600 dark:fill-blue-400">
            {animate && (
              <>
                <animate attributeName="width" values={[1, 0.15, 0.15, 1].map((open) => (w / 2 - inset) * open).join(';')} {...ONCE} />
                {side === 1 && <animate attributeName="x" values={[1, 0.15, 0.15, 1].map((open) => x + w - inset - (w / 2 - inset) * open).join(';')} {...ONCE} />}
              </>
            )}
          </rect>
        ))}
      </g>
      <text x={x + w / 2} y={y + h / 2 + (rest.length ? 0 : 4)} textAnchor="middle" fontSize={11} strokeWidth={4} paintOrder="stroke" className={halo}>{title}</text>
      {rest.length > 0 && <text x={x + w / 2} y={y + h / 2 + 11} textAnchor="middle" fontSize={8} strokeWidth={3} paintOrder="stroke" className={halo}>{rest.join(' ')}</text>}
    </>
  )
}

/** 글자가 폭 안에 들어가는 크기 (많아야 max). 한글은 한 글자 폭이 글자 크기만큼, 영문 · 숫자 · 띄어쓰기는 그보다 좁다 */
function fitSize(value: string, max: number, width: number) {
  const units = [...value].reduce((sum, char) => sum + (/[가-힣]/.test(char) ? 1 : char === ' ' ? 0.3 : 0.62), 0)
  return Math.min(max, Math.max(width - 6, 4) / units)
}

/**
 * 일부를 파낸 방: 바탕(fill), 테두리(d), 이름 자리. 방과 파낸 네모들의 선으로 칸을 나눠,
 * 파이지 않은 칸을 칠하고 그 바깥 경계에만 선을 긋는다
 */
export function cutRoom(item: PlanItem) {
  const holes = holesOf(item)
  if (!holes.length) return null
  const { x, y, w, h, nameAt } = item
  const lines = (size: number, values: number[]) => [...new Set([0, size, ...values.map((value) => Math.max(0, Math.min(size, value)))])].sort((a, b) => a - b)
  const xs = lines(w, holes.flatMap((hole) => [hole.x, hole.x + hole.w]))
  const ys = lines(h, holes.flatMap((hole) => [hole.y, hole.y + hole.h]))
  const open = (px: number, py: number) => !holes.some((hole) => px > hole.x && px < hole.x + hole.w && py > hole.y && py < hole.y + hole.h)
  const kept = xs.slice(1).map((right, i) => ys.slice(1).map((bottom, j) => open((xs[i] + right) / 2, (ys[j] + bottom) / 2)))
  let fill = ''
  let d = ''
  kept.forEach((column, i) => column.forEach((cell, j) => {
    if (!cell) return
    const [left, right, top, bottom] = [x + xs[i], x + xs[i + 1], y + ys[j], y + ys[j + 1]]
    fill += `M ${left} ${top} H ${right} V ${bottom} H ${left} Z `
    if (!kept[i - 1]?.[j]) d += `M ${left} ${top} V ${bottom} `
    if (!kept[i + 1]?.[j]) d += `M ${right} ${top} V ${bottom} `
    if (!column[j - 1]) d += `M ${left} ${top} H ${right} `
    if (!column[j + 1]) d += `M ${left} ${bottom} H ${right} `
  }))
  // 이름은 남은 칸으로 만들 수 있는 가장 넓은 네모에. 위 · 아래를 골랐으면 그 높이에서 가장 넓은 곳에
  let best = { area: 0, x: w / 2, y: h / 2 }
  const py = h * (nameAt === 'top' ? 0.18 : 0.82)
  for (let i = 0; i < kept.length; i += 1) {
    for (let j = 0; j < ys.length - 1; j += 1) {
      for (let right = i; right < kept.length; right += 1) {
        for (let bottom = j; bottom < ys.length - 1; bottom += 1) {
          if (!kept.slice(i, right + 1).every((column) => column.slice(j, bottom + 1).every(Boolean))) break
          if (nameAt && !(ys[j] <= py && py <= ys[bottom + 1])) continue
          const width = xs[right + 1] - xs[i]
          const area = nameAt ? width : width * (ys[bottom + 1] - ys[j])
          if (area > best.area) best = { area, x: (xs[i] + xs[right + 1]) / 2, y: nameAt ? py : (ys[j] + ys[bottom + 1]) / 2 }
        }
      }
    }
  }
  return { fill, d, name: { x: x + best.x, y: y + best.y } }
}

/** 수조 글자 크기와, 좁은 칸에 쓰는 약칭 */
const TANK_FONT = 7.5
export const SHORT_NAMES: Record<string, string> = { 징케이트: '징케', 디스머트: '디스', 후처리: '후처', 침적탈지: '침탈', 초음파: '초음', 전해봉공: '봉공', 산탈지: '산탈', 침적수세: '침적', 전해탈지: '전탈', 초음파탈지: '초음', 설파민산니켈: 'Ni' }

export function PlanShape({ item, editing = false, animate = false }: { item: PlanItem; editing?: boolean; animate?: boolean }) {
  const { x, y, w, h, name } = item
  const cx = x + w / 2
  const cy = y + h / 2
  const vertical = h > w * 1.4
  const text = (size: number, className: string, value = name) => {
    if (!value) return value
    const fits = fitSize(value, size, vertical ? h : w)
    return <text x={cx} y={cy + fits * 0.36} textAnchor="middle" fontSize={fits} className={cn('pointer-events-none font-bold', className)} transform={vertical ? `rotate(-90 ${cx} ${cy})` : undefined}>{value}</text>
  }

  switch (item.type) {
    case 'wall':
      // 안쪽을 누르면 빈 곳을 누른 것으로 친다. 벽은 테두리를 잡아야 고르고 옮긴다.
      return (
        <>
          <rect x={x} y={y} width={w} height={h} pointerEvents="none" className={cn('stroke-slate-800 dark:stroke-slate-300', editing ? 'fill-transparent' : 'fill-white dark:fill-slate-900')} strokeWidth={2.5} />
          <rect x={x} y={y} width={w} height={h} fill="none" stroke="transparent" strokeWidth={10} pointerEvents="stroke" />
        </>
      )
    case 'room':
      if (name === '계단' || name === '계단(우)') return <StairShape item={item} animate={animate} />
      if (name.startsWith('ELEV')) return <ElevatorShape item={item} animate={animate} />
      {
        const shape = cutRoom(item)
        if (shape) return (
          <>
            <path d={shape.fill} className="fill-slate-100 dark:fill-slate-800" />
            <path d={shape.d} fill="none" className="stroke-slate-500" strokeWidth={1} strokeLinecap="square" />
            {name && <text x={shape.name.x} y={shape.name.y + 4} textAnchor="middle" fontSize={fitSize(name, 11, w)} className="pointer-events-none fill-slate-600 font-bold dark:fill-slate-300">{name}</text>}
          </>
        )
      }
      // 바탕은 비치지 않게: 방으로 가리면 뒤의 선이 안 보인다
      return (
        <>
          <rect x={x} y={y} width={w} height={h} className="fill-slate-100 stroke-slate-500 dark:fill-slate-800" strokeWidth={1} />
          <g transform={item.nameAt ? `translate(0 ${h * (item.nameAt === 'top' ? -0.32 : 0.32)})` : undefined}>{text(11, 'fill-slate-600 dark:fill-slate-300')}</g>
        </>
      )
    case 'zone':
      // 번호가 붙은 구역은 보관 자리: 파란 칸에 빨간 동그라미 번호 (누르면 물질 정보)
      if (/^\d{1,3}$/.test(item.tag ?? '')) {
        const radius = Math.min(w, h) * 0.42
        return (
          <>
            <rect x={x} y={y} width={w} height={h} strokeWidth={0.6} className="fill-white stroke-blue-600 dark:fill-slate-900" />
            <circle cx={cx} cy={cy} r={radius} fill="none" strokeWidth={0.5} className="stroke-red-600" />
            <text x={cx} y={cy + radius * 0.4} textAnchor="middle" fontSize={radius * 1.15} className="pointer-events-none fill-red-600 font-bold">{item.tag}</text>
          </>
        )
      }
      // 벽 없이 바닥에 표시만 한 구역: 옅은 점선
      return <><rect x={x} y={y} width={w} height={h} rx={3} strokeDasharray="5 4" className="fill-sky-50/50 stroke-slate-400 dark:fill-white/[0.03]" strokeWidth={1.2} />{text(11, 'fill-slate-500 dark:fill-slate-400')}</>
    case 'door':
      return <DoorShape item={item} animate={animate} editing={editing} />
    case 'column':
      return <><rect x={x} y={y} width={w} height={h} className="fill-slate-700 dark:fill-slate-300" /><path d={`M ${x} ${y} L ${x + w} ${y + h} M ${x + w} ${y} L ${x} ${y + h}`} strokeWidth={0.8} className="stroke-white dark:stroke-slate-900" /></>
    case 'pipe':
    {
      // 배관·덕트: 긴 쪽 방향으로 흐름 무늬가 흐른다.
      const horizontal = w >= h
      return (
        <>
          <rect x={x} y={y} width={w} height={h} rx={Math.min(w, h) / 2} className={item.name.includes('덕트') ? 'fill-green-600/55' : 'fill-sky-600/60'} />
          {animate && (
            <line x1={horizontal ? x : cx} x2={horizontal ? x + w : cx} y1={horizontal ? cy : y} y2={horizontal ? cy : y + h} stroke="white" strokeOpacity={0.85} strokeWidth={Math.max(1, Math.min(w, h) * 0.35)} strokeLinecap="round" strokeDasharray="4 8" className="pointer-events-none">
              {pulse('stroke-dashoffset', '0;-24', 1.2)}
            </line>
          )}
        </>
      )
    }
    case 'dim': {
      // 치수선: 긴 쪽 방향으로 양 끝 표시와 길이(mm)
      const horizontal = w >= h
      const length = horizontal ? w : h
      const label = `${toMm(length).toLocaleString('ko-KR')}`
      return (
        <g className="stroke-rose-600 text-rose-600">
          <rect x={x} y={y} width={w} height={h} fill="transparent" stroke="none" />
          {horizontal ? (
            <>
              <line x1={x} x2={x + w} y1={cy} y2={cy} strokeWidth={0.8} />
              <line x1={x} x2={x} y1={cy - 4} y2={cy + 4} strokeWidth={0.8} />
              <line x1={x + w} x2={x + w} y1={cy - 4} y2={cy + 4} strokeWidth={0.8} />
              <path d={`M ${x + 3} ${cy - 3} L ${x - 3} ${cy + 3} M ${x + w + 3} ${cy - 3} L ${x + w - 3} ${cy + 3}`} strokeWidth={1.4} />
              <text x={cx} y={cy - 3} textAnchor="middle" fontSize={8} stroke="none" fill="currentColor" className="font-bold tabular-nums">{label}</text>
            </>
          ) : (
            <>
              <line x1={cx} x2={cx} y1={y} y2={y + h} strokeWidth={0.8} />
              <line x1={cx - 4} x2={cx + 4} y1={y} y2={y} strokeWidth={0.8} />
              <line x1={cx - 4} x2={cx + 4} y1={y + h} y2={y + h} strokeWidth={0.8} />
              <path d={`M ${cx - 3} ${y + 3} L ${cx + 3} ${y - 3} M ${cx - 3} ${y + h + 3} L ${cx + 3} ${y + h - 3}`} strokeWidth={1.4} />
              <text x={cx - 3} y={cy} textAnchor="middle" fontSize={8} stroke="none" fill="currentColor" className="font-bold tabular-nums" transform={`rotate(-90 ${cx - 3} ${cy})`}>{label}</text>
            </>
          )}
        </g>
      )
    }
    case 'text':
      // 라인 이름표(라인에 묶인 글자)는 어두운 칩으로, 나머지 글자는 그대로
      if (item.group && !/^(TK-)?\d{4}$/.test(name)) {
        return (
          <>
            <rect x={x} y={y} width={w} height={h} rx={4} className="fill-slate-800 dark:fill-slate-200" />
            <rect x={x} y={y} width={3} height={h} rx={1.5} fill="#38bdf8" />
            <text x={x + w / 2 + 1.5} y={cy + 3.4} textAnchor="middle" fontSize={Math.min(9.5, h * 0.45, (w - 8) / Math.max(name.length * 0.62, 1))} className="pointer-events-none fill-white font-extrabold tracking-wide dark:fill-slate-900">{name}</text>
          </>
        )
      }
      return <text x={x} y={y + h * 0.8} fontSize={h * 0.85} className="pointer-events-none fill-current font-extrabold">{name}</text>
    case 'tank': {
      const kind = STEP_KINDS[item.kind ?? 'pre']
      // 염화니켈은 같은 니켈이라도 밝은 파랑에 글자를 달리해 구분한다
      const chloride = item.kind === 'ni' && name.includes('염화')
      // 글자는 모두 가로, 같은 크기. 칸보다 긴 이름은 두 글자 약칭으로 (전체 이름은 눌러서 본다).
      const full = (chloride ? 'NiCl' : kind.symbol ?? (item.kind === 'rinse' && !name.includes('침적') ? '' : name)).replace(/#\d+|\(.*?\)/g, '')
      const widthOf = (value: string) => value.length * (/[가-힣]/.test(value) ? 1 : 0.62)
      // 전해연마는 약칭이 없어 좁으면 두 줄(전해 / 연마)로 적는다
      const stacked = full === '전해연마' && widthOf(full) * TANK_FONT > w - 1
      const label = stacked ? '전해' : widthOf(full) * TANK_FONT > w - 1 ? SHORT_NAMES[full] ?? full.slice(0, 2) : full
      const size = label ? Math.min(TANK_FONT, (w - 1) / widthOf(label)) : 0
      // '수세3단' 처럼 단 수가 이름에 있으면 긴 쪽을 따라 칸을 나눈다
      const stages = Math.min(8, Number(name.match(/(\d+)단/)?.[1] ?? 1))
      const dividers = Array.from({ length: Math.max(0, stages - 1) }, (_, index) => (w >= h
        ? `M ${x + (w * (index + 1)) / stages} ${y} v ${h}`
        : `M ${x + 0.6} ${y + (h * (index + 1)) / stages} h ${Math.max(w - 1.2, 1)}`)).join(' ')
      return (
        <>
          <rect x={x + 0.6} y={y} width={Math.max(w - 1.2, 1)} height={h} fill={chloride ? '#60a5fa' : kind.hex} stroke="#ffffff" strokeWidth={0.6} />
          {animate && <TankMotion item={item} id={item.id} x={x + 0.6} y={y} w={Math.max(w - 1.2, 1)} h={h} />}
          {dividers && <path d={dividers} strokeWidth={1} className="pointer-events-none stroke-sky-500" />}
          {size >= 4 && (
            <text x={cx} y={cy + size * (stacked ? -0.2 : 0.36)} textAnchor="middle" fontSize={size} className={cn('pointer-events-none font-bold', item.kind === 'rinse' || item.kind === 'hot' ? 'fill-slate-700' : 'fill-white')}>
              {stacked ? <><tspan x={cx}>{label}</tspan><tspan x={cx} dy={size * 1.1}>연마</tspan></> : label}
            </text>
          )}
        </>
      )
    }
    case 'equip': {
      const kind = item.equip ?? 'bench'
      const turned = item.rotate === 90 || item.rotate === 270
      // 회전 전 상자 크기로 그리고, 가운데를 기준으로 돌린다.
      const lw = turned ? h : w
      const lh = turned ? w : h
      return (
        <>
          <g transform={`translate(${cx} ${cy}) rotate(${item.rotate ?? 0}) translate(${-lw / 2} ${-lh / 2})`}>
            <EquipSymbol kind={kind} w={lw} h={lh} animate={animate} />
          </g>
          <Label item={item} color={EQUIP_TONE[kind].stroke} />
        </>
      )
    }
  }
}

/** 팔레트에 보여 줄 작은 기호 */
export function PlanSymbolPreview({ item }: { item: Omit<PlanItem, 'id' | 'x' | 'y'> }) {
  const pad = 4
  // 양방향문은 상자 아래로도 문짝이 열려 두 배 높이를 잡는다
  const tall = item.type === 'door' && item.name.includes('양방향') ? item.h * 2 : item.h
  const scale = Math.min(44 / (item.w + pad * 2), 30 / (tall + pad * 2), 2.2)
  const w = item.w * scale
  const h = tall * scale
  return (
    <svg viewBox="0 0 48 34" className="h-8 w-11 shrink-0" aria-hidden="true">
      <g transform={`translate(${(48 - w) / 2} ${(34 - h) / 2}) scale(${scale})`}>
        <PlanShape item={{ ...item, id: 'preview', x: 0, y: 0, tag: '', name: item.type === 'tank' ? '' : item.name }} />
      </g>
    </svg>
  )
}
