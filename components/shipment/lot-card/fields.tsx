'use client'

import { useState, type ReactNode } from 'react'
import { SignatureOrName } from '@/components/shared/signature-or-name'
import { SearchableCombobox } from '@/components/ui/searchable-combobox'
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger } from '@/components/ui/select'
import { barcodeSvg } from '@/lib/barcode-label'
import { cn } from '@/lib/utils'
import { DIMENSION_NAMES, PlatedItem, renumberPlated, SPEC_KINDS, specNumber, parseSpec, formatSpec, PLATED_CELLS } from './model'

/**
 * 체크칸 고르기 (□ OK □ NG, □ 합격 □ 불합격 □ 특채). 화면과 인쇄가 같은 모양이고, 고른 칸만 까맣게 채운다.
 * 다시 누르면 선택이 풀린다.
 */
export function Choice<T extends string>({ options, value, onChange }: { options: readonly T[]; value: string; onChange: (value: T | '') => void }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      {options.map((option) => {
        const selected = value === option
        return (
          <button
            key={option}
            type="button"
            aria-pressed={selected}
            onClick={() => onChange(selected ? '' : option)}
            className="inline-flex items-center gap-1 text-[15px] font-bold text-black"
          >
            <span className="grid size-3.5 shrink-0 place-items-center rounded-[2px] border-[1.5px] border-black bg-white">
              {selected && <span className="size-2 bg-black print:[print-color-adjust:exact]" />}
            </span>
            {option}
          </button>
        )
      })}
    </span>
  )
}

export const OK_NG = ['OK', 'NG'] as const
export const JUDGES = ['합격', '불합격', '특채'] as const

/** 이름이 위에 붙은 칸. 시안 C 의 기본 칸 모양 (이름 작게 위, 값 크게 아래). 칸 어디를 눌러도 입력으로 간다. */
export function Cell({ label, className, children }: { label: ReactNode; className?: string; children: ReactNode }) {
  return (
    <label className={cn('flex min-h-[17.5mm] min-w-0 cursor-text flex-col justify-between border-b border-r border-black px-2 py-1', className)}>
      <span className="text-[12px] font-bold text-slate-600">{label}</span>
      <span className="flex min-w-0 items-center">{children}</span>
    </label>
  )
}

const valueInput = 'h-8 min-w-0 flex-1 bg-transparent text-[18px] font-bold text-black outline-none'

