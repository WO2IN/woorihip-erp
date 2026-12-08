'use client'

import { useCallback, useEffect, useSyncExternalStore } from 'react'

export const SECRET_TOGGLE_CODE = 'woorihip'

const IGNORED_TARGETS = 'input, textarea, select, [contenteditable="true"]'
const RESET_MS = 1500

/**
 * 켜고 끈 상태는 sessionStorage 에 두어 다른 페이지로 옮겨도 유지된다. (브라우저 탭을 닫으면 꺼진다)
 * 한 페이지에서 여러 곳이 이 훅을 써도 같은 상태를 보고, 한 번 타이핑에 한 번만 바뀐다.
 */
const storageKey = (code: string) => `secret-toggle:${code}`
const subscribers = new Set<() => void>()
const buffers = new Map<string, string>()
const timers = new Map<string, ReturnType<typeof setTimeout>>()
// 같은 키 입력을 여러 훅의 리스너가 받아도 코드마다 한 번만 센다.
const seen = new Map<string, WeakSet<KeyboardEvent>>()

function read(code: string) {
  try {
    return sessionStorage.getItem(storageKey(code)) === '1'
  } catch {
    return false
  }
}

function write(code: string, open: boolean) {
  try {
    if (open) sessionStorage.setItem(storageKey(code), '1')
    else sessionStorage.removeItem(storageKey(code))
  } catch {
    // 저장소를 못 쓰면 상태만 바뀌지 않는다.
  }
  subscribers.forEach((notify) => notify())
}

function subscribe(notify: () => void) {
  subscribers.add(notify)
  return () => {
    subscribers.delete(notify)
  }
}

/** 입력창 밖에서 `code`를 타이핑하면 on/off가 토글된다. */
export function useSecretToggle(code: string = SECRET_TOGGLE_CODE) {
  const open = useSyncExternalStore(subscribe, () => read(code), () => false)

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const counted = seen.get(code) ?? new WeakSet<KeyboardEvent>()
      seen.set(code, counted)
      if (counted.has(event)) return
      counted.add(event)
      if (event.ctrlKey || event.metaKey || event.altKey) return
      if (event.target instanceof Element && event.target.matches(IGNORED_TARGETS)) return
      if (!event.key) return
      const buffer = `${buffers.get(code) ?? ''}${event.key.toLowerCase()}`.slice(-code.length)
      buffers.set(code, buffer === code ? '' : buffer)
      if (buffer === code) write(code, !read(code))
      clearTimeout(timers.get(code))
      timers.set(code, setTimeout(() => buffers.set(code, ''), RESET_MS))
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [code])

  const setOpen = useCallback((value: boolean | ((current: boolean) => boolean)) => {
    write(code, typeof value === 'function' ? value(read(code)) : value)
  }, [code])

  return [open, setOpen] as const
}
