'use client'

import { useEffect, useRef, useState, type DragEvent, type ReactNode, type PointerEvent as ReactPointerEvent } from 'react'
import { LAYER_OF, PLAN_GRID, PLAN_WIDTH, type PlanDoc, type PlanItem, type PlanItemType, type PlanLayer, doorKind, seqOf } from '@/lib/process-plan'
import { cn } from '@/lib/utils'
import { PALETTE_MIME, type PalettePreset } from './plan-palette'
import { PlanShape, RUN_SECONDS, cutRoom } from './plan-symbols'

const AXES_X = [7200, 7150, 7150, 7150, 7150, 7200]
/** 아래에 깔리는 것부터 그린다 */
const LAYER: Record<PlanItemType, number> = { wall: 0, room: 1, zone: 1, column: 2, door: 2, pipe: 3, tank: 4, equip: 5, dim: 6, text: 7 }
export const MIN_ZOOM = 0.5
export const MAX_ZOOM = 6

const boxPath = (item: PlanItem, pad: number) => `M ${item.x - pad} ${item.y - pad} h ${item.w + pad * 2} v ${item.h + pad * 2} h ${-item.w - pad * 2} Z`
const isOpening = (item: PlanItem) => item.type === 'door' && ['opening', 'jamb'].includes(doorKind(item))
const overlaps = (a: PlanItem, b: PlanItem) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h

/** 끄는 선(edges)이 raw 만큼 간 자리 가까이에 다른 선이 있으면, 딱 붙는 이동 거리를 돌려준다. 수조는 수조끼리, 나머지는 벽 · 방 · 구역에 붙는다 */
function edgeSnap(items: PlanItem[], moving: PlanItem[], axis: 'x' | 'y', edges: number[], raw: number, reach: number) {
  const tanks = moving.every((item) => item.type === 'tank')
  const targets = items
    .filter((item) => !moving.includes(item) && (tanks ? item.type === 'tank' : item.type === 'wall' || item.type === 'room' || item.type === 'zone'))
    .flatMap((item) => (axis === 'x' ? [item.x, item.x + item.w] : [item.y, item.y + item.h]))
  let best: number | undefined
  for (const edge of edges) {
    for (const target of targets) {
      const delta = target - edge
      if (Math.abs(delta - raw) <= reach && (best === undefined || Math.abs(delta - raw) < Math.abs(best - raw))) best = delta
    }
  }
  return best === undefined ? undefined : Math.round(best * 10) / 10
}

/** 그리는 순서: 벽 → 앞뒤 순서(z) → 종류. 트임은 벽 선만 지우도록, 겹친 문 · 기둥보다는 늘 뒤에 그린다 */
function sortForDraw(items: PlanItem[]) {
  const kept = items.filter((item) => (item.type === 'door' && !isOpening(item)) || item.type === 'column')
  const depth = new Map(items.map((item) => [item.id, isOpening(item) ? Math.min(item.z ?? 0, ...kept.filter((other) => overlaps(item, other)).map((other) => other.z ?? 0)) : item.z ?? 0]))
  const rank = (item: PlanItem) => (isOpening(item) ? 1.5 : LAYER[item.type])
  return [...items].sort((a, b) => Number(b.type === 'wall') - Number(a.type === 'wall') || depth.get(a.id)! - depth.get(b.id)! || rank(a) - rank(b))
}

/**
 * 겹쳐 있는 것들 사이에서 한 칸 앞(dir 1) · 뒤(-1)로. 겹친 무리의 z 를 맨 위 값 아래로 0.01 씩 다시 매겨,
 * 나중에 놓는 부품(z 0)은 전처럼 종류 순서대로 위에 온다. 더 갈 곳이 없으면 빈 객체
 */
export function stepOrder(items: PlanItem[], ids: string[], dir: 1 | -1): Record<string, Partial<PlanItem>> {
  const picked = items.filter((item) => ids.includes(item.id))
  const group = sortForDraw(items.filter((item) => item.type !== 'wall' && (ids.includes(item.id) || picked.some((one) => overlaps(one, item)))))
  const order = dir === 1 ? [...group].reverse() : group
  // 옮기는 쪽 끝에서부터, 바로 앞에 있는 안 고른 것과 자리를 바꾼다
  let moved = false
  for (let index = 1; index < order.length; index += 1) {
    if (ids.includes(order[index].id) && !ids.includes(order[index - 1].id)) {
      ;[order[index - 1], order[index]] = [order[index], order[index - 1]]
      moved = true
    }
  }
  if (!moved) return {}
  const next = dir === 1 ? order.reverse() : order
  const top = Math.max(...group.map((item) => item.z ?? 0))
  return Object.fromEntries(next.map((item, index) => [item.id, { z: Math.round((top - (next.length - 1 - index) * 0.01) * 100) / 100 || undefined }]))
}

/** 보고 있는 범위: 왼쪽 위 (x, y) 와 배율 */
export type PlanView = { x: number; y: number; scale: number }
export type PlanTool = 'select' | 'hand'

/** 끌고 있는 변: l · r · t · b. 모서리는 두 글자('rb') */
type Sides = string

