'use client'

import type { ReactNode } from 'react'
import { ApprovalBox } from '@/components/shared/approval-box'
import { nameOnly, weekdayOf, type SheetApproval } from '@/components/checksheets/print-parts'
import { cn } from '@/lib/utils'

/** 점검표 화면 양식의 공통 조각 (인쇄 양식은 print-parts.tsx) */

/** 머리: 로고 · 제목 · 설명 · 결재칸 */
export function SheetHead({ title, editor, sub, note, approval, onSaveApproval, readOnly }: {
  title: string
  editor?: ReactNode
  sub: ReactNode
  note?: ReactNode
  approval: SheetApproval
  onSaveApproval: (fields: { writer?: string; reviewer?: string; approver?: string }) => Promise<void>
  readOnly: boolean
}) {
  return (
    <div className="no-print flex flex-col items-start justify-between gap-4 rounded-xl border bg-card p-4 shadow-sm md:flex-row md:items-center">
      <div className="flex min-w-0 flex-1 items-center gap-4">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/new-logo.png" alt="WOORI 로고" className="h-9 w-auto shrink-0 object-contain sm:h-14 dark:hidden" />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/new-logo-dark.png" alt="WOORI 로고" className="hidden h-9 w-auto shrink-0 object-contain sm:h-14 dark:block" />
        <div className="min-w-0">
          <h1 className="flex items-center break-keep text-lg font-bold sm:text-xl">{title}{editor}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{sub}</p>
          {note && <p className="mt-0.5 text-sm text-muted-foreground">{note}</p>}
        </div>
      </div>
      <ApprovalBox writer={approval.writer} reviewer={approval.reviewer} approver={approval.approver} onSave={onSaveApproval} readOnly={readOnly} />
    </div>
  )
}

const SYMBOL_TONE: Record<string, string> = {
  '△': 'font-bold text-amber-700 dark:text-amber-300',
  X: 'font-bold text-red-700 dark:text-red-300',
  '×': 'font-bold text-red-700 dark:text-red-300',
  V: 'font-bold text-red-700 dark:text-red-300',
  'N/A': 'text-[10px] text-muted-foreground',
}
/** 칸에 찍힌 표시. 저장값 O · X 는 ○ · ✕ 로 보여 준다. */
export function CheckSymbol({ value }: { value: string }) {
  return <span className={cn('text-[15px] leading-none', SYMBOL_TONE[value])}>{value === 'O' ? '○' : value === 'X' ? '✕' : value}</span>
}

export const headCell = 'border-r border-b border-border bg-muted p-1 text-sm font-semibold'

/** 날짜 · 요일 두 줄. leading: 앞쪽 제목 칸들 (rowSpan 2) */
export function DayHead({ year, month, days, isDayOff, todayDay, leading }: { year: number; month: number; days: number[]; isDayOff: (day: number) => boolean; todayDay: number | null; leading: ReactNode }) {
  return (
    <thead>
      <tr>
        {leading}
        {days.map((day) => <th key={day} className={cn('h-7 w-8 min-w-8 border-r border-border bg-muted p-0 text-[13px] font-bold last:border-r-0', isDayOff(day) && 'bg-muted-foreground/20', day === todayDay && 'today-col')}>{day}</th>)}
      </tr>
      <tr>
        {days.map((day) => <th key={day} className={cn('h-5 border-r border-b border-border bg-muted p-0 pb-1 text-[11px] font-normal text-muted-foreground last:border-r-0', isDayOff(day) && 'bg-muted-foreground/20', day === todayDay && 'today-col')}>{weekdayOf(year, month, day)}</th>)}
      </tr>
    </thead>
  )
}

/** 좁은 날짜 칸에 이름만 한 줄로 */
export function MarkName({ name }: { name: string }) {
  return <span className="block whitespace-nowrap text-[10px] font-semibold tracking-tighter">{nameOnly(name)}</span>
}

/** 글이 길면 줄을 바꾸고 칸이 같이 늘어나는 입력칸. 엔터나 칸 밖을 누르면 저장한다. */
export function WrapInput({ value, readOnly, onCommit, 'aria-label': ariaLabel }: { value: string; readOnly: boolean; onCommit: (value: string) => void; 'aria-label': string }) {
  return (
    <textarea
      key={value}
      rows={1}
      aria-label={ariaLabel}
      defaultValue={value}
      readOnly={readOnly}
      onKeyDown={(event) => {
        if (event.key !== 'Enter' || event.nativeEvent.isComposing) return
        event.preventDefault()
        event.currentTarget.blur()
      }}
      onBlur={(event) => {
        const next = event.currentTarget.value.replace(/\s*\n\s*/g, ' ')
        if (next !== value) onCommit(next)
      }}
      className="block field-sizing-content min-h-8 w-full resize-none break-keep wrap-anywhere bg-transparent px-2 py-1.5 text-left text-sm leading-5 outline-none focus-visible:bg-accent/40"
    />
  )
}
