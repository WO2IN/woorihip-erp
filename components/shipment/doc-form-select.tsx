'use client'

import { Check, ChevronDown, LayoutTemplate } from 'lucide-react'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { BAND_BUTTON } from '@/components/shared/page-header'
import { DEFAULT_FORM_ID, DOC_FORMS, OUTGOING_DEFAULT_FORM_ID, type DocFormKind } from '@/lib/doc-forms'
import { cn } from '@/lib/utils'

/** 문서 머리글에서 양식을 고르는 목록. 고른 양식 id는 문서에 저장된다. */
export function DocFormSelect({
  kind,
  value,
  onChange,
  disabled,
}: {
  kind: DocFormKind
  value?: string
  onChange: (formId: string) => void
  disabled?: boolean
}) {
  const forms = DOC_FORMS[kind]
  const selectedId = value || (kind === 'outgoing' ? OUTGOING_DEFAULT_FORM_ID : DEFAULT_FORM_ID)
  const selected = forms.find((form) => form.id === selectedId) ?? forms[0]
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        disabled={disabled}
        className={cn(BAND_BUTTON, 'no-print inline-flex h-9 items-center gap-1.5 rounded-md px-3 text-sm font-medium')}
      >
        <LayoutTemplate className="h-4 w-4 text-slate-500" />
        <span className="text-slate-500">양식</span>
        <span className="font-semibold">{selected.label}</span>
        <ChevronDown className="h-3.5 w-3.5 opacity-60" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56 p-1.5">
        <p className="px-2 pb-1.5 pt-1 text-[11px] font-semibold text-slate-400">성적서 양식</p>
        {forms.map((form, index) => {
          const active = form.id === selectedId
          return (
            <DropdownMenuItem
              key={form.id}
              onClick={() => { if (!active) onChange(form.id) }}
              className={cn('gap-2.5 rounded-lg px-2 py-2', active && 'bg-blue-50 dark:bg-blue-500/10')}
            >
              <span className={cn(
                'flex size-7 shrink-0 items-center justify-center rounded-md text-xs font-bold',
                active ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-500 dark:bg-white/10 dark:text-slate-300',
              )}>
                {index + 1}
              </span>
              <span className={cn('flex-1 text-sm', active ? 'font-semibold text-blue-700 dark:text-blue-300' : 'text-slate-800 dark:text-slate-100')}>{form.label}</span>
              {active && <Check className="h-4 w-4 shrink-0 text-blue-600 dark:text-blue-300" strokeWidth={3} />}
            </DropdownMenuItem>
          )
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
