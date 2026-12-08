'use client'

import { useEffect, useState } from 'react'
import { CUSTOMER_NC_DEFECT_TYPES } from '@/lib/non-conformity'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger } from '@/components/ui/select'
import { SearchableCombobox } from '@/components/ui/searchable-combobox'
import { cn } from '@/lib/utils'
import { FILTER_ALL, type CustomerNcForm, productsForCompany } from './model'

export function CustomerNcFields({
  form,
  setForm,
  companies,
  productsByCompany,
  onCompaniesChange,
  wide = false,
  showCountermeasure = true,
}: {
  form: CustomerNcForm
  setForm: React.Dispatch<React.SetStateAction<CustomerNcForm>>
  companies: string[]
  productsByCompany: Record<string, string[]>
  onCompaniesChange: (next: string[]) => void
  wide?: boolean
  showCountermeasure?: boolean
}) {
  const companyProducts = productsForCompany(productsByCompany, form.occurrenceCompany)
  const [partManual, setPartManual] = useState(false)
  useEffect(() => {
    if (!form.occurrenceCompany && !form.partNo) setPartManual(false)
  }, [form.occurrenceCompany, form.partNo])
  const fieldLabel = 'text-xs font-medium text-slate-500'
  const noteClass = 'h-28 min-h-28 resize-none overflow-auto leading-relaxed'
  return (
    <div className="space-y-4">
      <div className={cn('grid gap-3', wide ? 'sm:grid-cols-4' : 'grid-cols-1')}>
        <label className="block space-y-1.5">
          <span className={fieldLabel}>접수일</span>
          <Input type="date" value={form.occurrenceDate} onChange={(e) => setForm((f) => ({ ...f, occurrenceDate: e.target.value }))} />
        </label>
        <label className="block space-y-1.5">
          <span className={fieldLabel}>회신기한</span>
          <Input type="date" value={form.responseDueDate} onChange={(e) => setForm((f) => ({ ...f, responseDueDate: e.target.value }))} />
        </label>
        <label className="block space-y-1.5">
          <span className={fieldLabel}>불량수량</span>
          <Input inputMode="decimal" placeholder="EA" value={form.defectQty} onChange={(e) => setForm((f) => ({ ...f, defectQty: e.target.value }))} />
        </label>
        <label className="block space-y-1.5">
          <span className={fieldLabel}>불량유형</span>
          <Select
            value={form.defectType || FILTER_ALL}
            onValueChange={(defectType) => setForm((f) => ({ ...f, defectType: !defectType || defectType === FILTER_ALL ? '' : defectType }))}
          >
            <SelectTrigger className="w-full">
              {form.defectType || '선택'}
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                <SelectItem value={FILTER_ALL}>선택</SelectItem>
                {CUSTOMER_NC_DEFECT_TYPES.map((type) => (
                  <SelectItem key={type} value={type}>{type}</SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
        </label>
      </div>
      <div className={cn('grid gap-3', wide && 'sm:grid-cols-2')}>
        <div className="space-y-1.5">
          <p className={fieldLabel}>고객사</p>
          <SearchableCombobox
            appearance="form"
            configName="companies"
            options={companies}
            recentOptions={companies.slice(0, 5)}
            listAll
            value={form.occurrenceCompany}
            onChange={(occurrenceCompany) => setForm((f) => {
              const parts = productsForCompany(productsByCompany, occurrenceCompany)
              const keepPart = partManual || parts.includes(f.partNo)
              return { ...f, occurrenceCompany, partNo: keepPart ? f.partNo : '' }
            })}
            onOptionsChange={onCompaniesChange}
            placeholder="고객사 검색"
          />
        </div>
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <p className={fieldLabel}>품번</p>
            <button
              type="button"
              onClick={() => setPartManual((current) => !current)}
              className="rounded-md px-1.5 py-0.5 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-50 dark:text-emerald-300 dark:hover:bg-emerald-500/10"
            >
              {partManual ? '목록에서 선택' : '직접 입력'}
            </button>
          </div>
          {partManual ? (
            <Input
              value={form.partNo}
              onChange={(e) => setForm((f) => ({ ...f, partNo: e.target.value }))}
              placeholder="품번을 입력해 주세요"
              className="h-10"
            />
          ) : (
            <SearchableCombobox
              key={form.occurrenceCompany.trim() || 'part'}
              appearance="form"
              configName="products"
              options={companyProducts}
              listAll
              clearable
              disabled={!form.occurrenceCompany.trim()}
              value={form.partNo}
              onChange={(partNo) => setForm((f) => ({ ...f, partNo }))}
              placeholder={form.occurrenceCompany.trim() ? (companyProducts.length ? `${form.occurrenceCompany.trim()} 품번` : '성적서·입고에 품번이 없습니다') : '고객사를 먼저 선택해 주세요'}
              listCaption={form.occurrenceCompany.trim() ? `${form.occurrenceCompany.trim()} 품번 ${companyProducts.length}개` : undefined}
            />
          )}
        </div>
      </div>
      <div className={cn('grid gap-3', wide && showCountermeasure && 'sm:grid-cols-2')}>
        <label className="block space-y-1.5">
          <span className={fieldLabel}>부적합 내용</span>
          <Textarea
            placeholder="부적합 내용을 입력해 주세요"
            value={form.description}
            onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
            style={{ fieldSizing: 'fixed' }}
            className={noteClass}
          />
        </label>
        {showCountermeasure ? (
          <label className="block space-y-1.5">
            <span className={fieldLabel}>대책 내용</span>
            <Textarea
              placeholder="대책 내용을 입력해 주세요"
              value={form.remarks}
              onChange={(e) => setForm((f) => ({ ...f, remarks: e.target.value }))}
              style={{ fieldSizing: 'fixed' }}
              className={noteClass}
            />
          </label>
        ) : null}
      </div>
    </div>
  )
}