/** anchor: 누른 항목의 처음 위치(옮기기)나 끄는 변·모서리(늘리기). 격자에 맞추는 기준점이다. */
type Drag =
  | { mode: 'move' | 'resize'; ids: string[]; sides?: Sides; fromX: number; fromY: number; anchorX: number; anchorY: number; dx: number; dy: number; moved: boolean }
  | { mode: 'pan'; fromX: number; fromY: number; view: PlanView }
  | { mode: 'box'; fromX: number; fromY: number; toX: number; toY: number; additive: boolean }
  | { mode: 'draw'; fromX: number; fromY: number; toX: number; toY: number }

const snap = (value: number) => Math.round(value / PLAN_GRID) * PLAN_GRID
const round = (value: number) => Math.round(value * 10) / 10

/** 끈 변만 움직인다. 왼쪽 · 위를 끌면 반대쪽 변은 제자리에 둔다. */
function resized(item: PlanItem, sides: Sides, dx: number, dy: number) {
  const fit = (size: number) => Math.max(PLAN_GRID / 2, round(size))
  const w = sides.includes('r') ? fit(item.w + dx) : sides.includes('l') ? fit(item.w - dx) : item.w
  const h = sides.includes('b') ? fit(item.h + dy) : sides.includes('t') ? fit(item.h - dy) : item.h
  return {
    x: sides.includes('l') ? round(item.x + item.w - w) : item.x,
    y: sides.includes('t') ? round(item.y + item.h - h) : item.y,
    w,
    h,
  }
}

/**
 * 공정 배치도.
 * 보기: 누르면 고르고, Ctrl+휠로 확대, 확대한 상태에서는 빈 곳을 끌어 이동.
 * 편집: 끌어서 옮기기 · 네 변이나 오른쪽 아래 손잡이를 끌어 크기 · 빈 곳을 끌면 영역 선택 · Shift 로 더 고르기 · 스페이스(또는 손 도구)로 화면 이동 · 부품을 끌어 놓기.
 */
