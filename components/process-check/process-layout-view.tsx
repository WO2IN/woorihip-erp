'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Eye, EyeOff, Factory, Grid3x3, Hand, Maximize, Minus, MousePointer2, Pencil, Plus, Printer, Redo2, Save, Sparkles, Undo2, Shapes, CircleHelp, Archive, Minimize } from 'lucide-react'
import { toast } from 'sonner'
import { useAuth } from '@/components/auth/auth-context'
import { confirmModal } from '@/components/shared/confirm-modal'
import { PAGE_SHELL, PageHeader } from '@/components/shared/page-header'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { JSON_HEADERS } from '@/lib/auth-client'
import type { ProcessTemplate } from '@/lib/process-checklist'
import { PROCESS_LAYOUT, STEP_KINDS, canEditProcessLayout } from '@/lib/process-layout'
import { EQUIP_KINDS, PLAN_GRID, PLAN_LAYERS, PLAN_WIDTH, defaultPlan, newPlanId, nextTag, holesOf, turnHoles, seqOf, type PlanDoc, type PlanItem, type PlanLayer, type PlanVersion } from '@/lib/process-plan'
import { cn } from '@/lib/utils'
import { PlanVersions } from './plan-versions'
import { SHORT_NAMES } from './plan-symbols'
import { PlanPalette, paletteEntry, type PaletteEntry } from './plan-palette'
import { PlanPrint } from './plan-print'
import { MAX_ZOOM, MIN_ZOOM, ProcessLayoutPlan, type PlanTool, type PlanView, stepOrder } from './process-layout-plan'
import { PlanItemInfo, PlanProperties, alignItems, linkTargets, storedIn, type AlignMode } from './process-plan-panels'

const FIT: PlanView = { x: 0, y: 0, scale: 1 }

/** 그려진 것 전체가 화면 가운데에 꽉 차게 보이는 범위. 왼쪽·위는 기둥 줄 표시(X1·Y5) 자리까지 둔다 */
function fitTo(doc: PlanDoc): PlanView {
  if (!doc.items.length) return FIT
  const left = Math.min(...doc.items.map((item) => item.x)) - 55
  const top = Math.min(...doc.items.map((item) => item.y)) - 55
  const right = Math.max(...doc.items.map((item) => item.x + item.w)) + 20
  const bottom = Math.max(...doc.items.map((item) => item.y + item.h)) + 20
  const fits = Math.min(PLAN_WIDTH / (right - left), doc.height / (bottom - top))
  const scale = Math.round(Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, fits)) * 100) / 100
  const cx = (left + right) / 2
  const cy = (top + bottom) / 2
  return { scale, x: cx - PLAN_WIDTH / scale / 2, y: cy - doc.height / scale / 2 }
}
const snapTo = (value: number) => Math.round(value / PLAN_GRID) * PLAN_GRID

/** 누른 자리: 부품의 왼쪽 · 오른쪽 끝과 누른 높이 (창 기준 px) */
type Click = { from: number; to: number; y: number; width: number; height: number }
/** 누른 부품에서 조금 띄워 오른쪽에(자리가 없으면 왼쪽에) 창을 둔다. 아래가 모자라면 위로 올린다. */
function besideClick({ from, to, y, width, height }: Click) {
  const panel = 320
  const gap = 36
  const left = to + gap + panel <= width ? to + gap : Math.max(8, from - gap - panel)
  const top = Math.max(8, Math.min(y - 40, height - 560))
  return { left, right: 'auto', top, maxHeight: height - top - 8 }
}

/**
 * 공정 LAY-OUT (초안). 층마다 배치도(직접 그릴 수 있음)를 크게 보여 주고,
 * 공정조·설비를 누르면 무엇인지와 조건을 창으로 띄운다. 조건은 도면에 직접 적은 것과, 같은 층 공정 점검표에서 이름이 같은 구역이다.
 */
