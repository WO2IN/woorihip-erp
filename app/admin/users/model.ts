import { RoleChoice, UserRole } from '@/lib/types'
import { isUserOnline } from '@/lib/user-presence'
import { JOB_TITLES } from '@/lib/user-job-titles'

export interface UserRow {
  id: string
  username: string
  displayName: string
  role: UserRole
  floor?: 1 | 2 | 3
  status?: 'pending'
  hasSignature?: boolean
  lastSeenAt?: string | null
  jobTitle?: string | null
  duty?: 'worker' | null
  department?: string | null
  isSystem?: boolean
  createdAt: string
}

export function userInitials(name: string) {
  const trimmed = name.trim()
  if (!trimmed) return '?'
  if (/^[a-zA-Z]/.test(trimmed)) return trimmed.slice(0, 2).toUpperCase()
  return trimmed.slice(-2)
}

export function formatJoinDateLong(iso: string) {
  if (!iso) return '-'
  return new Date(iso).toLocaleDateString('ko-KR', { year: 'numeric', month: 'long', day: 'numeric' })
}

export const DISPLAY_NAME_MAX = 20

export type UserSortKey = 'name' | 'jobTitle' | 'role' | 'joined' | 'presence'
export type UserSortDir = 'asc' | 'desc'

export const USER_SORT_OPTIONS: UserSortKey[] = ['name', 'jobTitle', 'role', 'joined', 'presence']

export const USER_SORT_LABEL: Record<UserSortKey, string> = {
  name: '이름순',
  jobTitle: '직급순',
  role: '권한순',
  joined: '가입순',
  presence: '접속순',
}

/** 정렬 기준을 바꿀 때 적용할 기본 방향 */
export function preferredSortDir(key: UserSortKey): UserSortDir {
  switch (key) {
    case 'name':
      return 'asc'
    case 'jobTitle':
    case 'role':
      return 'desc'
    case 'joined':
    case 'presence':
      return 'desc'
  }
}

export const JOB_TITLE_SORT_RANK = Object.fromEntries(JOB_TITLES.map((title, index) => [title, index])) as Record<
  string,
  number
>

export function jobTitleSortRank(title: string | null | undefined) {
  const trimmed = title?.trim()
  if (!trimmed) return JOB_TITLES.length
  return JOB_TITLE_SORT_RANK[trimmed] ?? JOB_TITLES.length
}

export const ROLE_SORT_RANK: Record<UserRole, number> = {
  admin: 0,
  editor: 1,
  viewer: 2,
  guest: 3,
}

export function lastSeenSortTime(iso: string | null | undefined): number | null {
  if (!iso) return null
  const t = new Date(iso).getTime()
  return Number.isNaN(t) ? null : t
}

/** 접속순: 접속 중 맨 위 → 같은 그룹 안에서는 마지막 활동 시각. 기록 없음은 오프라인 맨 아래. */
export function compareUsersByPresence(a: UserRow, b: UserRow, dir: UserSortDir): number {
  const onlineA = isUserOnline(a.lastSeenAt)
  const onlineB = isUserOnline(b.lastSeenAt)
  if (onlineA !== onlineB) return onlineA ? -1 : 1

  const ta = lastSeenSortTime(a.lastSeenAt)
  const tb = lastSeenSortTime(b.lastSeenAt)
  if (ta === null && tb === null) {
    return a.displayName.localeCompare(b.displayName, 'ko')
  }
  if (ta === null) return 1
  if (tb === null) return -1
  const byTime = dir === 'asc' ? ta - tb : tb - ta
  return byTime || a.displayName.localeCompare(b.displayName, 'ko')
}

export function compareUsersForSort(a: UserRow, b: UserRow, sort: UserSortKey, dir: UserSortDir): number {
  const pendingA = a.status === 'pending'
  const pendingB = b.status === 'pending'
  if (pendingA !== pendingB) return pendingA ? -1 : 1

  if (sort === 'presence') return compareUsersByPresence(a, b, dir)

  let cmp = 0
  switch (sort) {
    case 'name':
      cmp = a.displayName.localeCompare(b.displayName, 'ko') || a.username.localeCompare(b.username, 'ko')
      break
    case 'jobTitle': {
      const hasA = Boolean(a.jobTitle?.trim())
      const hasB = Boolean(b.jobTitle?.trim())
      // 직급이 없는 계정은 정렬 방향과 상관없이 맨 아래
      if (hasA !== hasB) return hasA ? -1 : 1
      if (!hasA) {
        cmp = a.displayName.localeCompare(b.displayName, 'ko')
      } else {
        cmp =
          jobTitleSortRank(a.jobTitle) - jobTitleSortRank(b.jobTitle)
          || a.displayName.localeCompare(b.displayName, 'ko')
      }
      break
    }
    case 'role': {
      // 내림차순 = 높은 권한 먼저 (System→관리자→담당자→일반→게스트), 같은 권한은 높은 직급 먼저
      const rank = (user: UserRow) => (user.isSystem ? -1 : ROLE_SORT_RANK[user.role])
      const sign = dir === 'desc' ? 1 : -1
      const byRole = rank(a) - rank(b)
      if (byRole) return sign * byRole
      // 직급이 없는 계정은 같은 권한 안에서 맨 아래
      const hasA = Boolean(a.jobTitle?.trim())
      const hasB = Boolean(b.jobTitle?.trim())
      if (hasA !== hasB) return hasA ? -1 : 1
      const byTitle = hasA ? jobTitleSortRank(b.jobTitle) - jobTitleSortRank(a.jobTitle) : 0
      return sign * (byTitle || a.displayName.localeCompare(b.displayName, 'ko'))
    }
    case 'joined':
      cmp = new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
      break
    default:
      cmp = 0
  }
  return dir === 'asc' ? cmp : -cmp
}

export const ROLE_LABEL: Record<RoleChoice, string> = {
  system: 'System',
  guest: '게스트',
  viewer: '일반',
  editor: '담당자',
  admin: '관리자',
}

export const CREATE_ROLE_LABEL: Record<RoleChoice, string> = {
  system: 'System — 전체 권한',
  guest: '게스트 — 조직도만 보기',
  viewer: '일반 — 조회 및 다운로드만 가능',
  editor: '담당자 — 등록, 수정, 삭제 가능',
  admin: '관리자 — 전체 권한',
}

export const FLOOR_LABEL: Record<string, string> = {
  none: '미지정',
  '1': '1층 · 판재',
  '2': '2층 · 커넥터',
  '3': '3층 · 랙',
}

export const ROLE_COLOR: Record<RoleChoice, string> = {
  system: 'bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300',
  guest: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300',
  viewer: 'bg-muted text-muted-foreground',
  editor: 'bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300',
  admin: 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300',
}