export function ProcessLayoutPlan({ doc, editing, animate = false, manual = false, snapOn, tool, view, onView, hidden, selected, onSelect, onOpen, onCommit, onDropEntry, onFit, ordering = null, onPick, placing = null, onPlace }: {
  doc: PlanDoc
  editing: boolean
  /** 설비 움직임 · 수세 물결 · 나타나기 효과 (보기에서만) */
  animate?: boolean
  /** 수동 라인: 랙이 수조마다 담갔다 빼는 모양 */
  manual?: boolean
  snapOn: boolean
  tool: PlanTool
  view: PlanView
  onView: (view: PlanView) => void
  hidden: PlanLayer[]
  selected: string[]
  onSelect: (ids: string[]) => void
  /** 보기에서 항목을 눌렀다 뗐을 때 (정보 창 띄우기) */
  onOpen?: (id: string) => void
  /** 빈 곳(건물 바닥 포함)을 두 번 누름 */
  onFit?: () => void
  /** 움직임 순서를 정하는 중: 고른 수조에 번호를 보여 주고, 누르면 onPick */
  ordering?: string[] | null
  onPick?: (id: string) => void
  /** 끌기가 끝났을 때 바뀐 항목들 */
  onCommit: (changes: Record<string, Partial<PlanItem>>) => void
  onDropEntry: (key: string, x: number, y: number) => void
  /** 라이브러리에서 고른 부품: 마우스를 따라 미리 보이고, 끌어서 크기를 정하거나 눌러서 기본 크기로 놓는다 */
  placing?: PalettePreset | null
  onPlace?: (rect: { x: number; y: number; w: number; h: number }) => void
}) {
  const svgRef = useRef<SVGSVGElement>(null)
  const [drag, setDrag] = useState<Drag | null>(null)
  const [space, setSpace] = useState(false)
  // 부품 놓기: 마우스 자리 (그림 좌표)
  const [hover, setHover] = useState<{ x: number; y: number } | null>(null)
  /** 보기에서 누른 라인. 수조 속 움직임은 이 라인만 켠다 (평소에는 흐르는 줄만) */
  const [activeLine, setActiveLine] = useState<string | null>(null)
  /** 눌러서 켠 문 · 계단 · 엘리베이터: id → 누른 순번 (다시 누르면 처음부터) */
  const [running, setRunning] = useState<Record<string, number>>({})
  // 애니메이션을 끄고 켜면 눌러 둔 라인 · 문은 잊는다 (다시 켰을 때 혼자 돌지 않게)
  useEffect(() => {
    setActiveLine(null)
    setRunning({})
  }, [animate])
  const runCount = useRef(0)
  const timers = useRef(new Map<string, number>())
  useEffect(() => () => timers.current.forEach((timer) => window.clearTimeout(timer)), [])
  /** RUN_SECONDS 뒤에 끈다. 그 전에 다시 누르면 시간을 새로 잰다. */
  const stopLater = (key: string, stop: () => void) => {
    window.clearTimeout(timers.current.get(key))
    timers.current.set(key, window.setTimeout(stop, RUN_SECONDS * 1000))
  }
  const pressToRun = (item: PlanItem) => item.type === 'door' || (item.type === 'room' && (item.name === '계단' || item.name === '계단(우)' || item.name.startsWith('ELEV')))
  const dragRef = useRef<Drag | null>(null)
  dragRef.current = drag
  const viewRef = useRef(view)
  viewRef.current = view

  const toSvg = (event: { clientX: number; clientY: number }) => {
    const matrix = svgRef.current?.getScreenCTM()
    if (!matrix) return { x: 0, y: 0 }
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse())
    return { x: point.x, y: point.y }
  }

  // 스페이스를 누르고 있는 동안은 화면 이동 (편집 중, 글자 입력칸이 아닐 때)
  useEffect(() => {
    if (!editing) return
    const typing = (event: KeyboardEvent) => ['INPUT', 'TEXTAREA', 'SELECT'].includes((event.target as HTMLElement)?.tagName)
    const down = (event: KeyboardEvent) => { if (event.code === 'Space' && !typing(event)) { event.preventDefault(); setSpace(true) } }
    const up = (event: KeyboardEvent) => { if (event.code === 'Space') setSpace(false) }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up) }
  }, [editing])

  // Ctrl + 휠: 마우스 자리를 기준으로 확대·축소
  useEffect(() => {
    const svg = svgRef.current
    if (!svg) return
    const wheel = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey) return
      event.preventDefault()
      const current = viewRef.current
      const scale = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, current.scale * (event.deltaY < 0 ? 1.15 : 1 / 1.15)))
      const at = toSvg(event)
      const ratio = current.scale / scale
      onView({ scale, x: at.x - (at.x - current.x) * ratio, y: at.y - (at.y - current.y) * ratio })
    }
    svg.addEventListener('wheel', wheel, { passive: false })
    return () => svg.removeEventListener('wheel', wheel)
  }, [onView])

  // 끄는 동안은 창 전체에서 마우스를 받는다 (도면 밖으로 나가도 이어지게).
  useEffect(() => {
    if (!drag) return
    const move = (event: PointerEvent) => {
      const current = dragRef.current
      if (!current) return
      if (current.mode === 'pan') {
        // 화면 이동은 처음 배율 기준으로 계산해야 흔들리지 않는다.
        const rect = svgRef.current!.getBoundingClientRect()
        const unit = PLAN_WIDTH / current.view.scale / rect.width
        onView({ ...current.view, x: current.view.x - (event.clientX - current.fromX) * unit, y: current.view.y - (event.clientY - current.fromY) * unit })
        return
      }
      const at = toSvg(event)
      if (current.mode === 'box' || current.mode === 'draw') { setDrag({ ...current, toX: at.x, toY: at.y }); return }
      // 격자 맞춤: 누른 항목의 기준점이 격자 선에 오도록 움직임을 고른다. 함께 고른 항목은 같은 만큼 움직인다.
      const raw = { x: at.x - current.fromX, y: at.y - current.fromY }
      // 다른 벽 · 방의 선이 가까우면 격자보다 먼저 그 선에 붙인다 (선이 어긋나 보이지 않게)
      const moving = doc.items.filter((item) => current.ids.includes(item.id))
      const sides = current.mode === 'resize' ? current.sides! : null
      const stuckX = edgeSnap(doc.items, moving, 'x', sides ? (/[lr]/.test(sides) ? [current.anchorX] : []) : moving.flatMap((item) => [item.x, item.x + item.w]), raw.x, 5 / view.scale)
      const stuckY = edgeSnap(doc.items, moving, 'y', sides ? (/[tb]/.test(sides) ? [current.anchorY] : []) : moving.flatMap((item) => [item.y, item.y + item.h]), raw.y, 5 / view.scale)
      const dx = stuckX ?? (snapOn ? snap(current.anchorX + raw.x) - current.anchorX : round(raw.x))
      const dy = stuckY ?? (snapOn ? snap(current.anchorY + raw.y) - current.anchorY : round(raw.y))
      if (dx !== current.dx || dy !== current.dy) setDrag({ ...current, dx, dy, moved: true })
    }
    const up = () => {
      const current = dragRef.current
      setDrag(null)
      if (!current || current.mode === 'pan') return
      if (current.mode === 'draw') {
        const rect = drawnRect(current)
        if (rect) onPlace?.(rect)
        return
      }
      if (current.mode === 'box') {
        const left = Math.min(current.fromX, current.toX)
        const right = Math.max(current.fromX, current.toX)
        const top = Math.min(current.fromY, current.toY)
        const bottom = Math.max(current.fromY, current.toY)
        if (right - left < 3 && bottom - top < 3) { if (!current.additive) onSelect([]); return }
        // 영역에 걸친 항목을 고른다 (건물 벽은 빼고)
        const hit = visible.filter((item) => item.type !== 'wall' && item.x < right && item.x + item.w > left && item.y < bottom && item.y + item.h > top).map((item) => item.id)
        onSelect(current.additive ? [...new Set([...selected, ...hit])] : hit)
        return
      }
      if (!current.moved || (current.dx === 0 && current.dy === 0)) return
      const changes: Record<string, Partial<PlanItem>> = {}
      for (const id of current.ids) {
        const item = doc.items.find((row) => row.id === id)
        if (!item) continue
        changes[id] = current.mode === 'move'
          ? { x: item.x + current.dx, y: item.y + current.dy }
          : resized(item, current.sides!, current.dx, current.dy)
      }
      onCommit(changes)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    return () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drag !== null, doc, snapOn, selected, hidden, placing])

  const panning = tool === 'hand' || space
  const fit = (value: number) => (snapOn ? snap(value) : round(value))

  /** 놓을 자리: 끈 만큼의 상자. 거의 안 끌었으면(그냥 누름) 그 자리를 가운데로 기본 크기 */
  function drawnRect(current: { fromX: number; fromY: number; toX: number; toY: number }) {
    if (!placing) return null
    const left = fit(Math.min(current.fromX, current.toX))
    const top = fit(Math.min(current.fromY, current.toY))
    const right = fit(Math.max(current.fromX, current.toX))
    const bottom = fit(Math.max(current.fromY, current.toY))
    if (right - left < PLAN_GRID / 2 && bottom - top < PLAN_GRID / 2) {
      return { x: fit(current.toX - placing.w / 2), y: fit(current.toY - placing.h / 2), w: placing.w, h: placing.h }
    }
    return { x: left, y: top, w: Math.max(PLAN_GRID / 2, right - left), h: Math.max(PLAN_GRID / 2, bottom - top) }
  }

  /** 부품 놓기 중이면 누른 자리에서 크기 끌기를 시작한다 */
  function startDraw(event: ReactPointerEvent) {
    if (!placing || !editing || event.button !== 0 || panning) return false
    event.preventDefault()
    event.stopPropagation()
    const at = toSvg(event)
    setDrag({ mode: 'draw', fromX: at.x, fromY: at.y, toX: at.x, toY: at.y })
    return true
  }

  function pressBackground(event: ReactPointerEvent) {
    if (startDraw(event)) return
    if (event.button === 1 || panning || (!editing && view.scale > 1)) {
      event.preventDefault()
      setDrag({ mode: 'pan', fromX: event.clientX, fromY: event.clientY, view })
      return
    }
    if (!editing) { onSelect([]); return }
    const at = toSvg(event)
    setDrag({ mode: 'box', fromX: at.x, fromY: at.y, toX: at.x, toY: at.y, additive: event.shiftKey })
  }

  function pressItem(event: ReactPointerEvent, item: PlanItem) {
    if (startDraw(event)) return
    if (event.button === 1 || panning) return
    event.stopPropagation()
    // 순서를 정하는 중에는 옮기거나 고르지 않고 번호만 매긴다
    if (ordering) { if (item.type === 'tank') onPick?.(item.id); return }
    if (!editing) {
      if (item.type !== 'wall') onSelect([item.id])
      return
    }
    if (event.shiftKey) {
      onSelect(selected.includes(item.id) ? selected.filter((id) => id !== item.id) : [...selected, item.id])
      return
    }
    const ids = selected.includes(item.id) ? selected : [item.id]
    if (!selected.includes(item.id)) onSelect(ids)
    const movable = ids.filter((id) => !doc.items.find((row) => row.id === id)?.locked)
    if (!movable.length) return
    const at = toSvg(event)
    setDrag({ mode: 'move', ids: movable, fromX: at.x, fromY: at.y, anchorX: item.x, anchorY: item.y, dx: 0, dy: 0, moved: false })
  }

  function pressHandle(event: ReactPointerEvent, item: PlanItem, sides: Sides) {
    event.stopPropagation()
    const at = toSvg(event)
    const anchorX = sides.includes('l') ? item.x : item.x + item.w
    const anchorY = sides.includes('t') ? item.y : item.y + item.h
    setDrag({ mode: 'resize', ids: [item.id], sides, fromX: at.x, fromY: at.y, anchorX, anchorY, dx: 0, dy: 0, moved: false })
  }

  function drop(event: DragEvent) {
    const key = event.dataTransfer.getData(PALETTE_MIME)
    if (!key) return
    event.preventDefault()
    const at = toSvg(event)
    onDropEntry(key, at.x, at.y)
  }

  /** 끄는 중이면 옮긴(늘린) 모양으로 그린다 */
  const shown = (item: PlanItem): PlanItem => {
    if (!drag || (drag.mode !== 'move' && drag.mode !== 'resize') || !drag.ids.includes(item.id)) return item
    return drag.mode === 'move'
      ? { ...item, x: item.x + drag.dx, y: item.y + drag.dy }
      : { ...item, ...resized(item, drag.sides!, drag.dx, drag.dy) }
  }

  const visible = doc.items.filter((item) => !hidden.includes(LAYER_OF[item.type]))
  const items = sortForDraw(visible.map(shown))
  const wall = items.find((item) => item.type === 'wall')
  const single = editing && selected.length === 1 ? items.find((item) => item.id === selected[0] && !item.locked) : undefined
  const moving = drag && (drag.mode === 'move' || drag.mode === 'resize') && drag.moved ? drag : null
  const box = drag?.mode === 'box' ? drag : null
  // 놓기 미리 보기: 끄는 중이면 끈 상자, 아니면 마우스 자리에 기본 크기
  const ghost = placing && editing
    ? (drag?.mode === 'draw' ? drawnRect(drag) : hover ? { x: fit(hover.x - placing.w / 2), y: fit(hover.y - placing.h / 2), w: placing.w, h: placing.h } : null)
    : null

  return (
    <svg
      ref={svgRef}
      viewBox={`${view.x} ${view.y} ${PLAN_WIDTH / view.scale} ${doc.height / view.scale}`}
      className={cn('w-full touch-none select-none rounded-lg bg-white dark:bg-slate-950', panning ? (drag?.mode === 'pan' ? 'cursor-grabbing' : 'cursor-grab') : editing && 'cursor-crosshair')}
      role="img"
      aria-label="공정 배치도"
      onPointerDown={pressBackground}
      onPointerMove={placing && editing ? (event) => setHover(toSvg(event)) : undefined}
      onPointerLeave={() => setHover(null)}
      onDragOver={(event) => { if (editing && event.dataTransfer.types.includes(PALETTE_MIME)) { event.preventDefault(); event.dataTransfer.dropEffect = 'copy' } }}
      onDrop={drop}
      onDoubleClick={(event) => {
        const target = event.target as Element
        // 부품 위가 아니면 빈 곳이다. 건물 벽 안쪽도 빈 곳으로 친다.
        if (!target.closest('[data-item]') || target.closest('[data-item="wall"]')) onFit?.()
      }}
    >
      {editing && (
        <>
          <defs>
            <pattern id="plan-grid" width={PLAN_GRID} height={PLAN_GRID} patternUnits="userSpaceOnUse">
              <path d={`M ${PLAN_GRID} 0 H 0 V ${PLAN_GRID}`} fill="none" strokeWidth={0.5} className="stroke-slate-300 dark:stroke-white/15" />
            </pattern>
            <pattern id="plan-grid-major" width={PLAN_GRID * 5} height={PLAN_GRID * 5} patternUnits="userSpaceOnUse">
              <rect width={PLAN_GRID * 5} height={PLAN_GRID * 5} fill="url(#plan-grid)" />
              <path d={`M ${PLAN_GRID * 5} 0 H 0 V ${PLAN_GRID * 5}`} fill="none" strokeWidth={1} className="stroke-slate-400/70 dark:stroke-white/25" />
            </pattern>
          </defs>
          <rect x={-1000} y={-1000} width={PLAN_WIDTH + 2000} height={doc.height + 2000} fill="url(#plan-grid-major)" />
        </>
      )}
      {wall && <Axes wall={wall} height={doc.height} />}
      {animate && <style>{ENTER_CSS}</style>}

      {items.map((item, index) => (
        <g
          key={item.id}
          data-item={item.type}
          data-id={item.id}
          style={animate ? { animationDelay: `${Math.min(index * 4, 700)}ms` } : undefined}
          onPointerDown={(event) => pressItem(event, item)}
          onClick={!editing && !panning && item.type !== 'wall' && onOpen ? () => {
            if (pressToRun(item)) {
              const stamp = ++runCount.current
              setRunning((current) => ({ ...current, [item.id]: stamp }))
              stopLater(item.id, () => setRunning(({ [item.id]: _done, ...rest }) => rest))
              return
            }
            // 라인 이름표를 누르면 창 없이 그 라인만 켜고 끈다. 수조를 누르면 켜면서 설명 창을 띄운다.
            if (item.type === 'text' && item.group) { setActiveLine((current) => (current === item.group ? null : item.group!)); return }
            if (item.group) setActiveLine(item.group)
            onOpen(item.id)
          } : undefined}
          className={cn(animate && 'plan-enter', !panning && (editing ? (item.locked ? 'cursor-not-allowed' : 'cursor-move') : item.type !== 'wall' && 'cursor-pointer'), !editing && (item.type === 'tank' || item.type === 'equip') && 'transition-opacity hover:opacity-80')}
        >
          <title>{[item.tag, item.name, item.group, item.spec].filter(Boolean).join(' · ')}</title>
          <StartOnMount key={running[item.id] ?? 0}>
            <PlanShape item={item} editing={editing} animate={animate && (item.type === 'tank' ? item.group === activeLine : pressToRun(item) ? item.id in running : true)} />
          </StartOnMount>
          {!editing && item.type === 'text' && item.group === activeLine && !/^(TK-)?\d{4}$/.test(item.name) && (
            <rect x={item.x - 2} y={item.y - 2} width={item.w + 4} height={item.h + 4} rx={5} fill="none" strokeWidth={1.6} className="pointer-events-none stroke-sky-500" />
          )}
        </g>
      ))}

      {/* 고른 것의 테두리는 모든 부품 위에 그린다 (옆 방에 가리지 않게). 보기에서 문 · 계단 · 엘리베이터는 누르면 움직일 뿐 두르지 않는다 */}
      {items.filter((item) => selected.includes(item.id) && (editing || !pressToRun(item))).map((item) => (
        <path key={`picked-${item.id}`} d={cutRoom(item)?.d ?? boxPath(item, editing ? 0 : 2)} fill="none" strokeWidth={editing ? 1.6 / view.scale : 1.6} strokeDasharray={editing ? `${4 / view.scale} ${3 / view.scale}` : undefined} className={cn('pointer-events-none', item.locked ? 'stroke-amber-500' : 'stroke-blue-600')}>
          {/* 보기에서 고른 것은 은은하게 숨 쉬듯 강조 */}
          {animate && <animate attributeName="stroke-width" values="1.6;3.2;1.6" dur="1.6s" repeatCount="indefinite" />}
        </path>
      ))}

      {animate && manual && <DipFlow items={items} />}
      {[...new Set(ordering ?? [])].map((id) => {
        const item = items.find((row) => row.id === id)
        // 여러 번 넣은 수조는 번호를 함께 적는다
        const label = ordering!.flatMap((value, index) => (value === id ? [index + 1] : [])).join('·')
        const width = Math.max(14, label.length * 4.6 + 6)
        return item && (
          <g key={id} className="pointer-events-none">
            <rect x={item.x + item.w / 2 - width / 2} y={item.y + item.h / 2 - 7} width={width} height={14} rx={7} className="fill-amber-500 stroke-white" strokeWidth={1.2} />
            <text x={item.x + item.w / 2} y={item.y + item.h / 2 + 2.8} textAnchor="middle" fontSize={8} className="fill-white font-extrabold">{label}</text>
          </g>
        )
      })}
      {animate && !manual && <StripFlow items={items} />}

      {ghost && placing && (
        <g className="pointer-events-none">
          <g opacity={0.6}><PlanShape item={{ ...placing, id: 'placing', x: ghost.x, y: ghost.y, w: ghost.w, h: ghost.h, tag: placing.tag ?? '' }} /></g>
          <rect x={ghost.x} y={ghost.y} width={ghost.w} height={ghost.h} fill="none" className="stroke-blue-500" strokeWidth={1} strokeDasharray="4 3" />
        </g>
      )}
      {box && (
        <rect x={Math.min(box.fromX, box.toX)} y={Math.min(box.fromY, box.toY)} width={Math.abs(box.toX - box.fromX)} height={Math.abs(box.toY - box.fromY)} className="pointer-events-none fill-blue-500/10 stroke-blue-500" strokeWidth={1} strokeDasharray="4 3" />
      )}

      {moving && single && (
        <text x={single.x} y={single.y - 6} className="pointer-events-none fill-blue-700 text-[10px] font-bold tabular-nums">
          {moving.mode === 'move' ? `${round(single.x)}, ${round(single.y)}` : `${round(single.w)} × ${round(single.h)}`}
        </text>
      )}
      {/* 네 변을 끌면 그쪽만 늘어난다. 얇은 부품은 가운데를 잡아 옮길 수 있게 손잡이도 얇게 */}
      {single && ([
        ['l', single.x, single.y, single.x, single.y + single.h],
        ['r', single.x + single.w, single.y, single.x + single.w, single.y + single.h],
        ['t', single.x, single.y, single.x + single.w, single.y],
        ['b', single.x, single.y + single.h, single.x + single.w, single.y + single.h],
      ] as const).map(([side, x1, y1, x2, y2]) => (
        <line
          key={side}
          x1={x1}
          y1={y1}
          x2={x2}
          y2={y2}
          stroke="transparent"
          strokeWidth={Math.min(8 / view.scale, (side === 'l' || side === 'r' ? single.w : single.h) / 2)}
          className={side === 'l' || side === 'r' ? 'cursor-ew-resize' : 'cursor-ns-resize'}
          onPointerDown={(event) => pressHandle(event, single, side)}
        />
      ))}
      {single && (
        <rect
          x={single.x + single.w - 4 / view.scale}
          y={single.y + single.h - 4 / view.scale}
          width={8 / view.scale}
          height={8 / view.scale}
          className="cursor-nwse-resize fill-white stroke-blue-600"
          strokeWidth={1.5 / view.scale}
          onPointerDown={(event) => pressHandle(event, single, 'rb')}
        />
      )}
    </svg>
  )
}

