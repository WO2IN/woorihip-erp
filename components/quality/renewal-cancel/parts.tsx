'use client'

import { useRef, useState } from 'react'
import { CalendarRange, Check, ChevronDown, ChevronLeft, ChevronRight, CirclePause, Info } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import { RENEWAL_KINDS, type RenewalKind, RENEWAL_VERDICTS, type RenewalVerdict, RENEWAL_BASIS, PROCESS_STEPS, CANCEL_REASONS, RETURN_CONDITIONS, type ExamHit, dotDate, passLine, type SchedulePerson, judgeClass } from './model'

export function YearPicker({ year, years, onChange }: { year: string; years: string[]; onChange: (value: string) => void }) {
  const [open, setOpen] = useState(false)
  const index = Math.max(0, years.indexOf(year))

  function shift(delta: number) {
    const next = years[index + delta]
    if (next) onChange(next)
  }

  return (
    <div className="inline-flex items-center gap-0.5 rounded-xl border border-slate-200 bg-white p-1 shadow-sm dark:border-white/10 dark:bg-card">
      <button
        type="button"
        aria-label="이전 연도"
        disabled={index <= 0}
        onClick={() => shift(-1)}
        className="flex size-8 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 disabled:pointer-events-none disabled:opacity-30 dark:hover:bg-white/10 dark:hover:text-white"
      >
        <ChevronLeft className="size-4" />
      </button>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-100 dark:text-slate-100 dark:hover:bg-white/10">
          <CalendarRange className="size-4 text-sky-600" />
          <span className="tabular-nums">{year}년</span>
          <ChevronDown className={cn('size-3.5 text-slate-400 transition-transform', open && 'rotate-180')} />
        </PopoverTrigger>
        <PopoverContent align="end" className="w-52 gap-2 p-3">
          <p className="text-[11px] font-semibold tracking-wide text-slate-400">연도</p>
          <div className="grid grid-cols-2 gap-1">
            {years.map((item) => {
              const selected = item === year
              return (
                <button
                  key={item}
                  type="button"
                  onClick={() => { onChange(item); setOpen(false) }}
                  className={cn(
                    'rounded-lg px-2 py-2 text-sm tabular-nums transition-colors',
                    selected
                      ? 'bg-slate-800 font-semibold text-white'
                      : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-white/10',
                  )}
                >
                  {item}년
                </button>
              )
            })}
          </div>
        </PopoverContent>
      </Popover>
      <button
        type="button"
        aria-label="다음 연도"
        disabled={index >= years.length - 1}
        onClick={() => shift(1)}
        className="flex size-8 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 disabled:pointer-events-none disabled:opacity-30 dark:hover:bg-white/10 dark:hover:text-white"
      >
        <ChevronRight className="size-4" />
      </button>
    </div>
  )
}

export function RenewalBasisHint({ align = 'center' }: { align?: 'center' | 'end' }) {
  const [open, setOpen] = useState(false)
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const show = () => {
    if (closeTimer.current) clearTimeout(closeTimer.current)
    setOpen(true)
  }

  const hide = () => {
    closeTimer.current = setTimeout(() => setOpen(false), 150)
  }

  return (
    <div className="relative shrink-0" onMouseEnter={show} onMouseLeave={hide}>
      <button
        type="button"
        aria-label="갱신 기준 보기"
        aria-expanded={open}
        className="flex size-7 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-500 shadow-sm transition-colors hover:border-sky-300 hover:text-sky-600 dark:border-white/15 dark:bg-card"
        onFocus={show}
        onBlur={hide}
      >
        <Info className="size-4" strokeWidth={2.25} />
      </button>
      {open ? (
        <div
          role="tooltip"
          className={cn(
            'absolute top-full z-[90] mt-2 w-[19rem] rounded-xl border border-slate-200 bg-white p-3 text-left text-[13px] leading-relaxed text-slate-600 shadow-lg dark:border-white/15 dark:bg-card dark:text-slate-300',
            align === 'end' ? 'right-0' : 'left-1/2 -translate-x-1/2',
          )}
        >
          <p className="mb-2 text-[13px] font-bold text-slate-900 dark:text-white">갱신 기준</p>
          {RENEWAL_BASIS.map((item) => (
            <p key={item.term} className="mt-1.5 first:mt-0">
              <span className="font-bold text-slate-900 dark:text-white">{item.term}. </span>
              {item.body}
            </p>
          ))}
        </div>
      ) : null}
    </div>
  )
}

