'use client'

import { cn } from '@/lib/utils'
import { SearchableCombobox } from '@/components/ui/searchable-combobox'
import { type Judgment } from './model'

export function ResultMark({ value, onChange, disabled }: { value: string; onChange: (value: string) => void; disabled?: boolean }) {
  return (
    <div className="flex items-center justify-center">
      <div className="flex items-center justify-center gap-1 print:hidden">
      {(['OK', 'NG'] as const).map((option) => {
        const selected = value === option
        return (
          <button
            key={option}
            type="button"
            disabled={disabled}
            onClick={() => onChange(option)}
            className={cn(
              'h-7 min-w-10 rounded border px-2 text-[12px] font-bold',
              selected ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-300 bg-white text-slate-400',
              disabled && 'pointer-events-none',
            )}
          >
            {option}
          </button>
        )
      })}
      </div>
      <span className="hidden text-[13px] font-bold print:inline">{value}</span>
    </div>
  )
}

export function Field({
  value,
  onChange,
  className,
  type = 'text',
  placeholder,
}: {
  value: string
  onChange: (value: string) => void
  className?: string
  type?: string
  placeholder?: string
}) {
  return (
    <input
      type={type}
      value={value}
      placeholder={placeholder}
      onChange={(event) => onChange(event.target.value)}
      className={cn('w-full bg-transparent px-1 text-center text-[13px] text-slate-900 outline-none placeholder:text-slate-300', className)}
    />
  )
}

export function CatalogField({
  configName,
  options,
  value,
  onChange,
  disabled,
}: {
  configName: string
  options: string[]
  value: string
  onChange: (value: string) => void
  disabled: boolean
}) {
  return (
    <SearchableCombobox
      configName={configName}
      options={options}
      listAll
      listClassName="max-h-[min(24rem,70vh)]"
      value={value}
      onChange={onChange}
      placeholder=""
      creatable={false}
      disabled={disabled}
      className="sheet-combo h-8 justify-start rounded-none border-0 bg-transparent px-1 text-left text-[13px] font-normal text-slate-900 shadow-none hover:bg-transparent"
    />
  )
}

export function PassStamp({ judgment, date }: { judgment: Judgment; date: string }) {
  const pass = judgment === '합격'
  const ink = pass ? 'border-blue-700 text-blue-700' : 'border-rose-600 text-rose-600'
  // 도장처럼 살짝 기울이고, 바깥 테두리와 안쪽 테두리를 겹쳐 두 겹으로 보이게 한다.
  return (
    <div className={cn('relative flex h-[30mm] w-[30mm] -rotate-[8deg] items-center justify-center rounded-full border-[3px] opacity-90 mix-blend-multiply', ink)}>
      <div className={cn('absolute inset-[1.5mm] rounded-full border-[1.2px]', ink)} />
      <div className="flex flex-col items-center text-center leading-tight">
        <span className="text-[9px] font-semibold tracking-[0.25em]">우리하이피</span>
        <span className="my-0.5 h-px w-[18mm] bg-current" />
        <span className="text-[19px] font-black tracking-[0.12em]">{judgment}</span>
        <span className="my-0.5 h-px w-[18mm] bg-current" />
        <span className="text-[9px] font-semibold">{date}</span>
        <span className="text-[9px] font-semibold tracking-[0.3em]">QC</span>
      </div>
    </div>
  )
}