/** 처음 그릴 때 항목이 차례로 떠오르는 효과 */
const ENTER_CSS = `
@keyframes plan-enter { from { opacity: 0; transform: translateY(6px) scale(0.96); } to { opacity: 1; transform: none; } }
.plan-enter { animation: plan-enter 0.45s cubic-bezier(.2,.8,.2,1) both; transform-box: fill-box; transform-origin: center; }
@media (prefers-reduced-motion: reduce) { .plan-enter { animation: none; } }`

/** 라인(묶음)마다 탱크를 왼쪽부터 모은다. 탱크가 2개 이상인 라인만 */
function lineTanks(items: PlanItem[], leftToRight = true) {
  const lines = new Map<string, PlanItem[]>()
  for (const item of items) {
    if (item.type !== 'tank' || !item.group) continue
    lines.set(item.group, [...(lines.get(item.group) ?? []), item])
  }
  return [...lines.values()].filter((tanks) => tanks.length > 1).map((tanks) => (leftToRight ? [...tanks].sort((a, b) => a.x - b.x) : tanks))
}

/** 현장 랙을 앞에서 본 모양: 위 고리 · 검은 기둥 · 날개 걸이, 양옆 금속 걸이에 매달린 금색 제품. (0,0) 이 가운데 */
export function Rack() {
  return (
    <g strokeLinecap="round" strokeLinejoin="round" fill="none">
      {/* 뒤쪽 금속 걸이 (흐리게) */}
      {[-6, 6].map((x) => <path key={x} d={`M ${x} -7 V 10`} stroke="#94a3b8" strokeWidth={1.6} />)}
      {/* 가로 살 */}
      <path d="M -11 -3 H 11 M -11 6 H 11" stroke="#cbd5e1" strokeWidth={1.3} />
      {/* 앞쪽 금속 걸이: 끝이 꺾인 판 */}
      {[-10.5, -8, 8, 10.5].map((x) => <path key={x} d={`M ${x + (x < 0 ? -1.2 : 1.2)} -10 L ${x} -8 V 11 h ${x < 0 ? -1.6 : 1.6}`} stroke="#64748b" strokeWidth={1.3} />)}
      {/* 금색 제품 */}
      {[-10.5, -8, -6, 6, 8, 10.5].map((x) => <path key={x} d={`M ${x} 0.5 V 7`} stroke="#eab308" strokeWidth={1.7} />)}
      {/* 가운데 기둥 · 고리 · 날개 걸이 · 아래 손잡이 */}
      <path d="M 0 -11 V -14 c 0 -3.4 4 -3.4 4 -0.4" stroke="#0f172a" strokeWidth={1.3} />
      <path d="M 0 -11 V 13" stroke="#0f172a" strokeWidth={2.4} />
      <path d="M -8 -11.5 Q -4 -7.5 0 -10 Q 4 -7.5 8 -11.5 M -5.5 -7.5 Q -2.5 -5.5 0 -7 Q 2.5 -5.5 5.5 -7.5" stroke="#0f172a" strokeWidth={1.7} />
      <path d="M -3.5 6 H 3.5" stroke="#0f172a" strokeWidth={3.2} />
    </g>
  )
}

