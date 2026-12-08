'use client'

import { useEffect, useState, type ReactNode } from 'react'
import { Check } from 'lucide-react'
import { ProcessNcActionKey } from '@/lib/non-conformity'
import { CUSTOMER_NC_DEFECT_TYPES } from '@/lib/non-conformity'
import { FLOOR_OPTIONS } from '@/lib/floor'
import { linesOf, lineName as productionLineName } from '@/lib/production-lines'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { ProcessNcActionChecklist } from '@/components/quality/process-nc-action-chips'
import { SearchableCombobox } from '@/components/ui/searchable-combobox'
import { cn } from '@/lib/utils'
import { FILTER_ALL, STAGES, ProcessNcForm } from './model'

export function StageTrack({ current, onSelect }: { current: number; onSelect?: (index: number) => void }) {
  return (
    <div className="flex px-1" role="group" aria-label="진행 단계">
      {STAGES.map((label, index) => {
        const done = index < current
        const active = index === current
        const reached = index <= current
        return (
          <button
            key={label}
            type="button"
            disabled={!onSelect}
            aria-pressed={active}
            onClick={() => onSelect?.(index)}
            className={cn('flex min-w-0 flex-1 flex-col items-center border-0 bg-transparent p-0', onSelect ? 'cursor-pointer' : 'disabled:opacity-100')}
          >
            <span className="flex h-7 w-full items-center">
              <span className={cn('h-0.5 flex-1 rounded-full', index === 0 ? 'bg-transparent' : reached ? 'bg-emerald-500' : 'bg-slate-200 dark:bg-muted')} />
              <span
                className={cn(
                  'relative z-10 flex shrink-0 items-center justify-center rounded-full border-2',
                  active ? 'size-6 border-emerald-500 bg-emerald-500' : 'size-4',
                  done && 'border-emerald-500 bg-emerald-500',
                  !done && !active && 'border-slate-300 bg-white dark:border-muted-foreground/40 dark:bg-background',
                )}
                aria-hidden
              >
                {active ? <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-75" /> : null}
                {done ? <Check className="relative size-2.5 text-white" strokeWidth={3} /> : null}
              </span>
              <span className={cn('h-0.5 flex-1 rounded-full', index === STAGES.length - 1 ? 'bg-transparent' : done ? 'bg-emerald-500' : 'bg-slate-200 dark:bg-muted')} />
            </span>
            <span className={cn(
              'mt-1.5 w-full text-center text-xs leading-tight font-semibold',
              active ? 'text-emerald-700 dark:text-emerald-300' : done ? 'text-slate-700 dark:text-foreground' : 'text-slate-400',
              onSelect && !active && 'hover:text-emerald-700',
            )}>
              {label}
            </span>
          </button>
        )
      })}
    </div>
  )
}

export function SummaryCard({ label, value, unit, hint, tone }: { label: string; value: string; unit?: string; hint: string; tone?: 'amber' | 'rose' | 'emerald' }) {
  const valueClass = tone === 'rose' ? 'text-rose-600' : tone === 'amber' ? 'text-amber-600' : tone === 'emerald' ? 'text-emerald-700' : 'text-slate-900 dark:text-foreground'
  return (
    <div className="rounded-xl border bg-card px-3.5 py-3">
      <p className="text-[11px] font-medium text-slate-500">{label}</p>
      <p className={cn('mt-1 text-[1.65rem] font-bold leading-none tracking-tight tabular-nums', valueClass)}>
        {value}
        {unit ? <span className="ml-1 text-sm font-semibold text-slate-400">{unit}</span> : null}
      </p>
      <p className="mt-1.5 truncate text-[11px] text-muted-foreground" title={hint}>{hint}</p>
    </div>
  )
}

export function DetailNote({ label, tone, children }: { label: string; tone: 'rose' | 'emerald'; children: ReactNode }) {
  return (
    <section className="flex min-h-24 flex-1 flex-col overflow-hidden rounded-lg border bg-slate-50/70 dark:bg-muted/30">
      <p className="flex items-center gap-1.5 border-b bg-white/70 px-3 py-1.5 text-xs font-semibold text-slate-600 dark:bg-transparent dark:text-slate-300">
        <span className={cn('size-1.5 rounded-full', tone === 'rose' ? 'bg-rose-500' : 'bg-emerald-500')} aria-hidden />
        {label}
      </p>
      <div className="min-h-0 flex-1 overflow-auto whitespace-pre-wrap px-3 py-2 text-sm leading-relaxed text-slate-800 dark:text-foreground">
        {children}
      </div>
    </section>
  )
}

export function DetailField({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="truncate font-medium">{value}</dd>
    </div>
  )
}

export function productsForCompany(productsByCompany: Record<string, string[]>, company: string) {
  const name = company.trim().replace(/\s+/g, ' ')
  if (!name) return []
  const key = Object.keys(productsByCompany).find((item) => item.trim().replace(/\s+/g, ' ') === name)
  const list = key ? productsByCompany[key] : []
  return [...new Set(list.map((item) => item.trim()).filter(Boolean))]
}

export function InsetField({ label, className, children }: { label: string; className?: string; children: ReactNode }) {
  return (
    <div className={cn('flex h-[3.25rem] min-w-0 flex-col justify-center rounded-lg border border-slate-200 bg-white px-3 dark:border-border dark:bg-background', className)}>
      <p className="mb-0.5 text-[10px] font-medium leading-none text-slate-400">{label}</p>
      <div className="flex h-7 items-center">{children}</div>
    </div>
  )
}

export function ProcessNcFormFields({
  form,
  setForm,
  companies,
  productsByCompany,
  onCompaniesChange,
  onToggleAction,
  wide = false,
  showCountermeasure = true,
}: {
  form: ProcessNcForm
  setForm: React.Dispatch<React.SetStateAction<ProcessNcForm>>
  companies: string[]
  productsByCompany: Record<string, string[]>
  onCompaniesChange: (next: string[]) => void
  onToggleAction: (key: ProcessNcActionKey) => void
  wide?: boolean
  showCountermeasure?: boolean
}) {
  const companyProducts = productsForCompany(productsByCompany, form.customerCompany)
  const [partManual, setPartManual] = useState(false)
  useEffect(() => {
    if (!form.customerCompany && !form.partNo) setPartManual(false)
  }, [form.customerCompany, form.partNo])
  // 라인은 층마다 다르다 (작업 시작·완료에서 고르는 생산 라인과 같은 목록).
  const floorNo = Number.parseInt(form.occurrenceLine, 10)
  const lineChoices = linesOf(floorNo).map((line) => productionLineName(floorNo, line.no))
  if (form.lineName && !lineChoices.includes(form.lineName)) lineChoices.unshift(form.lineName)
  // 담당자 · 책임자는 조직도 사람 중에서 고른다.
  const [orgPeople, setOrgPeople] = useState<string[]>([])
  useEffect(() => {
    let cancelled = false
    fetch('/api/organization', { cache: 'no-store' })
      .then((response) => response.json())
      .then((result) => {
        if (cancelled) return
        const departments: { people?: { label?: string; kind?: string }[] }[] = Array.isArray(result.data?.departments) ? result.data.departments : []
        const names = departments.flatMap((department) => (department.people ?? []).filter((person) => person.kind === 'person' && person.label).map((person) => person.label as string))
        setOrgPeople([...new Set(names)])
      })
      .catch(() => {})
    return () => { cancelled = true }
  }, [])
  const peopleFor = (current: string) => (current && !orgPeople.includes(current) ? [current, ...orgPeople] : orgPeople)
  const fieldLabel = 'text-xs font-medium text-slate-500'
  const noteClass = 'h-28 min-h-28 resize-none overflow-auto leading-relaxed'
  return (
    <div className="space-y-4">
      <div className={cn('grid gap-3', wide ? 'sm:grid-cols-4' : 'grid-cols-1')}>
        <label className="block space-y-1.5">
          <span className={fieldLabel}>발생일</span>
          <Input type="date" value={form.occurrenceDate} onChange={(e) => setForm((current) => ({ ...current, occurrenceDate: e.target.value }))} />
        </label>
        <label className="block space-y-1.5">
          <span className={fieldLabel}>회신기한</span>
          <Input type="date" value={form.responseDueDate} onChange={(e) => setForm((current) => ({ ...current, responseDueDate: e.target.value }))} />
        </label>
        <label className="block space-y-1.5">
          <span className={fieldLabel}>불량수량</span>
          <Input inputMode="decimal" placeholder="EA" value={form.defectQty} onChange={(e) => setForm((current) => ({ ...current, defectQty: e.target.value }))} />
        </label>
        <label className="block space-y-1.5">
          <span className={fieldLabel}>불량유형</span>
          <Select value={form.defectType || FILTER_ALL} onValueChange={(defectType) => setForm((current) => ({ ...current, defectType: !defectType || defectType === FILTER_ALL ? '' : defectType }))}>
            <SelectTrigger className="w-full">{form.defectType || '선택'}</SelectTrigger>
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
      <div className={cn('grid gap-3', wide ? 'sm:grid-cols-3' : 'grid-cols-1')}>
        <label className="block space-y-1.5">
          <span className={fieldLabel}>층</span>
          <Select
            value={form.occurrenceLine}
            onValueChange={(value) => setForm((current) => {
              const occurrenceLine = value ?? current.occurrenceLine
              const nextFloor = Number.parseInt(occurrenceLine, 10)
              const keep = linesOf(nextFloor).some((line) => productionLineName(nextFloor, line.no) === current.lineName)
              return { ...current, occurrenceLine, lineName: keep ? current.lineName : '' }
            })}
          >
            <SelectTrigger className="w-full">
              <SelectValue placeholder="층" />
            </SelectTrigger>
            <SelectContent>
              {FLOOR_OPTIONS.map((opt) => (
                <SelectItem key={opt.value} value={opt.label}>{opt.label}</SelectItem>
              ))}
              <SelectItem value="미지정">층 미지정</SelectItem>
            </SelectContent>
          </Select>
        </label>
        <label className="block space-y-1.5">
          <span className={fieldLabel}>라인</span>
          <Select value={form.lineName || FILTER_ALL} onValueChange={(value) => setForm((current) => ({ ...current, lineName: !value || value === FILTER_ALL ? '' : value }))}>
            <SelectTrigger className="w-full">{form.lineName || (lineChoices.length ? '라인 선택' : '층을 먼저 고르세요')}</SelectTrigger>
            <SelectContent>
              <SelectGroup>
                <SelectItem value={FILTER_ALL}>선택 안 함</SelectItem>
                {lineChoices.map((line) => (
                  <SelectItem key={line} value={line}>{line}</SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
        </label>
        <label className="block space-y-1.5">
          <span className={fieldLabel}>공정</span>
          <Input placeholder="도금, 마스킹 등" value={form.processName} onChange={(e) => setForm((current) => ({ ...current, processName: e.target.value }))} />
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
            value={form.customerCompany}
            onChange={(customerCompany) => setForm((current) => {
              const parts = productsForCompany(productsByCompany, customerCompany)
              const keepPart = partManual || parts.includes(current.partNo)
              return { ...current, customerCompany, partNo: keepPart ? current.partNo : '' }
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
              onChange={(e) => setForm((current) => ({ ...current, partNo: e.target.value }))}
              placeholder="품번을 입력해 주세요"
              className="h-10"
            />
          ) : (
            <SearchableCombobox
              key={form.customerCompany.trim() || 'part'}
              appearance="form"
              configName="products"
              options={companyProducts}
              listAll
              clearable
              disabled={!form.customerCompany.trim()}
              value={form.partNo}
              onChange={(partNo) => setForm((current) => ({ ...current, partNo }))}
              placeholder={form.customerCompany.trim() ? (companyProducts.length ? `${form.customerCompany.trim()} 품번` : '성적서·입고에 품번이 없습니다') : '고객사를 먼저 선택해 주세요'}
              listCaption={form.customerCompany.trim() ? `${form.customerCompany.trim()} 품번 ${companyProducts.length}개` : undefined}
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
            onChange={(e) => setForm((current) => ({ ...current, description: e.target.value }))}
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
              onChange={(e) => setForm((current) => ({ ...current, remarks: e.target.value }))}
              style={{ fieldSizing: 'fixed' }}
              className={noteClass}
            />
          </label>
        ) : null}
      </div>
      <div className="space-y-2 rounded-lg border bg-muted/20 p-3">
        <p className={fieldLabel}>조치</p>
        <ProcessNcActionChecklist actions={form.actions} onToggle={onToggleAction} />
      </div>
      <div className={cn('grid gap-3', wide ? 'sm:grid-cols-3' : 'grid-cols-1')}>
        <button
          type="button"
          role="checkbox"
          aria-checked={form.recurred}
          onClick={() => setForm((current) => ({ ...current, recurred: !current.recurred }))}
          className={cn(
            'flex h-9 w-full items-center justify-center gap-2 rounded-lg border text-sm font-medium transition-colors',
            form.recurred
              ? 'border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-400/50 dark:bg-rose-500/15 dark:text-rose-300'
              : 'border-border bg-background text-slate-500 hover:bg-muted/50',
          )}
        >
          <span
            className={cn(
              'flex size-4 items-center justify-center rounded-[4px] border',
              form.recurred ? 'border-rose-500 bg-rose-500 text-white' : 'border-slate-300 bg-white dark:border-muted-foreground/40 dark:bg-background',
            )}
          >
            {form.recurred ? <Check className="size-3 stroke-[3]" aria-hidden /> : null}
          </span>
          재발
        </button>
        <SearchableCombobox
          configName="nc-people"
          options={peopleFor(form.assignee)}
          listAll
          clearable
          creatable={false}
          value={form.assignee}
          onChange={(assignee) => setForm((current) => ({ ...current, assignee }))}
          placeholder="담당자"
        />
        <SearchableCombobox
          configName="nc-people"
          options={peopleFor(form.responsible)}
          listAll
          clearable
          creatable={false}
          value={form.responsible}
          onChange={(responsible) => setForm((current) => ({ ...current, responsible }))}
          placeholder="책임자"
        />
      </div>
    </div>
  )
}
