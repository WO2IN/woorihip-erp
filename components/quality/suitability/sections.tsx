'use client'

import { Fragment } from 'react'
import type { LucideIcon } from 'lucide-react'
import { PenLine, X } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { StampApprovalButton } from '@/components/approvals/stamp-approval-button'
import { QualificationStatCard } from '@/components/quality/qualification-stat-card'
import { cn } from '@/lib/utils'
import {
  APPROVAL_STEPS,
  ApprovalStep,
  EvalSheetKind,
  INSPECTOR_PRACTICAL_ITEMS,
  InspectorPracticalItemId,
  InspectorPracticalItemState,
  PracticalGate,
  practicalCriterionLabel,
} from './model'
import { CriterionBadge, SheetSectionHeading } from './fields'

export const SUMMARY_CARD_NAME_VISIBLE = 2

export function SummaryCardOthersBadge({ names, badgeClass }: { names: string[]; badgeClass: string }) {
  if (names.length === 0) return null
  const label = names.join(' · ')

  return (
    <span className="group/more relative inline-flex shrink-0">
      <span
        className={cn(badgeClass, 'cursor-help border-dashed border-emerald-300/90 dark:border-emerald-500/50')}
        aria-label={`외 ${names.length}명: ${label}`}
      >
        외 {names.length}명
      </span>
      <span
        role="tooltip"
        className="pointer-events-none absolute bottom-full left-0 z-30 mb-1 hidden w-max max-w-[14rem] rounded-md bg-popover px-2 py-1 text-[10px] font-semibold leading-snug text-popover-foreground shadow-md ring-1 ring-foreground/10 group-hover/more:block"
      >
        {label}
      </span>
    </span>
  )
}

export function SummaryCard({
  icon,
  tone,
  label,
  value,
  sub,
  subNames = false,
}: {
  icon: LucideIcon
  tone: string
  label: string
  value: string
  sub: string
  subNames?: boolean
}) {
  const nameParts = subNames ? sub.split(' · ').filter(Boolean) : []
  const showAll = nameParts.length <= SUMMARY_CARD_NAME_VISIBLE
  const head = showAll ? nameParts : nameParts.slice(0, SUMMARY_CARD_NAME_VISIBLE)
  const tail = showAll ? [] : nameParts.slice(SUMMARY_CARD_NAME_VISIBLE)
  const nameBadgeClass =
    'inline-flex shrink-0 rounded-md border border-emerald-200/90 bg-emerald-50 px-1.5 py-0.5 text-[11px] font-bold text-emerald-950 dark:border-emerald-500/35 dark:bg-emerald-950/50 dark:text-emerald-100'

  return (
    <QualificationStatCard icon={icon} tone={tone} label={label} value={value} sub={subNames && head.length > 0 ? undefined : sub}>
      {subNames && head.length > 0 ? (
        <p className="flex min-w-0 flex-nowrap items-center gap-1">
          {head.map((name) => (
            <span key={name} className={cn(nameBadgeClass, 'min-w-0 truncate')} title={name}>
              {name}
            </span>
          ))}
          <SummaryCardOthersBadge names={tail} badgeClass={nameBadgeClass} />
        </p>
      ) : null}
    </QualificationStatCard>
  )
}

