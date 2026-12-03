'use client'

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react'
import Link from 'next/link'
import { createPortal } from 'react-dom'
import { useRouter } from 'next/navigation'
import { Search, Star } from 'lucide-react'
import { useAuth } from '@/components/auth/auth-context'
import { Input } from '@/components/ui/input'
import { useFavorites } from '@/hooks/use-favorites'
import { chosungSearch } from '@/lib/korean'
import { canSeeNav, NAV_LINKS, type NavLink } from '@/lib/nav'
import { cn } from '@/lib/utils'

const TONES = [
  'bg-blue-100 text-blue-700 dark:bg-blue-500/20 dark:text-blue-200',
  'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-200',
  'bg-violet-100 text-violet-700 dark:bg-violet-500/20 dark:text-violet-200',
  'bg-orange-100 text-orange-700 dark:bg-orange-500/20 dark:text-orange-200',
  'bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-200',
  'bg-sky-100 text-sky-700 dark:bg-sky-500/20 dark:text-sky-200',
]

/** 아이콘 색은 메뉴마다 정해 두어서, 순서를 바꿔도 색이 따라간다 */
const toneOf = (link: NavLink) => TONES[NAV_LINKS.indexOf(link) % TONES.length]

const MAX_RESULTS = 8
/** 이 시간(ms) 동안 누르고 있으면 아이콘이 떠서 마우스를 따라다니고, 그 상태로 끌어 순서를 바꾼다 */
const HOLD_MS = 100
/** 꾹 누르기 전에 이만큼(px) 움직이면 끌기가 아니라 일반 클릭·스크롤로 본다 */
const HOLD_SLOP = 8

type Press = { href: string; pointerId: number; x: number; y: number; timer: ReturnType<typeof setTimeout>; active: boolean }