/** 순서(seq)를 정한 묶음은 번호 있는 수조를 번호 차례로 (같은 수조가 여러 번 나올 수 있다), 아니면 놓은 순서 그대로 */
function visitOrder(tanks: PlanItem[]) {
  const visits = tanks.flatMap((tank) => seqOf(tank).map((at) => ({ at, tank })))
  return visits.length ? visits.sort((a, b) => a.at - b.at).map((visit) => visit.tank) : tanks
}

/** 수동 라인에서 수조 하나에 머무는 시간(초). 옮기기 · 담그기 · 빼기 */
const DIP_SECONDS = 1.3

/** 안의 '눌러야 도는' 움직임(begin="indefinite")을 화면에 나타난 순간 시작한다 */
function StartOnMount({ children }: { children: ReactNode }) {
  const ref = useRef<SVGGElement>(null)
  useEffect(() => {
    ref.current?.querySelectorAll<SVGAnimationElement>('[begin="indefinite"]').forEach((animation) => animation.beginElement())
  }, [])
  return <g ref={ref}>{children}</g>
}

/**
 * 자동 라인: 걸린 제품(판재·릴)이 수조 위를 줄지어 건조 쪽으로 흘러간다. 건조가 왼쪽에 있으면 왼쪽으로.
 * 라인이 길어도 같은 빠르기로 보이게 거리에 맞춰 시간을 정한다.
 */
