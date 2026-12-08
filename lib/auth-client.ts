'use client'

import { SessionUser } from './types'

const SESSION_KEY = 'wms_session'

export function getSession(): SessionUser | null {
  if (typeof window === 'undefined') return null

  try {
    const raw = localStorage.getItem(SESSION_KEY)

    if (!raw) return null

    return JSON.parse(raw) as SessionUser
  } catch {
    return null
  }
}

export function setSession(user: SessionUser): void {
  localStorage.setItem(
    SESSION_KEY,
    JSON.stringify(user)
  )
}

export function clearSession(): void {
  localStorage.removeItem(SESSION_KEY)
}

export const JSON_HEADERS = { 'Content-Type': 'application/json' }

/**
 * JSON API 호출. 실패하면 서버가 준 error 문구(없으면 fallback)로 Error 를 던진다.
 * 호출하는 쪽은 try/catch 에서 toast.error(error.message) 만 하면 된다.
 */
export async function apiRequest<T = unknown>(url: string, init: RequestInit | undefined, fallbackError: string): Promise<T> {
  const response = await fetch(url, init)
  const result = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(result.error || fallbackError)
  return result as T
}
