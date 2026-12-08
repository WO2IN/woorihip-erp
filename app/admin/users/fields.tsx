'use client'

import { ShieldCheck, Eye, Pencil, ChevronDown, Clock, Check, Crown } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { UserRole } from '@/lib/types'
import { cn } from '@/lib/utils'
import { formatLastSeenLabel, isUserOnline } from '@/lib/user-presence'
import { JOB_TITLES_MENU, jobTitleHasCrown } from '@/lib/user-job-titles'
import { userInitials, ROLE_LABEL, CREATE_ROLE_LABEL, FLOOR_LABEL, ROLE_COLOR } from './model'

export const ROLE_ICON: Record<UserRole, React.ReactNode> = {
  viewer: <Eye className="w-3 h-3" />,
  editor: <Pencil className="w-3 h-3" />,
  admin: <ShieldCheck className="w-3 h-3" />,
}

export const STYLED_SELECT_CONTENT =
  'z-[100] min-w-[var(--anchor-width)] rounded-xl border-border/80 bg-popover p-2 shadow-xl'

export const SELECT_MENU_TRIGGER =
  'inline-flex h-9 w-full items-center justify-between gap-2 rounded-lg border border-input bg-background px-2.5 text-sm font-normal shadow-none outline-none hover:bg-muted/50 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50'

export const ROLE_OPTIONS: { value: UserRole; hint: string }[] = [
  { value: 'viewer', hint: '조회 및 다운로드만' },
  { value: 'editor', hint: '등록, 수정, 삭제' },
  { value: 'admin', hint: '전체 권한' },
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
  const label = trimmed || '미지정'
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className={cn(SELECT_MENU_TRIGGER, triggerClassName)}>
        <span className="truncate">
          {trimmed ? <JobTitleLabel title={trimmed} /> : label}
        </span>
        <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" sideOffset={8} className={STYLED_SELECT_CONTENT}>
        <DropdownMenuGroup>
          <DropdownMenuLabel className="px-2.5 pb-1.5 pt-1 text-[11px] font-semibold tracking-wide text-muted-foreground">
            직급
          </DropdownMenuLabel>
          <DropdownMenuItem
            className="flex cursor-pointer items-center justify-between gap-3 rounded-lg py-2 pl-2.5 text-muted-foreground"
            onClick={() => onChange('')}
          >
            미지정
            {!value.trim() ? <Check className="h-4 w-4 shrink-0 text-primary" /> : null}
          </DropdownMenuItem>
          <DropdownMenuSeparator className="my-1.5" />
          {JOB_TITLES_MENU.map((title) => (
            <DropdownMenuItem
              key={title}
              className="flex cursor-pointer items-center justify-between gap-3 rounded-lg py-2 pl-2.5 font-medium"
              onClick={() => onChange(title)}
            >
              <JobTitleLabel title={title} />
              {value === title ? <Check className="h-4 w-4 shrink-0 text-primary" /> : null}
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

export const DUTY_LABEL = { '': '검사원', worker: '작업자' } as const

export function DutySelect({
  value,
  onChange,
}: {
  value: '' | 'worker'
  onChange: (next: '' | 'worker') => void
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className={SELECT_MENU_TRIGGER}>
        <span className="truncate">{DUTY_LABEL[value]}</span>
        <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" sideOffset={8} className={STYLED_SELECT_CONTENT}>
        <DropdownMenuGroup>
          <DropdownMenuLabel className="px-2.5 pb-1.5 pt-1 text-[11px] font-semibold tracking-wide text-muted-foreground">
            현장 담당
          </DropdownMenuLabel>
          {(['', 'worker'] as const).map((duty) => (
            <DropdownMenuItem
              key={duty || 'inspector'}
              className="flex cursor-pointer items-center justify-between gap-3 rounded-lg py-2 pl-2.5 font-medium"
              onClick={() => onChange(duty)}
            >
              {DUTY_LABEL[duty]}
              {value === duty ? <Check className="h-4 w-4 shrink-0 text-primary" /> : null}
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

export function FloorSelect({
  value,
  onChange,
}: {
  value: string
  onChange: (next: string) => void
}) {
  const label = value ? FLOOR_LABEL[value] ?? '미지정' : '미지정'
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className={SELECT_MENU_TRIGGER}>
        <span className="truncate">{label}</span>
        <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" sideOffset={8} className={STYLED_SELECT_CONTENT}>
        <DropdownMenuGroup>
          <DropdownMenuLabel className="px-2.5 pb-1.5 pt-1 text-[11px] font-semibold tracking-wide text-muted-foreground">
            층
          </DropdownMenuLabel>
          <DropdownMenuItem
            className="flex cursor-pointer items-center justify-between gap-3 rounded-lg py-2 pl-2.5 text-muted-foreground"
            onClick={() => onChange('')}
          >
            미지정
            {!value ? <Check className="h-4 w-4 shrink-0 text-primary" /> : null}
          </DropdownMenuItem>
          <DropdownMenuSeparator className="my-1.5" />
          {FLOOR_OPTIONS.map((floor) => (
            <DropdownMenuItem
              key={floor}
              className="flex cursor-pointer items-center justify-between gap-3 rounded-lg py-2 pl-2.5 font-medium"
              onClick={() => onChange(floor)}
            >
              {FLOOR_LABEL[floor]}
              {value === floor ? <Check className="h-4 w-4 shrink-0 text-primary" /> : null}
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

export function RoleSelect({
  value,
  onChange,
  triggerDetail = false,
}: {
  value: UserRole
  onChange: (next: UserRole) => void
  /** 사용자 추가 등에서 트리거에 설명 포함 */
  triggerDetail?: boolean
}) {
  const triggerLabel = triggerDetail ? CREATE_ROLE_LABEL[value] : ROLE_LABEL[value]
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className={SELECT_MENU_TRIGGER}>
        <span className="truncate text-left">{triggerLabel}</span>
        <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        sideOffset={8}
        className={cn(STYLED_SELECT_CONTENT, triggerDetail && 'min-w-[15rem]')}
      >
        <DropdownMenuGroup>
          <DropdownMenuLabel className="px-2.5 pb-1.5 pt-1 text-[11px] font-semibold tracking-wide text-muted-foreground">
            권한
          </DropdownMenuLabel>
          {ROLE_OPTIONS.map((option) => (
            <DropdownMenuItem
              key={option.value}
              className="flex cursor-pointer items-center justify-between gap-3 rounded-lg py-2 pl-2.5"
              onClick={() => onChange(option.value)}
            >
              <span className="flex min-w-0 flex-col gap-0.5">
                <span className="inline-flex items-center gap-1.5 font-medium">
                  {ROLE_ICON[option.value]}
                  {ROLE_LABEL[option.value]}
                </span>
                <span className="text-xs font-normal text-muted-foreground">{option.hint}</span>
              </span>
              {value === option.value ? <Check className="h-4 w-4 shrink-0 text-primary" /> : null}
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

export function RoleBadge({ role }: { role: UserRole }) {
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
