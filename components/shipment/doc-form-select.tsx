'use client'

import { BAND_BUTTON } from '@/components/shared/page-header'
import { DEFAULT_FORM_ID, DOC_FORMS, OUTGOING_DEFAULT_FORM_ID, type DocFormKind } from '@/lib/doc-forms'
import { cn } from '@/lib/utils'
import { FilterSelect } from '@/components/shared/list-filters'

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
    <div className="no-print">
      <FilterSelect
        compact
        label="성적서 양식"
        className={cn(BAND_BUTTON, 'h-9 min-w-40 rounded-md px-3 text-sm')}
        disabled={disabled}
        value={selected.id}
        options={forms.map((form) => form.id)}
        format={(id) => `양식 · ${forms.find((form) => form.id === id)?.label ?? id}`}
        onChange={(id) => { if (id !== selected.id) onChange(id) }}
      />
    </div>
  )
}
