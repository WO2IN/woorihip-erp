'use client'

import { SortAsc, SortDesc, CheckSquare, Square } from 'lucide-react'
import { Label } from '@/components/ui/label'
import { DocumentMetadata } from '@/lib/types'
import { yearFromIssueDate } from '@/lib/lot'
import { LIST_GRID } from './file-card'
import { cn } from '@/lib/utils'

export type Level = 'docType' | 'year' | 'files'

export function docNavYear(doc: DocumentMetadata) {
  return yearFromIssueDate(doc.issueDate) || doc.year
}
export type SortField =
  | 'filename'
  | 'documentType'
  | 'product'
  | 'lot'
  | 'issueDate'
  | 'quantity'
  | 'company'
export type SortDir = 'asc' | 'desc'

export function FilterField({
  label,
  children,
}: {
  label: string
  children: React.ReactNode
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <Label className="text-xs text-muted-foreground">
        {label}
      </Label>
      {children}
    </div>
  )
}

export const LIST_COLUMNS: { field: SortField; label: string; align: string }[] = [
  { field: 'company', label: '업체', align: 'justify-start' },
  { field: 'documentType', label: '유형', align: 'justify-center' },
  { field: 'product', label: '품목', align: 'justify-center' },
  { field: 'lot', label: 'LOT', align: 'justify-start' },
  { field: 'issueDate', label: '발행일', align: 'justify-center' },
  { field: 'quantity', label: '수량', align: 'justify-end' },
]

export function ListHeader({
  handleListSort,
  sortField,
  sortDir,
  allSelected,
  onToggleAll,
}: {
  handleListSort: (field: SortField) => void
  sortField: SortField
  sortDir: SortDir
  allSelected: boolean
  onToggleAll: () => void
}) {
  return (
    <div className="sticky -top-4 z-10 flex items-center gap-3 border-b border-border bg-muted px-4 py-2 shadow-[0_1px_0_0_var(--border)]">
      <button
        type="button"
        aria-label="전체 선택"
        className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md hover:bg-muted"
        onClick={onToggleAll}
      >
        {allSelected
          ? <CheckSquare className="h-5 w-5 text-primary" />
          : <Square className="h-5 w-5 text-muted-foreground" />}
      </button>
      <div className="w-9 shrink-0" />
      <div className={cn('min-w-0 flex-1', LIST_GRID)}>
        {LIST_COLUMNS.map(column => (
          <button
            key={column.field}
            type="button"
            onClick={() => handleListSort(column.field)}
            className={cn(
              'hidden md:flex items-center gap-1 whitespace-nowrap rounded-md px-1.5 py-1 text-xs font-semibold text-muted-foreground transition-colors hover:bg-muted hover:text-foreground',
              column.align,
              sortField === column.field && 'text-foreground',
            )}
          >
            {column.label}
            {sortField === column.field && (
              sortDir === 'asc'
                ? <SortAsc className="h-3.5 w-3.5" />
                : <SortDesc className="h-3.5 w-3.5" />
            )}
          </button>
        ))}
      </div>
      <div className="w-8 shrink-0" />
    </div>
  )
}