export function TextInput({ value, onChange, unit, type = 'text', className }: { value: string; onChange: (value: string) => void; unit?: string; type?: 'text' | 'date'; className?: string }) {
  return (
    <>
      <input type={type} value={value ?? ''} autoComplete="off" onChange={(event) => onChange(event.target.value)} className={cn(valueInput, className)} />
      {unit && <span className="shrink-0 pl-1 text-[13px] font-semibold text-slate-500">{unit}</span>}
    </>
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
 * 무게 입력: 숫자 + 단위 목록. 단위를 따로 고르지 않으면 defaultUnit(보통 전체 무게에 적힌 단위, 처음 Kg 로 등록되면 Kg)이 자동으로 붙는다.
 * 값은 '77 Kg' 처럼 한 글자열로 저장한다.
 */
export function WeightInput({ label, value, onChange, defaultUnit = 'Kg', className, inputClassName }: { label: string; value: string; onChange: (value: string) => void; defaultUnit?: string; className?: string; inputClassName?: string }) {
  const { num, unit: written } = splitWeight(value)
  const [picked, setPicked] = useState('')
  const unit = written || picked || defaultUnit
  const join = (nextNum: string, nextUnit: string) => (nextNum.trim() ? `${nextNum.trim()} ${nextUnit}` : '')
  return (
    <span className={cn('flex min-w-0 items-center', className)}>
      <input
        aria-label={label}
        value={num}
        inputMode="decimal"
        autoComplete="off"
        onChange={(event) => onChange(join(event.target.value, unit))}
        className={cn('h-8 min-w-0 flex-1 bg-transparent text-[18px] font-bold text-black outline-none', inputClassName)}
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
          className="h-8 w-auto shrink-0 justify-center gap-0 rounded-none border-0 bg-transparent px-1 text-[15px] font-bold text-inherit shadow-none hover:bg-black/10 focus-visible:ring-0 print:hover:bg-transparent [&_svg]:hidden"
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
    </span>
  )
}

/** 목록에서 고르는 칸 (고객·품명). 이름은 바깥 Cell 이 단다. */
export function ListInput({ configName, options, value, onChange, onOptionsChange, creatable = true }: { configName: string; options: string[]; value: string; onChange: (value: string) => void; onOptionsChange: (options: string[]) => void; creatable?: boolean }) {
  return (
    <SearchableCombobox
      configName={configName}
      options={options}
      listAll
      listClassName="max-h-[min(24rem,70vh)]"
      value={value}
      onChange={onChange}
      onOptionsChange={onOptionsChange}
      placeholder=""
      creatable={creatable}
      className="h-8 flex-1 rounded-none border-0 bg-transparent px-0 text-[18px] font-bold text-black shadow-none hover:bg-transparent print:[&_[role=button]]:hidden print:[&_svg]:hidden"
    />
  )
}

/** 머리글의 LOT 번호 상자: LOT 번호(고쳐 쓸 수 있음) + 바코드. */
export function LotBox({ lotNo, barcode, onLotNo }: { lotNo: string; barcode: string; onLotNo: (value: string) => void }) {
  const svg = barcode ? barcodeSvg(barcode) : null
  return (
    <div className="flex w-[64mm] shrink-0 flex-col items-center rounded-md border-2 border-black px-3 py-1.5">
      <span className="self-start text-[10px] font-bold text-slate-600">LOT No.</span>
      <input
        aria-label="LOT No."
        value={lotNo}
        autoComplete="off"
        onChange={(event) => onLotNo(event.target.value)}
        className="h-8 w-full bg-transparent text-center font-mono text-[24px] font-black tracking-tight text-black outline-none"
      />
      {svg ? (
        <>
          <div className="mt-0.5 h-[10mm] w-full [&_svg]:h-full [&_svg]:w-full" dangerouslySetInnerHTML={{ __html: svg }} />
          <span className="font-mono text-[10px] tracking-[0.2em] text-black">{barcode}</span>
        </>
      ) : (
        <span className="mt-1 flex h-[13mm] w-full items-center justify-center text-[11px] text-slate-400 print:hidden">바코드 없음</span>
      )}
    </div>
  )
}

export function ApprovalBox({ name, jobTitle }: { name: string; jobTitle?: string }) {
  // 작성: 지금 로그인한 사람의 서명을 자동으로 넣는다. 승인: 조승현 부장 서명.
  const writer = [name, jobTitle].filter(Boolean).join(' ')
  return (
    <div className="flex w-[66mm] shrink-0 flex-col self-stretch">
      <table className="h-full w-full table-fixed border-collapse text-center">
        <colgroup>
          <col className="w-7" />
          <col />
          <col />
        </colgroup>
        <tbody>
          <tr>
            <th rowSpan={3} className="border border-black bg-slate-300 px-0.5 text-[12px] font-extrabold tracking-[0.25em] text-black [writing-mode:vertical-rl] print:[print-color-adjust:exact]">
              결재
            </th>
            {(['작성', '승인'] as const).map((label) => (
              <th key={label} className="border border-black bg-white py-1 text-[13px] font-bold text-black">{label}</th>
            ))}
          </tr>
          <tr>
            <td className="h-14 border border-black bg-white px-1">
              <SignatureOrName src="/api/auth/signature" name={writer} className="mx-auto h-11 w-auto max-w-[90%] object-contain" />
            </td>
            <td className="h-14 border border-black bg-white px-1">
              <SignatureOrName src="/api/auth/signature?approver=1" name="조승현 부장" className="mx-auto h-11 w-auto max-w-[90%] object-contain" />
            </td>
          </tr>
          <tr>
            <td className="border border-black bg-white px-1 py-1 text-[12px] font-semibold leading-none whitespace-nowrap text-black">{writer}</td>
            <td className="border border-black bg-white px-1 py-1 text-[12px] font-semibold leading-none whitespace-nowrap text-black">조승현 부장</td>
          </tr>
        </tbody>
      </table>
    </div>
  )
}

/** 도금 스펙 (범위·이상·이하…). 종류 버튼을 누를 때마다 바뀐다. 인쇄에는 '2 ~ 4μm' 처럼 글자만 나온다. */
export function SpecInput({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const parsed = parseSpec(value)
  const apply = (kind: string, from: string, to: string) => onChange(formatSpec(kind, from, to))
  const cycle = () => {
    const index = SPEC_KINDS.indexOf(parsed.kind as (typeof SPEC_KINDS)[number])
    const next = SPEC_KINDS[(index + 1) % SPEC_KINDS.length]
    apply(next, parsed.from, next === '범위' ? parsed.to : '')
  }
  const box = 'h-8 w-11 min-w-0 border-b border-slate-300 bg-transparent text-center text-[18px] font-bold text-black outline-none focus:border-black'
  return (
    <>
      <div className="no-print flex items-center justify-center gap-0.5">
        <input aria-label="도금 스펙" value={parsed.from} inputMode="decimal" autoComplete="off" onChange={(event) => apply(parsed.kind, specNumber(event.target.value), parsed.to)} className={box} />
        {parsed.kind === '범위' && (
          <>
            <span className="text-[16px] font-bold text-black">~</span>
            <input aria-label="도금 스펙 끝" value={parsed.to} inputMode="decimal" autoComplete="off" onChange={(event) => apply('범위', parsed.from, specNumber(event.target.value))} className={box} />
          </>
        )}
        <button
          type="button"
          onClick={cycle}
          className={cn('h-6 shrink-0 px-1 text-[11px] font-semibold', parsed.kind ? 'bg-slate-900 text-white' : 'text-slate-400 hover:bg-slate-100')}
        >
          {parsed.kind || '범위'}
        </button>
      </div>
      <span className="hidden text-[18px] font-bold text-black print:inline">{/\d/.test(value) ? value.replace(/μm/g, '') : ''}</span>
    </>
  )
}

/**
 * 치수 7칸 (한 줄). 칸 이름(항목)은 목록에서 고른다. 출하성적서 치수검사에 이름으로 맞춰 들어간다.
 * 이름이 빈 칸은 화면에서 흐린 안내 글씨만 보이고, 인쇄에는 빈칸으로 나온다.
 */
export function DimCells({ items, onChange }: { items: PlatedItem[]; onChange: (items: PlatedItem[]) => void }) {
  const cells = Array.from({ length: PLATED_CELLS }, (_, index) => items[index] ?? { name: '', value: '' })
  const edit = (index: number, partial: Partial<PlatedItem>) => onChange(cells.map((cell, i) => (i === index ? { ...cell, ...partial } : cell)))
  return (
    <div className="grid grid-cols-7">
      {cells.map((cell, index) => (
        <div key={index} className="flex min-h-[17.5mm] min-w-0 flex-col justify-between border-b border-r border-black px-1.5 py-1 last:border-r-0">
          <Select
            value={cell.name || 'none'}
            onValueChange={(value) => onChange(renumberPlated(cells.map((item, i) => (i === index ? { ...item, name: !value || value === 'none' ? '' : String(value) } : item))))}
          >
            <SelectTrigger
              aria-label="항목"
              className={cn('h-5 w-full justify-start gap-0 rounded-none border-0 bg-transparent px-0 text-[12px] font-bold text-slate-600 shadow-none hover:bg-slate-100 focus-visible:ring-0 print:hover:bg-transparent [&_svg]:hidden', !cell.name && 'font-normal text-slate-300 print:text-transparent')}
            >
              <span className="truncate">{cell.name || '항목'}</span>
            </SelectTrigger>
            <SelectContent className="min-w-32">
              <SelectGroup>
                <SelectItem value="none" className="py-2 text-sm text-muted-foreground">선택 안 함</SelectItem>
                {cell.name && !(DIMENSION_NAMES as readonly string[]).includes(cell.name.replace(/ [①-⑧]$/, '')) && (
                  <SelectItem value={cell.name} className="py-2 text-base font-bold">{cell.name}</SelectItem>
                )}
                {DIMENSION_NAMES.map((name) => (
                  <SelectItem key={name} value={name} className="py-2 text-base font-bold">{name}</SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
          <label className="flex min-w-0 flex-1 cursor-text items-end">
            <input aria-label={cell.name || '치수'} value={cell.value} autoComplete="off" onChange={(event) => edit(index, { value: event.target.value })} className="h-8 min-w-0 flex-1 bg-transparent text-[18px] font-bold text-black outline-none" />
            <span className="shrink-0 pb-1.5 pl-1 text-[12px] font-semibold text-slate-500">mm</span>
          </label>
        </div>
      ))}
    </div>
  )
}

/** 공정 구역: 머리줄(제목·기준) + 내용 */
export function Block({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <section className="border-[1.5px] border-black">
      <div className="flex items-center gap-3 border-b border-black bg-slate-100 px-2.5 py-1.5 print:[print-color-adjust:exact]">
        <h3 className="border-l-4 border-black pl-2 text-[18px] font-black leading-tight text-black">{title}</h3>
        {note && <span className="truncate text-[11px] text-slate-600">{note}</span>}
      </div>
      {children}
    </section>
  )
}

/** 구역 아래쪽 체크 줄: 왼쪽에 OK/NG 항목들, 오른쪽에 판정 */
export function CheckRow({ children, judge }: { children?: ReactNode; judge: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 px-2.5 py-2">
      {children}
      <span className="ml-auto flex items-center gap-2 text-[14px] font-bold text-black">판정 {judge}</span>
    </div>
  )
}

export function CheckItem({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <span className="flex items-center gap-2 text-[14px] font-bold text-black">
      {label}
      <Choice options={OK_NG} value={value} onChange={onChange} />
    </span>
  )
}
