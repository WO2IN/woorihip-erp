'use client'

import { useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { Check, ChevronDown, ClipboardPlus, Pencil, TriangleAlert } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { CustomerNcFields } from '@/components/quality/customer-nc/fields'
import { emptyCustomerNcForm, formPayload as customerNcPayload, type CustomerNcForm } from '@/components/quality/customer-nc/model'
import { ProcessNcFormFields, emptyProcessNcForm, formPayload as processNcPayload, type ProcessNcForm } from '@/components/quality/process-nc-view'
import { WorkflowStatusPicker } from '@/components/quality/workflow-status-dot'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { JSON_HEADERS } from '@/lib/auth-client'
import { cn } from '@/lib/utils'

/** 서류 상태: 작성중 · 완료 · 불량. 저장은 done(완료) · defect(불량) 두 값으로 한다. */
export type DocStatus = 'wip' | 'done' | 'defect'

export const docStatusOf = (doc: { done: boolean; defect?: boolean } | null | undefined): DocStatus =>
  doc?.defect ? 'defect' : doc?.done ? 'done' : 'wip'

export const docStatusPatch = (status: DocStatus) => ({ done: status === 'done', defect: status === 'defect' })

/** 부적합 구분. 불량 등록 창에서 고르고, kind 는 처음 골라 둘 값이다. */
export type DocNcKind = 'customer' | 'process' | 'incoming'
const NC_KINDS: { id: DocNcKind; label: string }[] = [
  { id: 'customer', label: '고객부적합' },
  { id: 'process', label: '공정부적합' },
  { id: 'incoming', label: '입고부적합' },
]

/** 불량을 고르면 등록할 부적합의 바탕 값 (서류에서 가져온다) */
export type DocNcSource = {
  kind: DocNcKind
  company: string
  product: string
  /** '1' | '2' | '3' */
  floor: string
  qty?: string
}

const STATUS_ITEMS: { id: DocStatus; label: string; note: string; icon: typeof Check; chip: string; text: string }[] = [
  { id: 'wip', label: '작성중', note: '아직 쓰는 중인 서류', icon: Pencil, chip: 'bg-amber-100 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300', text: 'text-amber-700 dark:text-amber-300' },
  { id: 'done', label: '완료', note: '작성을 마친 서류', icon: Check, chip: 'bg-emerald-100 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300', text: 'text-emerald-700 dark:text-emerald-300' },
  { id: 'defect', label: '불량', note: '불량 표시 · 부적합 등록 선택', icon: TriangleAlert, chip: 'bg-red-100 text-red-600 dark:bg-red-500/15 dark:text-red-300', text: 'text-red-600 dark:text-red-300' },
]

export function DocStatusMenu({ status, disabled, className, source, count = 0, onChange }: {
  status: DocStatus
  disabled?: boolean
  className?: string
  source: DocNcSource
  /** 목록에서 체크한 서류 수. 1장 이상이면 그 서류들에 한꺼번에 적용된다는 표시를 붙인다. */
  count?: number
  onChange: (status: DocStatus) => void
}) {
  const [askDefect, setAskDefect] = useState(false)
  const [ncOpen, setNcOpen] = useState(false)
  const current = STATUS_ITEMS.find((item) => item.id === status) ?? STATUS_ITEMS[0]
  // 목록에서 체크한 서류가 있으면 보고 있는 서류의 상태와 상관없이 골라 둔 서류 전부에 적용한다 (상태가 섞여 있을 수 있다).
  const bulk = count > 0
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          disabled={disabled}
          className={cn(
            className,
            'inline-flex h-9 items-center gap-1.5 rounded-md px-3 text-sm font-medium',
            !bulk && status === 'done' && 'border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 hover:text-emerald-800',
            !bulk && status === 'defect' && 'border-red-300 bg-red-50 text-red-600 hover:bg-red-100 hover:text-red-700',
          )}
        >
          {bulk ? <Check className="h-4 w-4" /> : <current.icon className="h-4 w-4" />}
          {bulk ? '상태 변경' : current.label}{bulk && <span className="text-xs font-bold opacity-80">· {count}장</span>}
          <ChevronDown className="h-3.5 w-3.5 opacity-60" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-60 p-1.5">
          <p className="px-2 pb-1.5 pt-1 text-[11px] font-semibold text-slate-400">{bulk ? `체크한 ${count}장의 상태` : '서류 상태'}</p>
          {STATUS_ITEMS.map((item) => {
            const selected = !bulk && item.id === status
            return (
              <DropdownMenuItem
                key={item.id}
                onClick={() => {
                  if (selected) return
                  if (item.id === 'defect') setAskDefect(true)
                  else onChange(item.id)
                }}
                className={cn('gap-2.5 rounded-lg px-2 py-2', selected && 'bg-slate-50 dark:bg-white/5')}
              >
                <span className={cn('flex size-8 shrink-0 items-center justify-center rounded-lg', item.chip)}>
                  <item.icon className="h-4 w-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className={cn('block text-sm font-semibold', selected ? item.text : 'text-slate-800 dark:text-slate-100')}>{item.label}</span>
                  <span className="block truncate text-[11px] text-slate-400">{item.note}</span>
                </span>
                {selected && <Check className={cn('h-4 w-4 shrink-0', item.text)} strokeWidth={3} />}
              </DropdownMenuItem>
            )
          })}
        </DropdownMenuContent>
      </DropdownMenu>

      {/* 불량을 고르면 부적합도 등록할지 묻는다. */}
      <Dialog open={askDefect} onOpenChange={setAskDefect}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <TriangleAlert className="h-5 w-5 text-red-500" /> 불량으로 표시
            </DialogTitle>
            <DialogDescription>부적합관리에도 등록할까요?</DialogDescription>
          </DialogHeader>
          <div className="grid gap-2">
            <button
              type="button"
              onClick={() => { setAskDefect(false); setNcOpen(true) }}
              className="flex items-center gap-3 rounded-xl border border-red-200 bg-red-50 p-3 text-left transition hover:border-red-300 hover:bg-red-100 dark:border-red-500/30 dark:bg-red-500/10"
            >
              <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-red-500 text-white"><ClipboardPlus className="h-4.5 w-4.5" /></span>
              <span>
                <span className="block text-sm font-bold text-red-700 dark:text-red-300">부적합 등록하고 불량 표시</span>
                <span className="block text-xs text-red-600/80 dark:text-red-300/80">고객 · 공정 · 입고 부적합 중 골라 등록합니다</span>
              </span>
            </button>
            <button
              type="button"
              onClick={() => { setAskDefect(false); onChange('defect') }}
              className="flex items-center gap-3 rounded-xl border border-slate-200 p-3 text-left transition hover:border-slate-300 hover:bg-slate-50 dark:border-white/10 dark:hover:bg-white/5"
            >
              <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-slate-300"><TriangleAlert className="h-4.5 w-4.5" /></span>
              <span>
                <span className="block text-sm font-bold text-slate-800 dark:text-slate-100">불량 표시만</span>
                <span className="block text-xs text-slate-500">부적합 등록 없이 서류만 불량으로 바꿉니다</span>
              </span>
            </button>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setAskDefect(false)}>취소</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {ncOpen && (
        <NcRegisterDialog
          source={source}
          onClose={() => setNcOpen(false)}
          onDone={() => {
            setNcOpen(false)
            onChange('defect')
          }}
        />
      )}
    </>
  )
}