/** 대시보드 위쪽: 메뉴 검색창 + 즐겨찾기 바로가기. 즐겨찾기는 계정에 저장된다. */
export function MenuQuickAccess() {
  const { user } = useAuth()
  const router = useRouter()
  const [query, setQuery] = useState('')
  const [focused, setFocused] = useState(false)
  const [active, setActive] = useState(0)
  const { favorites, toggle: toggleFavorite, reorder } = useFavorites()
  // 끌기: draft = 끄는 동안 보여 주는 순서, ghost = 마우스를 따라다니는 아이콘 위치
  const [draft, setDraft] = useState<string[] | null>(null)
  const [ghost, setGhost] = useState<{ href: string; x: number; y: number } | null>(null)
  const draftRef = useRef<string[] | null>(null)
  const press = useRef<Press | null>(null)
  const suppressClick = useRef(false)
  const itemRefs = useRef(new Map<string, HTMLLIElement>())
  const listRef = useRef<HTMLUListElement>(null)
  const boxRef = useRef<HTMLDivElement>(null)

  const links = useMemo(() => NAV_LINKS.filter((link) => link.href !== '/' && canSeeNav(user?.role, link.minRole)), [user?.role])
  const byHref = useMemo(() => new Map(links.map((link) => [link.href, link])), [links])
  const favoriteLinks = (draft ?? favorites).map((href) => byHref.get(href)).filter((link): link is NavLink => !!link)
  const ghostLink = ghost ? byHref.get(ghost.href) : undefined

  // 순서가 바뀌면 아이콘들이 이전 자리에서 새 자리로 미끄러지듯 움직인다.
  // 자리는 스크롤과 상관없는 offsetLeft/Top 으로 재서, 다시 그려질 때 이전 자리와 비교한다.
  const orderKey = favoriteLinks.map((link) => link.href).join('|')
  const lastPlaces = useRef(new Map<string, { left: number; top: number }>())
  useLayoutEffect(() => {
    for (const [href, el] of itemRefs.current) {
      const place = { left: el.offsetLeft, top: el.offsetTop }
      const before = lastPlaces.current.get(href)
      if (before && (before.left !== place.left || before.top !== place.top)) {
        el.animate(
          [{ transform: `translate(${before.left - place.left}px, ${before.top - place.top}px)` }, { transform: 'translate(0, 0)' }],
          { duration: 220, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
        )
      }
      lastPlaces.current.set(href, place)
    }
    for (const href of lastPlaces.current.keys()) if (!itemRefs.current.has(href)) lastPlaces.current.delete(href)
  }, [orderKey])

  useEffect(() => {
    const close = (event: PointerEvent) => {
      if (boxRef.current && !boxRef.current.contains(event.target as Node)) setFocused(false)
    }
    document.addEventListener('pointerdown', close)
    return () => document.removeEventListener('pointerdown', close)
  }, [])

  function endPress(commit: boolean) {
    const current = press.current
    if (!current) return
    clearTimeout(current.timer)
    press.current = null
    if (!current.active) return
    // 끌고 난 뒤 손을 뗄 때 생기는 클릭이 바로가기를 열지 않게 한다
    suppressClick.current = true
    setTimeout(() => { suppressClick.current = false }, 0)
    const order = draftRef.current
    draftRef.current = null
    setDraft(null)
    setGhost(null)
    if (commit && order) void reorder(order)
  }

  function onPressMove(event: PointerEvent) {
    const current = press.current
    if (!current || event.pointerId !== current.pointerId) return
    if (!current.active) {
      // 꾹 누르기 전에 움직이면 끌기를 취소한다
      if (Math.hypot(event.clientX - current.x, event.clientY - current.y) > HOLD_SLOP) endPress(false)
      return
    }
    event.preventDefault()
    setGhost({ href: current.href, x: event.clientX, y: event.clientY })
    // 마우스가 다른 아이콘 위에 오면 그 자리로 끼워 넣는다
    const order = draftRef.current
    if (!order) return
    for (const [href, el] of itemRefs.current) {
      if (href === current.href) continue
      // 아이콘이 미끄러지는 중에는 화면에 보이는 위치가 계속 변하므로, 애니메이션과 상관없는 원래 자리(offset)로 판정한다.
      // 가운데 부분에 올라왔을 때만 바꿔서, 가장자리에서 서로 왔다 갔다 하지 않게 한다.
      // 목록(ul)과 같은 기준(offsetParent)으로 잰 차이를 목록의 화면 위치에 더해, 스크롤이 있어도 맞게 한다.
      const list = listRef.current
      if (!list) continue
      const listRect = list.getBoundingClientRect()
      const left = listRect.left + (el.offsetLeft - list.offsetLeft)
      const top = listRect.top + (el.offsetTop - list.offsetTop)
      const insetX = el.offsetWidth * 0.2
      const insetY = el.offsetHeight * 0.2
      if (event.clientX < left + insetX || event.clientX > left + el.offsetWidth - insetX) continue
      if (event.clientY < top + insetY || event.clientY > top + el.offsetHeight - insetY) continue
      const next = order.filter((item) => item !== current.href)
      next.splice(order.indexOf(href), 0, current.href)
      draftRef.current = next
      setDraft(next)
      break
    }
  }
  function onPressUp(event: PointerEvent) {
    if (press.current && event.pointerId === press.current.pointerId) endPress(true)
  }
  function onPressCancel(event: PointerEvent) {
    if (press.current && event.pointerId === press.current.pointerId) endPress(false)
  }

  function startPress(event: ReactPointerEvent<HTMLLIElement>, href: string) {
    if (event.button !== 0 || (event.target as Element).closest('button')) return
    endPress(false)
    const { pointerId, clientX: x, clientY: y } = event
    const timer = setTimeout(() => {
      const current = press.current
      if (!current) return
      current.active = true
      const order = favoriteLinks.map((link) => link.href)
      draftRef.current = order
      setDraft(order)
      setGhost({ href, x: current.x, y: current.y })
    }, HOLD_MS)
    press.current = { href, pointerId, x, y, timer, active: false }
  }

  // 창 이벤트는 한 번만 달고, 최신 함수를 부른다 (다시 그려질 때마다 달고 떼지 않는다)
  const pressHandlers = useRef({ move: onPressMove, up: onPressUp, cancel: onPressCancel, end: endPress })
  pressHandlers.current = { move: onPressMove, up: onPressUp, cancel: onPressCancel, end: endPress }
  useEffect(() => {
    const move = (event: PointerEvent) => pressHandlers.current.move(event)
    const up = (event: PointerEvent) => pressHandlers.current.up(event)
    const cancel = (event: PointerEvent) => pressHandlers.current.cancel(event)
    window.addEventListener('pointermove', move, { passive: false })
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', cancel)
    return () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', cancel)
      pressHandlers.current.end(false)
    }
  }, [])

  const text = query.trim()
  const results = useMemo(
    () => (text ? links.filter((link) => chosungSearch(link.label, text) || chosungSearch(link.group, text)).slice(0, MAX_RESULTS) : []),
    [links, text],
  )

  function go(link: NavLink) {
    setQuery('')
    setFocused(false)
    router.push(link.href)
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setActive((value) => Math.min(value + 1, results.length - 1))
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      setActive((value) => Math.max(value - 1, 0))
    } else if (event.key === 'Enter' && results[active]) {
      event.preventDefault()
      go(results[active])
    } else if (event.key === 'Escape') {
      setFocused(false)
    }
  }

  return (
    <section aria-label="메뉴 검색과 즐겨찾기" className="space-y-4">
      <div ref={boxRef} className="relative">
        <Search className="pointer-events-none absolute left-5 top-1/2 h-5 w-5 -translate-y-1/2 text-blue-600" />
        <Input
          value={query}
          onChange={(event) => { setQuery(event.target.value); setActive(0); setFocused(true) }}
          onFocus={() => setFocused(true)}
          onKeyDown={onKeyDown}
          placeholder="메뉴를 검색하세요 (예: 부적합, 4M, ㅂㅈㅎ)"
          aria-label="메뉴 검색"
          className="h-12 rounded-full border-2 border-blue-500 bg-card pl-14 pr-5 text-base shadow-sm focus-visible:ring-blue-500/20"
        />
        {focused && text ? (
          <ul className="absolute z-30 mt-2 w-full overflow-hidden rounded-2xl border bg-card py-1.5 shadow-lg">
            {results.length === 0 ? (
              <li className="px-5 py-3 text-sm text-muted-foreground">찾는 메뉴가 없습니다</li>
            ) : results.map((link, index) => {
              const starred = favorites.includes(link.href)
              return (
                <li key={link.href} className={cn('flex items-center', index === active && 'bg-blue-50 dark:bg-blue-950/40')}>
                  <button
                    type="button"
                    onMouseEnter={() => setActive(index)}
                    onClick={() => go(link)}
                    className="flex min-w-0 flex-1 items-baseline gap-2 px-5 py-2.5 text-left text-sm"
                  >
                    <span className="font-semibold">{link.label}</span>
                    <span className="truncate text-xs text-muted-foreground">{link.group}</span>
                  </button>
                  <button
                    type="button"
                    aria-label={starred ? `${link.label} 즐겨찾기 해제` : `${link.label} 즐겨찾기 추가`}
                    onClick={() => void toggleFavorite(link.href)}
                    className="px-4 py-2.5"
                  >
                    <Star className={cn('h-4 w-4', starred ? 'fill-amber-400 text-amber-400' : 'text-slate-300 hover:text-amber-400')} />
                  </button>
                </li>
              )
            })}
          </ul>
        ) : null}
      </div>

      {favoriteLinks.length > 0 ? (
        <ul ref={listRef} className="flex flex-wrap gap-x-3 gap-y-3 px-1">
          {favoriteLinks.map((link) => {
            const Icon = link.icon
            return (
              <li
                key={link.href}
                ref={(el) => { if (el) itemRefs.current.set(link.href, el); else itemRefs.current.delete(link.href) }}
                onPointerDown={(event) => startPress(event, link.href)}
                onClickCapture={(event) => { if (suppressClick.current) { event.preventDefault(); event.stopPropagation() } }}
                onDragStart={(event) => event.preventDefault()}
                onContextMenu={(event) => { if (press.current?.active) event.preventDefault() }}
                className={cn('group relative w-16 select-none', ghost?.href === link.href && 'opacity-30')}
              >
                <Link href={link.href} title={link.group} className="flex flex-col items-center gap-1.5 text-center">
                  <span className={cn('flex h-12 w-12 items-center justify-center rounded-2xl shadow-sm ring-1 ring-black/5 transition-transform group-hover:-translate-y-0.5', toneOf(link))}>
                    <Icon className="h-6 w-6" />
                  </span>
                  <span className="line-clamp-2 break-keep text-xs font-medium leading-tight text-slate-700 dark:text-slate-200">{link.label}</span>
                </Link>
                <button
                  type="button"
                  aria-label={`${link.label} 즐겨찾기 해제`}
                  onClick={() => void toggleFavorite(link.href)}
                  className="absolute -right-0.5 -top-1 hidden rounded-full bg-card p-1 shadow ring-1 ring-black/5 group-hover:block group-focus-within:block [@media(hover:none)]:block"
                >
                  <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                </button>
              </li>
            )
          })}
        </ul>
      ) : (
        <p className="px-2 text-xs text-muted-foreground">메뉴를 검색해서 별(★)을 누르면 여기에 바로가기로 모입니다.</p>
      )}
      {ghost && ghostLink ? createPortal(
        <div
          aria-hidden
          className="pointer-events-none fixed z-[100] flex w-16 -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-1.5 text-center"
          style={{ left: ghost.x, top: ghost.y }}
        >
          <span className={cn('flex h-12 w-12 scale-110 items-center justify-center rounded-2xl shadow-xl ring-4 ring-blue-200/70', toneOf(ghostLink))}>
            <ghostLink.icon className="h-6 w-6" />
          </span>
          <span className="line-clamp-2 break-keep text-xs font-medium leading-tight text-slate-700 dark:text-slate-200">{ghostLink.label}</span>
        </div>,
        // 대시보드 화면은 좌우로 미는 transform 안에 있어서, fixed 가 화면이 아니라 그 영역 기준이 된다. body 에 바로 붙여 마우스 위치에 맞춘다.
        document.body,
      ) : null}
    </section>
  )
}
