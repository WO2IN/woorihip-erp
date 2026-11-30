'use client'

import { type ReactNode } from 'react'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger } from '@/components/ui/select'
import { cn } from '@/lib/utils'
import {
  SCORE_OPTION_ROW,
  SCORE_SKILL_GRID,
  SCORE_TABLE_CELL,
  SCORE_TABLE_CRITERIA,
  SCORE_TABLE_GROUP,
  SCORE_TABLE_ITEM,
  SCORE_TABLE_SCORE,
  scoreOptionChoiceTone,
  toDateInput,
} from './model'

export function SheetSectionHeading({ no, children, className }: { no: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn('flex items-center gap-2', className)}>
      <span
        aria-hidden
        className="inline-flex min-w-[1.625rem] shrink-0 items-center justify-center rounded-md bg-blue-600 px-1.5 py-0.5 text-xs font-bold tabular-nums leading-none text-white shadow-sm print:hidden"
      >
        {no}
      </span>
      <h4 className="text-base font-bold text-slate-900 dark:text-slate-100">
        <span className="hidden print:inline">{no}. </span>
        {children}
      </h4>
    </div>
  )
}

export function CriterionBadge({ tone, label }: { tone: 'pass' | 'fail' | 'muted'; label: string }) {
  return (
    <span
      className={cn(
        'inline-flex shrink-0 rounded-md border px-2 py-0.5 text-xs font-bold',
        tone === 'pass' && 'border-emerald-200 bg-emerald-50 text-emerald-800',
        tone === 'fail' && 'border-rose-200 bg-rose-50 text-rose-700',
        tone === 'muted' && 'border-slate-200 bg-white text-slate-500 dark:bg-card',
      )}
    >
      {label}
    </span>
  )
}

export const fieldLabelClass = 'text-[10px] font-medium text-slate-500 dark:text-slate-400'

export const fieldControlClass =
  'mt-0.5 h-9 w-full rounded-md border border-slate-300 bg-white px-2 text-sm text-slate-900 shadow-sm dark:border-slate-600 dark:bg-card dark:text-slate-100 print:border-slate-400 print:bg-white print:shadow-none'

export function EditableField({
  label,
  value,
  onChange,
  placeholder,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  placeholder?: string
}) {
  return (
    <label className="block min-w-0">
      <span className={fieldLabelClass}>{label}</span>
      <Input
        value={value}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
        className={cn(fieldControlClass, 'placeholder:text-slate-400')}
      />
    </label>
  )
}

export const SELECT_EMPTY = '__empty__'

export function SelectField({
  label,
  value,
  options,
  onChange,
  allowEmpty = false,
  emptyLabel = '선택',
}: {
  label: string
  value: string
  options: { value: string; label: string }[]
  onChange: (value: string) => void
  allowEmpty?: boolean
  emptyLabel?: string
}) {
  const selected = options.find((option) => option.value === value)
  const shown = selected?.label || (value ? value : emptyLabel)

  return (
    <div className="block min-w-0">
      <span className={fieldLabelClass}>{label}</span>
      <Select
        value={value || (allowEmpty ? SELECT_EMPTY : undefined)}
        onValueChange={(next) => onChange(!next || next === SELECT_EMPTY ? '' : next)}
      >
        <SelectTrigger
          aria-label={label}
          size="sm"
          className={cn(
            fieldControlClass,
            'w-full justify-between gap-2 px-2.5 font-normal shadow-sm data-[size=sm]:h-9 data-[size=sm]:rounded-md',
            !value && 'text-slate-400',
          )}
        >
          <span className="truncate">{shown}</span>
        </SelectTrigger>
        <SelectContent align="start" className="p-1">
          <SelectGroup>
            {allowEmpty && <SelectItem value={SELECT_EMPTY}>{emptyLabel}</SelectItem>}
            {options
              .filter((option) => option.value)
              .map((option) => (
                <SelectItem key={option.value} value={option.value} className="py-1.5 pl-2 text-[13px]">
                  {option.label}
                </SelectItem>
              ))}
          </SelectGroup>
        </SelectContent>
      </Select>
    </div>
  )
}

export function DateField({
  label,
  value,
  onChange,
}: {
  label: string
  value: string
  onChange: (value: string) => void
}) {
  return (
    <label className="block min-w-0">
      <span className={fieldLabelClass}>{label}</span>
      <Input
        type="date"
        value={toDateInput(value)}
        onChange={(event) => onChange(event.target.value)}
        className={cn(fieldControlClass, 'tabular-nums')}
      />
    </label>
  )
}

export function ScaleRow({
  group,
  weight,
  item,
  options,
  selected,
  onSelect,
}: {
  group: string
  weight: string
  item: string
  options: { label: string; point: number }[]
  selected: number
  onSelect: (point: number) => void
}) {
  return (
    <tr>
      <td className={SCORE_TABLE_GROUP}>
        {group}
        <div className="mt-0.5 text-[11px] font-medium text-muted-foreground">{weight}</div>
      </td>
      <td className={cn(SCORE_TABLE_CELL, SCORE_TABLE_ITEM)}>{item}</td>
      <td className={cn(SCORE_TABLE_CRITERIA)} colSpan={5}>
        <p className="hidden text-[11px] font-medium print:block">
          {options.find((option) => option.point === selected)?.label ?? '—'}{' '}
          <span className="tabular-nums">({selected || '—'})</span>
        </p>
        <div className={options.length >= 5 ? cn(SCORE_SKILL_GRID, 'items-stretch') : SCORE_OPTION_ROW}>
          {options.map((option) => (
            <button
              key={option.label}
              type="button"
              className={cn(
                scoreOptionChoiceTone(option.point, selected),
                options.length >= 5 && 'min-w-0 w-full px-1 py-1.5 text-[11px] leading-tight',
              )}
              onClick={() => onSelect(option.point)}
            >
              {option.label} <span className="tabular-nums">{option.point}</span>
            </button>
          ))}
        </div>
      </td>
      <td className={SCORE_TABLE_SCORE}>{selected || '—'}</td>
    </tr>
  )
}
