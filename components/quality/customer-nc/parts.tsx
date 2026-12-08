'use client'

import { type ReactNode } from 'react'
import { Check } from 'lucide-react'
import { cn } from '@/lib/utils'
import { STAGES } from './model'

export function SummaryCard({
  label,
  value,
  unit,
  hint,
  tone,
}: {
  label: string
  value: string
  unit?: string
  hint: string
  tone?: 'amber' | 'rose' | 'emerald'
}) {
  const valueClass = tone === 'rose' ? 'text-rose-600' : tone === 'amber' ? 'text-amber-600' : tone === 'emerald' ? 'text-emerald-700' : 'text-slate-900 dark:text-foreground'
  return (
    <div className="rounded-xl border bg-card px-3.5 py-3">
      <p className="text-[11px] font-medium text-slate-500">{label}</p>
      <p className={cn('mt-1 text-[1.65rem] font-bold leading-none tracking-tight tabular-nums', valueClass)}>
        {value}
        {unit ? <span className="ml-1 text-sm font-semibold text-slate-400">{unit}</span> : null}
      </p>
      <p className="mt-1.5 truncate text-[11px] text-muted-foreground" title={hint}>{hint}</p>
    </div>
  )
}

export function StageTrack({ current, onSelect }: { current: number; onSelect?: (index: number) => void }) {
  return (
    <div className="flex px-1" role="group" aria-label="진행 단계">
      {STAGES.map((label, index) => {
        const done = index < current
        const active = index === current
        const reached = index <= current
        return (
          <button
            key={label}
            type="button"
            disabled={!onSelect}
            aria-pressed={active}
            onClick={() => onSelect?.(index)}
            className={cn('flex min-w-0 flex-1 flex-col items-center border-0 bg-transparent p-0', onSelect ? 'cursor-pointer' : 'disabled:opacity-100')}
          >
            <span className="flex h-7 w-full items-center">
              <span className={cn('h-0.5 flex-1 rounded-full', index === 0 ? 'bg-transparent' : reached ? 'bg-emerald-500' : 'bg-slate-200 dark:bg-muted')} />
              <span
                className={cn(
                  'relative z-10 flex shrink-0 items-center justify-center rounded-full border-2',
                  active ? 'size-6 border-emerald-500 bg-emerald-500' : 'size-4',
                  done && 'border-emerald-500 bg-emerald-500',
                  !done && !active && 'border-slate-300 bg-white dark:border-muted-foreground/40 dark:bg-background',
                )}
                aria-hidden
              >
                {active ? <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-75" /> : null}
                {done ? <Check className="relative size-2.5 text-white" strokeWidth={3} /> : null}
              </span>
              <span className={cn('h-0.5 flex-1 rounded-full', index === STAGES.length - 1 ? 'bg-transparent' : done ? 'bg-emerald-500' : 'bg-slate-200 dark:bg-muted')} />
            </span>
            <span className={cn(
              'mt-1.5 w-full text-center text-xs leading-tight font-semibold',
              active ? 'text-emerald-700 dark:text-emerald-300' : done ? 'text-slate-700 dark:text-foreground' : 'text-slate-400',
              onSelect && !active && 'hover:text-emerald-700',
            )}>
              {label}
            </span>
          </button>
        )
      })}
    </div>
  )
}

export function DetailNote({ label, tone, children }: { label: string; tone: 'rose' | 'emerald'; children: ReactNode }) {
  return (
    <section className="flex min-h-24 flex-1 flex-col overflow-hidden rounded-lg border bg-slate-50/70 dark:bg-muted/30">
      <p className="flex items-center gap-1.5 border-b bg-white/70 px-3 py-1.5 text-xs font-semibold text-slate-600 dark:bg-transparent dark:text-slate-300">
        <span className={cn('size-1.5 rounded-full', tone === 'rose' ? 'bg-rose-500' : 'bg-emerald-500')} aria-hidden />
        {label}
      </p>
      <div className="min-h-0 flex-1 overflow-auto whitespace-pre-wrap px-3 py-2 text-sm leading-relaxed text-slate-800 dark:text-foreground">
        {children}
      </div>
    </section>
  )
}

export function DetailField({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="truncate font-medium">{value}</dd>
    </div>
  )
}

export function CustomerNcInsetField({ label, className, children }: { label: string; className?: string; children: ReactNode }) {
  return (
    <div className={cn('flex h-[3.25rem] min-w-0 flex-col justify-center rounded-lg border border-slate-200 bg-white px-3 dark:border-border dark:bg-background', className)}>
      <p className="mb-0.5 text-[10px] font-medium leading-none text-slate-400">{label}</p>
      <div className="flex h-7 items-center">{children}</div>
    </div>
  )
}
