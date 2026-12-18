'use client'

import { type ReactNode } from 'react'
import { CARD_HEADER } from '@/components/dashboard/card-band'
import { cn } from '@/lib/utils'

export const WEEKDAY = ['일', '월', '화', '수', '목', '금', '토']
export const num = (value: number) => value.toLocaleString('ko-KR')

export const BADGE = {
  blue: 'bg-blue-50 text-blue-700 ring-blue-200 dark:bg-blue-950/50 dark:text-blue-200 dark:ring-blue-500/35',
  violet: 'bg-violet-50 text-violet-700 ring-violet-200 dark:bg-violet-950/50 dark:text-violet-200 dark:ring-violet-500/35',
  green: 'bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-950/45 dark:text-emerald-200 dark:ring-emerald-500/35',
  orange: 'bg-orange-50 text-orange-700 ring-orange-200 dark:bg-orange-950/45 dark:text-orange-200 dark:ring-orange-500/35',
  rose: 'bg-rose-50 text-rose-700 ring-rose-200 dark:bg-rose-950/50 dark:text-rose-200 dark:ring-rose-500/40',
  sky: 'bg-sky-50 text-sky-700 ring-sky-200 dark:bg-sky-950/45 dark:text-sky-200 dark:ring-sky-500/35',
  slate: 'bg-slate-100 text-slate-600 ring-slate-200 dark:bg-slate-800/80 dark:text-slate-200 dark:ring-slate-600/50',
} as const
export type BadgeTone = keyof typeof BADGE

export const CARD = 'flex min-h-[220px] flex-col overflow-hidden rounded-2xl border bg-card shadow-sm transition-shadow hover:shadow-md'

export const CARD_TONE = {
  sky: { chip: 'bg-sky-100 text-sky-600 dark:bg-sky-500/15 dark:text-sky-300', wash: 'from-sky-200/90 via-sky-100/60 dark:from-sky-500/35', icon: 'text-sky-600' },
  blue: { chip: 'bg-indigo-100 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300', wash: 'from-indigo-200/90 via-indigo-100/60 dark:from-indigo-500/35', icon: 'text-indigo-600' },
  violet: { chip: 'bg-violet-100 text-violet-600 dark:bg-violet-500/15 dark:text-violet-300', wash: 'from-violet-200/90 via-violet-100/60 dark:from-violet-500/35', icon: 'text-violet-600' },
  rose: { chip: 'bg-rose-100 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300', wash: 'from-rose-200/90 via-rose-100/60 dark:from-rose-500/35', icon: 'text-rose-600' },
  orange: { chip: 'bg-orange-100 text-orange-600 dark:bg-orange-500/15 dark:text-orange-300', wash: 'from-orange-200/90 via-orange-100/60 dark:from-orange-500/35', icon: 'text-orange-600' },
  green: { chip: 'bg-emerald-100 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300', wash: 'from-emerald-200/90 via-emerald-100/60 dark:from-emerald-500/35', icon: 'text-emerald-600' },
} as const
export type CardTone = keyof typeof CARD_TONE

export function CardHeader({ icon, title, count, children }: { tone?: CardTone; icon: ReactNode; title: string; count?: number; children?: ReactNode; solid?: boolean }) {
  return (
    <div className={cn('flex items-center justify-between gap-3 px-4 py-3', CARD_HEADER)}>
      <h2 className="flex items-center gap-2.5 text-[15px] font-bold text-white">
        <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-white text-slate-600 shadow-sm ring-1 ring-slate-200 dark:bg-slate-700 dark:text-slate-200 dark:ring-slate-600">{icon}</span>
        {title}
        {count != null && count > 0 && (
          <span className="rounded-full bg-white/20 px-2 py-0.5 text-[11px] font-bold tabular-nums text-white">{count}</span>
        )}
      </h2>
      {children && <div className="flex items-center gap-2">{children}</div>}
    </div>
  )
}

export function EmptyState({ tone, icon, title, hint }: { tone: CardTone; icon: ReactNode; title: string; hint?: string }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-2 p-6 text-center">
      <span className={cn('flex h-14 w-14 items-center justify-center rounded-full [&_svg]:h-7 [&_svg]:w-7', CARD_TONE[tone].chip)}>{icon}</span>
      <p className="mt-1 text-lg font-bold text-slate-700 dark:text-slate-200">{title}</p>
      {hint && <p className="text-[15px] text-muted-foreground">{hint}</p>}
    </div>
  )
}

export function shortDate(value: string) {
  const digits = String(value ?? '').replace(/\D/g, '')
  return digits.length >= 8 ? `${digits.slice(4, 6)}.${digits.slice(6, 8)}` : value
}
