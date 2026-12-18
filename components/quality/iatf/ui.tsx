'use client'

import { useState, type ReactNode } from 'react'
import { Check as CheckIcon, ChevronDown } from 'lucide-react'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { cn } from '@/lib/utils'
import { FilterSelect } from '@/components/shared/list-filters'

/** 내부심사 화면 공통 조각 (대시보드 프로그램 스타일) */

export const INPUT = 'h-9 w-full rounded-lg border border-border bg-background px-2.5 text-sm text-foreground outline-none transition focus:border-blue-500 focus:ring-3 focus:ring-blue-100 dark:focus:ring-blue-500/20'
export const TEXTAREA = 'min-h-[76px] w-full rounded-lg border border-border bg-background px-2.5 py-2 text-sm leading-relaxed text-foreground outline-none transition focus:border-blue-500 focus:ring-3 focus:ring-blue-100 dark:focus:ring-blue-500/20'
export const BTN = 'inline-flex h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-border bg-background px-3 text-sm font-medium text-foreground shadow-xs transition hover:bg-muted disabled:opacity-50'
export const BTN_SM = 'inline-flex h-8 items-center justify-center gap-1 whitespace-nowrap rounded-lg border border-border bg-background px-3 text-sm font-medium text-foreground shadow-xs transition hover:bg-muted disabled:opacity-50'
export const BTN_PRIMARY = 'border-slate-800 bg-slate-800 text-white hover:bg-slate-700 dark:border-slate-100 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white'
export const BTN_BLUE = 'border-blue-600 bg-blue-600 text-white hover:bg-blue-700'
export const BTN_DANGER = 'border-red-200 text-red-600 hover:border-red-300 hover:bg-red-50 dark:border-red-500/30 dark:text-red-300 dark:hover:bg-red-500/10'

export function Card({ title, extra, children, className, flush }: { title?: ReactNode; extra?: ReactNode; children: ReactNode; className?: string; flush?: boolean }) {
  return (
    <section className={cn('rounded-2xl border bg-card shadow-xs', flush ? 'px-3 pb-2 pt-4' : 'p-5', className)}>
      {(title || extra) && (
        <div className={cn('mb-3.5 flex flex-wrap items-center gap-2', flush && 'px-3')}>
          {title && <h3 className="flex flex-wrap items-center gap-2 text-[15px] font-bold text-foreground">{title}</h3>}
          {extra && <div className="ml-auto flex flex-wrap items-center gap-2">{extra}</div>}
        </div>
      )}
      {children}
    </section>
  )
}

export function Field({ label, hint, children, className }: { label: ReactNode; hint?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <label className={cn('flex flex-col gap-1.5', className)}>
      <span className="text-[13px] font-semibold text-muted-foreground">
        {label}
        {hint && <span className="ml-1 font-medium text-muted-foreground/70">{hint}</span>}
      </span>
      {children}
    </label>
  )
}

export function Check({ checked, onChange, children }: { checked: boolean; onChange: (checked: boolean) => void; children: ReactNode }) {
  return (
    <label className="inline-flex min-h-8 cursor-pointer items-center gap-2 text-sm text-foreground">
      <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} className="size-4 accent-blue-600" />
      {children}
    </label>
  )
}

export function SubTitle({ children }: { children: ReactNode }) {
  return <div className="mb-2 mt-5 border-t pt-3.5 text-[13px] font-bold text-foreground/80">{children}</div>
}

const TAG_TONE = {
  red: 'bg-red-100 text-red-600 dark:bg-red-500/15 dark:text-red-300',
  amber: 'bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300',
  green: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
  blue: 'bg-blue-100 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300',
  gray: 'bg-muted text-muted-foreground',
} as const
export type TagTone = keyof typeof TAG_TONE

export function Tag({ tone, children, className }: { tone: TagTone; children: ReactNode; className?: string }) {
  return <span className={cn('inline-flex items-center whitespace-nowrap rounded-md px-2 py-0.5 text-[13px] font-bold', TAG_TONE[tone], className)}>{children}</span>
}

export function Chip({ children, tone = 'gray', title }: { children: ReactNode; tone?: 'gray' | 'warn' | 'blue'; title?: string }) {
  return (
    <span
      title={title}
      className={cn(
        'inline-flex items-center whitespace-nowrap rounded-md border px-1.5 py-0.5 text-[13px] font-medium',
        tone === 'warn' ? 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300'
          : tone === 'blue' ? 'border-blue-100 bg-blue-50 text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-300'
            : 'border-border bg-muted/60 text-muted-foreground',
      )}
    >
      {children}
    </span>
  )
}

export function Progress({ value, tone = 'blue', className }: { value: number; tone?: 'blue' | 'green' | 'amber'; className?: string }) {
  const fill = tone === 'green' ? 'bg-emerald-500' : tone === 'amber' ? 'bg-amber-500' : 'bg-blue-500'
  return (
    <div className={cn('h-2 overflow-hidden rounded-full bg-muted', className)}>
      <div className={cn('h-full rounded-full', fill)} style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
    </div>
  )
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="px-6 py-8 text-center text-sm text-muted-foreground">{children}</div>
}

/** 표 공통 스타일 */
export const TABLE = 'w-full border-collapse text-sm'
export const TH = 'whitespace-nowrap border-b bg-muted/40 px-2.5 py-2 text-left text-[13px] font-semibold text-muted-foreground'
export const TD = 'border-b border-border/60 px-2.5 py-2 align-middle'

/* ===== 목록 선택: 브라우저 기본 select/datalist 대신 쓰는 팝오버 목록 ===== */
export function Pick({ value, options, onChange, multi, placeholder = '선택', className, menuClass }: {
  value: string; options: readonly string[]; onChange: (value: string) => void; multi?: boolean; placeholder?: string; className?: string; menuClass?: string
}) {
  const [open, setOpen] = useState(false)
  const picked = multi ? value.split('·').filter(Boolean) : value ? [value] : []
  const list = [...new Set([...options, ...picked])].filter(Boolean)
  if (!multi) {
    return (
      <FilterSelect
        compact
        label={placeholder}
        className={cn(INPUT, 'gap-1', !value && 'text-muted-foreground', className)}
        value={value}
        options={list}
        format={(o) => o || placeholder}
        onChange={onChange}
      />
    )
  }
  const choose = (o: string) => {
    const next = picked.includes(o) ? picked.filter((x) => x !== o) : list.filter((x) => x === o || picked.includes(x))
    onChange(next.join('·'))
  }
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger className={cn(INPUT, 'flex items-center justify-between gap-1 text-left', !picked.length && 'text-muted-foreground', className)}>
        <span className="truncate">{picked.length ? picked.join('·') : placeholder}</span>
        <ChevronDown className="size-4 shrink-0 text-muted-foreground" />
      </PopoverTrigger>
      <PopoverContent align="start" className={cn('w-44 p-1.5', menuClass)}>
        {list.length === 0 && <div className="px-2 py-1.5 text-sm text-muted-foreground">항목이 없습니다</div>}
        {list.map((o) => {
          const on = picked.includes(o)
          return (
            <button key={o} type="button" onClick={() => choose(o)}
              className={cn('flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-sm transition hover:bg-muted', on && 'bg-blue-50 font-semibold text-blue-700 dark:bg-blue-500/15 dark:text-blue-300')}>
              {o}{on && <CheckIcon className="size-4" />}
            </button>
          )
        })}
      </PopoverContent>
    </Popover>
  )
}
