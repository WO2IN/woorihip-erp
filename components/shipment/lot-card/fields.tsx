'use client'

import { useState, type ReactNode } from 'react'
import { SignatureOrName } from '@/components/shared/signature-or-name'
import { SearchableCombobox } from '@/components/ui/searchable-combobox'
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger } from '@/components/ui/select'
import { cn } from '@/lib/utils'
import { DIMENSION_NAMES, Judge, PlatedItem, renumberPlated, SPEC_KINDS, specNumber, parseSpec, formatSpec, PLATED_CELLS } from './model'

export function JudgeMark({ value, onChange, onlyOk = false }: { value: Judge; onChange: (value: Judge) => void; onlyOk?: boolean }) {
  const options: Judge[] = onlyOk ? ['합격'] : ['합격', '불합격', '특채']
  return (
    <div className={cn('flex overflow-hidden border border-black bg-white print:overflow-visible print:bg-transparent', value ? 'print:border-0' : 'print:hidden')}>
      {options.map((option) => {
        const selected = value === option
        return (
          <button
            key={option}
            type="button"
            onClick={() => onChange(selected ? '' : option)}
            className={cn(
              'px-2 py-0.5 text-[12px] font-bold',
              selected
                ? cn(
                    'bg-slate-900 text-white print:rounded-full print:border-2 print:bg-transparent print:px-3 print:py-0 print:text-[13px] print:leading-5 print:font-extrabold',
                    option === '합격' && 'print:border-black print:text-black',
                    option === '불합격' && 'print:border-rose-600 print:text-rose-600',
                    option === '특채' && 'print:border-amber-600 print:text-amber-600',
                  )
                : 'text-slate-400 print:hidden',
            )}
          >
            {option}
          </button>
        )
      })}
    </div>
  )
}

export const inputClass = 'h-9 min-w-0 flex-1 bg-transparent px-2 text-[14px] text-black outline-none'

export function Slot({
  label,
  value,
  onChange,
  unit,
  compact = false,
  type = 'text',
  labelClass,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  unit?: string
  compact?: boolean
  type?: 'text' | 'date'
  labelClass?: string
}) {
  return (
    <label className="flex min-h-9 items-center">
      <span className={cn('shrink-0 whitespace-nowrap bg-white text-[12px] font-semibold text-black', labelClass ?? (compact ? 'px-1.5' : 'w-[80px] px-2'))}>{label}</span>
      <input type={type} value={value ?? ''} autoComplete="off" onChange={(event) => onChange(event.target.value)} className={cn(inputClass, type === 'date' && 'px-1', unit && 'pr-1 text-right')} />
      {unit && <span className="pr-2 text-[12px] font-semibold text-black">{unit}</span>}
    </label>
  )
}

/** 무게 칸에서 고르는 단위 목록 */
const WEIGHT_UNITS = ['Kg', 'EA', 'g', 'R'] as const

/** '310 Kg' → { num: '310', unit: 'Kg' } (단위가 없으면 unit 은 빈 값) */
export function splitWeight(value: string) {
  const match = (value ?? '').match(/^\s*([\d.,]*)\s*(.*)$/)
  return { num: match?.[1] ?? '', unit: (match?.[2] ?? '').trim() }
}

/**
 * 무게 칸: 숫자 + 단위 목록. 단위를 따로 고르지 않으면 defaultUnit(보통 전체 무게에 적힌 단위, 처음 Kg 로 등록되면 Kg)이 자동으로 붙는다.
 * 값은 '77 Kg' 처럼 한 글자열로 저장한다.
 */
