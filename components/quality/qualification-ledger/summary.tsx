'use client'

import { type ReactNode } from 'react'
import { Award, Calendar, ChevronRight, ClipboardCheck, Shield, type LucideIcon } from 'lucide-react'
import { summarizeQualificationLedger } from '@/lib/qualification-ledger'
import { cn } from '@/lib/utils'
import { StatTileTone, STAT_TILE_ICON, STAT_TILE_VALUE } from './model'

export function LedgerInsetField({ label, className, children }: { label: string; className?: string; children: ReactNode }) {
  return (
    <div className={cn('min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3 pb-1.5 pt-1.5 dark:border-border dark:bg-background', className)}>
      <p className="text-[10px] leading-none text-slate-400">{label}</p>
      {children}
    </div>
  )
}

export function QualificationLedgerSummary({
  summary,
}: {
  summary: ReturnType<typeof summarizeQualificationLedger>
}) {
  const processed = summary.renewalDone
  const within3m = summary.renewalDue

  return (
    <div className="grid min-w-0 grid-cols-2 gap-3 lg:grid-cols-4">
      <LedgerKpiCard
        tone="green"
        icon={Award}
        label="등록 자격"
        value={summary.total}
        unit="건"
        delta={processed > 0 ? `+${processed} 처리 중` : '+0 전월과 동일'}
        deltaTone={processed > 0 ? 'up' : 'flat'}
      />
      <LedgerKpiCard
        tone="blue"
        icon={ClipboardCheck}
        label="내부품질감사"
        value={summary.internalAudit}
        unit="건"
        delta="+0 전월과 동일"
        deltaTone="flat"
      />
      <LedgerKpiCard
        tone="amber"
        icon={Calendar}
        label="갱신 대상"
        value={summary.renewalDue}
        unit="건"
        delta={within3m > 0 ? `+${within3m} 3개월 이내` : '+0 3개월 이내'}
        deltaTone={within3m > 0 ? 'up' : 'flat'}
      />
      <LedgerKpiCard
        tone="violet"
        icon={Shield}
        label="적격성평가"
        value={summary.suitability}
        unit="건"
        delta={summary.suitability > 0 ? `+${Math.min(summary.suitability, summary.recognitionValid || summary.suitability)} 진행 중` : '+0 진행 중'}
        deltaTone={summary.suitability > 0 ? 'up' : 'flat'}
      />
    </div>
  )
}

export function LedgerKpiCard({
  icon: Icon,
  label,
  value,
  unit,
  delta,
  deltaTone,
  tone,
}: {
  icon: LucideIcon
  label: string
  value: number
  unit: string
  delta: string
  deltaTone: 'up' | 'flat'
  tone: StatTileTone
}) {
  return (
    <article className="flex items-center gap-2.5 rounded-2xl border border-slate-200/80 bg-white px-3 py-3.5 shadow-sm dark:border-border dark:bg-card">
      <div className={cn('flex size-11 shrink-0 items-center justify-center rounded-full', STAT_TILE_ICON[tone])}>
        <Icon className="size-5" aria-hidden />
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-[22px] font-extrabold leading-none tabular-nums text-slate-900 dark:text-white">
          {value.toLocaleString('ko-KR')}
          <span className="ml-1 text-sm font-semibold text-slate-500">{unit}</span>
        </p>
        <p className="mt-1.5 text-[13px] font-medium text-slate-600 dark:text-slate-300">{label}</p>
        <p
          className={cn(
            'mt-1 text-[11px] font-semibold',
            deltaTone === 'flat' ? 'text-emerald-600' : STAT_TILE_VALUE[tone],
          )}
        >
          ▲ {delta}
        </p>
      </div>
      <ChevronRight className="size-4 shrink-0 text-slate-300" aria-hidden />
    </article>
  )
}
