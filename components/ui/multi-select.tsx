'use client'

import { useState } from 'react'
import { Check, ChevronDown, Search } from 'lucide-react'
import { chosungSearch } from '@/lib/korean'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'

type Option = {
  label: string
  value: string
}

interface MultiSelectProps {
  options: (string | Option)[]
  value: string[]
  onChange: (value: string[]) => void
  placeholder?: string
  /** 주면 선택칸 대신 이름이 적힌 둥근 버튼으로 보인다 */
  label?: string
  /** label 버튼 앞에 붙이는 그림 */
  icon?: React.ReactNode
  /** label 버튼에서 값을 골랐을 때의 색 */
  activeClassName?: string
}

export function MultiSelect({
  options,
  value,
  onChange,
  placeholder = '전체',
  label,
  icon,
  activeClassName = 'text-primary',
}: MultiSelectProps) {
  const [query, setQuery] = useState('')

  const toggleValue = (item: string) => {
    onChange(
      value.includes(item)
        ? value.filter(v => v !== item)
        : [...value, item]
    )
  }

  const selectedLabels = options
    .filter(option => {
      const item =
        typeof option === 'string'
          ? { label: option, value: option }
          : option

      return value.includes(item.value)
    })
    .map(option =>
      typeof option === 'string'
        ? option
        : option.label
    )

  const displayText =
    value.length === 0
      ? placeholder
      : value.length === 1
        ? selectedLabels[0]
        : `${value.length}개 선택`

  const shown = options.filter(option => chosungSearch(typeof option === 'string' ? option : option.label, query.trim()))

  return (
    <Popover onOpenChange={() => setQuery('')}>
      <PopoverTrigger
        className={label
          ? `flex h-8 max-w-60 items-center gap-1.5 rounded-lg px-2.5 text-[13px] font-semibold transition-colors hover:bg-muted ${value.length ? activeClassName : 'text-muted-foreground hover:text-foreground'}`
          : 'flex h-9 w-full items-center justify-between rounded-md border border-input bg-background px-3 py-2 text-sm font-normal'}
      >
        {label && icon}
        <span className="truncate">{!label ? displayText : value.length ? `${label} ${value.length}` : label}</span>
        <ChevronDown className="w-4 h-4 shrink-0 opacity-50" />
      </PopoverTrigger>

      <PopoverContent
        className={label ? 'w-auto min-w-60 max-w-[90vw] gap-0 overflow-hidden p-0' : 'w-[var(--radix-popover-trigger-width)] p-1'}
        align="start"
      >
        {label && (
          <div className="relative border-b border-border">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder={`${label} 검색`}
              aria-label={`${label} 검색`}
              className="h-10 w-full bg-transparent pl-9 pr-3 text-sm outline-none placeholder:text-muted-foreground"
            />
          </div>
        )}
        <div className={label ? 'max-h-60 overflow-y-auto p-1' : 'max-h-60 overflow-y-auto'}>
          {label && shown.length === 0 && <p className="py-6 text-center text-xs text-muted-foreground">검색 결과 없음</p>}
          {shown.map(option => {
            const item =
              typeof option === 'string'
                ? { label: option, value: option }
                : option

            const selected = value.includes(item.value)

            return (
              <button
                key={item.value}
                type="button"
                aria-pressed={selected}
                onClick={() => toggleValue(item.value)}
                className={`flex w-full items-center justify-between gap-3 rounded-md px-2.5 py-2 text-left text-sm ${selected ? 'bg-primary/10 font-semibold text-primary' : 'hover:bg-accent'}`}
              >
                <span className="whitespace-nowrap">{item.label}</span>
                <Check className={`h-4 w-4 shrink-0 ${selected ? '' : 'invisible'}`} />
              </button>
            )
          })}
        </div>
        {label && (
          <div className="flex items-center justify-between gap-3 border-t border-border bg-muted/40 px-3 py-2 text-xs">
            <span className="text-muted-foreground">{value.length}개 선택</span>
            <button type="button" disabled={value.length === 0} onClick={() => onChange([])} className="font-semibold text-primary disabled:text-muted-foreground disabled:opacity-50">
              선택 해제
            </button>
          </div>
        )}
      </PopoverContent>
    </Popover>
  )
}