function StripFlow({ items }: { items: PlanItem[] }) {
  return (
    <g className="pointer-events-none">
      {lineTanks(items).map((sorted, index) => {
        const left = sorted[0].x
        const right = sorted[sorted.length - 1].x + sorted[sorted.length - 1].w
        // 한 수조에 두 줄(1·2 LINE 이면 1번 · 2번)이 걸려 지나간다. 이름을 가리지 않게 위와 아래로.
        const rows = [sorted[0].y + 2.5, sorted[0].y + sorted[0].h - 2.5]
        const toLeft = sorted.findIndex((tank) => tank.kind === 'dry') < sorted.length / 2
        const step = 22
        const seconds = 3.6
        const shift = toLeft ? step : -step
        return (
          <g key={sorted[0].id}>
            {rows.map((y) => (
              <g key={y}>
                <line x1={left} x2={right} y1={y} y2={y} stroke="#0f172a" strokeOpacity={0.35} strokeWidth={0.6} />
                <line x1={left} x2={right} y1={y} y2={y} stroke="#0f172a" strokeOpacity={0.55} strokeWidth={3} strokeDasharray={`5 ${step - 5}`}>
                  <animate attributeName="stroke-dashoffset" values={`0;${shift}`} dur={`${seconds * (step / 22)}s`} begin={`${-index * 0.4}s`} repeatCount="indefinite" />
                </line>
              </g>
            ))}
          </g>
        )
      })}
    </g>
  )
}