export function SuitabilityApprovalStrip({
  step,
  onStep,
  names,
  signs,
  onNameChange,
  onNameBlur,
  onSign,
  personId,
  personName,
}: {
  step: ApprovalStep
  onStep: (step: ApprovalStep) => void
  names: Record<ApprovalStep, string>
  signs: Partial<Record<ApprovalStep, string>>
  onNameChange: (step: ApprovalStep, value: string) => void
  onNameBlur: (step: ApprovalStep) => void
  onSign: (step: ApprovalStep) => void
  personId: string
  personName: string
}) {
  return (
    <div className="flex shrink-0 overflow-hidden rounded-sm border border-slate-400 bg-white text-[10px] dark:border-slate-600">
      <div className="flex w-7 shrink-0 items-center justify-center self-stretch border-r border-slate-300 bg-slate-100 px-0.5 text-[10px] font-bold text-slate-700 [writing-mode:vertical-rl] dark:border-slate-600 dark:bg-muted/50 dark:text-slate-200">
        결재
      </div>
      <div className="grid w-[13.5rem] grid-cols-3 divide-x divide-slate-300 dark:divide-slate-600">
          {APPROVAL_STEPS.map((label) => {
            const signUserId = signs[label]
            return (
              <div key={label} className="flex min-w-0 flex-col">
                <button
                  type="button"
                  onClick={() => onStep(label)}
                  className={cn(
                    'border-b border-slate-300 py-px text-[9px] font-semibold dark:border-slate-600',
                    step === label ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-600 dark:bg-muted',
                  )}
                >
                  {label}
                </button>
                <div className="border-b border-slate-200 p-px dark:border-slate-600">
                  {signUserId ? (
                    <div className="group relative flex h-8 items-center justify-center rounded-[3px] border border-emerald-300/80 bg-white dark:border-emerald-500/40">
                      <img
                        src={`/api/auth/signature?userId=${encodeURIComponent(signUserId)}`}
                        alt={`${label} 서명`}
                        className="max-h-6 max-w-[90%] object-contain"
                      />
                      <button
                        type="button"
                        onClick={() => onSign(label)}
                        aria-label={`${label} 서명 해제`}
                        title="서명 해제"
                        className="absolute right-0 top-0 flex size-3.5 items-center justify-center rounded-full bg-background/90 text-muted-foreground ring-1 ring-border hover:text-destructive"
                      >
                        <X className="size-2" />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onSign(label)}
                      className="flex h-8 w-full flex-col items-center justify-center gap-0 rounded-[3px] border border-dashed border-slate-300 text-muted-foreground transition-colors hover:border-emerald-400 hover:bg-emerald-50/70 hover:text-emerald-700 dark:border-slate-600 dark:hover:bg-emerald-400/10"
                    >
                      <PenLine className="size-3" />
                      <span className="text-[8px] font-medium leading-none">서명</span>
                    </button>
                  )}
                </div>
                {!signUserId ? (
                  <div className="flex justify-center border-b border-slate-200 py-0.5 print:hidden dark:border-slate-600">
                    <StampApprovalButton
                      target={{ kind: 'suitability', personId, personName, step: label }}
                      title={`적격성평가서 ${label}`}
                      body={`${personName} 적격성평가서의 ${label} 서명`}
                    />
                  </div>
                ) : null}
                <input
                  aria-label={`${label} 성명`}
                  value={names[label]}
                  placeholder="성명"
                  onChange={(event) => onNameChange(label, event.target.value)}
                  onBlur={() => onNameBlur(label)}
                  className="h-5 w-full min-w-0 border-0 bg-transparent px-0.5 text-center text-[9px] outline-none placeholder:text-muted-foreground/70"
                />
              </div>
            )
          })}
      </div>
    </div>
  )
}

export function PracticalMeasureField({
  label,
  value,
  unit,
  inputMode,
  dense,
  onChange,
}: {
  label: string
  value: string
  unit?: string
  inputMode?: 'decimal' | 'numeric'
  dense?: boolean
  onChange: (value: string) => void
}) {
  return (
    <label className="flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-200">
      <span className={cn('shrink-0 font-semibold', dense ? 'w-8' : 'w-[4.5rem]')}>{label}</span>
      <span className="relative min-w-0 flex-1">
        <Input
          inputMode={inputMode}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className={cn(
            'h-8 border-slate-200 bg-white px-2 text-[13px] tabular-nums shadow-none dark:border-border dark:bg-background',
            unit && 'pr-7',
          )}
        />
        {unit ? (
          <span className="pointer-events-none absolute top-1/2 right-1.5 -translate-y-1/2 text-[11px] font-medium text-slate-400">
            {unit}
          </span>
        ) : null}
      </span>
    </label>
  )
}

