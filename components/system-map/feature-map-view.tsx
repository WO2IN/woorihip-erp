'use client'

import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { ArrowDownToLine, ArrowUpFromLine, ExternalLink, Network } from 'lucide-react'
import { PAGE_SHELL, PageHeader } from '@/components/shared/page-header'
import { buildFeatureGraph, dataLabels, type FeatureEdge } from '@/lib/feature-map'
import { cn } from '@/lib/utils'

const GRAPH = buildFeatureGraph()
const NODE = new Map(GRAPH.nodes.map((n) => [n.id, n]))
const NODE_ORDER = new Map(GRAPH.nodes.map((n, i) => [n.id, i]))
const GROUP_LABEL = new Map(GRAPH.groups.map((g) => [g.id, g.label]))
const GROUP_ORDER = new Map(GRAPH.groups.map((g, i) => [g.id, i]))
const GROUPS = GRAPH.groups.filter((g) => GRAPH.nodes.some((n) => n.group === g.id))
const COMMON = dataLabels(GRAPH.common)
/** 한쪽에 같은 메뉴 화면이 이만큼 이상 이어지면 메뉴 하나로 묶어 선을 줄인다. */
const COLLAPSE_AT = 3

type Kind = FeatureEdge['kind']
const KIND_RANK: Record<Kind, number> = { auto: 0, plan: 1, idea: 2 }
const KIND_LABEL: Record<Kind, string> = { auto: '연결됨', plan: '예정', idea: '제안' }
const WIRE: Record<Kind, { cls: string; dash?: string }> = {
  auto: { cls: 'text-blue-500 dark:text-blue-400' },
  plan: { cls: 'text-orange-500 dark:text-orange-400', dash: '6 5' },
  idea: { cls: 'text-violet-500 dark:text-violet-400', dash: '1.5 5' },
}

const groupOf = (id: string) => NODE.get(id)?.group ?? 'etc'
const byNodeOrder = (a: string, b: string) => (GROUP_ORDER.get(groupOf(a)) ?? 99) - (GROUP_ORDER.get(groupOf(b)) ?? 99) || (NODE_ORDER.get(a) ?? 0) - (NODE_ORDER.get(b) ?? 0)

type Side = 'L' | 'R'
type SideItem = { key: string; label: string; group: string; pages: string[] }
type Wire = { mid: string; side: Side; item: string; kind: Kind }

/** 고른 메뉴의 배선: 가운데 화면, 양옆 이어진 화면(많으면 메뉴로 묶음), 선 */
function layoutFor(group: string) {
  const inG = (id: string) => groupOf(id) === group
  const mids = GRAPH.nodes.filter((n) => n.group === group).map((n) => n.id)
  const cross = GRAPH.edges.filter((e) => inG(e.from) !== inG(e.to))
  const itemOf: Record<Side, Map<string, string>> = { L: new Map(), R: new Map() }
  const items = (side: Side): SideItem[] => {
    const others = [...new Set(cross.filter((e) => (side === 'L' ? inG(e.to) : inG(e.from))).map((e) => (side === 'L' ? e.from : e.to)))].sort(byNodeOrder)
    const byGroup = new Map<string, string[]>()
    for (const id of others) byGroup.set(groupOf(id), [...(byGroup.get(groupOf(id)) ?? []), id])
    return [...byGroup].flatMap(([g, ids]) => {
      if (ids.length >= COLLAPSE_AT) {
        const key = `group:${g}`
        ids.forEach((id) => itemOf[side].set(id, key))
        return [{ key, label: `화면 ${ids.length}개`, group: g, pages: ids }]
      }
      return ids.map((id) => { itemOf[side].set(id, id); return { key: id, label: NODE.get(id)!.label, group: g, pages: [id] } })
    })
  }
  const left = items('L'), right = items('R')
  const wires = new Map<string, Wire>()
  for (const e of cross) {
    const side: Side = inG(e.to) ? 'L' : 'R'
    const mid = side === 'L' ? e.to : e.from
    const item = itemOf[side].get(side === 'L' ? e.from : e.to)!
    const k = `${mid}|${side}|${item}`
    const prev = wires.get(k)
    if (!prev || KIND_RANK[e.kind] < KIND_RANK[prev.kind]) wires.set(k, { mid, side, item, kind: e.kind })
  }
  return { mids, left, right, wires: [...wires.values()] }
}