/**
 * 수동 라인 흐름: 작업자가 랙을 수조 위로 옮겨 담갔다가(작아지며 어두워짐 · 물결) 빼서 다음 수조로 간다.
 * 한 수조의 시간 안에서 앞 25%는 옮기기, 25~40% 담그기, 85~100% 빼기.
 */
function DipFlow({ items }: { items: PlanItem[] }) {
  return (
    <g className="pointer-events-none">
      {/* 랙은 정한 순서(없으면 도면에 놓은 순서)대로 옮겨 다닌다 */}
      {lineTanks(items, false).map(visitOrder).filter((tanks) => tanks.length > 1).map((sorted, lineIndex) => {
        const n = sorted.length
        const seconds = n * DIP_SECONDS
        const begin = `${(lineIndex * 0.7) % seconds}s`
        const slot = 1 / n
        const time = (index: number, part: number) => Number(Math.min(1, (index + part) * slot).toFixed(4))
        const center = (tank: PlanItem) => `${tank.x + tank.w / 2},${tank.y + tank.h / 2}`
        // 옮기기: 앞 수조에서 이 수조로 간 뒤 그대로 머문다
        const moveTimes = ['0']
        const movePoints = [center(sorted[0])]
        sorted.forEach((tank, index) => {
          if (index) { moveTimes.push(String(time(index, 0.25))); movePoints.push(center(tank)) }
          moveTimes.push(String(time(index, 1)))
          movePoints.push(center(tank))
        })
        // 담그기: 작아지고(물속으로) 다시 커진다
        const dipTimes = ['0']
        const dipScale = ['1']
        sorted.forEach((_, index) => {
          dipTimes.push(String(time(index, 0.25)), String(time(index, 0.4)), String(time(index, 0.85)), String(time(index, 1)))
          dipScale.push('1', '0.55', '0.55', '1')
        })
        const dur = `${seconds}s`
        return (
          <g key={sorted[0].id}>
            {sorted.map((tank, index) => {
              const start = time(index, 0.3)
              const down = time(index, 0.4)
              const up = time(index, 0.85)
              const end = time(index, 1)
              // 담가 둔 동안 수조가 밝아진다
              const glowKeys = [...new Set([0, start, down, up, end, 1])]
              const glowValue = (key: number) => (key === down || key === up ? '0.45' : '0')
              // 물결: 담그는 순간 나타나 뺄 때까지 퍼지며 옅어진다 (그 전에는 안 보인다)
              const rippleKeys = [...new Set([0, time(index, 0.28), start, up, 1])]
              return (
                <g key={`${tank.id}-${index}`}>
                  <rect x={tank.x + 0.6} y={tank.y} width={Math.max(tank.w - 1.2, 1)} height={tank.h} fill="#7dd3fc" opacity={0}>
                    <animate attributeName="opacity" values={glowKeys.map(glowValue).join(';')} keyTimes={glowKeys.join(';')} dur={dur} begin={begin} repeatCount="indefinite" />
                  </rect>
                  <g transform={`translate(${tank.x + tank.w / 2} ${tank.y + tank.h / 2})`}>
                    <ellipse rx={tank.w / 2} ry={tank.h / 2} fill="none" stroke="#0284c7" strokeWidth={1.2} opacity={0}>
                      <animateTransform attributeName="transform" type="scale" values={rippleKeys.map((key) => (key >= up ? '1' : '0.2')).join(';')} keyTimes={rippleKeys.join(';')} dur={dur} begin={begin} repeatCount="indefinite" />
                      <animate attributeName="opacity" values={rippleKeys.map((key) => (key === start ? '0.8' : '0')).join(';')} keyTimes={rippleKeys.join(';')} dur={dur} begin={begin} repeatCount="indefinite" />
                    </ellipse>
                  </g>
                </g>
              )
            })}
            {/* 랙: 수조 위로 옮겨 가서 담갔다 뺀다 */}
            <g>
              <g>
                <Rack />
                <animateTransform attributeName="transform" type="scale" values={dipScale.join(';')} keyTimes={dipTimes.join(';')} dur={dur} begin={begin} repeatCount="indefinite" />
                <animate attributeName="opacity" values={dipScale.map((value) => (value === '1' ? '1' : '0.55')).join(';')} keyTimes={dipTimes.join(';')} dur={dur} begin={begin} repeatCount="indefinite" />
              </g>
              <animateMotion values={movePoints.join(';')} keyTimes={moveTimes.join(';')} calcMode="linear" dur={dur} begin={begin} repeatCount="indefinite" />
            </g>
          </g>
        )
      })}
    </g>
  )
}