export function ProcessLayoutView() {
  const { user, loading } = useAuth()
  const [areaId, setAreaId] = useState(PROCESS_LAYOUT[0].id)
  const [templates, setTemplates] = useState<ProcessTemplate[]>([])
  const [saved, setSaved] = useState<Record<string, PlanDoc>>({})
  // 편집 중인 도면과 되돌리기·다시 하기 기록. draft 가 있으면 편집 중이다.
  const [draft, setDraft] = useState<PlanDoc | null>(null)
  const [history, setHistory] = useState<PlanDoc[]>([])
  const [future, setFuture] = useState<PlanDoc[]>([])
  const [selected, setSelected] = useState<string[]>([])
  // 라이브러리에서 고른 부품: 도면에서 끌어 크기를 정하거나 눌러서 놓는다
  const [placing, setPlacing] = useState<PaletteEntry | null>(null)
  /** 부품 창: 도면 위에 겹쳐 띄운다 */
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [helpOpen, setHelpOpen] = useState(false)
  const [versionsOpen, setVersionsOpen] = useState(false)
  /** 편집하지 않고 보관한 도면을 구경하는 중 */
  const [preview, setPreview] = useState<PlanVersion | null>(null)
  // 떠 있는 창(부품 · 보관함 · 도움말)은 바깥을 누르면 닫는다. 그 창과 여는 버튼(data-plan-float), 확인 창 · 알림 안은 바깥이 아니다.
  useEffect(() => {
    if (!paletteOpen && !versionsOpen && !helpOpen) return
    const close = (event: PointerEvent) => {
      if ((event.target as Element).closest('[data-plan-float], [role="dialog"], [role="alertdialog"], [data-sonner-toaster]')) return
      setPaletteOpen(false)
      setVersionsOpen(false)
      setHelpOpen(false)
    }
    document.addEventListener('pointerdown', close, true)
    return () => document.removeEventListener('pointerdown', close, true)
  }, [paletteOpen, versionsOpen, helpOpen])
  // 보기에서 눌러서 정보 창에 띄운 항목
  const [infoId, setInfoId] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  // 격자 맞춤: 켜 두면 옮기고 늘릴 때 격자 칸에 딱 맞는다.
  const [snapOn, setSnapOn] = useState(true)
  const [tool, setTool] = useState<PlanTool>('select')
  const [view, setView] = useState<PlanView>(FIT)
  const [hidden, setHidden] = useState<PlanLayer[]>([])
  const [printing, setPrinting] = useState(false)
  const [clicked, setClicked] = useState<Click | null>(null)
  // 끌어 옮기는 동안에는 속성 창을 숨긴다
  const pressed = useRef<{ x: number; y: number } | null>(null)
  const [dragging, setDragging] = useState(false)
  // 전체 화면: 도면 칸을 화면 전체에 덮고, 브라우저도 전체 화면으로 (안 되면 창 안에서만)
  const [full, setFull] = useState(false)
  const toggleFull = () => {
    if (full) { if (document.fullscreenElement) void document.exitFullscreen() } else void document.documentElement.requestFullscreen?.().catch(() => {})
    setFull(!full)
    setView(FIT)
  }
  useEffect(() => {
    // Esc 로 브라우저 전체 화면을 벗어나면 덮은 것도 푼다
    const leave = () => { if (!document.fullscreenElement) setFull(false) }
    document.addEventListener('fullscreenchange', leave)
    return () => { document.removeEventListener('fullscreenchange', leave); if (document.fullscreenElement) void document.exitFullscreen() }
  }, [])
  const again = useRef(false)
  // 움직임 순서 정하기: 묶음 이름과 누른 수조들. null 이면 평소 편집
  const [sequence, setSequence] = useState<{ group: string; ids: string[] } | null>(null)
  // 확대하거나 화면을 옮기면 속성 창이 부품을 가리므로 접는다. 부품을 누르거나 고른 것이 바뀌면 다시 편다
  const [tucked, setTucked] = useState(false)
  useEffect(() => { setTucked(true) }, [view])
  useEffect(() => { setTucked(false) }, [selected])
  // 애니메이션: 처음에는 꺼 둔다. 켜면 그 값을 기억한다.
  const [motion, setMotion] = useState(false)
  useEffect(() => {
    setMotion(window.localStorage.getItem('process-layout-motion') === 'on')
  }, [])
  const toggleMotion = () => setMotion((value) => {
    window.localStorage.setItem('process-layout-motion', value ? 'off' : 'on')
    return !value
  })
  const clipboard = useRef<PlanItem[]>([])

  useEffect(() => {
    fetch('/api/process-templates', { cache: 'no-store' })
      .then((response) => response.json())
      .then((body) => {
        const hiddenLines = new Set<string>(Array.isArray(body?.hidden) ? body.hidden : [])
        setTemplates((Array.isArray(body?.data) ? body.data as ProcessTemplate[] : []).filter((item) => !hiddenLines.has(item.id)))
      })
      .catch(() => setTemplates([]))
    fetch('/api/process-layout', { cache: 'no-store' })
      .then((response) => response.json())
      .then((body) => setSaved(body?.data && typeof body.data === 'object' ? body.data : {}))
      .catch(() => {})
  }, [])

  const area = PROCESS_LAYOUT.find((item) => item.id === areaId) ?? PROCESS_LAYOUT[0]
  const savedDoc = saved[area.id]
  const baseDoc = useMemo(() => savedDoc ?? defaultPlan(area), [savedDoc, area])
  const editing = draft !== null
  const doc = draft ?? (preview?.areaId === area.id ? preview.doc : baseDoc)
  const dirty = editing && JSON.stringify(draft.items) + draft.height !== JSON.stringify(baseDoc.items) + baseDoc.height
  const pickedItems = doc.items.filter((item) => selected.includes(item.id))
  const infoItem = editing || printing ? undefined : doc.items.find((item) => item.id === infoId)
  const groups = [...new Set(doc.items.map((item) => item.group).filter((name): name is string => !!name))]
  const canEdit = canEditProcessLayout(user)

  // 업데이트 함수 안에서 다른 상태를 바꾸지 않도록 지금 값을 ref 로 들고 있는다.
  const draftRef = useRef(draft)
  draftRef.current = draft
  const historyRef = useRef(history)
  historyRef.current = history
  const futureRef = useRef(future)
  futureRef.current = future
  /** 도면을 바꾸고, 바꾸기 전 모양을 되돌리기 기록에 쌓는다 */
  const change = useCallback((recipe: (current: PlanDoc) => PlanDoc) => {
    const current = draftRef.current
    if (!current) return
    const next = recipe(current)
    draftRef.current = next
    setHistory([...historyRef.current.slice(-79), current])
    setFuture([])
    setDraft(next)
  }, [])
  const applyChanges = useCallback((changes: Record<string, Partial<PlanItem>>) => {
    change((current) => ({ ...current, items: current.items.map((item) => (changes[item.id] ? { ...item, ...changes[item.id] } : item)) }))
  }, [change])
  const patchItems = useCallback((ids: string[], patch: (item: PlanItem) => Partial<PlanItem>) => {
    change((current) => ({ ...current, items: current.items.map((item) => (ids.includes(item.id) ? { ...item, ...patch(item) } : item)) }))
  }, [change])
  const undo = useCallback(() => {
    const list = historyRef.current
    const previous = list[list.length - 1]
    if (!previous || !draftRef.current) return
    setFuture([draftRef.current, ...futureRef.current])
    draftRef.current = previous
    setHistory(list.slice(0, -1))
    setDraft(previous)
  }, [])
  const redo = useCallback(() => {
    const [next, ...rest] = futureRef.current
    if (!next || !draftRef.current) return
    setHistory([...historyRef.current, draftRef.current])
    draftRef.current = next
    setFuture(rest)
    setDraft(next)
  }, [])

  /** 새 항목을 넣는다. 설비면 다음 설비번호를 붙인다. (x, y) 는 가운데 자리 */
  const insert = useCallback((presets: Omit<PlanItem, 'id'>[]) => {
    const current = draftRef.current
    if (!current) return
    const made: PlanItem[] = []
    for (const preset of presets) {
      const prefix = preset.type === 'equip' && preset.equip ? EQUIP_KINDS[preset.equip].prefix : ''
      const tag = preset.type === 'equip' && prefix && (!preset.tag || current.items.some((item) => item.tag === preset.tag)) ? nextTag([...current.items, ...made], prefix) : preset.tag
      made.push({ ...preset, id: newPlanId(), ...(tag ? { tag } : {}) })
    }
    change((doc) => ({ ...doc, items: [...doc.items, ...made] }))
    setSelected(made.map((item) => item.id))
  }, [change])
  /** 끌어다 놓은 부품을 (cx, cy) 가운데에 기본 크기로 넣는다 */
  const placeEntry = useCallback((entry: PaletteEntry, cx: number, cy: number) => {
    const { w, h } = entry.preset
    insert([{ ...entry.preset, x: snapTo(cx - w / 2), y: snapTo(cy - h / 2) }])
  }, [insert])

  const removeSelected = useCallback(() => {
    if (!selected.length) return
    change((current) => ({ ...current, items: current.items.filter((item) => !selected.includes(item.id)) }))
    setSelected([])
  }, [change, selected])
  const copySelected = useCallback(() => {
    clipboard.current = doc.items.filter((item) => selected.includes(item.id)).map((item) => ({ ...item, conditions: item.conditions?.map((row) => ({ ...row })) }))
    if (clipboard.current.length) toast.success(`${clipboard.current.length}개 복사했습니다. Ctrl+V 로 붙여넣습니다.`)
  }, [doc.items, selected])
  const paste = useCallback((items: PlanItem[]) => {
    if (!items.length) return
    insert(items.map(({ id: _id, ...item }) => ({ ...item, x: item.x + PLAN_GRID * 2, y: item.y + PLAN_GRID * 2, locked: undefined, tag: item.type === 'equip' ? undefined : item.tag })))
  }, [insert])
  const rotateSelected = useCallback(() => {
    // 돌릴 때 가운데 자리는 그대로 두고 폭과 높이를 바꾼다.
    patchItems(selected, (item) => ({
      rotate: ((item.rotate ?? 0) + 90) % 360 || undefined,
      w: item.h, h: item.w,
      ...(holesOf(item).length ? { holes: turnHoles(holesOf(item), item.h), cut: undefined } : {}),
      x: Math.round((item.x + item.w / 2 - item.h / 2) * 10) / 10,
      y: Math.round((item.y + item.h / 2 - item.w / 2) * 10) / 10,
    }))
  }, [patchItems, selected])

  function startEdit() {
    setPreview(null)
    setSequence(null)
    setVersionsOpen(false)
    setDraft(baseDoc)
    setHistory([])
    setFuture([])
    setSelected([])
    setPlacing(null)
  }

  async function finishEdit(save: boolean) {
    if (!draft) return
    if (!save) {
      if (dirty && !(await confirmModal({ title: '고친 내용을 버릴까요?', description: '저장하지 않은 도면 변경이 사라집니다.', confirmLabel: '버리기', destructive: true }))) return
      setDraft(null)
      setSelected([])
      return
    }
    setSaving(true)
    try {
      const response = await fetch('/api/process-layout', { method: 'PUT', headers: JSON_HEADERS, body: JSON.stringify({ areaId: area.id, doc: draft }) })
      const body = await response.json().catch(() => null)
      if (!response.ok) throw new Error(body?.error || '저장하지 못했습니다.')
      setSaved((current) => ({ ...current, [area.id]: body.data }))
      setDraft(null)
      setSelected([])
      toast.success('도면을 저장했습니다.')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '저장하지 못했습니다.')
    } finally {
      setSaving(false)
    }
  }

  const zoom = (factor: number) => setView((current) => {
    const scale = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, current.scale * factor))
    // 보고 있는 화면 가운데를 기준으로 확대·축소
    const cx = current.x + PLAN_WIDTH / current.scale / 2
    const cy = current.y + doc.height / current.scale / 2
    return { scale, x: cx - PLAN_WIDTH / scale / 2, y: cy - doc.height / scale / 2 }
  })

  // 편집 단축키
  useEffect(() => {
    if (!editing) return
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      if (target && (target.tagName === 'INPUT' || target.tagName === 'SELECT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return
      const ctrl = event.ctrlKey || event.metaKey
      // 한글 입력 상태에서는 R 이 'ㄱ' 으로 들어오므로, 글자 키는 자판 자리(code)로 읽는다
      const key = event.code.startsWith('Key') ? event.code.slice(3).toLowerCase() : event.key.toLowerCase()
      if (ctrl && key === 'z') { event.preventDefault(); if (event.shiftKey) redo(); else undo(); return }
      if (ctrl && key === 'y') { event.preventDefault(); redo(); return }
      if (ctrl && key === 'a') { event.preventDefault(); setSelected(doc.items.filter((item) => item.type !== 'wall').map((item) => item.id)); return }
      if (ctrl && key === 'c') { copySelected(); return }
      if (ctrl && key === 'v') { event.preventDefault(); paste(clipboard.current); return }
      if (ctrl && key === 'd') { event.preventDefault(); paste(doc.items.filter((item) => selected.includes(item.id))); return }
      if (event.key === 'Escape') { if (sequence) { setSequence(null); return } if (placing) setPlacing(null); else setSelected([]); return }
      if (!ctrl && key === 'v') { setTool('select'); return }
      if (!ctrl && (key === 'm' || key === 'h')) { setTool('hand'); return }
      if (!selected.length) return
      if (!ctrl && key === 'r') { rotateSelected(); return }
      if (event.key === 'Delete' || event.key === 'Backspace') { event.preventDefault(); removeSelected(); return }
      // 방향키는 1씩 미세하게(약 5cm), Shift 를 누르면 격자 한 칸씩. 소수 자리는 한 자리로 맞춘다
      const stepSize = event.shiftKey ? PLAN_GRID : 1
      const move = { ArrowLeft: [-stepSize, 0], ArrowRight: [stepSize, 0], ArrowUp: [0, -stepSize], ArrowDown: [0, stepSize] }[event.key]
      if (move) { event.preventDefault(); patchItems(selected.filter((id) => !doc.items.find((item) => item.id === id)?.locked), (item) => ({ x: Math.round((item.x + move[0]) * 10) / 10, y: Math.round((item.y + move[1]) * 10) / 10 })) }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [editing, selected, doc.items, undo, redo, copySelected, paste, rotateSelected, removeSelected, patchItems, placing, sequence])

  // 저장하지 않고 창을 닫으려 하면 묻는다.
  useEffect(() => {
    if (!dirty) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  // 인쇄: 출력용 도면을 그린 뒤 인쇄 창을 띄우고, 끝나면 치운다.
  useEffect(() => {
    if (!printing) return
    const done = () => setPrinting(false)
    window.addEventListener('afterprint', done)
    const timer = window.setTimeout(() => window.print(), 300)
    return () => { window.clearTimeout(timer); window.removeEventListener('afterprint', done) }
  }, [printing])

  if (loading) return null

  // 편집 도구 줄은 남색이라, 고른 도구는 파랑 + 흰 테두리로 또렷하게 보인다
  const toolButton = (active: boolean) => cn('h-8 w-8 hover:bg-white/10 hover:text-white', active && 'bg-blue-500 text-white ring-2 ring-white/70 hover:bg-blue-500')

  return (
    <main className={PAGE_SHELL}>
      <PageHeader
        tone="amber"
        icon={Factory}
        eyebrow="PROCESS LAYOUT · 공정 레이아웃"
        title="공정 LAY-OUT"
      />

      {/* 층 고르기 */}
      <div role="tablist" aria-label="층" className="grid grid-cols-3 gap-2 rounded-2xl border bg-muted/50 p-2">
        {PROCESS_LAYOUT.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={item.id === area.id}
            disabled={editing && item.id !== area.id}
            title={editing && item.id !== area.id ? '편집을 마친 뒤 다른 층으로 갈 수 있습니다' : undefined}
            onClick={() => { setAreaId(item.id); setSelected([]); setView(FIT) }}
            className={cn('rounded-xl px-3 py-2.5 text-left transition disabled:opacity-40', item.id === area.id ? 'bg-slate-900 text-white shadow-sm dark:bg-white dark:text-slate-900' : 'text-slate-600 hover:bg-white dark:text-slate-300 dark:hover:bg-white/5')}
          >
            <span className="block text-lg font-black">{item.floor}F</span>
            <span className="block truncate text-xs font-semibold opacity-80">{item.title}</span>
          </button>
        ))}
      </div>

      {/* 도면은 늘 가로로 꽉 차게. 편집에서는 부품 · 속성을 도면 위에 띄운다 */}
      <div className="grid items-start gap-4">
        <section className={cn('min-w-0 overflow-clip rounded-2xl border bg-card shadow-sm', editing && 'border-blue-400 ring-2 ring-blue-200 dark:ring-blue-900', full && 'fixed inset-0 z-50 overflow-y-auto rounded-none border-0 ring-0 [&_svg[aria-label="공정_배치도"]]:max-h-[calc(100dvh-4.5rem)]')}>
          {/* 위 도구 줄 */}
          <div className={cn('sticky top-0 z-20 flex flex-wrap items-center gap-1.5 border-b px-3 py-2', editing ? 'bg-slate-900 text-white dark:bg-slate-800' : 'bg-card')}>
            {editing ? (
              <>
                <span className="mr-1 rounded-md bg-blue-500 px-2 py-1 text-xs font-bold">편집 중</span>
                <Button type="button" variant="ghost" size="icon" className={toolButton(tool === 'select')} title="선택 (V)" onClick={() => setTool('select')}><MousePointer2 className="h-4 w-4" /></Button>
                <Button type="button" variant="ghost" size="icon" className={toolButton(tool === 'hand')} title="화면 이동 (M · 스페이스)" onClick={() => setTool('hand')}><Hand className="h-4 w-4" /></Button>
                <Button type="button" size="sm" className="h-8 bg-blue-500 hover:bg-blue-600" data-plan-float aria-pressed={paletteOpen} onClick={() => { setPaletteOpen((value) => !value); setVersionsOpen(false); setHelpOpen(false) }}>
                  <Shapes className="h-4 w-4" />부품 {paletteOpen ? '닫기' : '넣기'}
                </Button>
                <Button type="button" variant="ghost" size="sm" className={cn('h-8 hover:bg-white/10 hover:text-white', versionsOpen && 'bg-white/15')} data-plan-float aria-pressed={versionsOpen} onClick={() => { setVersionsOpen((value) => !value); setPaletteOpen(false); setHelpOpen(false) }}>
                  <Archive className="h-4 w-4" />저장한 도면
                </Button>
                <span className="mx-1 h-5 w-px bg-white/20" />
                <Button type="button" variant="ghost" size="icon" className="h-8 w-8 hover:bg-white/10 hover:text-white" disabled={!history.length} title="되돌리기 (Ctrl+Z)" onClick={undo}><Undo2 className="h-4 w-4" /></Button>
                <Button type="button" variant="ghost" size="icon" className="h-8 w-8 hover:bg-white/10 hover:text-white" disabled={!future.length} title="다시 하기 (Ctrl+Y)" onClick={redo}><Redo2 className="h-4 w-4" /></Button>
                <span className="mx-1 h-5 w-px bg-white/20" />
                <Button type="button" variant="ghost" size="sm" className={cn('h-8 hover:bg-white/10 hover:text-white', snapOn && 'bg-white/15')} aria-pressed={snapOn} title="켜면 옮기고 늘릴 때 격자 칸에 딱 맞춥니다" onClick={() => setSnapOn((value) => !value)}>
                  <Grid3x3 className="h-4 w-4" />격자 {snapOn ? '켜짐' : '꺼짐'}
                </Button>
                <Button type="button" variant="ghost" size="sm" className="h-8 hover:bg-white/10 hover:text-white" title="도면 아래쪽을 늘립니다" onClick={() => change((current) => ({ ...current, height: current.height + 40 }))}>도면 +</Button>
                <Button type="button" variant="ghost" size="sm" className="h-8 hover:bg-white/10 hover:text-white" disabled={doc.height <= 240} onClick={() => change((current) => ({ ...current, height: Math.max(200, current.height - 40) }))}>도면 −</Button>
                <Button type="button" variant="ghost" size="icon" className={toolButton(helpOpen)} data-plan-float title="사용법" aria-pressed={helpOpen} onClick={() => { setHelpOpen((value) => !value); setPaletteOpen(false); setVersionsOpen(false) }}><CircleHelp className="h-4 w-4" /></Button>
                <span className="ml-auto flex gap-1.5">
                  <Button type="button" variant="secondary" size="sm" disabled={saving} onClick={() => void finishEdit(false)}>취소</Button>
                  <Button type="button" size="sm" className="bg-blue-500 hover:bg-blue-600" disabled={saving || !dirty} onClick={() => void finishEdit(true)}><Save className="h-3.5 w-3.5" />{saving ? '저장 중…' : '저장'}</Button>
                </span>
              </>
            ) : (
              <>
                <h2 className="text-base font-extrabold">{area.floor}F · {area.title}</h2>
                <span className="font-mono text-xs text-muted-foreground">{area.code}</span>
                <span className="text-xs text-muted-foreground">· {savedDoc?.updatedAt ? `${new Date(savedDoc.updatedAt).toLocaleDateString('ko-KR')} ${savedDoc.updatedBy ?? ''} 저장` : '기본 도면 (PDF 기준)'}</span>
                <span className="ml-auto flex gap-1.5">
                  <Button type="button" variant={motion ? 'secondary' : 'outline'} size="sm" aria-pressed={motion} title="설비 움직임 · 수세 물결" onClick={toggleMotion}>
                    <Sparkles className={cn('h-3.5 w-3.5', motion && 'text-amber-500')} />애니메이션 {motion ? '켜짐' : '꺼짐'}
                  </Button>
                  <Button type="button" variant="outline" size="sm" onClick={() => setPrinting(true)}><Printer className="h-3.5 w-3.5" />도면 출력</Button>
                  {canEdit && (
                    <Button type="button" variant={versionsOpen ? 'secondary' : 'outline'} size="sm" data-plan-float aria-pressed={versionsOpen} onClick={() => setVersionsOpen((value) => !value)}>
                      <Archive className="h-3.5 w-3.5" />저장한 도면
                    </Button>
                  )}
                  {canEdit && <Button type="button" size="sm" onClick={startEdit}><Pencil className="h-3.5 w-3.5" />도면 편집</Button>}
                </span>
              </>
            )}
          </div>

          <div
            className="relative bg-slate-50 p-2 dark:bg-slate-950"
            onPointerDownCapture={(event) => {
              const target = event.target as Element
              // 창이 떠 있는 부품을 다시 누른 것인지 (누르기 전 상태로 본다)
              const id = target.closest('[data-id]')?.getAttribute('data-id')
              again.current = !event.shiftKey && !tucked && selected.length === 1 && selected[0] === id
              pressed.current = target.closest('[data-plan-float]') ? null : { x: event.clientX, y: event.clientY }
            }}
            onPointerMoveCapture={(event) => {
              const start = pressed.current
              // 살짝 흔들린 것은 누른 것으로 친다
              if (start && event.buttons && Math.hypot(event.clientX - start.x, event.clientY - start.y) > 4) setDragging(true)
            }}
            onPointerCancelCapture={() => { pressed.current = null; setDragging(false) }}
            onPointerUpCapture={(event) => {
              pressed.current = null
              const moved = dragging
              setDragging(false)
              // 속성 창을 누른 곳 옆에 띄우려고 자리를 기억한다 (창 안을 누른 것은 뺀다)
              // 부품을 눌렀을 때만 창을 옮긴다. 빈 곳 · 단추 · 창 안 목록 · 화면 이동은 그대로 둔다
              const item = (event.target as Element).closest('[data-item]')
              if (!item || tool === 'hand') return
              // 같은 부품을 끌지 않고 한 번 더 누르면 창을 닫는다
              setTucked(again.current && !moved)
              const box = event.currentTarget.getBoundingClientRect()
              // 건물 벽은 도면만 해서, 누른 점을 기준으로 한다
              const part = item.getAttribute('data-item') === 'wall' ? undefined : item.getBoundingClientRect()
              setClicked({ from: (part?.left ?? event.clientX) - box.left, to: (part?.right ?? event.clientX) - box.left, y: event.clientY - box.top, width: box.width, height: box.height })
            }}
          >
            {/* 부품 · 보관함 창은 스크롤해도 도구 줄 아래에 붙어 따라온다 */}
            <div className="sticky top-14 z-10 h-0">
              <Button type="button" variant="outline" size="icon" data-plan-float className="absolute right-1 top-1 h-9 w-9 bg-card/95 shadow-md" title={full ? '전체 화면 끝 (Esc)' : '전체 화면'} aria-label={full ? '전체 화면 끝' : '전체 화면'} aria-pressed={full} onClick={toggleFull}>{full ? <Minimize className="h-4 w-4" /> : <Maximize className="h-4 w-4" />}</Button>
              {editing && paletteOpen && (
                <div data-plan-float className="absolute left-1 top-1 w-[22rem] overflow-hidden rounded-xl border bg-card shadow-2xl">
                  {/* 누르면 창을 닫고 놓기, 끌어다 놓을 때는 열어 둔다 */}
                  <PlanPalette active={placing?.key} onAdd={(entry) => { setPlacing((current) => (current?.key === entry.key ? null : entry)); setTool('select'); setPaletteOpen(false) }} />
                </div>
              )}
              {canEdit && versionsOpen && (
                <div data-plan-float className="absolute left-1 top-1 w-[22rem] overflow-hidden rounded-xl border bg-card shadow-2xl">
                  <PlanVersions
                    key={area.id}
                    areaId={area.id}
                    doc={doc}
                    loadLabel={editing ? '불러오기' : '보기'}
                    onLoad={(version) => {
                      if (!editing) { setPreview(version); setVersionsOpen(false); return }
                      // 편집 중인 도면에만 올린다. 되돌리기로 돌아갈 수 있고, 저장을 눌러야 반영된다.
                      change(() => version.doc)
                      setSelected([])
                      setVersionsOpen(false)
                      toast.success(`‘${version.name}’을 불러왔습니다. 저장을 눌러야 반영됩니다.`)
                    }}
                  />
                </div>
              )}
            </div>
            <ProcessLayoutPlan
              doc={doc}
              editing={editing}
              animate={motion && !editing && !printing}
              manual={area.manual}
              snapOn={snapOn}
              tool={tool}
              view={view}
              onView={setView}
              hidden={hidden}
              selected={selected}
              onSelect={setSelected}
              onOpen={setInfoId}
              onFit={() => setView(fitTo(doc))}
              ordering={editing ? sequence?.ids ?? null : null}
              onPick={(id) => setSequence((current) => current && { ...current, ids: [...current.ids, id] })}
              onCommit={applyChanges}
              onDropEntry={(key, x, y) => { const entry = paletteEntry(key); if (entry) placeEntry(entry, x, y) }}
              placing={editing ? placing?.preset : null}
              onPlace={(rect) => { if (placing) insert([{ ...placing.preset, ...rect }]); setPlacing(null) }}
            />
            {/* 속성 · 사용법: 도면 위에 겹쳐 띄운다. 고른 것이 오른쪽에 있으면 왼쪽에 띄워 가리지 않는다 */}
            {editing && !paletteOpen && !versionsOpen && !placing && (helpOpen || pickedItems.length > 0) && (
              <div data-plan-float className={cn('absolute right-3 top-3 z-10 max-h-[calc(100%-4.5rem)] w-80 overflow-y-auto rounded-xl border bg-card shadow-2xl', (dragging || (tucked && pickedItems.length > 0)) && 'invisible')} style={pickedItems.length > 0 && clicked ? besideClick(clicked) : undefined}>
                <PlanProperties
                  items={pickedItems}
                  all={doc.items}
                  targets={linkTargets(templates, area.floor)}
                  floor={area.floor}
                  lineNo={area.lines.find((row) => row.name === pickedItems[0]?.group)?.lineNo}
                  onApply={applyChanges}
                  onSequence={area.manual ? (group) => {
                    // 이미 정한 순서가 있으면 이어서 고친다
                    const ids = doc.items.filter((item) => item.type === 'tank' && item.group === group).flatMap((item) => seqOf(item).map((at) => ({ at, id: item.id }))).sort((a, b) => a.at - b.at).map((visit) => visit.id)
                    setSequence({ group, ids })
                    setSelected([])
                  } : undefined}
                  groups={groups}
                  onChange={(patch) => patchItems(selected, () => patch)}
                  onAlign={(mode: AlignMode) => applyChanges(alignItems(pickedItems, mode))}
                  onRotate={rotateSelected}
                  onOrder={(to) => {
                    if (to === 'up' || to === 'down') {
                      const changes = stepOrder(doc.items, selected, to === 'up' ? 1 : -1)
                      if (Object.keys(changes).length) applyChanges(changes)
                      else toast.message(to === 'up' ? '겹친 것 중 이미 맨 앞입니다' : '겹친 것 중 이미 맨 뒤입니다')
                      return
                    }
                    // 지금 가장 앞(뒤)보다 한 칸 더 앞(뒤)으로
                    const levels = doc.items.map((item) => item.z ?? 0)
                    const z = to === 'front' ? Math.max(0, ...levels) + 1 : Math.min(0, ...levels) - 1
                    patchItems(selected, () => ({ z }))
                  }}
                  onDuplicate={() => paste(pickedItems)}
                  onDelete={removeSelected}
                  onSelectGroup={(group) => setSelected(doc.items.filter((item) => item.group === group).map((item) => item.id))}
                />
              </div>
            )}
            {editing && sequence && (
              <div data-plan-float className="sticky bottom-3 z-20 mx-auto flex w-fit items-center gap-2 rounded-full bg-slate-900 py-1.5 pl-4 pr-1.5 text-xs font-semibold text-white shadow-lg">
                ‘{doc.items.find((item) => item.type === 'text' && item.group === sequence.group && !/^(TK-)?\d{4}$/.test(item.name))?.name ?? sequence.group}’에 쓰는 수조를 순서대로 누르세요 · {sequence.ids.length}개
                <button type="button" className="rounded-full px-2.5 py-1 hover:bg-white/15" onClick={() => setSequence({ ...sequence, ids: [] })}>처음부터</button>
                <button type="button" className="rounded-full px-2.5 py-1 hover:bg-white/15 disabled:opacity-40" disabled={!sequence.ids.length} onClick={() => setSequence({ ...sequence, ids: sequence.ids.slice(0, -1) })}>하나 지우기</button>
                <button type="button" className="rounded-full px-2.5 py-1 hover:bg-white/15" onClick={() => setSequence(null)}>취소</button>
                <button type="button" className="rounded-full bg-blue-500 px-3 py-1 hover:bg-blue-600" onClick={() => {
                  const { group, ids } = sequence
                  // 누른 수조에 번호를 매기고, 이 묶음에서 안 누른 수조의 번호는 지운다
                  change((current) => ({ ...current, items: current.items.map((item) => (ids.includes(item.id) ? { ...item, group, seq: ids.flatMap((id, index) => (id === item.id ? [index + 1] : [])) } : item.group === group && item.seq ? { ...item, seq: undefined } : item)) }))
                  setSequence(null)
                }}>완료</button>
              </div>
            )}
            {!editing && preview?.areaId === area.id && (
              <div className="absolute left-1/2 top-3 z-10 flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full bg-amber-500 py-1 pl-4 pr-1 text-xs font-semibold text-white shadow-lg">
                저장한 도면 ‘{preview.name}’ 보는 중
                <button type="button" className="rounded-full bg-white/25 px-2.5 py-1 hover:bg-white/40" onClick={() => setPreview(null)}>지금 도면으로</button>
              </div>
            )}
            {editing && placing && (
              <div className="pointer-events-none absolute left-1/2 top-4 flex -translate-x-1/2 items-center gap-2 rounded-full bg-blue-600 px-4 py-1.5 text-xs font-semibold text-white shadow-lg">
                <b>{placing.label}</b> · 도면에서 끌어 크기를 정하세요 · 그냥 누르면 기본 크기 · Esc 취소
              </div>
            )}
            {/* 확대·축소 */}
            <div className="absolute bottom-4 right-4 flex items-center gap-0.5 rounded-lg border bg-card/95 p-0.5 shadow-md backdrop-blur">
              <Button type="button" variant="ghost" size="icon" className="h-7 w-7" title="축소" disabled={view.scale <= MIN_ZOOM} onClick={() => zoom(1 / 1.25)}><Minus className="h-3.5 w-3.5" /></Button>
              <button type="button" className="w-12 text-center text-xs font-bold tabular-nums" title="그린 것 전체를 가운데에 맞추기" onClick={() => setView(fitTo(doc))}>{Math.round(view.scale * 100)}%</button>
              <Button type="button" variant="ghost" size="icon" className="h-7 w-7" title="확대 (Ctrl+휠)" disabled={view.scale >= MAX_ZOOM} onClick={() => zoom(1.25)}><Plus className="h-3.5 w-3.5" /></Button>
              <Button type="button" variant="ghost" size="icon" className="h-7 w-7" title="그린 것 전체를 가운데에 맞추기" onClick={() => setView(fitTo(doc))}><Maximize className="h-3.5 w-3.5" /></Button>
            </div>
          </div>

          {/* 아래 줄: 레이어 · 범례 */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t px-3 py-2">
            <div className="flex flex-wrap items-center gap-1">
              <span className="mr-1 text-xs font-bold text-muted-foreground">레이어</span>
              {(Object.keys(PLAN_LAYERS) as PlanLayer[]).map((layer) => {
                const off = hidden.includes(layer)
                return (
                  <button
                    key={layer}
                    type="button"
                    aria-pressed={!off}
                    onClick={() => setHidden((current) => (off ? current.filter((item) => item !== layer) : [...current, layer]))}
                    className={cn('inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-semibold transition', off ? 'text-muted-foreground line-through opacity-60' : 'bg-background')}
                  >
                    {off ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}{PLAN_LAYERS[layer]}
                  </button>
                )
              })}
            </div>
            <div className="ml-auto"><Legend /></div>
          </div>
        </section>

      </div>

      {/* 보기에서 공정조·설비를 누르면 무엇인지 창으로 띄운다 */}
      <Dialog open={!!infoItem} onOpenChange={(open) => { if (!open) { setInfoId(null); setSelected([]) } }}>
        <DialogContent className={cn('max-h-[85dvh] gap-0 overflow-y-auto p-0 ', infoItem && storedIn(infoItem, doc.items).length ? 'sm:max-w-4xl' : 'sm:max-w-md', '[&>[data-slot=dialog-close]]:z-20 [&>[data-slot=dialog-close]]:text-white [&>[data-slot=dialog-close]]:hover:bg-white/10')}>
          <DialogTitle className="sr-only">{infoItem?.name || '공정 정보'}</DialogTitle>
          <PlanItemInfo
            item={infoItem}
            all={doc.items}
            floor={area.floor}
            lineNo={area.lines.find((row) => row.name === infoItem?.group)?.lineNo}
            templates={templates}
          />
        </DialogContent>
      </Dialog>

      {printing && <PlanPrint area={area} doc={doc} author={user?.displayName ?? ''} />}
    </main>
  )
}

function Legend() {
  return (
    <div className="space-y-1">
      <div className="flex flex-wrap gap-x-3 gap-y-1">
        {Object.entries(STEP_KINDS).map(([key, kind]) => (
          <span key={key} className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <span className={cn('size-3.5 rounded', kind.className)} />{kind.label}
          </span>
        ))}
        <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <span className="size-3.5 rounded bg-blue-400" />염화니켈
        </span>
      </div>
      <p className="text-[11px] text-muted-foreground">
        약칭 · NiCl 염화니켈 · {Object.entries(SHORT_NAMES).map(([full, short]) => `${short} ${full}`).join(' · ')}
      </p>
    </div>
  )
}