type Rect = { left: number; right: number; top: number; height: number }
type At = (selector: string) => Rect | null
const midY = (r: Rect) => r.top + r.height / 2
/** (x1,y1) → (x2,y2) 곡선. 조절점을 안 주면 가운데에서 꺾인다. */
const curve = (x1: number, y1: number, x2: number, y2: number, c1 = (x1 + x2) / 2, c2 = c1) => `M${x1} ${y1}C${c1} ${y1} ${c2} ${y2} ${x2} ${y2}`

/** 보드 안 상자 위치를 재서 선(path)을 만든다. 보드 크기가 바뀌면 다시 잰다. toPath 는 모듈 함수(늘 같은 값)로 넘긴다. */
function useWires<T, P>(items: T[], toPath: (item: T, at: At) => P | null) {
  const ref = useRef<HTMLDivElement>(null)
  const [paths, setPaths] = useState<P[]>([])
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const draw = () => {
      const B = el.getBoundingClientRect()
      const at: At = (selector) => {
        const r = el.querySelector(selector)?.getBoundingClientRect()
        return r && r.width ? { left: r.left - B.left, right: r.right - B.left, top: r.top - B.top, height: r.height } : null
      }
      setPaths(items.flatMap((item) => toPath(item, at) ?? []))
    }
    draw()
    const ro = new ResizeObserver(draw)
    ro.observe(el)
    return () => ro.disconnect()
  }, [items, toPath])
  return [ref, paths] as const
}

function StatusChip({ status }: { status?: string }) {
  if (status === 'testing') return <span className="shrink-0 rounded-full bg-sky-100 px-1.5 py-px text-[10px] font-semibold text-sky-700 dark:bg-sky-400/15 dark:text-sky-300">개발 중</span>
  if (status === 'soon') return <span className="shrink-0 rounded bg-amber-100 px-1.5 py-px text-[10px] font-semibold text-amber-700 dark:bg-amber-400/15 dark:text-amber-300">예정</span>
  return null
}

function KindChip({ kind }: { kind: Kind }) {
  if (kind === 'auto') return null
  return <span className={cn('shrink-0 rounded px-1.5 py-px text-[10px] font-semibold', kind === 'plan' ? 'bg-orange-100 text-orange-700 dark:bg-orange-400/15 dark:text-orange-300' : 'bg-violet-100 text-violet-700 dark:bg-violet-400/15 dark:text-violet-300')}>{KIND_LABEL[kind]}</span>
}

function Legend() {
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-muted-foreground">
      {(['auto', 'plan', 'idea'] as Kind[]).map((k) => (
        <span key={k} className="flex items-center gap-2">
          <svg width="28" height="6" className={WIRE[k].cls} aria-hidden><line x1="1" y1="3" x2="27" y2="3" stroke="currentColor" strokeWidth="2.5" strokeDasharray={WIRE[k].dash} strokeLinecap="round" /></svg>
          {k === 'auto' ? '지금 연결됨 (코드에서 자동으로 찾음)' : k === 'plan' ? '예정' : '제안'}
        </span>
      ))}
    </div>
  )
}

const COUNTS = {
  pages: GRAPH.nodes.length,
  auto: GRAPH.edges.filter((e) => e.kind === 'auto').length,
  plan: GRAPH.edges.filter((e) => e.kind === 'plan').length,
  idea: GRAPH.edges.filter((e) => e.kind === 'idea').length,
}

