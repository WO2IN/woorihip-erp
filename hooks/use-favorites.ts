'use client'

import { useSyncExternalStore } from 'react'
import { toast } from 'sonner'
import { JSON_HEADERS } from '@/lib/auth-client'
import { NAV_LINKS, type NavLink } from '@/lib/nav'

const API = '/api/favorites'
export const MAX_FAVORITES = 12

// 대시보드의 즐겨찾기 칸과 탭의 별이 같은 목록을 보도록, 목록을 한 곳(모듈)에 두고 함께 구독한다.
const EMPTY: string[] = []
let hrefs: string[] = EMPTY
let loading: Promise<boolean> | null = null
// 서버에서 목록을 한 번이라도 받아 왔는가. 받아 오기 전에 저장하면 서버의 목록을 빈 목록으로 덮어쓰게 된다.
let loaded = false
const listeners = new Set<() => void>()

const set = (next: string[]) => {
  hrefs = next
  listeners.forEach((listener) => listener())
}

// 탭 화면은 iframe 이라 목록이 따로 있다. 한 곳에서 바꾸면 나머지(대시보드 등)가 서버에서 다시 받아 오게 알린다.
const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('menu-favorites') : null
channel?.addEventListener('message', () => {
  loading = null
  void load()
})
const notifyOthers = () => channel?.postMessage('changed')

function load() {
  loading ??= fetch(API, { cache: 'no-store' })
    .then((response) => (response.ok ? response.json() : null))
    .then((body) => {
      if (!Array.isArray(body?.data)) return false
      loaded = true
      set(body.data)
      return true
    })
    .catch(() => false)
    .then((ok) => {
      if (!ok) loading = null // 실패하면 다음에 다시 불러온다
      return ok
    })
  return loading
}

/** 저장하기 전에 서버 목록을 받아 왔는지 확인한다. 못 받아 오면 저장하지 않는다. */
async function ready() {
  if (loaded) return true
  if (await load()) return true
  toast.error('즐겨찾기를 불러오지 못해 저장하지 않았습니다. 잠시 뒤 다시 해 주세요.')
  return false
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  void load()
  return () => { listeners.delete(listener) }
}

async function toggle(href: string) {
  if (!(await ready())) return
  const previous = hrefs
  if (!previous.includes(href) && previous.length >= MAX_FAVORITES) {
    toast.error(`즐겨찾기는 ${MAX_FAVORITES}개까지 둘 수 있습니다.`)
    return
  }
  set(previous.includes(href) ? previous.filter((item) => item !== href) : [...previous, href])
  const response = await fetch(API, { method: 'PUT', headers: JSON_HEADERS, body: JSON.stringify({ hrefs }) }).catch(() => null)
  if (!response?.ok) {
    set(previous)
    toast.error('즐겨찾기를 저장하지 못했습니다.')
    return
  }
  notifyOthers()
}

/** 즐겨찾기 순서를 바꾼다. next 는 바꾼 순서의 주소 목록 (화면에 보이지 않는 즐겨찾기는 뒤에 그대로 붙는다). */
async function reorder(next: string[]) {
  if (!(await ready())) return
  const previous = hrefs
  const merged = [...next, ...previous.filter((href) => !next.includes(href))]
  if (merged.length === previous.length && merged.every((href, index) => href === previous[index])) return
  set(merged)
  const response = await fetch(API, { method: 'PUT', headers: JSON_HEADERS, body: JSON.stringify({ hrefs }) }).catch(() => null)
  if (!response?.ok) {
    set(previous)
    toast.error('순서를 저장하지 못했습니다.')
    return
  }
  notifyOthers()
}

export function useFavorites() {
  const favorites = useSyncExternalStore(subscribe, () => hrefs, () => EMPTY)
  return { favorites, toggle, reorder }
}

/** 탭 주소에 해당하는 메뉴를 찾는다. 주소가 똑같은 메뉴를 먼저, 없으면 ?뒤를 뺀 주소가 같은 메뉴. */
export function navLinkFor(href: string): NavLink | undefined {
  return NAV_LINKS.find((link) => link.href === href)
    ?? NAV_LINKS.find((link) => !link.href.includes('?') && link.href === href.split('?')[0])
}