/**
 * 불량으로 바꿀 때 부적합관리에 한 건 등록하는 창.
 * 고객 · 공정 · 입고 부적합 중 고르고, 부적합관리 화면의 등록 양식을 그대로 쓴다. 업체 · 품번 · 층은 서류 값으로 채운다.
 */
function NcRegisterDialog({ source, onClose, onDone }: { source: DocNcSource; onClose: () => void; onDone: () => void }) {
  const [kind, setKind] = useState<DocNcKind>(source.kind)
  const [customerForm, setCustomerForm] = useState<CustomerNcForm>(() => ({ ...emptyCustomerNcForm(), occurrenceCompany: source.company, partNo: source.product, defectQty: source.qty ?? '' }))
  const [processForm, setProcessForm] = useState<ProcessNcForm>(() => ({ ...emptyProcessNcForm(), occurrenceLine: `${source.floor || '1'}층`, customerCompany: source.company, partNo: source.product, defectQty: source.qty ?? '' }))
  const [catalogCompanies, setCatalogCompanies] = useState<string[]>([])
  const [productsByCompany, setProductsByCompany] = useState<Record<string, string[]>>({})
  const [saving, setSaving] = useState(false)

  // 업체 · 품번 고르기 목록 (부적합관리 화면과 같은 목록)
  useEffect(() => {
    let cancelled = false
    fetch('/api/quality/kpi?catalog=1&documentsOnly=1', { cache: 'no-store' })
      .then((res) => res.json())
      .then((json) => {
        if (cancelled) return
        const companies = Array.isArray(json.catalog?.companies) ? json.catalog.companies.filter((item: unknown) => typeof item === 'string' && item.trim()) : []
        const products = json.catalog?.productsByCompany
        setCatalogCompanies(companies)
        setProductsByCompany(products && typeof products === 'object' && !Array.isArray(products) ? products : {})
      })
      .catch(() => {})
    return () => { cancelled = true }
  }, [])
  const companies = useMemo(
    () => [...new Set([source.company, ...catalogCompanies].map((name) => name.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ko')),
    [catalogCompanies, source.company],
  )
  const label = NC_KINDS.find((item) => item.id === kind)?.label ?? ''

  async function submit() {
    const [url, body] = kind === 'process'
      ? ['/api/quality/process-nonconformities', processNcPayload(processForm)]
      : [`/api/quality/customer-nonconformities${kind === 'incoming' ? '?variant=incoming' : ''}`, customerNcPayload(customerForm)]
    setSaving(true)
    try {
      const response = await fetch(url, { method: 'POST', headers: JSON_HEADERS, body: JSON.stringify(body) })
      const result = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(result.error || '등록에 실패했습니다.')
      toast.success(`${label}에 등록했습니다.`)
      onDone()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '등록에 실패했습니다.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose() }}>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <TriangleAlert className="h-5 w-5 text-red-500" /> 불량 · 부적합 등록
          </DialogTitle>
          <DialogDescription>부적합관리에 등록하고 이 서류를 불량으로 표시합니다.</DialogDescription>
        </DialogHeader>
        <div className="flex gap-1 rounded-lg bg-slate-100 p-1 dark:bg-white/5">
          {NC_KINDS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setKind(item.id)}
              className={cn(
                'flex-1 rounded-md px-3 py-1.5 text-sm font-semibold transition',
                kind === item.id ? 'bg-white text-red-600 shadow-sm dark:bg-slate-800 dark:text-red-300' : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200',
              )}
            >
              {item.label}
            </button>
          ))}
        </div>
        <div className="max-h-[min(70vh,36rem)] space-y-4 overflow-y-auto pr-1">
          {kind === 'process' ? (
            <ProcessNcFormFields
              form={processForm}
              setForm={setProcessForm}
              companies={companies}
              productsByCompany={productsByCompany}
              onCompaniesChange={setCatalogCompanies}
              onToggleAction={(key) => setProcessForm((current) => ({ ...current, actions: { ...current.actions, [key]: !current.actions[key] } }))}
              wide
            />
          ) : (
            <>
              <CustomerNcFields
                form={customerForm}
                setForm={setCustomerForm}
                companies={companies}
                productsByCompany={productsByCompany}
                onCompaniesChange={setCatalogCompanies}
                wide
              />
              <div className="grid gap-3 rounded-lg border bg-muted/20 p-3 md:grid-cols-3">
                <WorkflowStatusPicker label="대책서 수립" value={customerForm.countermeasurePlan} onChange={(countermeasurePlan) => setCustomerForm((f) => ({ ...f, countermeasurePlan }))} />
                <WorkflowStatusPicker label="처리결과" value={customerForm.processingResult} onChange={(processingResult) => setCustomerForm((f) => ({ ...f, processingResult }))} />
                <WorkflowStatusPicker label="유효성검증" value={customerForm.effectivenessVerification} onChange={(effectivenessVerification) => setCustomerForm((f) => ({ ...f, effectivenessVerification }))} />
              </div>
            </>
          )}
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>취소</Button>
          <Button type="button" className="bg-red-600 text-white hover:bg-red-700" disabled={saving} onClick={() => void submit()}>
            {saving ? '등록 중…' : `${label} 등록하고 불량 표시`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
