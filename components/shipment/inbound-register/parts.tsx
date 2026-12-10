'use client'

import Link from 'next/link'
import { type ReactNode } from 'react'
import { Barcode, CheckCircle2, ClipboardCheck, FileCheck } from 'lucide-react'
import { cn } from '@/lib/utils'
import { type Doc, type StepState, type Row, stateOf, sheetStateOf } from './model'

export function Field({ label, required, children }: { label: string; required?: boolean; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <span className="block text-xs font-semibold text-muted-foreground">{label}
        {required && <span className="ml-0.5 text-destructive">*</span>}
      </span>
      {children}
    </div>
  )
}

const STEP_TONE: Record<StepState, { node: string; label: string; state: string; text: string }> = {
  done: { node: 'bg-emerald-500 text-white ring-emerald-500', label: 'text-slate-900 dark:text-white', state: 'text-emerald-600 dark:text-emerald-400', text: '완료' },
  defect: { node: 'bg-red-500 text-white ring-red-500', label: 'text-slate-900 dark:text-white', state: 'text-red-600 dark:text-red-400', text: '불량' },
  wip: { node: 'bg-amber-400 text-white ring-amber-400', label: 'text-slate-900 dark:text-white', state: 'text-amber-600 dark:text-amber-400', text: '작성중' },
  none: { node: 'bg-white text-slate-400 ring-slate-300 dark:bg-slate-900 dark:ring-slate-600', label: 'text-slate-500 dark:text-slate-400', state: 'text-slate-400', text: '대기' },
}

/** 서류 진행: 수입검사 → 이력카드 → 출하성적서를 점과 선으로 잇는다. 서류가 있으면 눌러서 연다. */
export function DocStepper({ row }: { row: Row }) {
  const steps = [
    { label: '수입검사', icon: ClipboardCheck, docs: row.sheets, href: '/shipment/incoming-inspection' },
    { label: '이력카드', icon: Barcode, docs: row.cards, href: '/shipment/lot-card' },
    { label: '출하성적서', icon: FileCheck, docs: row.reports, href: '/shipment/outgoing-report' },
  ]
  return (
    <ol className="flex min-w-0 items-center">
      {steps.map((step, index) => {
        const state = step.label === '수입검사' ? sheetStateOf(step.docs) : stateOf(step.docs)
        const tone = STEP_TONE[state]
        const Icon = state === 'done' ? CheckCircle2 : step.icon
        const clickable = !!step.docs[0]
        const body = (
          <span className="flex items-center gap-2 px-1.5 py-1">
            <span className={cn('flex h-7 w-7 shrink-0 items-center justify-center rounded-full ring-2 transition duration-200', clickable && 'group-hover/step:scale-125 group-hover/step:shadow-lg', tone.node)}>
              <Icon className="h-3.5 w-3.5" />
            </span>
            <span className="leading-tight">
              <span className={cn('block whitespace-nowrap text-[13px] font-bold', tone.label)}>
                {step.label}
                {step.docs.length > 1 && <span className="ml-1 text-[11px] font-semibold text-muted-foreground tabular-nums">×{step.docs.length}</span>}
              </span>
              <span className={cn('block text-[11px] font-semibold', tone.state)}>{tone.text}</span>
            </span>
          </span>
        )
        const prevDone = index > 0 && (steps[index - 1].label === '수입검사' ? sheetStateOf(steps[index - 1].docs) : stateOf(steps[index - 1].docs)) === 'done'
        return (
          <li key={step.label} className="flex min-w-0 items-center">
            {index > 0 && <span className={cn('mx-1 h-0.5 w-5 shrink-0 rounded-full xl:w-8', prevDone ? 'bg-emerald-400' : 'bg-slate-200 dark:bg-white/10')} />}
            {step.docs[0]
              ? <Link href={`${step.href}?open=${encodeURIComponent(step.docs[0].id)}`} className="group/step" title={`${step.label} 열기`} onClick={(event) => event.stopPropagation()}>{body}</Link>
              : body}
          </li>
        )
      })}
    </ol>
  )
}

/** 현장 작업 진행: 롤(이력카드) 중 작업 완료된 수 / 전체. 작업중인 롤은 주황으로 이어 붙인다. */
export function WorkGauge({ cards, expected = 0 }: { cards: Doc[]; /** 입고 때 정해 둔 로트(롤) 수 — 카드가 아직 없어도 칸 수를 보인다 */ expected?: number }) {
  const total = Math.max(cards.length, expected)
  const done = cards.filter((card) => card.workStatus === 'done').length
  const working = cards.filter((card) => card.workStatus === 'working').length
  const percent = total ? Math.round((done / total) * 100) : 0
  const label = total === 0 ? '롤 없음' : cards.length === 0 ? '작업 전' : done === total ? '작업 완료' : working > 0 ? '작업중' : done > 0 ? '대기' : '작업 전'
  const badge =
    label === '작업 완료' ? 'bg-emerald-600 text-white'
      : label === '작업중' ? 'bg-amber-500 text-white'
        : label === '대기' ? 'bg-sky-600 text-white'
          : 'bg-slate-200 text-slate-600 dark:bg-white/10 dark:text-slate-300'
  return (
    <div className="min-w-0">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">현장 작업</span>
        <span className={cn('rounded-full px-2 py-0.5 text-[11px] font-bold', badge)}>{label}</span>
      </div>
      <div className="mt-1.5 flex items-center gap-2.5">
        <div className="relative h-2.5 flex-1 overflow-hidden rounded-full bg-slate-200 dark:bg-white/10">
          <div className="absolute inset-y-0 left-0 rounded-full bg-emerald-500 transition-[width] duration-500" style={{ width: `${percent}%` }} />
          {working > 0 && (
            <div className="absolute inset-y-0 animate-pulse rounded-full bg-amber-400" style={{ left: `${percent}%`, width: `${(working / total) * 100}%` }} />
          )}
        </div>
        <span className="shrink-0 text-sm tabular-nums text-slate-500 dark:text-slate-400">
          <span className="font-extrabold text-slate-900 dark:text-white">{done}</span>/{total} 롤
        </span>
      </div>
    </div>
  )
}
