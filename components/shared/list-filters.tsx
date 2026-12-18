'use client'

import { useState } from 'react'
import { Check, ChevronsUpDown, Search, X } from 'lucide-react'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { chosungSearch } from '@/lib/korean'
import { cn } from '@/lib/utils'

export function FilterChip({ label, onClear }: { label: string; onClear: () => void }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border bg-card py-0.5 pl-2.5 pr-1 text-xs font-medium">
      {label}
      <button type="button" onClick={onClear} className="rounded-full p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground" aria-label={`${label} 필터 지우기`}>
        <X className="h-3 w-3" />
      </button>
    </span>
  )
}

export function FilterSelect({
  label,
  value,
  onChange,
  allLabel,
  options,
  counts,
  format,
  compact,
  search,
  disabled,
  className,
  triggerData,
  disabledOption,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  /** 맨 위 "전체" 항목 이름. compact 에서는 쓰지 않는다. */
  allLabel?: string
  options: string[]
  counts?: Map<string, number>
  format?: (value: string) => string
  /** 입력 폼 안에 넣는 작은 선택칸: 위 제목·"전체"·검색·개수 없이 선택지만 보여 준다. 선택지가 몇 개 안 될 때. */
  compact?: boolean
  /** compact 이어도 검색창을 보여 준다 (선택지가 많을 때) */
  search?: boolean
  disabled?: boolean
  /** compact 일 때 선택칸 크기 */
  className?: string
  /** 선택칸 버튼에 붙일 data-* 속성 (키보드로 칸을 옮겨 다니는 화면이 칸을 찾는 데 쓴다) */
  triggerData?: Record<`data-${string}`, string>
  /** 보이지만 고를 수 없는 항목 (이미 쓴 값 등) */
  disabledOption?: (value: string) => boolean
}) {
  const [open, setOpen] = useState(false)
  const [keyword, setKeyword] = useState('')
  const show = (option: string) => (format ? format(option) : option)
  const trimmed = keyword.trim()
  const shown = trimmed ? options.filter((option) => chosungSearch(show(option), trimmed)) : options
  const pick = (next: string) => {
    onChange(next)
    setOpen(false)
    setKeyword('')
  }

  return (
    <div className={compact ? 'shrink-0' : 'space-y-1.5 text-sm font-medium'}>
      {!compact && <span>{label}</span>}
      <Popover
        open={open}
        onOpenChange={(next) => {
          setOpen(next)
          if (!next) setKeyword('')
        }}
      >
        <PopoverTrigger
          {...triggerData}
          disabled={disabled}
          aria-label={compact ? label : undefined}
          className={cn(
            'flex h-10 w-full items-center gap-2 rounded-lg border border-input bg-background px-3 text-left text-sm font-normal transition-colors hover:bg-muted/60 disabled:cursor-not-allowed disabled:opacity-60',
            compact && 'h-9',
            !compact && value !== 'all' && 'border-foreground/25 font-semibold',
            compact && className,
          )}
        >
          <span className={cn('min-w-0 flex-1 truncate', !compact && value === 'all' && 'text-muted-foreground', compact && 'font-normal')}>
            {value === 'all' ? allLabel : show(value)}
          </span>
          <ChevronsUpDown className="h-4 w-4 shrink-0 text-muted-foreground" />
        </PopoverTrigger>
        <PopoverContent align="start" className={cn('gap-0 p-0', compact ? cn('w-max min-w-(--anchor-width) max-w-80', search && 'min-w-48') : 'w-(--anchor-width) min-w-64')}>
          {(!compact || search) && <div className="flex items-center gap-2 border-b px-3 py-2.5">
            <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
            <input
              autoFocus
              value={keyword}
              onChange={(event) => setKeyword(event.target.value)}
              onKeyDown={(event) => {
                if (event.nativeEvent.isComposing) return
                if (event.key === 'Enter' && shown[0]) pick(shown[0])
              }}
              placeholder={`${label} 검색 (초성 가능)`}
              className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
            />
          </div>}
          <div className="max-h-72 overflow-y-auto p-1">
            {!compact && !trimmed && (
              <FilterOption selected={value === 'all'} label={allLabel ?? ''} muted onClick={() => pick('all')} />
            )}
            {shown.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">검색 결과 없음</p>
            ) : (
              shown.map((option) => (
                <FilterOption
                  key={option}
                  selected={value === option}
                  label={show(option)}
                  count={counts?.get(option)}
                  disabled={disabledOption?.(option)}
                  onClick={() => pick(option)}
                />
              ))
            )}
          </div>
          {!compact && <p className="border-t px-3 py-1.5 text-xs text-muted-foreground">{options.length}개</p>}
        </PopoverContent>
      </Popover>
    </div>
  )
}

function FilterOption({
  selected,
  label,
  count,
  muted,
  disabled,
  onClick,
}: {
  selected: boolean
  label: string
  count?: number
  muted?: boolean
  onClick: () => void
  disabled?: boolean
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cn(
        'flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-sm transition-colors disabled:pointer-events-none disabled:opacity-40',
        selected ? 'bg-primary/5 font-semibold text-primary' : 'hover:bg-muted',
        muted && !selected && 'text-muted-foreground',
      )}
    >
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {count != null && <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{count.toLocaleString('ko-KR')}</span>}
      <Check className={cn('h-4 w-4 shrink-0 text-primary', !selected && 'invisible')} />
    </button>
  )
}