function ToggleChip({ checked, label, tone = 'sky', onToggle }: { checked: boolean; label: string; tone?: 'sky' | 'rose'; onToggle: () => void }) {
  return (
    <label
      className={cn(
        'inline-flex h-9 cursor-pointer select-none items-center gap-1.5 rounded-full border px-3 text-[12px] font-medium leading-none transition-colors',
        checked
          ? tone === 'rose'
            ? 'border-rose-200 bg-rose-50 text-rose-700'
            : 'border-sky-200 bg-sky-50 text-sky-700'
          : 'border-slate-200 bg-white text-slate-500 hover:border-slate-300 hover:text-slate-700 dark:bg-card',
      )}
    >
      <input className="sr-only" type="checkbox" checked={checked} onChange={onToggle} />
      <Check className={cn('size-3.5', checked ? 'opacity-100' : 'opacity-30')} strokeWidth={3} />
      {label}
    </label>
  )
}

export function RenewalProcess({
  selected,
  latestExam,
  suitabilityActual,
  suitabilityJudge,
  practicalActual,
  practicalJudge,
  currentStep,
  renewalKind,
  participationDate,
  certRenewalDate,
  reevalDate,
  nextExpiry,
  verdict,
  participationNote,
  gapChecked,
  attach,
  saving,
  onStep,
  onRenewalKind,
  onParticipationDate,
  onCertRenewalDate,
  onReevalDate,
  onVerdict,
  onParticipationNote,
  onGapChecked,
  onAttach,
  onSave,
  onOpenCancel,
}: {
  selected: SchedulePerson
  latestExam: ExamHit | null
  suitabilityActual: string
  suitabilityJudge: string
  practicalActual: string
  practicalJudge: string
  currentStep: number
  renewalKind: RenewalKind
  participationDate: string
  certRenewalDate: string
  reevalDate: string
  nextExpiry: string
  verdict: RenewalVerdict
  participationNote: string
  gapChecked: boolean
  attach: { ledger: boolean; cert: boolean; edu: boolean; exam: boolean }
  saving: boolean
  onStep: (index: number) => void
  onRenewalKind: (value: RenewalKind) => void
  onParticipationDate: (value: string) => void
  onCertRenewalDate: (value: string) => void
  onReevalDate: (value: string) => void
  onVerdict: (value: RenewalVerdict) => void
  onParticipationNote: (value: string) => void
  onGapChecked: (value: boolean) => void
  onAttach: (key: 'ledger' | 'cert' | 'edu' | 'exam') => void
  onSave: () => void
  onOpenCancel: () => void
}) {
  const qualification = selected.row.qualification
  const auditor = qualification === '내부품질감사'
  const pass = passLine(qualification)
  const examActual = !latestExam
    ? '미응시'
    : `응시 · ${latestExam.score}점 (${dotDate(latestExam.examDate)}${latestExam.paperStep ? ` · ${latestExam.paperStep}` : ''})`
  const examJudge = !latestExam ? '미확인' : latestExam.score >= pass ? '충족' : '재평가 필요'
  const statusText = selected.cancelled ? '취소·정지' : currentStep >= PROCESS_STEPS.length - 1 ? '갱신 완료' : '갱신 진행 중'
  const requirements = [
    { name: auditor ? '내부심사 참여' : '정기 재평가 참여', rule: auditor ? '연 1회 이상 ([부표2])' : '연 1회 ([부표3])', actual: participationNote.trim() || '입력', judge: participationNote.trim() ? '확인' : '미확인' },
    { name: auditor ? '역량 재평가 (적격성평가서)' : '적격성평가서', rule: `${pass}점 이상`, actual: suitabilityActual, judge: suitabilityJudge },
    { name: auditor ? '내부심사원 시험' : '검사원 시험', rule: `${pass}점 이상 (1안 · 2안)`, actual: examActual, judge: examJudge },
    { name: auditor ? '심사 실기 확인' : '검사원 실기', rule: auditor ? '적격성평가서 실기' : '실기 ①~④ 합격', actual: practicalActual, judge: practicalJudge },
    { name: '1년 이상 심사 미수행 여부', rule: '해당 시 정지 · 재교육', actual: gapChecked ? '해당' : '확인 전', judge: gapChecked ? '해당' : '미확인' },
  ]

  return (
    <div>
      <div className="mt-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-[22px] font-black text-slate-950 dark:text-white">{selected.row.name || '이름 없음'}</h3>
            <span className={cn(
              'rounded-full px-2.5 py-1 text-[12px] font-bold',
              selected.cancelled ? 'bg-rose-100 text-rose-700' : statusText === '갱신 완료' ? 'bg-emerald-100 text-emerald-700' : 'bg-emerald-50 text-emerald-600',
            )}>
              {statusText}
            </span>
          </div>
          <Button type="button" variant="outline" className="h-8 gap-1.5 border-rose-200 px-3 text-[13px] font-semibold text-rose-600 hover:bg-rose-50 hover:text-rose-700" onClick={onOpenCancel}>
            <CirclePause className="size-4" />
            취소 · 정지 등록
          </Button>
        </div>
        <p className="mt-1 text-sm text-slate-500">
          {selected.row.certNo || '번호 없음'} · {selected.row.department || '소속 없음'}
          <span className="mx-1.5 text-slate-300">|</span>
          자격 취득일 {dotDate(selected.acquired)}
        </p>
        <ol className="relative mt-5 grid grid-cols-5">
          <span className="absolute top-4 right-[10%] left-[10%] h-px bg-slate-200" />
          {PROCESS_STEPS.map((step, index) => {
            const reached = index <= currentStep
            return (
              <li key={step.title} className="relative z-10 flex flex-col items-center">
                <button
                  type="button"
                  aria-label={`${index + 1}. ${step.title}. ${step.detail}`}
                  onClick={() => onStep(index)}
                  className={cn(
                    'flex size-8 items-center justify-center rounded-full text-sm font-bold',
                    reached ? 'bg-sky-600 text-white' : 'bg-white text-slate-400 ring-1 ring-slate-300 dark:bg-card',
                  )}
                >
                  {reached ? '✓' : index + 1}
                </button>
                <span className={cn('mt-2 px-1 text-center text-[13px] font-semibold leading-tight', reached ? 'text-sky-700' : 'text-slate-400')}>{step.title}</span>
              </li>
            )
          })}
        </ol>
      </div>

      <div className="mt-4">
        <h4 className="flex items-center gap-2 text-[15px] font-bold text-slate-900 dark:text-white">
          <span className="flex size-6 items-center justify-center rounded-md bg-sky-600 text-[11px] text-white">03</span>
          갱신 내용
        </h4>
        <div className="mt-2 overflow-hidden rounded-xl border border-slate-200 dark:border-white/10">
          <div className="grid grid-cols-1 gap-x-3 gap-y-3 px-3 py-3 sm:grid-cols-2 xl:grid-cols-4 xl:items-end">
            <div className="block">
              <span className="text-[13px] font-semibold text-slate-500">갱신 구분</span>
              <div
                className="mt-1 grid h-9 grid-cols-3 gap-0.5 rounded-lg border border-slate-200 bg-slate-100 p-0.5 dark:border-white/10 dark:bg-white/10"
                role="radiogroup"
                aria-label="갱신 구분"
              >
                {RENEWAL_KINDS.map((item) => (
                  <button
                    key={item}
                    type="button"
                    role="radio"
                    aria-checked={renewalKind === item}
                    onClick={() => onRenewalKind(item)}
                    className={cn(
                      'rounded-md text-[13px] font-bold transition-all',
                      renewalKind === item
                        ? 'bg-sky-600 text-white shadow-sm'
                        : 'bg-transparent font-medium text-slate-500 hover:bg-white/70 hover:text-slate-800 dark:hover:bg-white/5',
                    )}
                  >
                    {item}
                  </button>
                ))}
              </div>
            </div>
            <label className="block">
              <span className="text-[13px] font-semibold text-slate-500">최근 심사 참여일</span>
              <Input className="mt-1 h-9 bg-background text-sm md:text-sm" type="date" value={participationDate} onChange={(event) => onParticipationDate(event.target.value)} />
            </label>
            <label className="block">
              <span className="text-[13px] font-semibold text-slate-500">재평가일</span>
              <Input className="mt-1 h-9 bg-background text-sm md:text-sm" type="date" value={reevalDate} onChange={(event) => onReevalDate(event.target.value)} />
            </label>
            <div className="block">
              <span className="text-[13px] font-semibold text-slate-500">재평가 결과</span>
              <div
                className="mt-1 grid h-9 grid-cols-2 gap-0.5 rounded-lg border border-slate-200 bg-slate-100 p-0.5 dark:border-white/10 dark:bg-white/10"
                role="radiogroup"
                aria-label="재평가 결과"
              >
                {RENEWAL_VERDICTS.map((item) => {
                  const selected = verdict === item
                  return (
                    <button
                      key={item}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => onVerdict(item)}
                      className={cn(
                        'rounded-md text-[13px] transition-all',
                        selected
                          ? item === '적격'
                            ? 'bg-emerald-600 font-bold text-white shadow-sm'
                            : 'bg-rose-600 font-bold text-white shadow-sm'
                          : 'bg-transparent font-medium text-slate-500 hover:bg-white/70 hover:text-slate-800 dark:hover:bg-white/5',
                      )}
                    >
                      {item}
                    </button>
                  )
                })}
              </div>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-x-3 gap-y-3 border-t border-slate-200 bg-slate-50 px-3 py-3 sm:grid-cols-2 xl:grid-cols-4 xl:items-end dark:border-white/10 dark:bg-white/[0.03]">
            <div>
              <p className="text-[13px] font-semibold text-slate-500">현재 갱신일 (대장)</p>
              <p className="mt-1 flex h-9 items-center text-sm font-semibold tabular-nums text-slate-800 dark:text-slate-100">{dotDate(selected.recent)}</p>
            </div>
            <label className="block">
              <span className="text-[13px] font-semibold text-slate-500">인정서 갱신일</span>
              <Input className="mt-1 h-9 bg-background text-sm md:text-sm" type="date" value={certRenewalDate} onChange={(event) => onCertRenewalDate(event.target.value)} />
            </label>
            <div>
              <p className="text-[13px] font-semibold text-slate-500">다음 갱신 예정</p>
              <p className="mt-1 flex h-9 items-center text-sm font-semibold tabular-nums text-slate-800 dark:text-slate-100">{dotDate(selected.date)}</p>
            </div>
            <div>
              <p className="text-[13px] font-semibold text-slate-500">갱신 후 다음 예정</p>
              <p className="mt-1 flex h-9 items-center text-sm font-bold tabular-nums text-sky-700">{dotDate(nextExpiry)}</p>
            </div>
          </div>
        </div>

        <div className="mt-3 overflow-hidden rounded-xl border border-slate-200 dark:border-white/10">
          <table className="w-full table-fixed border-collapse text-sm">
            <colgroup>
              <col className="w-[30%]" />
              <col className="w-[24%]" />
              <col />
              <col className="w-28" />
            </colgroup>
            <thead>
              <tr className="bg-slate-50 text-left text-[13px] text-slate-500 dark:bg-white/5">
                <th className="px-3 py-2 font-semibold">갱신 요건</th>
                <th className="px-3 py-2 font-semibold">기준</th>
                <th className="px-3 py-2 font-semibold">실적</th>
                <th className="px-3 py-2 text-right font-semibold whitespace-nowrap">판정</th>
              </tr>
            </thead>
            <tbody>
              {requirements.map((item) => (
                <tr key={item.name} className="border-t border-slate-100 dark:border-white/10">
                  <td className="px-3 py-2.5 font-medium text-slate-800 dark:text-slate-100">{item.name}</td>
                  <td className="px-3 py-2.5 text-slate-500">{item.rule}</td>
                  <td className="px-3 py-2.5 text-slate-700 dark:text-slate-200">
                    {item.name.includes('참여') || item.name.includes('정기') ? (
                      <Input className="h-9 bg-background text-sm md:text-sm" value={participationNote} onChange={(event) => onParticipationNote(event.target.value)} placeholder="실적 입력" />
                    ) : item.name.startsWith('1년') ? (
                      <ToggleChip tone="rose" checked={gapChecked} label={item.actual} onToggle={() => onGapChecked(!gapChecked)} />
                    ) : item.actual}
                  </td>
                  <td className="px-3 py-2.5 text-right whitespace-nowrap"><span className={cn('inline-flex whitespace-nowrap rounded-full px-2 py-0.5 text-[13px] font-bold', judgeClass(item.judge))}>{item.judge}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-t border-slate-200 bg-slate-50 px-3 py-2.5 dark:border-white/10 dark:bg-white/[0.03]">
            <div className="flex min-h-9 min-w-0 flex-wrap items-center gap-1.5">
              {([
                ['ledger', '대장 갱신 반영'],
                ['cert', '인정서 갱신일 정정 · 재발행'],
                ['edu', '교육일지 첨부'],
                ['exam', '재평가 시험 결과 첨부'],
              ] as const).map(([key, label]) => (
                <ToggleChip key={key} checked={attach[key]} label={label} onToggle={() => onAttach(key)} />
              ))}
            </div>
            <Button type="button" className="h-9 shrink-0 self-center bg-sky-700 px-4 text-sm text-white hover:bg-sky-800" disabled={saving} onClick={onSave}>
              {saving ? '저장 중' : '갱신 저장'}
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}

export function CancelPanel({
  open,
  onOpenChange,
  person,
  actionKind,
  reasonPick,
  cancelDate,
  returnCondition,
  cancelFlags,
  saving,
  onActionKind,
  onReasonPick,
  onCancelDate,
  onReturnCondition,
  onCancelFlag,
  onCancel,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  person: SchedulePerson
  actionKind: '취소' | '정지'
  reasonPick: string
  cancelDate: string
  returnCondition: string
  cancelFlags: { record: boolean; recall: boolean; roster: boolean; assign: boolean }
  saving: boolean
  onActionKind: (value: '취소' | '정지') => void
  onReasonPick: (value: string) => void
  onCancelDate: (value: string) => void
  onReturnCondition: (value: string) => void
  onCancelFlag: (key: 'record' | 'recall' | 'roster' | 'assign') => void
  onCancel: () => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[30rem] gap-0 overflow-hidden p-0 sm:max-w-[30rem]">
        <div className="border-b border-slate-100 px-5 py-4 dark:border-white/10">
          <DialogTitle className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
            <CirclePause className="size-5 text-rose-500" />
            취소 · 정지 등록
          </DialogTitle>
          <DialogDescription className="mt-1 text-[13px] text-slate-500">
            <span className="font-semibold text-slate-800 dark:text-slate-100">{person.row.name || '이름 없음'}</span>
            {' '}· {person.row.certNo || '번호 없음'} · {person.row.qualification || '자격 없음'}
          </DialogDescription>
        </div>
        <div className="space-y-4 px-5 py-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <p className="text-[13px] font-semibold text-slate-600">처리 구분</p>
              <div className="mt-1.5 grid h-9 grid-cols-2 rounded-lg bg-slate-100 p-1 dark:bg-white/10" role="radiogroup" aria-label="처리 구분">
                {(['취소', '정지'] as const).map((item) => (
                  <button
                    key={item}
                    type="button"
                    role="radio"
                    aria-checked={actionKind === item}
                    onClick={() => onActionKind(item)}
                    className={cn(
                      'rounded-md text-sm font-semibold transition-colors',
                      actionKind === item ? 'bg-white text-rose-600 shadow-sm dark:bg-card' : 'text-slate-500 hover:text-slate-700',
                    )}
                  >
                    {item}
                  </button>
                ))}
              </div>
            </div>
            <label className="block">
              <span className="text-[13px] font-semibold text-slate-600">{actionKind} 일자</span>
              <Input className="mt-1.5 h-9 bg-background text-sm md:text-sm" type="date" value={cancelDate} onChange={(event) => onCancelDate(event.target.value)} />
            </label>
            <label className="block">
              <span className="text-[13px] font-semibold text-slate-600">사유</span>
              <select className="mt-1.5 h-9 w-full rounded-md border border-input bg-background px-2 text-sm" value={reasonPick} onChange={(event) => onReasonPick(event.target.value)}>
                {CANCEL_REASONS.map((item) => <option key={item}>{item}</option>)}
              </select>
            </label>
            <label className="block">
              <span className={cn('text-[13px] font-semibold', actionKind === '정지' ? 'text-slate-600' : 'text-slate-400')}>복귀 조건 (정지 시)</span>
              <select
                className="mt-1.5 h-9 w-full rounded-md border border-input bg-background px-2 text-sm disabled:bg-slate-50 disabled:text-slate-400"
                value={returnCondition}
                disabled={actionKind !== '정지'}
                onChange={(event) => onReturnCondition(event.target.value)}
              >
                {RETURN_CONDITIONS.map((item) => <option key={item}>{item}</option>)}
              </select>
            </label>
          </div>
          <div>
            <p className="text-[13px] font-semibold text-slate-600">함께 처리</p>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {([
                ['record', '대장 인증취소 일자 · 사유 기록'],
                ['recall', '자격인정서 회수 · 무료 처리'],
                ['roster', '자격자 명단 삭제'],
                ['assign', '업무 배정 해제 통보'],
              ] as const).map(([key, label]) => (
                <ToggleChip key={key} tone="rose" checked={cancelFlags[key]} label={label} onToggle={() => onCancelFlag(key)} />
              ))}
            </div>
          </div>
        </div>
        <div className="flex justify-end gap-2 border-t border-slate-100 bg-slate-50 px-5 py-3 dark:border-white/10 dark:bg-white/[0.03]">
          <Button type="button" variant="outline" className="h-9 px-4 text-sm" onClick={() => onOpenChange(false)}>닫기</Button>
          <Button type="button" className="h-9 bg-rose-600 px-4 text-sm font-semibold text-white hover:bg-rose-700" disabled={saving} onClick={onCancel}>
            {saving ? '저장 중' : `${actionKind} 등록`}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
