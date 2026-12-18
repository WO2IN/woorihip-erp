import type { UserRole } from '@/lib/types'

type Actor = { role: UserRole; floor?: 1 | 2 | 3 | null } | null | undefined

/** 관리자와 층이 없는 계정은 전 층. 그 외에는 지정된 층만 조작한다. */
export function homeFloor(user: Actor): 1 | 2 | 3 | null {
  if (!user || user.role === 'admin' || user.floor == null) return null
  return user.floor
}

export function canOperateFloor(user: Actor, floor: number | string | null | undefined): boolean {
  if (!user || user.role === 'viewer' || user.role === 'guest') return false
  const home = homeFloor(user)
  if (home == null) return true
  return String(home) === String(floor ?? '')
}

/** 액분석 기록시트는 연구소 담당자만 쓴다. 관리자는 제한 없음. */
export function canWriteLiquidSheet(user: { role: UserRole; department?: string } | null | undefined) {
  return user?.role === 'admin' || (user?.role === 'editor' && user.department === '연구소')
}