export function InspectorPracticalEvalSection({
  items,
  onPatch,
}: {
  items: Record<InspectorPracticalItemId, InspectorPracticalItemState>
  onPatch: (itemId: InspectorPracticalItemId, patch: Partial<InspectorPracticalItemState>) => void
}) {
  const passed = INSPECTOR_PRACTICAL_ITEMS.filter((item) => items[item.id].verdict === 'pass').length
  const failed = INSPECTOR_PRACTICAL_ITEMS.filter((item) => items[item.id].verdict === 'fail').length

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <SheetSectionHeading no="04">실기 평가</SheetSectionHeading>
          <span className="rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] font-bold text-rose-700 dark:border-rose-500/40 dark:bg-rose-500/10 dark:text-rose-300">
            개정 반영
          </span>
          <span
            className={cn(
              'rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums',
              failed > 0
                ? 'bg-rose-100 text-rose-800 dark:bg-rose-500/15 dark:text-rose-200'
                : passed === INSPECTOR_PRACTICAL_ITEMS.length
                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-200'
                  : 'bg-slate-100 text-slate-600 dark:bg-muted dark:text-slate-300',
            )}
          >
            합격 {passed}/4
          </span>
        </div>
        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
          WR-SP-0701 [부표3] · 4개 항목 모두 합격 필수
        </p>
      </div>
      <div className="mt-2 grid grid-cols-1 items-stretch gap-2 sm:grid-cols-2 xl:grid-cols-4">
        {INSPECTOR_PRACTICAL_ITEMS.map((def) => {
          const row = items[def.id]
          return (
            <article
              key={def.id}
              className={cn(
                'flex h-full flex-col overflow-hidden rounded-xl border bg-white shadow-sm dark:bg-card',
                row.verdict === 'pass' && 'border-emerald-300 dark:border-emerald-500/50',
                row.verdict === 'fail' && 'border-rose-300 dark:border-rose-500/50',
                row.verdict === 'unevaluated' && 'border-slate-200 dark:border-border',
              )}
            >
              <div
                className={cn(
                  'h-0.5 shrink-0',
                  row.verdict === 'pass' && 'bg-emerald-500',
                  row.verdict === 'fail' && 'bg-rose-500',
                  row.verdict === 'unevaluated' && 'bg-slate-200 dark:bg-slate-700',
                )}
              />
              <div className="flex flex-1 flex-col px-2.5 py-2">
                <div className="flex items-center gap-1.5">
                  <span className="inline-flex size-4 shrink-0 items-center justify-center rounded-full bg-slate-800 text-[9px] font-bold text-white dark:bg-slate-200 dark:text-slate-900">
                    {def.no}
                  </span>
                  <p className="min-w-0 flex-1 truncate text-[13px] font-bold text-slate-900 dark:text-slate-100">
                    {def.title}
                  </p>
                  {def.core ? (
                    <span className="shrink-0 rounded-full bg-rose-600 px-1.5 py-0.5 text-[10px] leading-none font-bold text-white">
                      핵심
                    </span>
                  ) : null}
                </div>
                <p className="mt-0.5 truncate text-[11px] leading-tight text-slate-500 dark:text-slate-400" title={def.subtitle}>
                  {def.subtitle}
                </p>
                <div className="mt-1.5 flex min-h-[4.25rem] flex-col justify-center rounded-md bg-slate-50 px-2 py-1.5 dark:bg-muted/40">
                  {def.fields === 'score' && (
                    <PracticalMeasureField
                      label="점수"
                      value={row.score}
                      inputMode="decimal"
                      onChange={(score) => onPatch(def.id, { score })}
                    />
                  )}
                  {def.fields === 'effectiveness' && (
                    <PracticalMeasureField
                      label="유효성"
                      value={row.effectiveness}
                      unit="%"
                      inputMode="decimal"
                      onChange={(effectiveness) => onPatch(def.id, { effectiveness })}
                    />
                  )}
                  {def.fields === 'thickness' && (
                    <div className="grid grid-cols-2 gap-1.5">
                      <PracticalMeasureField
                        dense
                        label="편차"
                        value={row.deviation}
                        onChange={(deviation) => onPatch(def.id, { deviation })}
                      />
                      <PracticalMeasureField
                        dense
                        label="GRR"
                        value={row.grr}
                        unit="%"
                        inputMode="decimal"
                        onChange={(grr) => onPatch(def.id, { grr })}
                      />
                    </div>
                  )}
                  {def.fields === 'errors' && (
                    <PracticalMeasureField
                      label="누락·오기"
                      value={row.errors}
                      unit="건"
                      inputMode="numeric"
                      onChange={(errors) => onPatch(def.id, { errors })}
                    />
                  )}
                </div>
                <p
                  className="mt-1 min-h-[2.125rem] line-clamp-2 text-[11px] leading-snug text-slate-500 dark:text-slate-400"
                  title={def.basis}
                >
                  {def.basis}
                </p>
                <div className="mt-auto grid grid-cols-2 gap-1 pt-1.5">
                  <button
                    type="button"
                    onClick={() => onPatch(def.id, { verdict: row.verdict === 'pass' ? 'unevaluated' : 'pass' })}
                    className={cn(
                      'h-8 rounded-md border text-xs font-bold transition-colors',
                      row.verdict === 'pass'
                        ? 'border-emerald-600 bg-emerald-600 text-white'
                        : 'border-slate-200 bg-white text-slate-600 hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-800 dark:border-border dark:bg-background dark:text-slate-300',
                    )}
                  >
                    합격
                  </button>
                  <button
                    type="button"
                    onClick={() => onPatch(def.id, { verdict: row.verdict === 'fail' ? 'unevaluated' : 'fail' })}
                    className={cn(
                      'h-8 rounded-md border text-xs font-bold transition-colors',
                      row.verdict === 'fail'
                        ? 'border-rose-600 bg-rose-600 text-white'
                        : 'border-slate-200 bg-white text-slate-600 hover:border-rose-300 hover:bg-rose-50 hover:text-rose-800 dark:border-border dark:bg-background dark:text-slate-300',
                    )}
                  >
                    불합격
                  </button>
                </div>
              </div>
            </article>
          )
        })}
      </div>
    </div>
  )
}

