'use client'

import { Suspense, useEffect, useRef, useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { createPortal } from 'react-dom'
import { usePathname, useSearchParams } from 'next/navigation'
import { BarChart3, ChevronDown, GripVertical, PanelLeft, PanelLeftClose } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { GUEST_NAV, NAV, type NavItem, type NavSection, type Role } from '@/lib/nav'
import { applyNavOrder, isDefaultNavOrder, mergeVisibleOrder } from '@/lib/nav-order'
import { ScrollArea } from '@/components/ui/scroll-area'
import { useAuth } from '@/components/auth/auth-context'

const LEVELS: Record<Role, number> = { guest: 0, viewer: 1, editor: 2, admin: 3 }

const SECTION_ACCENT: Record<string, { icon: string; active: string; child: string; dot: string }> = {
  development: {
    icon: 'text-teal-600 dark:text-teal-300',
    active: 'bg-teal-500/10 text-slate-900 after:bg-teal-600 dark:bg-teal-400/15 dark:text-white dark:after:bg-teal-300',
    child: 'bg-teal-500/10 font-semibold text-teal-700 before:bg-teal-600 dark:bg-teal-400/15 dark:text-teal-200 dark:before:bg-teal-300',
    dot: 'bg-teal-600 dark:bg-teal-300',
  },
  'management-review': {
    icon: 'text-violet-600 dark:text-violet-300',
    active: 'bg-violet-500/10 text-slate-900 after:bg-violet-600 dark:bg-violet-400/15 dark:text-white dark:after:bg-violet-300',
    child: 'bg-violet-500/10 font-semibold text-violet-700 before:bg-violet-600 dark:bg-violet-400/15 dark:text-violet-200 dark:before:bg-violet-300',
    dot: 'bg-violet-600 dark:bg-violet-300',
  },
  dashboard: {
    icon: 'text-sky-600 dark:text-sky-300',
    active: 'bg-sky-500/10 text-slate-900 after:bg-sky-600 dark:bg-sky-400/15 dark:text-white dark:after:bg-sky-300',
    child: 'bg-sky-500/10 font-semibold text-sky-700 before:bg-sky-600 dark:bg-sky-400/15 dark:text-sky-200 dark:before:bg-sky-300',
    dot: 'bg-sky-600 dark:bg-sky-300',
  },
  process: {
    icon: 'text-amber-600 dark:text-amber-300',
    active: 'bg-amber-500/10 text-slate-900 after:bg-amber-500 dark:bg-amber-400/15 dark:text-white dark:after:bg-amber-300',
    child: 'bg-amber-500/10 font-semibold text-amber-800 before:bg-amber-500 dark:bg-amber-400/15 dark:text-amber-200 dark:before:bg-amber-300',
    dot: 'bg-amber-500 dark:bg-amber-300',
  },
  customer: {
    icon: 'text-indigo-600 dark:text-indigo-300',
    active: 'bg-indigo-500/10 text-slate-900 after:bg-indigo-600 dark:bg-indigo-400/15 dark:text-white dark:after:bg-indigo-300',
    child: 'bg-indigo-500/10 font-semibold text-indigo-700 before:bg-indigo-600 dark:bg-indigo-400/15 dark:text-indigo-200 dark:before:bg-indigo-300',
    dot: 'bg-indigo-600 dark:bg-indigo-300',
  },
  risk: {
    icon: 'text-red-600 dark:text-red-300',
    active: 'bg-red-500/10 text-slate-900 after:bg-red-600 dark:bg-red-400/15 dark:text-white dark:after:bg-red-300',
    child: 'bg-red-500/10 font-semibold text-red-700 before:bg-red-600 dark:bg-red-400/15 dark:text-red-200 dark:before:bg-red-300',
    dot: 'bg-red-600 dark:bg-red-300',
  },
  quality: {
    icon: 'text-emerald-600 dark:text-emerald-300',
    active: 'bg-emerald-500/10 text-slate-900 after:bg-emerald-600 dark:bg-emerald-400/15 dark:text-white dark:after:bg-emerald-300',
    child: 'bg-emerald-500/10 font-semibold text-emerald-700 before:bg-emerald-600 dark:bg-emerald-400/15 dark:text-emerald-200 dark:before:bg-emerald-300',
    dot: 'bg-emerald-600 dark:bg-emerald-300',
  },
  kpi: {
    icon: 'text-cyan-600 dark:text-cyan-300',
    active: 'bg-cyan-500/10 text-slate-900 after:bg-cyan-600 dark:bg-cyan-400/15 dark:text-white dark:after:bg-cyan-300',
    child: 'bg-cyan-500/10 font-semibold text-cyan-800 before:bg-cyan-600 dark:bg-cyan-400/15 dark:text-cyan-200 dark:before:bg-cyan-300',
    dot: 'bg-cyan-600 dark:bg-cyan-300',
  },
  shipment: {
    icon: 'text-teal-600 dark:text-teal-300',
    active: 'bg-teal-500/10 text-slate-900 after:bg-teal-600 dark:bg-teal-400/15 dark:text-white dark:after:bg-teal-300',
    child: 'bg-teal-500/10 font-semibold text-teal-800 before:bg-teal-600 dark:bg-teal-400/15 dark:text-teal-200 dark:before:bg-teal-300',
    dot: 'bg-teal-600 dark:bg-teal-300',
  },
  equipment: {
    icon: 'text-violet-600 dark:text-violet-300',
    active: 'bg-violet-500/10 text-slate-900 after:bg-violet-600 dark:bg-violet-400/15 dark:text-white dark:after:bg-violet-300',
    child: 'bg-violet-500/10 font-semibold text-violet-700 before:bg-violet-600 dark:bg-violet-400/15 dark:text-violet-200 dark:before:bg-violet-300',
    dot: 'bg-violet-600 dark:bg-violet-300',
  },
  documents: {
    icon: 'text-teal-600 dark:text-teal-300',
    active: 'bg-teal-500/10 text-slate-900 after:bg-teal-600 dark:bg-teal-400/15 dark:text-white dark:after:bg-teal-300',
    child: 'bg-teal-500/10 font-semibold text-teal-800 before:bg-teal-600 dark:bg-teal-400/15 dark:text-teal-200 dark:before:bg-teal-300',
    dot: 'bg-teal-600 dark:bg-teal-300',
  },
  organization: {
    icon: 'text-orange-600 dark:text-orange-300',
    active: 'bg-orange-500/10 text-slate-900 after:bg-orange-600 dark:bg-orange-400/15 dark:text-white dark:after:bg-orange-300',
    child: 'bg-orange-500/10 font-semibold text-orange-800 before:bg-orange-600 dark:bg-orange-400/15 dark:text-orange-200 dark:before:bg-orange-300',
    dot: 'bg-orange-600 dark:bg-orange-300',
  },
  system: {
    icon: 'text-red-700 dark:text-red-300',
    active: 'bg-red-600/10 text-slate-900 after:bg-red-700 dark:bg-red-400/15 dark:text-white dark:after:bg-red-300',
    child: 'bg-red-600/10 font-semibold text-red-800 before:bg-red-700 dark:bg-red-400/15 dark:text-red-200 dark:before:bg-red-300',
    dot: 'bg-red-700 dark:bg-red-300',
  },
}

function sectionAccent(id: string) {
  return SECTION_ACCENT[id] ?? SECTION_ACCENT.dashboard
}

function matches(href: string, pathname: string, tab: string | null) {
  const [path, query] = href.split('?')
  if (path === '/') return pathname === '/'
  if (pathname !== path && !pathname.startsWith(`${path}/`)) return false
  if (!query) return true
  return (tab ?? 'stock') === new URLSearchParams(query).get('tab')
}

function hrefsOf(items: NavItem[] | undefined): string[] {
  return (items ?? []).flatMap((item) => [...(item.href ? [item.href] : []), ...hrefsOf(item.children)])
}

const ALL_HREFS = NAV.flatMap((section) => [...(section.href ? [section.href] : []), ...hrefsOf(section.children)])

function containsActive(item: NavItem, pathname: string, tab: string | null): boolean {
  if (item.href && isActive(item.href, pathname, tab)) return true
  return item.children?.some((child) => containsActive(child, pathname, tab)) ?? false
}

function isActive(href: string | undefined, pathname: string, tab: string | null) {
  if (!href || !matches(href, pathname, tab)) return false
  const best = Math.max(...ALL_HREFS.filter((h) => matches(h, pathname, tab)).map((h) => h.split('?')[0].length))
  return href.split('?')[0].length === best
}

interface SidebarProps {
  open: boolean
  onClose: () => void
  collapsed: boolean
  setCollapsed: React.Dispatch<React.SetStateAction<boolean>>
}

export function Sidebar({ open, onClose, collapsed, setCollapsed }: SidebarProps) {
  return (
    <>
      {open && <div className="fixed inset-0 z-30 bg-black/40 lg:hidden" onClick={onClose} />}
      <aside
        className={cn(
          'no-print fixed left-0 top-0 z-[60] flex h-full flex-col overflow-visible lg:static',
          'bg-[linear-gradient(180deg,oklch(0.995_0.003_250),oklch(0.965_0.012_250))] dark:bg-[linear-gradient(180deg,oklch(0.235_0.045_255),oklch(0.175_0.035_258))] text-slate-700 dark:text-[oklch(0.86_0.02_250)]',
          'border-r border-slate-200 dark:border-white/5 transition-[width,transform] duration-300 ease-in-out',
          collapsed ? 'w-20' : 'w-72',
          open ? 'translate-x-0' : '-translate-x-full lg:translate-x-0',
        )}
      >
        <button
          onClick={onClose}
          className="absolute right-3 top-5 z-[100] flex h-8 w-8 items-center justify-center rounded-md text-slate-600 dark:text-white/70 hover:bg-slate-100 dark:hover:bg-white/10 lg:hidden"
          aria-label="메뉴 닫기"
        >
          <PanelLeftClose className="h-5 w-5" />
        </button>
        <button
          onClick={() => setCollapsed((prev) => !prev)}
          className="absolute -right-3 top-[86px] z-[100] hidden h-7 w-7 items-center justify-center rounded-full border bg-background text-foreground shadow-md hover:bg-accent lg:flex"
          aria-label={collapsed ? '사이드바 펼치기' : '사이드바 접기'}
        >
          {collapsed ? <PanelLeft className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
        </button>

        <Link
          href="/"
          onClick={onClose}
          className={cn('flex items-center gap-3 border-b border-slate-200 dark:border-white/10 py-5', collapsed ? 'justify-center px-0' : 'px-5')}
        >
<span className={cn('flex shrink-0 items-center', collapsed ? 'h-11' : 'h-14')}>
            <Image src="/new-logo.png" alt="WOORI 로고" width={1621} height={970} priority className={cn('w-auto object-contain dark:hidden', collapsed ? 'h-11' : 'h-14')} />
            <Image src="/new-logo-dark.png" alt="WOORI 로고" width={1622} height={970} priority className={cn('hidden w-auto object-contain dark:block', collapsed ? 'h-11' : 'h-14')} />
          </span>
          {!collapsed && (
            <span className="min-w-0">
              <span className="block text-[17px] font-black tracking-[0.12em] text-slate-900 dark:text-white">WOORI-HIP</span>
              <span className="block text-[11.5px] text-slate-400 dark:text-white/55">통합 업무 관리 시스템</span>
            </span>
          )}
        </Link>

        <ScrollArea className="min-h-0 flex-1 py-4">
          <Suspense fallback={<NavList collapsed={collapsed} onClose={onClose} tab={null} />}>
            <NavWithParams collapsed={collapsed} onClose={onClose} />
          </Suspense>
        </ScrollArea>

        <div className={cn('border-t border-slate-200 dark:border-white/10 py-3 text-[11px] text-slate-400 dark:text-white/40', collapsed ? 'text-center' : 'px-5')}>
          {collapsed ? 'v0.2' : 'WOORI-HIP v0.2'}
        </div>
      </aside>
    </>
  )
}

function NavWithParams(props: { collapsed: boolean; onClose: () => void }) {
  const tab = useSearchParams().get('tab')
  return <NavList {...props} tab={tab} />
}

function NavList({ collapsed, onClose, tab }: { collapsed: boolean; onClose: () => void; tab: string | null }) {
  const { user, replaceUser } = useAuth()
  const pathname = usePathname()
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({})
  // 접힌 사이드바에서 그룹을 누르면 오른쪽에 뜨는 하위 메뉴 목록
  const [flyoutId, setFlyoutId] = useState<string | null>(null)
  const [flyoutPos, setFlyoutPos] = useState<{ top: number; left: number } | null>(null)
  const buttonRefs = useRef(new Map<string, HTMLButtonElement>())
  const flyoutRef = useRef<HTMLDivElement>(null)
  const [reordering, setReordering] = useState(false)
  const [saving, setSaving] = useState(false)
  const [draft, setDraft] = useState<string[] | null>(null)
  const [dragId, setDragId] = useState<string | null>(null)
  const rowRefs = useRef(new Map<string, HTMLDivElement>())
  const [dragY, setDragY] = useState<number | null>(null)
  const dragRef = useRef<{ id: string; order: string[]; tops: number[]; height: number; grab: number } | null>(null)
  const allowed = (role?: Role) => !role || !user || LEVELS[user.role] >= LEVELS[role]
  const savedSections = user?.role === 'guest'
    ? GUEST_NAV
    : applyNavOrder(NAV.filter((section) => allowed(section.minRole)), user?.navOrder)
  const sections = draft
    ? draft.map((id) => savedSections.find((section) => section.id === id)).filter((section): section is NavSection => !!section)
    : savedSections
  const collapsible = sections.filter((section) => section.children)
  const isSectionOpen = (section: NavSection) => {
    const items = section.children?.filter((item) => allowed(item.minRole)) ?? []
    return openSections[section.label] ?? items.some((item) => containsActive(item, pathname, tab))
  }
  const anyOpen = collapsible.some(isSectionOpen)

  const flyoutSection = flyoutId ? sections.find((section) => section.id === flyoutId) : undefined

  const toggleFlyout = (id: string) => {
    if (flyoutId === id) {
      setFlyoutId(null)
      return
    }
    const rect = buttonRefs.current.get(id)?.getBoundingClientRect()
    if (!rect) return
    setFlyoutPos({ top: rect.top, left: rect.right + 10 })
    setFlyoutId(id)
  }

  useEffect(() => {
    if (!flyoutId) return
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node
      if (flyoutRef.current?.contains(target) || buttonRefs.current.get(flyoutId)?.contains(target)) return
      setFlyoutId(null)
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setFlyoutId(null)
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [flyoutId])
  const setAll = (open: boolean) => {
    setOpenSections(Object.fromEntries(collapsible.map((section) => [section.label, open])))
  }
  const saveOrder = async (order: string[] | null) => {
    if (!user || saving) return
    const previous = user.navOrder ?? null
    replaceUser({ ...user, navOrder: order })
    setSaving(true)
    try {
      const response = await fetch('/api/auth/nav-order', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ order }),
      })
      const data = await response.json().catch(() => null)
      if (!response.ok || !data?.user) {
        replaceUser({ ...user, navOrder: previous })
        toast.error(data?.error ?? '순서를 저장하지 못했습니다.')
        return
      }
      replaceUser(data.user)
    } catch {
      replaceUser({ ...user, navOrder: previous })
      toast.error('순서를 저장하지 못했습니다.')
    } finally {
      setSaving(false)
    }
  }
  const startDrag = (event: React.PointerEvent<HTMLDivElement>, id: string) => {
    if (saving || event.button !== 0) return
    event.preventDefault()
    const order = savedSections.map((section) => section.id)
    const rects = order.map((key) => rowRefs.current.get(key)?.getBoundingClientRect())
    if (rects.some((rect) => !rect)) return
    const tops = rects.map((rect) => rect!.top)
    const self = rects[order.indexOf(id)]!
    dragRef.current = { id, order, tops, height: self.height, grab: event.clientY - self.top }
    setDragY(event.clientY)
    setDragId(id)
    setDraft(order)
  }

  useEffect(() => {
    if (!dragId) return
    const move = (event: PointerEvent) => {
      const drag = dragRef.current
      if (!drag) return
      const min = drag.tops[0] + drag.grab
      const max = drag.tops[drag.tops.length - 1] + drag.grab
      const y = Math.min(max, Math.max(min, event.clientY))
      setDragY(y)
      const center = y - drag.grab + drag.height / 2
      const index = drag.tops.filter((top, i) => i > 0 && top + drag.height / 2 <= center).length
      const others = drag.order.filter((key) => key !== drag.id)
      const next = [...others.slice(0, index), drag.id, ...others.slice(index)]
      if (next.some((key, i) => key !== drag.order[i])) {
        drag.order = next
        setDraft(next)
      }
    }
    const finish = (event: PointerEvent) => {
      if (event.type === 'pointerup') move(event)
      const drag = dragRef.current
      dragRef.current = null
      setDragId(null)
      setDraft(null)
      setDragY(null)
      if (event.type === 'pointerup' && drag && drag.order.some((key, i) => key !== savedSections[i]?.id)) {
        void saveOrder(mergeVisibleOrder(user?.navOrder, drag.order))
      }
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', finish)
    window.addEventListener('pointercancel', finish)
    return () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', finish)
      window.removeEventListener('pointercancel', finish)
    }
  })

  const dragOffset = (id: string) => {
    const drag = dragRef.current
    if (!drag || drag.id !== id || dragY === null) return 0
    return dragY - drag.grab - drag.tops[drag.order.indexOf(id)]
  }

  return (
    <nav className="space-y-1 px-3">
      {!collapsed && (
        <div className="mb-2 flex items-center justify-end gap-1">
          <button
            type="button"
            onClick={() => setReordering((value) => !value)}
            className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-600 hover:bg-slate-50 hover:text-slate-900 dark:border-white/15 dark:bg-white/5 dark:text-white/70 dark:hover:bg-white/10 dark:hover:text-white"
          >
            {reordering ? '완료' : '순서'}
          </button>
          {reordering ? (
            !isDefaultNavOrder(user?.navOrder) && (
              <button
                type="button"
                onClick={() => void saveOrder(null)}
                className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-600 hover:bg-slate-50 hover:text-slate-900 dark:border-white/15 dark:bg-white/5 dark:text-white/70 dark:hover:bg-white/10 dark:hover:text-white"
              >
                기본
              </button>
            )
          ) : (
            <button
              type="button"
              onClick={() => setAll(!anyOpen)}
              className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-600 hover:bg-slate-50 hover:text-slate-900 dark:border-white/15 dark:bg-white/5 dark:text-white/70 dark:hover:bg-white/10 dark:hover:text-white"
            >
              {anyOpen ? '전체 접기' : '전체 펼치기'}
            </button>
          )}
        </div>
      )}
      {reordering && !collapsed && (
        <p className="px-2 pb-1 text-[11px] text-slate-500 dark:text-white/50">메뉴를 끌어서 순서를 바꾸세요</p>
      )}
      {sections.map((section) => {
        const Icon = section.icon
        const items = section.children?.filter((item) => allowed(item.minRole)) ?? []
        const childActive = items.some((item) => containsActive(item, pathname, tab))
        const selfActive = isActive(section.href, pathname, tab)

        const accent = sectionAccent(section.id)
        const sectionOn = selfActive || childActive
        const headerClass = cn(
          'group relative flex h-11 w-full items-center rounded-lg text-[15px] font-bold transition-colors',
          collapsed ? 'justify-center px-0' : 'px-3',
          sectionOn
            ? cn('after:absolute after:-right-3 after:top-1.5 after:h-8 after:w-[3px] after:rounded-full', accent.active)
            : 'text-slate-800 dark:text-white/90 hover:bg-slate-200 dark:hover:bg-white/10',
        )
        const iconEl = (
          <Icon className={cn('h-[18px] w-[18px] shrink-0', sectionOn ? accent.icon : 'text-slate-400 dark:text-white/55')} />
        )
        if (reordering && !collapsed) {
          return (
            <div
              key={section.id}
              ref={(node) => {
                if (node) rowRefs.current.set(section.id, node)
                else rowRefs.current.delete(section.id)
              }}
              role="button"
              aria-label={`${section.label} 끌어서 순서 바꾸기`}
              draggable={false}
              onDragStart={(event) => event.preventDefault()}
              onPointerDown={(event) => startDrag(event, section.id)}
              style={dragId === section.id ? { transform: `translateY(${dragOffset(section.id)}px)` } : undefined}
              className={cn(
                headerClass,
                'cursor-grab touch-none select-none border border-dashed border-slate-300 bg-white/60 dark:border-white/15 dark:bg-white/5',
                dragId === section.id && 'z-20 scale-[1.03] cursor-grabbing border-solid border-[oklch(0.52_0.19_258)] bg-white shadow-xl transition-none dark:bg-[oklch(0.3_0.05_255)]',
                saving && 'cursor-wait opacity-60',
              )}
            >
              {iconEl}
              <span className="ml-3 truncate">{section.label}</span>
              <GripVertical className="ml-auto h-4 w-4 text-slate-400 dark:text-white/40" />
            </div>
          )
        }

        if (!section.children) {
          return (
            <Link key={section.id} href={section.href ?? '/'} onClick={onClose} className={headerClass} title={collapsed ? section.label : undefined}>
              {iconEl}
              {!collapsed && <span className="ml-3">{section.label}</span>}
              {!collapsed && section.testing && (
                <span className="ml-2 shrink-0 rounded-full bg-sky-100 px-1.5 py-px text-[10px] font-semibold text-sky-700 dark:bg-sky-400/15 dark:text-sky-300">개발 중</span>
              )}
            </Link>
          )
        }

        const expanded = !collapsed && isSectionOpen(section)

        return (
          <div key={section.id}>
            <button
              type="button"
              ref={(node) => {
                if (node) buttonRefs.current.set(section.id, node)
                else buttonRefs.current.delete(section.id)
              }}
              aria-expanded={collapsed ? flyoutId === section.id : expanded}
              aria-haspopup={collapsed ? 'menu' : undefined}
              title={collapsed ? section.label : undefined}
              onClick={() => {
                if (collapsed) {
                  toggleFlyout(section.id)
                } else {
                  setOpenSections((prev) => ({ ...prev, [section.label]: !expanded }))
                }
              }}
              className={headerClass}
            >
              {iconEl}
              {!collapsed && (
                <>
                  <span className="ml-3">{section.label}</span>
                  {section.testing && (
                    <span className="ml-auto shrink-0 rounded-full bg-sky-100 px-1.5 py-px text-[10px] font-semibold text-sky-700 dark:bg-sky-400/15 dark:text-sky-300">개발 중</span>
                  )}
                  <span className={cn('flex h-5 min-w-5 items-center justify-center rounded-full border border-slate-300 dark:border-white/15 px-1.5 text-[11px] font-semibold text-slate-600 dark:text-white/75', section.testing ? 'ml-2' : 'ml-auto')}>
                    {items.length}
                  </span>
                  <ChevronDown className={cn('h-4 w-4 text-slate-400 dark:text-white/40 transition-transform', 'ml-2', !expanded && '-rotate-90')} />
                </>
              )}
            </button>
            {expanded && (
              <div className="mb-2 ml-[22px] space-y-px border-l border-slate-200 dark:border-white/10 pl-3">
                {items.map((item) => item.children?.length ? (
                  <div key={item.label} className="my-1 rounded-lg bg-slate-200/70 px-2 py-1.5 dark:bg-white/[0.06]">
                    <div className="flex h-8 items-center gap-2 px-1 text-[14px] font-semibold text-slate-900 dark:text-white">
                      <BarChart3 className="h-3.5 w-3.5 shrink-0 text-slate-500 dark:text-white/70" />
                      <span className="truncate">{item.label}</span>
                      {item.testing && (
                        <span className="ml-auto shrink-0 rounded-full bg-sky-100 px-1.5 py-px text-[10px] font-semibold text-sky-700 dark:bg-sky-400/15 dark:text-sky-300">개발 중</span>
                      )}
                    </div>
                    <div className="mt-0.5 space-y-px">
                      {item.children.filter((child) => allowed(child.minRole)).map((child) => {
                        const active = isActive(child.href, pathname, tab)
                        return (
                          <Link
                            key={child.href}
                            href={child.href ?? '#'}
                            onClick={onClose}
                            className={cn(
                              'flex h-8 items-center gap-2 rounded-md px-1.5 text-[13.5px] transition-colors',
                              active
                                ? cn('bg-white dark:bg-white/10', accent.child)
                                : 'text-slate-700 hover:bg-slate-200/80 hover:text-slate-950 dark:text-white/80 dark:hover:bg-white/10 dark:hover:text-white',
                            )}
                          >
                            <span className={cn('h-1 w-1 shrink-0 rounded-full', active ? accent.dot : 'bg-slate-400 dark:bg-white/45')} />
                            <span className="truncate">{child.label}</span>
                          </Link>
                        )
                      })}
                    </div>
                  </div>
                ) : (
                  <Link
                    key={item.label}
                    href={item.href ?? '#'}
                    onClick={onClose}
                    className={cn(
                      'relative flex min-h-9 items-center gap-2 rounded-md px-3 py-1.5 text-[15px] leading-snug transition-colors',
                      isActive(item.href, pathname, tab)
                        ? cn('before:absolute before:-left-[13px] before:top-1/2 before:h-5 before:w-[2px] before:-translate-y-1/2', accent.child)
                        : item.soon
                          ? 'text-slate-700 dark:text-white/70 hover:bg-slate-200 dark:hover:bg-white/10'
                          : 'text-slate-800 dark:text-white/90 hover:bg-slate-200 dark:hover:bg-white/10 hover:text-slate-950 dark:hover:text-white',
                    )}
                  >
                    <span className="min-w-0 flex-1 whitespace-nowrap">{item.label}</span>
                    {item.soon && (
                      <span className="shrink-0 rounded bg-amber-100 px-1.5 py-px text-[10px] font-semibold text-amber-700 dark:bg-white/5 dark:text-white/40">예정</span>
                    )}
                    {item.testing && (
                      <span className="shrink-0 rounded bg-sky-100 px-1.5 py-px text-[10px] font-semibold text-sky-700 dark:bg-sky-400/10 dark:text-sky-300">개발 중</span>
                    )}
                  </Link>
                ))}
              </div>
            )}
          </div>
        )
      })}
      {collapsed && flyoutSection && flyoutPos && createPortal(
        <CollapsedFlyout
          section={flyoutSection}
          items={flyoutSection.children?.filter((item) => allowed(item.minRole)) ?? []}
          allowed={allowed}
          pos={flyoutPos}
          pathname={pathname}
          tab={tab}
          accent={sectionAccent(flyoutSection.id)}
          panelRef={flyoutRef}
          onNavigate={() => {
            setFlyoutId(null)
            onClose()
          }}
        />,
        document.body,
      )}
    </nav>
  )
}

