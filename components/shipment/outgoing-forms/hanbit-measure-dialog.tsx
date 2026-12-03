'use client'

import { useState } from 'react'
import { Check, FlaskConical, Package, RotateCcw, Save, TriangleAlert } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { HANBIT_SAMPLE_COLUMNS, hanbitItems, hanbitNumber, hanbitOwnModel, hanbitMeasuredJudge, hanbitMeasuredRows, withHanbitSamples } from '@/lib/hanbit-cells'
import { cn } from '@/lib/utils'
import type { HanbitData, Mark, Report } from './sheet-parts'
import { useHanbitLayout } from './use-hanbit-layout'

const MODEL_FIELDS = [
  { key: 'model', label: '모델', sub: 'Model', address: 'H6' },
  { key: 'modelNo', label: '모델 NO.', sub: 'Model NO.', address: 'P6' },
] as const

/** 한빛 양식 측정값 입력 창: 모델 · 모델 NO, 도금두께 · Reflection Density 의 x1~x5. 판정은 양식 규격과 비교해 자동. */
export function HanbitMeasureDialog({ report, onClose, onSave }: {
  report: Report
  onClose: () => void
  onSave: (hanbit: HanbitData) => void
}) {
  const { layout, error, text } = useHanbitLayout(report.product || report.spec)
  const rows = layout ? hanbitMeasuredRows(text) : []
  const [draft, setDraft] = useState<Record<number, string[]> | null>(null)
  const [modelDraft, setModelDraft] = useState<{ model: string; modelNo: string } | null>(null)
  // 모델 · 모델 NO: 직접 적은 값, 없으면 양식에 적힌 값
  const own = hanbitOwnModel(report)
  const model = modelDraft ?? { model: own.model || text('H6'), modelNo: own.modelNo || text('P6') }
  // 양식을 받은 뒤 처음 한 번 지금 값으로 채운다.
  const values = draft ?? (layout ? Object.fromEntries(hanbitItems(report, text).map((item, index) => [index, item.samples])) : {})

  function setValue(item: number, sample: number, value: string) {
    setDraft({ ...values, [item]: HANBIT_SAMPLE_COLUMNS.map((_, index) => (index === sample ? value : values[item]?.[index] ?? '')) })
  }

  function focusCell(row: number, sample: number) {
    const next = document.querySelector<HTMLInputElement>(`[data-hanbit-cell="${row}-${sample}"]`)
    next?.focus()
    next?.select()
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose() }}>
      <DialogContent overlayClassName="z-[80]" className="z-[80] flex max-h-[90dvh] w-[min(96vw,52rem)] max-w-none flex-col gap-0 overflow-hidden rounded-2xl p-0 sm:max-w-none">
        <DialogHeader className="flex-row items-center gap-3 border-b px-6 py-4 text-left">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 text-white shadow-sm">
            <FlaskConical className="size-5" />
          </span>
          <div className="min-w-0">
            <DialogTitle className="text-[17px] font-bold tracking-tight text-slate-900">측정값 입력</DialogTitle>
            <DialogDescription className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs">
              <span className="rounded-md bg-slate-100 px-1.5 py-0.5 font-semibold text-slate-600">한빛티앤아이</span>
              {layout?.sheet && <span className="rounded-md bg-blue-50 px-1.5 py-0.5 font-semibold text-blue-700">{layout.sheet}mm{layout.registered ? '' : ' · 새 모델'}</span>}
              <span className="truncate text-slate-400">{report.product || report.spec}</span>
            </DialogDescription>
          </div>
        </DialogHeader>

        <div className="min-h-0 flex-1 overflow-auto bg-slate-50/70 px-6 py-5">
          {!layout ? (
            <p className="py-16 text-center text-sm text-slate-500">{error || '양식을 불러오는 중…'}</p>
          ) : (
            <div className="flex flex-col gap-5">
              <section>
                <SectionTitle icon={Package} title="제품 정보" note="비워 두거나 양식 값 그대로면 양식에 적힌 값이 나갑니다" />
                <div className="grid gap-3 rounded-xl border bg-white p-4 shadow-xs sm:grid-cols-2">
                  {MODEL_FIELDS.map((field) => {
                    const original = text(field.address)
                    const changed = model[field.key].trim() !== original.trim()
                    return (
                      <label key={field.key} className="flex flex-col gap-1.5">
                        <span className="flex items-center justify-between gap-2">
                          <span className="text-[13px] font-semibold text-slate-700">
                            {field.label} <span className="font-normal text-slate-400">{field.sub}</span>
                          </span>
                          {changed && (
                            <button
                              type="button"
                              onClick={(event) => {
                                event.preventDefault()
                                setModelDraft({ ...model, [field.key]: original })
                              }}
                              className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600 hover:text-blue-700"
                              title={original ? `양식 값: ${original}` : '양식 값이 비어 있습니다'}
                            >
                              <RotateCcw className="size-3" /> 양식 값으로
                            </button>
                          )}
                        </span>
                        <input
                          value={model[field.key]}
                          placeholder={original || '입력'}
                          onChange={(event) => setModelDraft({ ...model, [field.key]: event.target.value })}
                          className={cn(
                            'h-10 w-full rounded-lg border bg-white px-3 text-sm font-medium text-slate-900 outline-none transition placeholder:text-slate-300 focus:border-blue-500 focus:ring-4 focus:ring-blue-100',
                            changed ? 'border-blue-300 bg-blue-50/40' : 'border-slate-200',
                          )}
                        />
                      </label>
                    )
                  })}
                </div>
              </section>

              <section>
                <SectionTitle icon={FlaskConical} title="측정값" note="규격을 벗어난 값은 빨갛게 표시됩니다" />
                {rows.length === 0 ? (
                  <p className="rounded-xl border bg-white py-10 text-center text-sm text-slate-500">이 양식에는 수치를 적는 측정 항목이 없습니다.</p>
                ) : (
                  <div className="flex flex-col gap-3">
                    {rows.map((entry, rowIndex) => {
                      const samples = values[entry.item] ?? []
                      const judge = hanbitMeasuredJudge(samples, entry.spec)
                      const filled = samples.filter((value) => value?.trim()).length
                      return (
                        <div key={entry.item} className="rounded-xl border bg-white p-4 shadow-xs">
                          <div className="mb-3 flex flex-wrap items-center gap-2">
                            <h4 className="text-[15px] font-bold text-slate-900">{entry.name}</h4>
                            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600 tabular-nums">규격 {entry.spec}</span>
                            <span className="ml-auto text-xs text-slate-400 tabular-nums">{filled}/{HANBIT_SAMPLE_COLUMNS.length} 입력</span>
                            <JudgePill judge={judge} />
                          </div>
                          <div className="grid grid-cols-5 gap-2">
                            {HANBIT_SAMPLE_COLUMNS.map((_, sample) => {
                              const value = samples[sample] ?? ''
                              const out = value.trim() !== '' && hanbitMeasuredJudge([value], entry.spec) === 'NG'
                              return (
                                <label key={sample} className="flex flex-col gap-1">
                                  <span className="text-center text-[11px] font-bold tracking-wide text-slate-400">X{sample + 1}</span>
                                  <input
                                    data-hanbit-cell={`${rowIndex}-${sample}`}
                                    value={value}
                                    inputMode="decimal"
                                    placeholder="—"
                                    onChange={(event) => setValue(entry.item, sample, event.target.value)}
                                    onFocus={(event) => event.currentTarget.select()}
                                    onBlur={(event) => {
                                      // '.94' 처럼 적으면 칸을 나갈 때 '0.94' 로 고친다.
                                      const fixed = hanbitNumber(event.target.value)
                                      if (fixed !== event.target.value) setValue(entry.item, sample, fixed)
                                    }}
                                    onKeyDown={(event) => {
                                      if (event.key !== 'Enter' || event.nativeEvent.isComposing) return
                                      event.preventDefault()
                                      // Enter 는 오른쪽 칸, 줄 끝이면 다음 항목 첫 칸
                                      if (sample < HANBIT_SAMPLE_COLUMNS.length - 1) focusCell(rowIndex, sample + 1)
                                      else focusCell(rowIndex + 1, 0)
                                    }}
                                    className={cn(
                                      'h-11 w-full rounded-lg border text-center text-base font-semibold tabular-nums outline-none transition placeholder:text-slate-300 focus:ring-4',
                                      out
                                        ? 'border-red-300 bg-red-50 text-red-600 focus:border-red-400 focus:ring-red-100'
                                        : 'border-slate-200 bg-white text-slate-900 focus:border-blue-500 focus:ring-blue-100',
                                    )}
                                  />
                                </label>
                              )
                            })}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </section>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t bg-white px-6 py-3.5">
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-400">
            <span>판정·외관 Sample SIZE 는 자동</span>
            <span className="inline-flex items-center gap-1">
              <kbd className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-sans text-[10px] font-semibold text-slate-500">Enter</kbd>
              다음 칸
            </span>
          </p>
          <div className="flex gap-2">
            <Button type="button" variant="outline" className="h-10 rounded-lg px-5" onClick={onClose}>취소</Button>
            <Button type="button" className="h-10 rounded-lg bg-blue-600 px-5 text-white shadow-sm hover:bg-blue-700" disabled={!layout} onClick={() => onSave(withHanbitSamples(report, text, values, model))}>
              <Save className="size-4" />
              저장
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}

function SectionTitle({ icon: Icon, title, note }: { icon: typeof Package; title: string; note: string }) {
  return (
    <div className="mb-2 flex items-baseline gap-2 px-0.5">
      <h3 className="flex items-center gap-1.5 text-[13px] font-bold text-slate-700">
        <Icon className="size-3.5 text-slate-400" />
        {title}
      </h3>
      <span className="text-[11px] text-slate-400">{note}</span>
    </div>
  )
}

function JudgePill({ judge }: { judge: Mark }) {
  if (judge === 'OK') {
    return <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-700 ring-1 ring-emerald-200"><Check className="size-3.5" strokeWidth={3} />OK</span>
  }
  if (judge === 'NG') {
    return <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2.5 py-1 text-xs font-bold text-red-600 ring-1 ring-red-200"><TriangleAlert className="size-3.5" />NG</span>
  }
  return <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-400">미입력</span>
}