export function GrantFinalVerdictPanel({
  className,
  passLine,
  formKind,
  hasScores,
  scoreCriterionMet,
  practicalGate,
  finalVerdict,
  onCyclePracticalGate,
}: {
  className?: string
  passLine: number
  formKind: EvalSheetKind
  hasScores: boolean
  scoreCriterionMet: boolean
  practicalGate: PracticalGate
  finalVerdict: { label: string; className: string }
  onCyclePracticalGate: () => void
}) {
  return (
    <div
      className={cn(
        'overflow-hidden rounded-xl border border-slate-200 bg-slate-50/90 dark:border-border dark:bg-muted/30',
        className,
      )}
    >
      <div className="flex items-center justify-between gap-2 border-b border-slate-200/80 px-3 py-2.5 text-xs dark:border-border">
        <span className="text-slate-700 dark:text-slate-300">① 적격성 점수 {passLine}점 이상</span>
        {!hasScores ? (
          <CriterionBadge tone="muted" label="미평가" />
        ) : scoreCriterionMet ? (
          <CriterionBadge tone="pass" label="충족" />
        ) : (
          <CriterionBadge tone="fail" label="미충족" />
        )}
      </div>
      <div className="flex items-center justify-between gap-2 border-b border-slate-200/80 px-3 py-2.5 text-xs dark:border-border">
        <span className="text-slate-700 dark:text-slate-300">{practicalCriterionLabel(formKind)}</span>
        <button
          type="button"
          title={
            formKind === 'inspector'
              ? '실기 ①~④ 항목 합격·불합격에 따라 자동 반영'
              : '클릭하여 상태 변경 (미평가 → 충족 → 미충족)'
          }
          onClick={onCyclePracticalGate}
          disabled={formKind === 'inspector'}
          className={cn(
            'rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-emerald-600',
            formKind === 'inspector' && 'cursor-default',
          )}
        >
          {practicalGate === 'unevaluated' && <CriterionBadge tone="muted" label="미평가" />}
          {practicalGate === 'pass' && <CriterionBadge tone="pass" label="충족" />}
          {practicalGate === 'fail' && <CriterionBadge tone="fail" label="미충족" />}
        </button>
      </div>
      <div className="flex items-center justify-between gap-2 px-3 py-2.5 text-xs">
        <span className="font-bold text-slate-800 dark:text-slate-100">최종 판정</span>
        <span className={cn(finalVerdict.className, 'text-xs')}>{finalVerdict.label}</span>
      </div>
    </div>
  )
}

export function GrantPipelineFlow({
  steps,
  activeId,
  onSelect,
  splitIndex = 3,
}: {
  steps: { id: string; label: string }[]
  activeId: string
  onSelect: (id: string) => void
  splitIndex?: number
}) {
  const firstLine = steps.slice(0, splitIndex)
  const secondLine = steps.slice(splitIndex)

  const renderStep = (step: { id: string; label: string }, showArrow: boolean) => (
    <Fragment key={step.id}>
      {showArrow && <span className="shrink-0 text-slate-400">→</span>}
      <button
        type="button"
        onClick={() => onSelect(step.id)}
        className={cn(
          'shrink-0 rounded-full px-2.5 py-1.5 text-[13px] font-semibold whitespace-nowrap transition-colors',
          activeId === step.id
            ? 'bg-slate-800 text-white shadow-sm dark:bg-slate-700'
            : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-muted',
        )}
      >
        {step.label}
      </button>
    </Fragment>
  )

  return (
    <div className="space-y-1.5 text-[13px] leading-snug">
      <div className="flex flex-nowrap items-center gap-0.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {firstLine.map((step, index) => renderStep(step, index > 0))}
        <span className="shrink-0 text-slate-400">→</span>
        <span className="shrink-0 font-semibold text-slate-500">…</span>
      </div>
      <div className="flex flex-nowrap items-center gap-0.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {secondLine.map((step, index) => renderStep(step, index > 0))}
      </div>
    </div>
  )
}
