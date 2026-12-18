'use client'

import { createContext, useCallback, useContext, useMemo, useRef, useState, type DragEvent, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { House, ListX, X } from 'lucide-react'
import { cn } from '@/lib/utils'

/** 현재 라우트 화면(children)을 나타내는 탭 id */
export const MAIN_TAB = 'main'

export type FrameTab = {
  /** 탭 id = 열린 주소 (같은 주소는 한 탭으로만 연다) */
  id: string
  href: string
  title: string
}

type TabsValue = {
  frames: FrameTab[]
  /** 탭 줄에서 현재 화면(MAIN_TAB) 탭이 frames 사이 몇 번째에 있는지 */
  mainPos: number
  activeId: string
  openTab: (href: string, title: string) => void
  activate: (id: string) => void
  close: (id: string) => void
  closeAll: () => void
  /** 드래그로 탭 순서 바꾸기: fromId 탭을 toId 탭 자리로 옮긴다. pinMain 이면 현재 화면 탭은 맨 앞에 둔다. */
  move: (fromId: string, toId: string, pinMain?: boolean) => void
  /** 현재 화면 탭을 frames 로 내리고(자리 유지) 첫 자리로 보낸다. 대시보드로 갈 때 쓴다. */
  stashMain: (href: string, title: string) => void
}

const TabsContext = createContext<TabsValue | null>(null)

/**
 * 같은 화면인지 비교하려고 주소를 다듬는다: 탭 화면 표시(tabmode)를 떼고, 끝의 '/'와 비어 있는 '?'를 없앤다.
 * 이렇게 하지 않으면 '/checksheets' 와 '/checksheets/' 가 서로 다른 탭으로 열려 같은 화면이 두 번 보인다.
 */
export function normalizeHref(href: string) {
  const [path, query = ''] = href.split('?')
  const params = new URLSearchParams(query)
  params.delete('tabmode')
  const rest = params.toString()
  const trimmed = path.length > 1 ? path.replace(/\/+$/, '') : path
  return rest ? `${trimmed}?${rest}` : trimmed
}

/**
 * 한 탭으로 합칠 같은 화면인지. 주소가 같거나, 경로가 같고 한쪽에 ?tab= 같은 뒤 조건이 없으면 같은 화면이다.
 * (메뉴의 '/shipment' 와 화면 안에서 바뀐 '/shipment?tab=flow' 가 '재고 관리' 탭 두 개로 남지 않게)
 */
export function samePage(a: string, b: string) {
  const left = normalizeHref(a)
  const right = normalizeHref(b)
  return left === right || left === right.split('?')[0] || right === left.split('?')[0]
}

export function TabsProvider({ children }: { children: ReactNode }) {
  const [frames, setFrames] = useState<FrameTab[]>([])
  const [mainPos, setMainPos] = useState(0)
  const [activeId, setActiveId] = useState(MAIN_TAB)

  const openTab = useCallback((rawHref: string, title: string) => {
    const href = normalizeHref(rawHref)
    const open = frames.find((frame) => frame.id === href) ?? frames.find((frame) => samePage(frame.id, href))
    if (!open) setFrames([...frames, { id: href, href, title: title || href }])
    setActiveId(open?.id ?? href)
  }, [frames])

  const activate = useCallback((id: string) => setActiveId(id), [])

  const close = useCallback((id: string) => {
    const index = frames.findIndex((frame) => frame.id === id)
    if (index === -1) return
    setFrames(frames.filter((frame) => frame.id !== id))
    if (index < mainPos) setMainPos(mainPos - 1)
    setActiveId((current) => (current === id ? MAIN_TAB : current))
  }, [frames, mainPos])

  const closeAll = useCallback(() => {
    setFrames([])
    setMainPos(0)
    setActiveId(MAIN_TAB)
  }, [])

  const move = useCallback((fromId: string, toId: string, pinMain = false) => {
    if (fromId === toId) return
    const order = frames.map((frame) => frame.id)
    order.splice(pinMain ? 0 : mainPos, 0, MAIN_TAB)
    const from = order.indexOf(fromId)
    const to = order.indexOf(toId)
    if (from === -1 || to === -1) return
    order.splice(to, 0, ...order.splice(from, 1))
    const byId = new Map(frames.map((frame) => [frame.id, frame]))
    setFrames(order.filter((id) => id !== MAIN_TAB).map((id) => byId.get(id)!))
    setMainPos(order.indexOf(MAIN_TAB))
  }, [frames, mainPos])

  const stashMain = useCallback((rawHref: string, title: string) => {
    const href = normalizeHref(rawHref)
    if (!frames.some((frame) => samePage(frame.id, href))) {
      const next = [...frames]
      next.splice(mainPos, 0, { id: href, href, title: title || href })
      setFrames(next)
    }
    setMainPos(0)
  }, [frames, mainPos])

  const value = useMemo(
    () => ({ frames, mainPos, activeId, openTab, activate, close, closeAll, move, stashMain }),
    [frames, mainPos, activeId, openTab, activate, close, closeAll, move, stashMain],
  )
  return <TabsContext.Provider value={value}>{children}</TabsContext.Provider>
}

export function useTabs() {
  const value = useContext(TabsContext)
  if (!value) throw new Error('useTabs must be used inside TabsProvider')
  return value
}

/** 메뉴 제목 끝에 붙은 '개발 중' 표시를 떼어 내서, 탭에서는 따로 뱃지로 그린다. */
function splitTitle(title: string) {
  const match = title.match(/^(.*?)\s*개발\s*중$/)
  if (match && match[1].trim()) return { label: match[1].trim(), dev: true }
  return { label: title, dev: false }
}

// Tailwind 는 클래스 이름을 문자열 그대로 찾으므로, 조각을 이어 붙이지 않고 전체 문자열을 적는다.
const TAB_BASE =
  'group relative flex max-w-[260px] shrink-0 items-center gap-2 rounded-t-xl border border-b-0 px-4 py-2 text-sm font-semibold transition-all duration-150 [&_button]:cursor-pointer'
const TAB_ACTIVE =
  'z-10 border-transparent bg-card text-foreground shadow-[0_-3px_8px_-4px_rgba(15,23,42,0.25)] before:absolute before:-left-2 before:bottom-0 before:h-2 before:w-2 before:bg-[radial-gradient(circle_at_0_0,transparent_7px,var(--card)_7.5px)] after:absolute after:-right-2 after:bottom-0 after:h-2 after:w-2 after:bg-[radial-gradient(circle_at_100%_0,transparent_7px,var(--card)_7.5px)]'
const TAB_IDLE =
  'border-slate-300/60 bg-slate-200/60 text-slate-600 hover:bg-slate-200 hover:text-slate-900 dark:border-white/10 dark:bg-white/5 dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-white'

/** 상단 탭 줄. 첫 탭은 현재 화면, 그 뒤는 메뉴에서 연 화면들이다. */
export function TabBar({ mainLabel, mainHome = false }: { mainLabel: string; mainHome?: boolean }) {
  const { frames, mainPos, activeId, activate, close, closeAll, move, stashMain } = useTabs()
  const router = useRouter()
  const dragId = useRef<string | null>(null)
  const [dragging, setDragging] = useState<string | null>(null)

  // 홈 화면이면 현재 화면 탭(🏠)은 맨 앞에 고정하고, 아니면 frames 사이 mainPos 자리에 끼워 그린다.
  const pos = mainHome ? 0 : mainPos
  const order = [...frames.slice(0, pos).map((frame) => frame.id), MAIN_TAB, ...frames.slice(pos).map((frame) => frame.id)]

  // 탭을 잡아 끌면, 다른 탭의 가운데를 넘을 때 그 자리로 옮겨 보여 준다. (가운데 기준이라 너비가 다른 탭끼리 떨리지 않는다)
  const dragProps = (id: string) => ({
    draggable: true,
    onDragStart: (event: DragEvent) => {
      dragId.current = id
      setDragging(id)
      event.dataTransfer.effectAllowed = 'move'
    },
    onDragOver: (event: DragEvent) => {
      if (!dragId.current) return
      event.preventDefault()
      const from = order.indexOf(dragId.current)
      const to = order.indexOf(id)
      if (from === -1 || from === to || (mainHome && id === MAIN_TAB)) return
      const rect = event.currentTarget.getBoundingClientRect()
      const middle = rect.left + rect.width / 2
      if (from < to ? event.clientX > middle : event.clientX < middle) move(dragId.current, id, mainHome)
    },
    onDrop: (event: DragEvent) => event.preventDefault(),
    onDragEnd: () => {
      dragId.current = null
      setDragging(null)
    },
  })

  const tabClass = (active: boolean) => cn(TAB_BASE, active ? TAB_ACTIVE : TAB_IDLE)
  const closeButtonClass = (active: boolean) => cn(
    'flex h-5 w-5 shrink-0 items-center justify-center rounded-full',
    active ? 'text-muted-foreground hover:bg-muted hover:text-foreground' : 'text-slate-500 hover:bg-slate-200/80 hover:text-slate-900',
  )

  // 현재 화면 탭은 주소창의 화면이라 없앨 수 없다. 닫으면 옆 탭을 그 자리로 올리고, 남은 탭이 없으면 대시보드로 간다.
  function closeMain() {
    const next = frames[mainPos] ?? frames[mainPos - 1]
    if (next) {
      close(next.id)
      router.push(next.href)
    } else {
      router.push('/')
    }
    activate(MAIN_TAB)
  }

  // 홈 탭은 항상 맨 앞에 둔다. 지금 화면이 대시보드가 아니면, 그 화면을 탭으로 남겨 두고 대시보드로 간다.
  function goHome() {
    const here = `${window.location.pathname}${window.location.search}`
    stashMain(here, mainLabel)
    router.push('/')
    activate(MAIN_TAB)
  }

  // 닫을 탭이 두 개 이상일 때만 '전체 닫기'를 보여 준다. 닫고 나면 대시보드만 남는다.
  const closableCount = frames.length + (mainHome ? 0 : 1)
  function closeEverything() {
    closeAll()
    if (!mainHome) router.push('/')
  }

  return (
    <div className="app-tabbar no-print flex shrink-0 items-end gap-1 overflow-x-auto overflow-y-hidden border-b border-slate-400/70 bg-background px-3 pt-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {!mainHome && (
        // 탭 어디를 눌러도 홈으로 간다 (아이콘 버튼만 눌리면 가장자리가 안 눌린다)
        <div className={cn(tabClass(false), 'cursor-pointer')} onClick={goHome}>
          <button type="button" onClick={(event) => { event.stopPropagation(); goHome() }} className="flex h-5 items-center justify-center" title="대시보드" aria-label="대시보드">
            <House className="h-4 w-4" />
          </button>
        </div>
      )}
      {order.map((id) => {
        if (id === MAIN_TAB) return (
        <div
          key={MAIN_TAB}
          {...(mainHome ? {} : dragProps(MAIN_TAB))}
          // 탭 여백을 눌러도 열린다
          onClick={() => activate(MAIN_TAB)}
          className={cn(tabClass(activeId === MAIN_TAB), dragging === MAIN_TAB && 'opacity-50', 'cursor-pointer')}
        >
          <button
            type="button"
            onClick={(event) => { event.stopPropagation(); activate(MAIN_TAB) }}
            className={cn('min-w-0 text-left', mainHome ? 'flex h-5 items-center justify-center' : 'truncate')}
            title={mainLabel}
            aria-label={mainHome ? mainLabel : undefined}
          >
            {mainHome ? <House className="h-4 w-4" /> : mainLabel}
          </button>
          {!mainHome && (
            <button type="button" onClick={(event) => { event.stopPropagation(); closeMain() }} aria-label={`${mainLabel} 탭 닫기`} className={closeButtonClass(activeId === MAIN_TAB)}>
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
        )
        const frame = frames.find((item) => item.id === id)!
        const { label, dev } = splitTitle(frame.title)
        return (
          <div key={frame.id} {...dragProps(frame.id)} onClick={() => activate(frame.id)} className={cn(tabClass(activeId === frame.id), dragging === frame.id && 'opacity-50', 'cursor-pointer')}>
            <button type="button" onClick={(event) => { event.stopPropagation(); activate(frame.id) }} className="flex min-w-0 items-center gap-1.5 text-left" title={frame.title}>
              <span className="truncate">{label}</span>
              {dev && (
                <span className="shrink-0 rounded-full border border-sky-200 bg-sky-100 px-1.5 py-px text-[10px] font-semibold leading-4 text-sky-700 dark:border-sky-400/20 dark:bg-sky-400/15 dark:text-sky-300">
                  개발 중
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={(event) => { event.stopPropagation(); close(frame.id) }}
              aria-label={`${frame.title} 탭 닫기`}
              className={closeButtonClass(activeId === frame.id)}
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )
      })}
      {closableCount >= 2 && (
        // 탭이 많아 옆으로 넘쳐도 오른쪽 끝에 남는다
        <button
          type="button"
          onClick={closeEverything}
          title="전체 닫기"
          aria-label="전체 닫기"
          className="sticky right-0 z-20 mb-1 ml-auto flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg bg-background text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <ListX className="h-4 w-4" />
        </button>
      )}
    </div>
  )
}

/** 탭으로 여는 주소에 tabmode=1 을 붙여, 그 화면이 메뉴·머리글 없이 보이게 한다. */
export function withTabMode(href: string) {
  return `${href}${href.includes('?') ? '&' : '?'}tabmode=1`
}
