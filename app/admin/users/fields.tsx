'use client'

import { ShieldCheck, Eye, Pencil, Clock, Crown, Globe, Wrench } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { useAuth } from '@/components/auth/auth-context'
import { RoleChoice } from '@/lib/types'
import { cn } from '@/lib/utils'
import { formatLastSeenLabel, isUserOnline } from '@/lib/user-presence'
import { JOB_TITLES_MENU, jobTitleHasCrown } from '@/lib/user-job-titles'
import { userInitials, ROLE_LABEL, CREATE_ROLE_LABEL, FLOOR_LABEL, ROLE_COLOR } from './model'
import { FilterSelect } from '@/components/shared/list-filters'

export const ROLE_ICON: Record<RoleChoice, React.ReactNode> = {
  system: <Wrench className="w-3 h-3" />,
  guest: <Globe className="w-3 h-3" />,
  viewer: <Eye className="w-3 h-3" />,
  editor: <Pencil className="w-3 h-3" />,
  admin: <ShieldCheck className="w-3 h-3" />,
}

export const SELECT_MENU_TRIGGER =
  'inline-flex h-9 w-full items-center justify-between gap-2 rounded-lg border border-input bg-background px-2.5 text-sm font-normal shadow-none outline-none hover:bg-muted/50 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50'

export const ROLE_OPTIONS: { value: RoleChoice; hint: string }[] = [
  { value: 'guest', hint: '조직도만 보기' },
  { value: 'viewer', hint: '조회 및 다운로드만' },
  { value: 'editor', hint: '등록, 수정, 삭제' },
  { value: 'admin', hint: '전체 권한' },
  { value: 'system', hint: '전체 권한' },
]

export const FLOOR_OPTIONS = ['1', '2', '3'] as const

export function JobTitleLabel({ title, className }: { title: string; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-1.5', className)}>
      <span>{title}</span>
      {jobTitleHasCrown(title) ? (
        <Crown className="h-3.5 w-3.5 shrink-0 text-amber-500 dark:text-amber-400" aria-hidden />
      ) : null}
    </span>
  )
}

export function JobTitleSelect({
  value,
  onChange,
  triggerClassName,
}: {
  value: string
  onChange: (next: string) => void
  triggerClassName?: string
}) {
  const trimmed = value.trim()
  const label = '미지정'
  return (
    <FilterSelect
      compact
      search
      label="직급"
      className={cn(SELECT_MENU_TRIGGER, triggerClassName)}
      value={trimmed}
      options={['', ...JOB_TITLES_MENU, ...(trimmed && !(JOB_TITLES_MENU as readonly string[]).includes(trimmed) ? [trimmed] : [])]}
      format={(title) => title || label}
      onChange={onChange}
    />
  )
}

export function DepartmentSelect({
  value,
  departments,
  onChange,
}: {
  value: string
  departments: string[]
  onChange: (next: string) => void
}) {
  return (
    <FilterSelect
      compact
      label="부서"
      className={SELECT_MENU_TRIGGER}
      value={value}
      options={['', ...departments, ...(value && !departments.includes(value) ? [value] : [])]}
      format={(name) => name || '미지정'}
      onChange={onChange}
    />
  )
}

export function FloorSelect({
  value,
  onChange,
}: {
  value: string
  onChange: (next: string) => void
}) {
  return (
    <FilterSelect
      compact
      label="층"
      className={SELECT_MENU_TRIGGER}
      value={value}
      options={['', ...FLOOR_OPTIONS]}
      format={(floor) => (floor ? FLOOR_LABEL[floor] ?? '미지정' : '미지정')}
      onChange={onChange}
    />
  )
}

export function RoleSelect({
  value,
  onChange,
  triggerDetail = false,
}: {
  value: RoleChoice
  onChange: (next: RoleChoice) => void
  /** 사용자 추가 등에서 트리거에 설명 포함 */
  triggerDetail?: boolean
}) {
  const { user } = useAuth()
  const options = ROLE_OPTIONS.map((option) => option.value).filter((role) => role !== 'system' || user?.isSystem)
  return (
    <FilterSelect
      compact
      label="권한"
      className={SELECT_MENU_TRIGGER}
      value={value}
      options={options}
      format={(role) => (triggerDetail ? CREATE_ROLE_LABEL[role as RoleChoice] : ROLE_LABEL[role as RoleChoice])}
      onChange={(role) => onChange(role as RoleChoice)}
    />
  )
}

export function RoleBadge({ role }: { role: RoleChoice }) {
  return (
    <span
      className={cn(
        'inline-flex w-[5.75rem] items-center justify-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium',
        ROLE_COLOR[role],
      )}
    >
      {ROLE_ICON[role]}
      {ROLE_LABEL[role]}
    </span>
  )
}

export function UserAvatar({ name, pending }: { name: string; pending?: boolean }) {
  return (
    <div
      className={cn(
        'flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-sm font-semibold',
        pending
          ? 'bg-orange-100 text-orange-800 dark:bg-orange-950/50 dark:text-orange-200'
          : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200',
      )}
    >
      {userInitials(name)}
    </div>
  )
}

export function PresenceBadge({ lastSeenAt }: { lastSeenAt?: string | null }) {
  const online = isUserOnline(lastSeenAt)
  const label = formatLastSeenLabel(lastSeenAt)
  if (online) {
    return (
      <Badge variant="secondary" className="gap-1.5 border border-emerald-200/80 bg-emerald-50 font-normal text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">
        <span className="relative flex h-2 w-2">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
        </span>
        접속 중
      </Badge>
    )
  }
  return (
    <Badge variant="outline" className="gap-1.5 font-normal text-muted-foreground" title={label}>
      <span className="h-2 w-2 shrink-0 rounded-full bg-muted-foreground/35" />
      {label}
    </Badge>
  )
}

export function AccountStatusBadge({ pending }: { pending?: boolean }) {
  if (!pending) return null
  return (
    <Badge className="gap-1 bg-orange-500/90 hover:bg-orange-500">
      <Clock className="h-3 w-3" />
      승인 대기
    </Badge>
  )
}
