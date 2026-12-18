'use client'

import { FilterSelect } from '@/components/shared/list-filters'
import { cn } from '@/lib/utils'

interface CellSelectProps {
  value: string
  options: readonly string[]
  onChange: (value: string) => void
  placeholder?: string
  className?: string
  'aria-label'?: string
  disabled?: boolean
}

/**
 * 점검표 칸·항목 편집줄 안에 넣는 작은 선택칸. 기본 브라우저 목록 대신 FilterSelect 를 쓴다.
 * className 이 없으면 표 칸 안의 테두리 없는 글자만 보이고, 있으면(항목 편집줄) 그 모양을 따른다.
 */
export function CellSelect({
  value,
  options,
  onChange,
  placeholder = '선택',
  className,
  'aria-label': ariaLabel,
  disabled = false,
}: CellSelectProps) {
  const choices = value && !options.includes(value) ? [value, ...options] : [...options]

  return (
    <FilterSelect
      compact
      label={ariaLabel ?? placeholder}
      disabled={disabled}
      value={value}
      options={choices}
      format={(option) => option || placeholder}
      onChange={onChange}
      className={cn(
        'print-compact-select h-8 w-full',
        !className && 'justify-center gap-0 rounded-none border-0 bg-transparent px-0.5 text-xs shadow-none hover:bg-muted/40 disabled:opacity-100 [&>svg]:hidden [&>span]:text-center [&>span]:font-semibold',
        className,
      )}
    />
  )
}