function CollapsedFlyout({
  section,
  items,
  allowed,
  pos,
  pathname,
  tab,
  accent,
  panelRef,
  onNavigate,
}: {
  section: NavSection
  items: NavItem[]
  allowed: (role?: Role) => boolean
  pos: { top: number; left: number }
  pathname: string
  tab: string | null
  accent: { icon: string; child: string; dot: string }
  panelRef: React.RefObject<HTMLDivElement | null>
  onNavigate: () => void
}) {
  const Icon = section.icon
  return (
    <div
      ref={panelRef}
      role="menu"
      aria-label={section.label}
      style={{ top: pos.top, left: pos.left, maxHeight: `calc(100vh - ${pos.top + 16}px)` }}
      className="fixed z-[70] w-64 overflow-y-auto rounded-xl border border-slate-200 bg-white p-2 shadow-2xl dark:border-white/10 dark:bg-[oklch(0.25_0.04_255)]"
    >
      <div className="flex h-9 items-center gap-2 px-2 text-[15px] font-bold text-slate-900 dark:text-white">
        <Icon className={cn('h-[18px] w-[18px] shrink-0', accent.icon)} />
        <span className="truncate">{section.label}</span>
      </div>
      <div className="my-1 h-px bg-slate-200 dark:bg-white/10" />
      <div className="space-y-1">
        {items.map((item) =>
          item.children?.length ? (
            <div key={item.label} className="rounded-lg bg-slate-100/80 px-1.5 py-1.5 dark:bg-white/[0.06]">
              <div className="flex h-7 items-center gap-2 px-1 text-[13.5px] font-semibold text-slate-900 dark:text-white">
                <BarChart3 className="h-3.5 w-3.5 shrink-0 text-slate-500 dark:text-white/70" />
                <span className="truncate">{item.label}</span>
                {item.testing && (
                  <span className="ml-auto shrink-0 rounded-full bg-sky-100 px-1.5 py-px text-[10px] font-semibold text-sky-700 dark:bg-sky-400/15 dark:text-sky-300">개발 중</span>
                )}
              </div>
              <div className="space-y-px">
                {item.children.filter((child) => allowed(child.minRole)).map((child) => {
                  const active = isActive(child.href, pathname, tab)
                  return (
                    <Link
                      key={child.href}
                      href={child.href ?? '#'}
                      onClick={onNavigate}
                      role="menuitem"
                      className={cn(
                        'flex h-8 items-center gap-2 rounded-md px-1.5 text-[13.5px] transition-colors',
                        active
                          ? cn('bg-white dark:bg-white/10', accent.child)
                          : 'text-slate-700 hover:bg-slate-200 hover:text-slate-950 dark:text-white/80 dark:hover:bg-white/10 dark:hover:text-white',
                      )}
                    >
                      <span className={cn('h-1 w-1 shrink-0 rounded-full', active ? accent.dot : 'bg-slate-400 dark:bg-white/45')} />
                      <span className="truncate">{child.label}</span>
                    </Link>
                  )
                })}
              </div>
            </div>
          ) : (
            <Link
              key={item.label}
              href={item.href ?? '#'}
              onClick={onNavigate}
              role="menuitem"
              className={cn(
                'flex min-h-9 items-center gap-2 rounded-md px-2.5 py-1.5 text-[14.5px] leading-snug transition-colors',
                isActive(item.href, pathname, tab)
                  ? accent.child
                  : item.soon
                    ? 'text-slate-700 hover:bg-slate-200 dark:text-white/70 dark:hover:bg-white/10'
                    : 'text-slate-800 hover:bg-slate-200 hover:text-slate-950 dark:text-white/90 dark:hover:bg-white/10 dark:hover:text-white',
              )}
            >
              <span className="min-w-0 flex-1 whitespace-nowrap">{item.label}</span>
              {item.soon && (
                <span className="shrink-0 rounded bg-amber-100 px-1.5 py-px text-[10px] font-semibold text-amber-700 dark:bg-white/5 dark:text-white/40">예정</span>
              )}
              {item.testing && (
                <span className="shrink-0 rounded bg-sky-100 px-1.5 py-px text-[10px] font-semibold text-sky-700 dark:bg-sky-400/10 dark:text-sky-300">개발 중</span>
              )}
            </Link>
          ),
        )}
      </div>
    </div>
  )
}