/** 건물 벽을 기준으로 X1~X7 · Y5~Y3 축선과 치수 */
function Axes({ wall, height }: { wall: PlanItem; height: number }) {
  const spans = AXES_X.reduce((sum, value) => sum + value, 0)
  const xs = AXES_X.reduce<number[]>((list, value) => [...list, list[list.length - 1] + (wall.w * value) / spans], [wall.x])
  const ys: [string, number][] = [['Y5', wall.y], ['Y4', wall.y + wall.h / 2], ['Y3', wall.y + wall.h]]
  return (
    <g className="pointer-events-none fill-slate-500 stroke-slate-300 text-[10px] dark:stroke-white/15">
      {xs.map((x, index) => (
        <g key={index}>
          <line x1={x} x2={x} y1={wall.y - 40} y2={height - 12} strokeDasharray="3 4" />
          <circle cx={x} cy={wall.y - 44} r={9} className="fill-white dark:fill-slate-900" />
          <text x={x} y={wall.y - 40.5} textAnchor="middle" stroke="none" className="text-[9px] font-bold">X{index + 1}</text>
          {index < AXES_X.length && <text x={(x + xs[index + 1]) / 2} y={wall.y - 20} textAnchor="middle" stroke="none">{AXES_X[index].toLocaleString('ko-KR')}</text>}
        </g>
      ))}
      {ys.map(([name, y]) => (
        <g key={name}>
          <line x1={wall.x - 36} x2={wall.x + wall.w + 12} y1={y} y2={y} strokeDasharray="3 4" />
          <circle cx={wall.x - 40} cy={y} r={9} className="fill-white dark:fill-slate-900" />
          <text x={wall.x - 40} y={y + 3.5} textAnchor="middle" stroke="none" className="text-[9px] font-bold">{name}</text>
        </g>
      ))}
    </g>
  )
}