export function WeightSlot({
  label,
  value,
  onChange,
  defaultUnit = 'Kg',
}: {
  label: string
  value: string
  onChange: (value: string) => void
  defaultUnit?: string
}) {
  const { num, unit: written } = splitWeight(value)
  const [picked, setPicked] = useState('')
  const unit = written || picked || defaultUnit
  const join = (nextNum: string, nextUnit: string) => (nextNum.trim() ? `${nextNum.trim()} ${nextUnit}` : '')
  return (
    <div className="flex min-h-9 items-center">
      <span className="shrink-0 whitespace-nowrap bg-white px-1.5 text-[12px] font-semibold text-black">{label}</span>
      <input
        value={num}
        inputMode="decimal"
        autoComplete="off"
        onChange={(event) => onChange(join(event.target.value, unit))}
        className={cn(inputClass, 'pr-1 text-right')}
      />
      <Select
        value={unit}
        onValueChange={(next) => {
          const chosen = String(next ?? unit)
          setPicked(chosen)
          if (num.trim()) onChange(join(num, chosen))
        }}
      >
        <SelectTrigger
          aria-label={`${label} 단위`}
          className="h-9 w-11 shrink-0 justify-center gap-0 rounded-none border-0 bg-transparent px-1 text-[12px] font-semibold text-black shadow-none hover:bg-slate-100 focus-visible:ring-0 print:hover:bg-transparent [&_svg]:hidden"
        >
          <span>{unit}</span>
        </SelectTrigger>
        <SelectContent className="min-w-24">
          <SelectGroup>
            {[...new Set<string>([...WEIGHT_UNITS, unit])].map((item) => (
              <SelectItem key={item} value={item} className="py-2 text-base font-bold">{item}</SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
    </div>
  )
}

export function ListSlot({
  label,
  configName,
  options,
  value,
  onChange,
  onOptionsChange,
  placeholder = '',
  disabled = false,
  creatable = true,
}: {
  label: string
  configName: string
  options: string[]
  value: string
  onChange: (value: string) => void
  onOptionsChange: (options: string[]) => void
  placeholder?: string
  disabled?: boolean
  creatable?: boolean
}) {
  return (
    <div className="flex min-h-9 items-center">
      <span className="w-[80px] shrink-0 bg-white px-2 text-[12px] font-semibold text-black">{label}</span>
      <SearchableCombobox
        configName={configName}
        options={options}
        listAll
        listClassName="max-h-[min(24rem,70vh)]"
        value={value}
        onChange={onChange}
        onOptionsChange={onOptionsChange}
        placeholder={placeholder}
        disabled={disabled}
        creatable={creatable}
        className="h-9 flex-1 rounded-none border-0 bg-transparent px-2 text-[14px] font-normal text-black shadow-none hover:bg-transparent print:[&_[role=button]]:hidden print:[&_svg]:hidden"
      />
    </div>
  )
}

export function ApprovalBox({ name, jobTitle }: { name: string; jobTitle?: string }) {
  // 작성: 지금 로그인한 사람의 서명을 자동으로 넣는다. 승인: 조승현 부장 서명.
  const writer = [name, jobTitle].filter(Boolean).join(' ')
  return (
    <div className="flex h-full w-[84mm] shrink-0 flex-col self-stretch">
      <table className="h-full w-full table-fixed border-collapse text-center [&_tr:first-child>*]:border-t-0 [&_tr:last-child>*]:border-b-0 [&_tr>*:last-child]:border-r-0">
        <colgroup>
          <col className="w-8" />
          <col />
          <col />
        </colgroup>
        <tbody>
          <tr>
            <th rowSpan={3} className="w-8 border border-b-0 border-black bg-slate-300 px-0.5 text-[12px] font-extrabold tracking-[0.25em] text-black [writing-mode:vertical-rl]">
              결재
            </th>
            {(['작성', '승인'] as const).map((label) => (
              <th key={label} className="border border-black bg-white py-1 text-[13px] font-bold text-black">{label}</th>
            ))}
          </tr>
          <tr>
            <td className="h-16 border border-black bg-white px-1">
              <SignatureOrName src="/api/auth/signature" name={writer} className="mx-auto h-12 w-auto max-w-[90%] object-contain" />
            </td>
            <td className="h-16 border border-black bg-white px-1">
              <SignatureOrName src="/api/auth/signature?approver=1" name="조승현 부장" className="mx-auto h-12 w-auto max-w-[90%] object-contain" />
            </td>
          </tr>
          <tr>
            <td className="border border-black bg-white px-2 py-1.5 text-[12px] font-semibold leading-none whitespace-nowrap text-black">{writer}</td>
            <td className="border border-black bg-white px-2 py-1.5 text-[12px] font-semibold leading-none whitespace-nowrap text-black">조승현 부장</td>
          </tr>
        </tbody>
      </table>
    </div>
  )
}


export function SpecField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const parsed = parseSpec(value)
  const apply = (kind: string, from: string, to: string) => onChange(formatSpec(kind, from, to))
  const cycle = () => {
    const index = SPEC_KINDS.indexOf(parsed.kind as (typeof SPEC_KINDS)[number])
    const next = SPEC_KINDS[(index + 1) % SPEC_KINDS.length]
    apply(next, parsed.from, next === '범위' ? parsed.to : '')
  }
  return (
    <div className="flex h-8 min-w-0 items-center border-t border-black">
      <span className="w-[58px] shrink-0 whitespace-nowrap bg-white px-1 text-[12px] font-semibold text-black">도금 스펙</span>
      <button
        type="button"
        onClick={cycle}
        className={cn('no-print h-6  px-1.5 text-[12px] font-semibold', parsed.kind ? 'bg-slate-900 text-white' : 'text-slate-400 hover:bg-slate-100')}
      >
        {parsed.kind || '범위'}
      </button>
      <div className="no-print ml-auto flex items-center justify-end pr-1">
        <input
          value={parsed.from}
          inputMode="decimal"
          autoComplete="off"
          onChange={(event) => apply(parsed.kind, specNumber(event.target.value), parsed.to)}
          className="h-8 w-10 bg-transparent text-right text-[13px] text-black outline-none"
        />
        {parsed.kind === '범위' && (
          <>
            <span className="px-2 text-[13px] text-black">~</span>
            <input
              value={parsed.to}
              inputMode="decimal"
              autoComplete="off"
              onChange={(event) => apply('범위', parsed.from, specNumber(event.target.value))}
              className="h-8 w-10 bg-transparent text-right text-[13px] text-black outline-none"
            />
          </>
        )}
        <span className="pl-1 text-[11px] font-semibold text-black">μm</span>
      </div>
      <span className="ml-auto hidden px-1 text-right text-[13px] text-black print:block">{/\d/.test(value) ? value : ''}</span>
    </div>
  )
}

/** OK/NG 두 버튼 중 하나를 고른다. 다시 누르면 선택이 풀린다. 인쇄에는 고른 값만 나온다. */
export function OkNgSlot({ label, value, onChange, labelClass = 'w-[80px]' }: { label: string; value: string; onChange: (value: string) => void; labelClass?: string }) {
  // 이름 칸 폭을 일정하게 둬서 위아래 줄의 OK·NG 가 같은 자리에 오게 한다.
  return (
    <div className="flex min-h-9 items-center">
      <span className={cn('shrink-0 whitespace-nowrap bg-white px-2 text-[12px] font-semibold text-black', labelClass)}>{label}</span>
      <div className="flex flex-1 items-center gap-1 px-1 print:hidden">
        {(['OK', 'NG'] as const).map((option) => {
          const selected = value === option
          return (
            <button
              key={option}
              type="button"
              aria-pressed={selected}
              onClick={() => onChange(selected ? '' : option)}
              className={cn(
                ' px-2.5 py-0.5 text-[12px] font-bold',
                selected ? 'bg-slate-900 text-white' : 'border border-black text-slate-400',
              )}
            >
              {option}
            </button>
          )
        })}
      </div>
      {/* 인쇄: 고르지 않았어도 □ OK □ NG 두 칸을 모두 찍고, 고른 쪽만 ☑ 로 표시한다. */}
      <div className="hidden flex-1 items-center gap-3 px-1 text-[13px] font-bold text-black print:flex">
        {(['OK', 'NG'] as const).map((option) => (
          <span key={option} className="inline-flex items-center gap-1">
            <span className="text-[15px] leading-none">{value === option ? '☑' : '☐'}</span>
            {option}
          </span>
        ))}
      </div>
    </div>
  )
}


/**
 * 치수 6칸 (3칸 × 2줄). 칸 이름(항목)은 목록에서 고른다.
 * 이름이 빈 칸은 화면에서 흐린 안내 글씨만 보이고, 인쇄에는 빈칸으로 나온다.
 */
export function PlatedCells({ items, onChange }: { items: PlatedItem[]; onChange: (items: PlatedItem[]) => void }) {
  const cells = Array.from({ length: PLATED_CELLS }, (_, index) => items[index] ?? { name: '', value: '' })
  const edit = (index: number, partial: Partial<PlatedItem>) => onChange(cells.map((cell, i) => (i === index ? { ...cell, ...partial } : cell)))
  return (
    <>
      {[0, 1].map((row) => (
        <div key={row} className={cn('grid grid-cols-3 divide-x divide-black', row > 0 && 'border-t border-black')}>
          {[0, 1, 2].map((column) => {
            const index = row * 3 + column
            const cell = cells[index]
            return (
              <div key={column} className="flex min-h-9 min-w-0 items-center">
                {/* 항목 이름은 목록에서만 고른다 (직접 적다 이름이 틀어지지 않게). 목록에 없는 예전 이름은 그대로 보인다. 출하성적서 치수검사에 이름으로 맞춰 들어간다. */}
                  <Select
                    value={cell.name || 'none'}
                    onValueChange={(value) => onChange(renumberPlated(cells.map((item, i) => (i === index ? { ...item, name: !value || value === 'none' ? '' : String(value) } : item))))}
                  >
                    <SelectTrigger
                      aria-label="항목"
                      className={cn('h-9 w-[80px] shrink-0 justify-start gap-0 rounded-none border-0 bg-transparent px-2 text-[12px] font-semibold text-black shadow-none hover:bg-slate-100 focus-visible:ring-0 print:hover:bg-transparent [&_svg]:hidden', !cell.name && 'font-normal text-slate-300 print:text-transparent')}
                    >
                      <span className="truncate">{cell.name || '항목'}</span>
                    </SelectTrigger>
                    <SelectContent className="min-w-32">
                      <SelectGroup>
                        <SelectItem value="none" className="py-2 text-sm text-muted-foreground">선택 안 함</SelectItem>
                        {cell.name && !(DIMENSION_NAMES as readonly string[]).includes(cell.name) && (
                          <SelectItem value={cell.name} className="py-2 text-base font-bold">{cell.name}</SelectItem>
                        )}
                        {DIMENSION_NAMES.map((name) => (
                          <SelectItem key={name} value={name} className="py-2 text-base font-bold">{name}</SelectItem>
                        ))}
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                <input value={cell.value} autoComplete="off" onChange={(event) => edit(index, { value: event.target.value })} className="h-9 min-w-0 flex-1 bg-transparent px-2 pr-1 text-right text-[14px] text-black outline-none" />
                <span className="pr-2 text-[12px] font-semibold text-black">mm</span>
              </div>
            )
          })}
        </div>
      ))}
    </>
  )
}

export function Section({
  title,
  note,
  judge,
  extra,
  children,
}: {
  title: string
  note?: string
  judge: ReactNode
  extra?: ReactNode
  children: ReactNode
}) {
  return (
    <section className="overflow-hidden  border border-black">
      <div className="flex items-center gap-2 border-b border-black bg-slate-300 px-2.5 py-1.5">
        <h3 className="text-base font-bold text-black">{title}</h3>
        {extra}
        {note && <p className="truncate text-[12px] text-black">{note}</p>}
        <div className="ml-auto shrink-0">{judge}</div>
      </div>
      {children}
    </section>
  )
}

export function MiniField({
  label,
  value,
  onChange,
  unit,
  labelClass = 'w-11',
}: {
  label: string
  value: string
  onChange: (value: string) => void
  unit?: string
  labelClass?: string
}) {
  return (
    <label className="flex h-8 min-w-0 items-center border-t border-black">
      <span className={cn('shrink-0 whitespace-nowrap bg-white px-1 text-[12px] font-semibold text-black', labelClass)}>{label}</span>
      <input value={value} autoComplete="off" onChange={(event) => onChange(event.target.value)} className={cn('h-8 min-w-0 flex-1 bg-transparent px-1 text-[14px] text-black outline-none', unit && 'text-right')} />
      {unit && <span className="pr-1.5 text-[11px] font-semibold text-black">{unit}</span>}
    </label>
  )
}

export function PlatingColumn({
  title,
  note,
  judge,
  extra,
  children,
}: {
  title: string
  note: string
  judge: ReactNode
  extra?: ReactNode
  children: ReactNode
}) {
  return (
    <div className="min-w-0">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 bg-slate-300 px-1.5 py-1.5 print:h-9 print:flex-nowrap print:py-0">
        <h3 className="text-[14px] font-bold text-black">{title}</h3>
        {extra}
        <div className="ml-auto shrink-0">{judge}</div>
      </div>
      <p className="truncate border-t border-black px-1.5 py-0.5 text-[11px] text-black">{note}</p>
      {children}
    </div>
  )
}

export function WorkDate({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
    <label className="flex items-center gap-1 text-black">
      <span className={cn('whitespace-nowrap text-[12px] font-semibold', !value && 'work-date-label')}>작업일자</span>
      <input type="date" value={value} onChange={(event) => onChange(event.target.value)} className={cn('work-date-field h-6 w-[7.5rem] border-0 bg-transparent p-0 text-[13px] text-black outline-none', !value && 'work-date-empty')} />
      <span className="work-date-print hidden text-[13px] text-black">{value}</span>
    </label>
  )
}