export function FeatureMapView() {
  const [group, setGroup] = useState<string | null>(null)
  const [pick, setPick] = useState<string | null>(null)

  function open(g: string | null, page: string | null = null) {
    setGroup(g); setPick(page)
  }

  return (
    <div className="min-h-full">
      <div className={PAGE_SHELL}>
        <PageHeader tone="red" icon={Network} eyebrow="SYSTEM · 시스템관리" title="기능 연결도" />
        <div className="flex flex-wrap items-end justify-between gap-3">
          <p className="max-w-3xl text-sm text-muted-foreground">
            메뉴를 고르면 그 메뉴의 화면이 가운데에, 데이터를 가져오는 화면이 왼쪽에, 보내는 화면이 오른쪽에 보입니다.
            연결은 코드에서 자동으로 찾기 때문에 새 화면을 만들고 다시 빌드하면 저절로 이어집니다.
          </p>
          <div className="flex gap-5 text-xs text-muted-foreground">
            <span><b className="block text-xl text-foreground">{COUNTS.pages}</b>화면</span>
            <span><b className="block text-xl text-foreground">{COUNTS.auto}</b>연결됨</span>
            <span><b className="block text-xl text-foreground">{COUNTS.plan}</b>예정</span>
            <span><b className="block text-xl text-foreground">{COUNTS.idea}</b>제안</span>
          </div>
        </div>

        <div className="grid gap-5 lg:grid-cols-[13rem_minmax(0,1fr)]">
          <nav aria-label="메뉴" className="flex gap-1.5 overflow-x-auto pb-1 lg:sticky lg:top-4 lg:flex-col lg:self-start lg:overflow-visible lg:pb-0">
            {[{ id: null as string | null, label: '전체 보기' }, ...GROUPS].map((g) => {
              const n = g.id ? GRAPH.nodes.filter((x) => x.group === g.id).length : 0
              return (
                <button
                  key={g.id ?? 'all'}
                  type="button"
                  onClick={() => open(g.id)}
                  className={cn(
                    'flex min-h-9 shrink-0 items-center justify-between gap-2 rounded-lg border px-3 text-left text-sm font-medium transition-colors lg:border-transparent',
                    group === g.id ? 'border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-400/30 dark:bg-blue-400/10 dark:text-blue-300' : 'bg-card hover:bg-muted lg:bg-transparent',
                  )}
                >
                  {g.label}
                  {n > 1 && <span className="hidden rounded-full border px-1.5 text-[11px] text-muted-foreground lg:inline">{n}</span>}
                </button>
              )
            })}
          </nav>

          <div className="min-w-0">
            {group ? (
              <GroupBoard key={group} group={group} pick={pick} setPick={setPick} open={open} />
            ) : (
              <Overview open={open} />
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

/** 메뉴끼리의 연결 (같은 메뉴 안은 뺌). 두 방향은 선 하나로 합친다. */
type GroupLink = { a: string; b: string; kind: Kind; count: number }
const GROUP_LINKS: GroupLink[] = (() => {
  const links = new Map<string, GroupLink>()
  for (const e of GRAPH.edges) {
    const ga = groupOf(e.from), gb = groupOf(e.to)
    if (ga === gb) continue
    const [a, b] = (GROUP_ORDER.get(ga) ?? 99) <= (GROUP_ORDER.get(gb) ?? 99) ? [ga, gb] : [gb, ga]
    const cur = links.get(`${a}|${b}`) ?? { a, b, kind: e.kind, count: 0 }
    cur.count += 1
    if (KIND_RANK[e.kind] < KIND_RANK[cur.kind]) cur.kind = e.kind
    links.set(`${a}|${b}`, cur)
  }
  return [...links.values()]
})()

/** 메뉴마다 보내는 메뉴 · 받아오는 메뉴 */
const GROUP_FLOW = new Map(GROUPS.map((g) => {
  const sends = new Set<string>(), gets = new Set<string>()
  for (const e of GRAPH.edges) {
    const ga = groupOf(e.from), gb = groupOf(e.to)
    if (ga === gb) continue
    if (ga === g.id) sends.add(gb)
    if (gb === g.id) gets.add(ga)
  }
  const sort = (s: Set<string>) => [...s].sort((x, y) => (GROUP_ORDER.get(x) ?? 0) - (GROUP_ORDER.get(y) ?? 0))
  return [g.id, { sends: sort(sends), gets: sort(gets) }]
}))

/** 열: 0 주로 보냄 · 1 주고받음 · 2 주로 받음 · -1 따로 씀 */
function columnOf(g: string) {
  const f = GROUP_FLOW.get(g)!
  if (!f.sends.length && !f.gets.length) return -1
  return f.sends.length > f.gets.length ? 0 : f.sends.length < f.gets.length ? 2 : 1
}
/** 열 안의 순서: 이어진 메뉴의 평균 위치로 몇 번 다시 줄 세워 선이 덜 엇갈리게 한다. */
const COLUMNS = (() => {
  const cols = [0, 1, 2].map((c) => GROUPS.filter((g) => columnOf(g.id) === c))
  const pos = () => new Map(cols.flatMap((col) => col.map((g, i) => [g.id, (i + 0.5) / col.length] as const)))
  const partners = (g: string) => GROUP_LINKS.filter((l) => l.a === g || l.b === g).map((l) => (l.a === g ? l.b : l.a))
  for (let round = 0; round < 4; round++) {
    for (const c of round % 2 ? [0, 2] : [1]) {
      const p = pos()
      const score = (g: string) => { const ps = partners(g).filter((o) => p.has(o) && columnOf(o) !== c); return ps.length ? ps.reduce((sum, o) => sum + p.get(o)!, 0) / ps.length : p.get(g)! }
      cols[c] = [...cols[c]].sort((x, y) => score(x.id) - score(y.id))
    }
  }
  return ['주로 보내는 메뉴', '주고받는 메뉴', '주로 받는 메뉴'].map((title, c) => ({ title, ids: cols[c] }))
})()
const ALONE = GROUPS.filter((g) => columnOf(g.id) === -1)

/** 메뉴 상자 둘을 잇는 선. 왼쪽 열 → 오른쪽 열, 같은 열이면 바깥쪽으로 둥글게. */
function groupLinkPath(link: GroupLink, at: At) {
  const [a, b] = columnOf(link.a) > columnOf(link.b) ? [link.b, link.a] : [link.a, link.b]
  const ra = at(`[data-group="${CSS.escape(a)}"]`), rb = at(`[data-group="${CSS.escape(b)}"]`)
  if (!ra || !rb) return null
  if (columnOf(a) !== columnOf(b)) return { ...link, d: curve(ra.right, midY(ra), rb.left, midY(rb)) }
  const left = columnOf(a) === 2
  const x1 = left ? ra.left : ra.right, x2 = left ? rb.left : rb.right
  const bend = (left ? -1 : 1) * (28 + Math.min(60, Math.abs(midY(rb) - midY(ra)) / 5))
  return { ...link, d: curve(x1, midY(ra), x2, midY(rb), x1 + bend, x2 + bend) }
}

function Overview({ open }: { open: (g: string, page?: string | null) => void }) {
  const [focus, setFocus] = useState<string | null>(null)
  const [board, paths] = useWires(GROUP_LINKS, groupLinkPath)

  const near = (g: string) => !focus || g === focus || GROUP_LINKS.some((l) => (l.a === focus && l.b === g) || (l.b === focus && l.a === g))
  const card = (g: { id: string; label: string }) => {
    const nodes = GRAPH.nodes.filter((n) => n.group === g.id)
    const f = GROUP_FLOW.get(g.id)!
    const partners = new Set([...f.sends, ...f.gets]).size
    const soon = nodes.filter((n) => n.status === 'soon').length, testing = nodes.filter((n) => n.status === 'testing').length
    return (
      <button
        key={g.id}
        type="button"
        data-group={g.id}
        onClick={() => open(g.id)}
        onMouseEnter={() => setFocus(g.id)}
        onMouseLeave={() => setFocus(null)}
        onFocus={() => setFocus(g.id)}
        onBlur={() => setFocus(null)}
        className={cn(
          'relative z-[1] flex w-full flex-col gap-0.5 rounded-lg border bg-card px-3 py-2 text-left shadow-xs transition-opacity hover:border-blue-500',
          focus === g.id && 'border-blue-500 ring-2 ring-blue-500/20',
          !near(g.id) && 'opacity-25',
        )}
      >
        <span className="flex items-center justify-between gap-2 text-sm font-semibold">
          {g.label}
          <span className="flex gap-1">{testing > 0 && <StatusChip status="testing" />}{soon > 0 && <StatusChip status="soon" />}</span>
        </span>
        <span className="text-[11px] text-muted-foreground">화면 {nodes.length}{partners ? ` · 이어진 메뉴 ${partners}` : ''}</span>
      </button>
    )
  }
  const f = focus ? GROUP_FLOW.get(focus) : null
  const names = (ids: string[]) => ids.map((id) => GROUP_LABEL.get(id)).join(', ') || '없음'

  return (
    <div className="flex flex-col gap-4">
      <Legend />
      <div ref={board} className="relative grid gap-6 border-t pt-4 lg:grid-cols-3 lg:gap-x-20 xl:gap-x-28">
        <svg className="pointer-events-none absolute inset-0 hidden h-full w-full overflow-visible lg:block" aria-hidden>
          {paths.map((p) => {
            const on = !focus || p.a === focus || p.b === focus
            return <path key={`${p.a}|${p.b}`} d={p.d} fill="none" stroke="currentColor" strokeWidth={(on && focus ? 2.2 : 1.4) + Math.min(2.5, p.count / 6)} strokeDasharray={WIRE[p.kind].dash} strokeLinecap="round" className={cn(WIRE[p.kind].cls, 'transition-opacity')} opacity={on ? (focus ? 1 : 0.3) : 0.05} />
          })}
        </svg>
        {COLUMNS.map((c) => (
          <div key={c.title} className="flex flex-col gap-2.5">
            <p className="text-xs font-semibold text-muted-foreground">{c.title}</p>
            {c.ids.map(card)}
          </div>
        ))}
      </div>
      {ALONE.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 border-t pt-3">
          <span className="mr-1 text-xs font-semibold text-muted-foreground">아직 따로 쓰는 메뉴</span>
          {ALONE.map((g) => (
            <button key={g.id} type="button" onClick={() => open(g.id)} className="rounded-lg border bg-card px-3 py-1.5 text-sm hover:border-blue-500">{g.label}</button>
          ))}
        </div>
      )}
      {/* 높이를 고정해 마우스를 옮길 때 아래 화면이 흔들리지 않게 한다 */}
      <div className="flex h-[5.25rem] flex-col justify-center gap-0.5 overflow-hidden rounded-lg border border-dashed px-4 text-sm">
        {f && focus ? (
          <>
            <p className="truncate"><b>{GROUP_LABEL.get(focus)}</b><span className="text-muted-foreground"> · 누르면 화면별 연결로 들어갑니다</span></p>
            <p className="truncate text-muted-foreground"><span className="font-medium text-foreground">보내는 메뉴</span> {names(f.sends)}</p>
            <p className="truncate text-muted-foreground"><span className="font-medium text-foreground">받아오는 메뉴</span> {names(f.gets)}</p>
          </>
        ) : (
          <p className="text-muted-foreground">메뉴에 마우스를 올리면 이어진 메뉴만 남습니다. 누르면 그 메뉴의 화면별 연결이 보입니다. 선이 굵을수록 오가는 연결이 많습니다.</p>
        )}
      </div>
      <p className="text-xs text-muted-foreground">공통 데이터는 거의 모든 화면이 함께 써서 선으로 그리지 않습니다: {COMMON.join(', ')}</p>
    </div>
  )
}

type BoardProps = {
  group: string
  pick: string | null
  setPick: (id: string | null) => void
  open: (g: string, page?: string | null) => void
}

/** 가운데 화면 ↔ 양옆 항목을 잇는 선 */
function wirePath(w: Wire, at: At) {
  const m = at(`[data-wire="${CSS.escape(`M:${w.mid}`)}"]`), s = at(`[data-wire="${CSS.escape(`${w.side}:${w.item}`)}"]`)
  if (!m || !s) return null
  return { ...w, d: w.side === 'L' ? curve(s.right, midY(s), m.left, midY(m)) : curve(m.right, midY(m), s.left, midY(s)) }
}

function GroupBoard({ group, pick, setPick, open }: BoardProps) {
  const { mids, left, right, wires } = useMemo(() => layoutFor(group), [group])
  const [hover, setHover] = useState<{ side: Side | 'M'; key: string } | null>(null)
  const [board, paths] = useWires(wires, wirePath)

  // 강조: 가운데 화면(마우스 또는 고른 것) 또는 양옆 항목
  const focus = hover ?? (pick ? { side: 'M' as const, key: pick } : null)
  const lit = (w: Wire) => !focus || (focus.side === 'M' ? w.mid === focus.key : w.side === focus.side && w.item === focus.key)
  const litMid = (id: string) => !focus || (focus.side === 'M' ? focus.key === id : wires.some((w) => lit(w) && w.mid === id))
  const litSide = (side: Side, key: string) => !focus || (focus.side === side && focus.key === key) || (focus.side === 'M' && wires.some((w) => w.mid === focus.key && w.side === side && w.item === key))

  const sideCol = (side: Side, items: SideItem[]) => (
    <div className="flex flex-col gap-1.5">
      <p className="text-xs font-semibold text-muted-foreground">{side === 'L' ? '가져오는 곳' : '보내는 곳'}</p>
      {items.length === 0 && <p className="rounded-lg border border-dashed px-3 py-2.5 text-xs text-muted-foreground">없음</p>}
      {items.map((it, i) => (
        <div key={it.key}>
          {(i === 0 || items[i - 1].group !== it.group) && <p className="mb-1 mt-1.5 text-[11px] text-muted-foreground">{GROUP_LABEL.get(it.group)}</p>}
          <button
            type="button"
            data-wire={`${side}:${it.key}`}
            onClick={() => open(it.group, it.pages.length === 1 ? it.pages[0] : null)}
            onMouseEnter={() => setHover({ side, key: it.key })}
            onMouseLeave={() => setHover(null)}
            className={cn('flex w-full items-center justify-between gap-2 rounded-lg border bg-card px-3 py-2 text-left text-sm transition-opacity hover:border-blue-400', !litSide(side, it.key) && 'opacity-30')}
          >
            {it.pages.length === 1 ? (
              <span className="flex min-w-0 items-center gap-1.5">
                <span className="truncate">{it.label}</span>
                <StatusChip status={NODE.get(it.pages[0])?.status} />
              </span>
            ) : (
              <span className="flex min-w-0 flex-col">
                <span>{it.label}</span>
                <span className="truncate text-[11px] text-muted-foreground">{it.pages.map((id) => NODE.get(id)!.label).join(', ')}</span>
              </span>
            )}
            <span className="shrink-0 text-[11px] text-muted-foreground">열기 ›</span>
          </button>
        </div>
      ))}
    </div>
  )

  return (
    <div className="flex flex-col gap-4">
      <Legend />
      <div ref={board} className="relative grid gap-6 border-t pt-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)_minmax(0,1fr)] lg:gap-x-16 xl:gap-x-24">
        <svg className="pointer-events-none absolute inset-0 hidden h-full w-full overflow-visible lg:block" aria-hidden>
          {paths.map((p) => (
            <path key={`${p.mid}|${p.side}|${p.item}`} d={p.d} fill="none" stroke="currentColor" strokeWidth={lit(p) && focus ? 2.4 : 1.6} strokeDasharray={WIRE[p.kind].dash} strokeLinecap="round" className={cn(WIRE[p.kind].cls, 'transition-opacity')} opacity={lit(p) ? 1 : 0.08} />
          ))}
        </svg>
        {sideCol('L', left)}
        <div className="order-first flex flex-col gap-1.5 lg:order-none">
          <p className="text-xs font-semibold text-muted-foreground">{GROUP_LABEL.get(group)} 화면 · 눌러서 자세히</p>
          {mids.map((id) => {
            const n = NODE.get(id)!
            return (
              <button
                key={id}
                type="button"
                data-wire={`M:${id}`}
                onClick={() => setPick(pick === id ? null : id)}
                onMouseEnter={() => setHover({ side: 'M', key: id })}
                onMouseLeave={() => setHover(null)}
                className={cn(
                  'relative z-[1] flex min-h-11 w-full items-center justify-between gap-2 rounded-lg border-[1.5px] px-3 py-2 text-left text-sm font-semibold transition-opacity',
                  pick === id ? 'border-blue-600 bg-blue-600 text-white dark:border-blue-500 dark:bg-blue-500' : 'border-blue-500/70 bg-card hover:bg-blue-50 dark:hover:bg-blue-400/10',
                  !litMid(id) && 'opacity-30',
                )}
              >
                <span className="truncate">{n.label}</span>
                <StatusChip status={n.status} />
              </button>
            )
          })}
        </div>
        {sideCol('R', right)}
      </div>
      {pick && NODE.get(pick)?.group === group ? <Detail id={pick} open={open} /> : (
        <p className="rounded-lg border border-dashed px-4 py-3 text-sm text-muted-foreground">가운데 화면을 누르면 무엇을 어디서 가져오고 어디로 보내는지 자세히 보입니다. 양옆 화면을 누르면 그 메뉴로 넘어갑니다.</p>
      )}
    </div>
  )
}

const FLOW_STYLE = {
  in: {
    title: '가져오는 곳',
    box: 'border-emerald-200 bg-emerald-50/60 dark:border-emerald-400/25 dark:bg-emerald-400/[0.06]',
    head: 'text-emerald-700 dark:text-emerald-300',
    count: 'bg-emerald-600 text-white dark:bg-emerald-500',
    chip: 'border-emerald-200 bg-white text-emerald-800 dark:border-emerald-400/30 dark:bg-emerald-400/10 dark:text-emerald-200',
    Icon: ArrowDownToLine,
  },
  out: {
    title: '보내는 곳',
    box: 'border-blue-200 bg-blue-50/60 dark:border-blue-400/25 dark:bg-blue-400/[0.06]',
    head: 'text-blue-700 dark:text-blue-300',
    count: 'bg-blue-600 text-white dark:bg-blue-500',
    chip: 'border-blue-200 bg-white text-blue-800 dark:border-blue-400/30 dark:bg-blue-400/10 dark:text-blue-200',
    Icon: ArrowUpFromLine,
  },
} as const

function Detail({ id, open }: { id: string; open: (g: string, page?: string | null) => void }) {
  const node = NODE.get(id)!
  const common = new Set(GRAPH.common)
  const own = (keys: string[]) => dataLabels(keys.filter((k) => !common.has(k)))

  const flow = (dir: 'in' | 'out') => {
    const st = FLOW_STYLE[dir]
    const edges = GRAPH.edges
      .filter((e) => (dir === 'in' ? e.to === id : e.from === id))
      .sort((a, b) => byNodeOrder(dir === 'in' ? a.from : a.to, dir === 'in' ? b.from : b.to))
    // 메뉴별로 묶기
    const byGroup: [string, FeatureEdge[]][] = []
    for (const e of edges) {
      const g = groupOf(dir === 'in' ? e.from : e.to)
      const last = byGroup[byGroup.length - 1]
      if (last && last[0] === g) last[1].push(e)
      else byGroup.push([g, [e]])
    }
    return (
      <div className={cn('flex flex-col rounded-xl border p-3.5', st.box)}>
        <div className={cn('mb-2.5 flex items-center gap-2 text-sm font-semibold', st.head)}>
          <st.Icon className="size-4" />
          {st.title}
          <span className={cn('rounded-full px-1.5 text-[11px] font-bold', st.count)}>{edges.length}</span>
          <span className="ml-auto truncate text-xs font-normal text-muted-foreground">
            {dir === 'in' ? <>다른 화면 → <b className="font-semibold text-foreground">{node.label}</b></> : <><b className="font-semibold text-foreground">{node.label}</b> → 다른 화면</>}
          </span>
        </div>
        {edges.length === 0 ? (
          <p className="py-3 text-center text-sm text-muted-foreground">없음</p>
        ) : (
          <div className="flex flex-col gap-2.5">
            {byGroup.map(([g, list]) => (
              <div key={g}>
                <p className="mb-1 text-[11px] font-medium text-muted-foreground">{GROUP_LABEL.get(g)}</p>
                <ul className="flex flex-col gap-1">
                  {list.map((e) => {
                    const other = dir === 'in' ? e.from : e.to
                    const o = NODE.get(other)!
                    const tags = e.data ? dataLabels(e.data) : e.note ? [e.note] : []
                    return (
                      <li key={`${e.from}>${e.to}`} className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg bg-card px-3 py-2 shadow-xs ring-1 ring-border/60">
                        <button type="button" onClick={() => open(o.group, other)} className="flex items-center gap-1.5 text-sm font-semibold hover:underline">
                          {o.label}
                          <StatusChip status={o.status} />
                        </button>
                        <KindChip kind={e.kind} />
                        <span className="ml-auto flex flex-wrap justify-end gap-1">
                          {tags.map((t) => (
                            <span key={t} className={cn('rounded-md border px-1.5 py-px text-[11px]', e.kind === 'auto' ? st.chip : 'border-dashed border-border text-muted-foreground')}>{t}</span>
                          ))}
                        </span>
                      </li>
                    )
                  })}
                </ul>
              </div>
            ))}
          </div>
        )}
      </div>
    )
  }

  const dataRow = (label: string, keys: string[], solid: boolean) => (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="mr-1 w-24 shrink-0 text-xs font-semibold text-muted-foreground">{label}</span>
      {own(keys).length ? own(keys).map((k) => (
        <span key={k} className={cn('rounded-md px-1.5 py-px text-[11px]', solid ? 'bg-slate-800 text-white dark:bg-slate-200 dark:text-slate-900' : 'border text-foreground')}>{k}</span>
      )) : <span className="text-xs text-muted-foreground">없음</span>}
    </div>
  )

  return (
    <section className="overflow-hidden rounded-xl border bg-card shadow-sm">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b bg-muted/30 px-4 py-3">
        <span className="flex size-9 items-center justify-center rounded-lg bg-blue-600 text-white dark:bg-blue-500"><Network className="size-4.5" /></span>
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h2 className="truncate text-base font-bold">{node.label}</h2>
            <StatusChip status={node.status} />
          </div>
          <p className="text-xs text-muted-foreground">{GROUP_LABEL.get(node.group)}{node.id.startsWith('/') ? <> · <code className="font-mono">{node.id}</code></> : ' · 모든 화면 위쪽에 늘 있음'}</p>
        </div>
        {node.id.startsWith('/') && (
          <Link href={node.id} className="ml-auto inline-flex h-8 items-center gap-1 rounded-md border bg-card px-3 text-xs font-medium hover:bg-muted">
            화면 열기 <ExternalLink className="size-3.5" />
          </Link>
        )}
      </div>
      <div className="flex flex-col gap-1.5 border-b px-4 py-3">
        {dataRow('기록하는 데이터', node.writes, true)}
        {dataRow('읽는 데이터', node.reads, false)}
      </div>
      <div className="grid gap-3 p-4 md:grid-cols-2">
        {flow('in')}
        {flow('out')}
      </div>
    </section>
  )
}
