'use client'

import Link from 'next/link'
import { BuildingIcon, ChevronRightIcon, ClipboardCheckIcon, FactoryIcon, FlaskConicalIcon, ThermometerIcon, WrenchIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { TodayStatusBadge } from '@/components/shared/today-status-badge'
import type { TodayStatus } from '@/lib/today-check'

export type TargetKind = 'daily' | 'fiveS' | 'temp' | 'process' | 'liquid'

const KIND = {
  daily: { icon: WrenchIcon, tile: 'bg-[oklch(0.70_0.16_58/0.16)] text-[oklch(0.52_0.15_50)] dark:text-[oklch(0.80_0.14_60)]' },
  fiveS: { icon: ClipboardCheckIcon, tile: 'bg-[oklch(0.62_0.12_230/0.16)] text-[oklch(0.48_0.13_235)] dark:text-[oklch(0.78_0.11_230)]' },
  temp: { icon: ThermometerIcon, tile: 'bg-[oklch(0.55_0.18_288/0.14)] text-[oklch(0.48_0.18_288)] dark:text-[oklch(0.76_0.14_288)]' },
  process: { icon: FactoryIcon, tile: 'bg-[oklch(0.62_0.15_162/0.16)] text-[oklch(0.45_0.13_165)] dark:text-[oklch(0.78_0.13_162)]' },
  liquid: { icon: FlaskConicalIcon, tile: 'bg-rose-500/15 text-rose-700 dark:text-rose-300' },
} as const

const STRIPE: Record<TodayStatus, string> = {
  missing: 'bg-rose-500',
  done: 'bg-emerald-500',
  off: 'bg-border',
}

/** 목록 한 줄(층 홈과 각 점검 목록이 함께 씁니다). */
export function TargetRow({
  href,
  hidePerson,
  name,
  department,
  person,
  status,
  statusLabel,
  gap,
  todayLabel,
  kind = 'daily',
  trailing,
  plain = false,
}: {
  href: string
  hidePerson?: boolean
  name: string
  department?: string | null
  person?: string | null
  status?: TodayStatus
  statusLabel?: string
  gap?: string
  todayLabel?: string
  kind?: TargetKind
  trailing?: React.ReactNode
  /** 줄 배경을 상태색으로 칠하지 않는다 (폰 화면) */
  plain?: boolean
}) {
  const { icon: Icon, tile } = KIND[kind]
  return (
    <div
      className={cn(
        'group relative flex items-center border-b border-border/70 transition-colors last:border-b-0 hover:bg-muted/50',
        !plain && status === 'missing' && 'bg-rose-50/70 dark:bg-rose-500/[0.07]',
        !plain && status === 'done' && 'bg-emerald-50/70 dark:bg-emerald-500/[0.07]',
      )}
    >
      <span className={cn('absolute inset-y-0 left-0 w-1', STRIPE[status ?? 'off'])} aria-hidden="true" />
      <Link href={href} className="flex min-h-[4.25rem] min-w-0 flex-1 items-center gap-3.5 py-3 pl-5 pr-3">
        <span className={cn('flex size-10 shrink-0 items-center justify-center rounded-xl', tile)}>
          <Icon className="size-5" aria-hidden="true" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold">{name}</span>
          <span className="mt-1 flex min-w-0 items-center gap-3 text-xs text-muted-foreground">
            <span className="inline-flex min-w-0 items-center gap-1">
              <BuildingIcon className="size-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">{department || '부서 미지정'}</span>
            </span>
            {!hidePerson && <span className="inline-flex min-w-0 items-center gap-1.5">
              <span
                className={cn(
                  'flex size-[1.15rem] shrink-0 items-center justify-center rounded-full text-[10px] font-bold',
                  person ? 'bg-primary/10 text-primary' : 'bg-muted text-muted-foreground',
                )}
              >
                {person ? person.trim().charAt(0) : '?'}
              </span>
              <span className={cn('truncate', person && 'font-medium text-foreground/80')}>{person || '점검자 미지정'}</span>
            </span>}
          </span>
        </span>
        {gap && gap !== todayLabel ? (
          <span className="hidden max-w-36 shrink-0 truncate rounded-md bg-amber-100/70 px-2 py-1 text-xs font-medium text-amber-800 lg:block dark:bg-amber-500/10 dark:text-amber-300">
            {gap}
          </span>
        ) : null}
        <span className="flex shrink-0 items-center gap-1.5">
          {status && statusLabel ? <TodayStatusBadge status={status} label={statusLabel} /> : null}
          <ChevronRightIcon className="size-4 text-muted-foreground/60 transition-transform group-hover:translate-x-0.5" />
        </span>
      </Link>
      {trailing}
    </div>
  )
}
