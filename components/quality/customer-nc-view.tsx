'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { Eye, EyeOff, FileSpreadsheet, Pencil, Plus, Trash2 } from 'lucide-react'
import type { CustomerNcStatusFilter, CustomerNonconformity } from '@/lib/non-conformity'
import { CUSTOMER_NC_DEFECT_TYPES, CUSTOMER_NC_RESPONSE_DAYS, customerNcDefectType, isCustomerNcClosed, isCustomerNcOverdue, ncResponseDueDate, todayOccurrenceDate, WORKFLOW_STATUS_LABEL, daysUntil } from '@/lib/non-conformity'
import { useAuth } from '@/components/auth/auth-context'
import { useSecretToggle } from '@/hooks/use-secret-toggle'
import { JSON_HEADERS } from '@/lib/auth-client'
import { formatDotDate } from '@/lib/date-utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { CountermeasurePdfButton } from '@/components/quality/countermeasure-pdf-button'
import { NC_DOC_SLOTS, NC_VARIANTS, type NcDocSlot, type NcVariant } from '@/lib/non-conformity'
import { LedgerPager } from '@/components/quality/ledger-pager'
import { WorkflowStatusPicker } from '@/components/quality/workflow-status-dot'
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger } from '@/components/ui/select'
import { cn } from '@/lib/utils'
import { FILTER_ALL, PAGE_SIZE, dateInputClass, selectTriggerClass, STATUS_FILTERS, STAGES, type CustomerNcSortKey, SORT_COLUMNS, STAGE_BADGE, yearStartIso, stageIndex, stageStatuses, formatQty, compareCustomerNc, type CustomerNcForm, emptyCustomerNcForm, customerRowToForm, formPayload, sortByOccurrence } from './customer-nc/model'
import { CustomerNcFields } from './customer-nc/fields'
import { SummaryCard, StageTrack, DetailNote, DetailField, CustomerNcInsetField } from './customer-nc/parts'

/** 회신기한 옆 작은 D-day 표시. 지나면 진한 빨강, 7일 이내면 빨강, 그 밖은 회색. 종결 건은 표시하지 않는다. */
const URGENT_DAYS = 7

function DdayBadge({ days }: { days: number }) {
  const label = days < 0 ? `D+${Math.abs(days)}` : days === 0 ? 'D-day' : `D-${days}`
  const tone = days < 0 ? 'bg-rose-600 text-white' : days <= URGENT_DAYS ? 'bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300' : 'bg-slate-100 text-slate-500 dark:bg-white/5 dark:text-white/50'
  return (
    <span className={cn('inline-flex items-center rounded px-1 py-0.5 text-[10px] leading-none font-bold tabular-nums', tone)} title={days < 0 ? `회신기한 ${Math.abs(days)}일 초과` : `회신기한까지 ${days}일`}>
      {label}
    </span>
  )
}

/** 목록의 증빙 칸: 서류마다 한 글자 칸. 올린 것은 초록, 안 올린 것은 흐리게. 불량현상은 입고 부적합에만 있다. */
const EVIDENCE_SHORT: Record<NcDocSlot, string> = { countermeasure: '대', phenomenon: '현', car: 'C', reply: '회', validity: '유' }

function EvidenceChips({ row, variant }: { row: CustomerNonconformity; variant: NcVariant }) {
  const slots = (Object.keys(NC_DOC_SLOTS) as NcDocSlot[]).filter((slot) => slot !== 'phenomenon' || variant === 'incoming')
  const has = (slot: NcDocSlot) => Boolean(row[NC_DOC_SLOTS[slot].field])
  const title = slots.map((slot) => `${NC_DOC_SLOTS[slot].label} ${has(slot) ? '있음' : '없음'}`).join(' · ')
  return (
    <div className="inline-flex gap-0.5" title={title} aria-label={title}>
      {slots.map((slot) => (
        <span
          key={slot}
          className={cn(
            'inline-flex h-5 w-5 items-center justify-center rounded text-[10px] font-bold',
            has(slot) ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-300 dark:bg-white/5 dark:text-white/20',
          )}
        >
          {EVIDENCE_SHORT[slot]}
        </span>
      ))}
    </div>
  )
}

/**
 * 고객 부적합 대장. variant 로 입고·출고 부적합도 같은 양식으로 따로 기록한다.
 */
export function CustomerNcView({ embedded = false, variant = 'customer' }: { embedded?: boolean; variant?: NcVariant }) {
  void embedded
  const API = `/api/quality/customer-nonconformities${variant === 'customer' ? '' : `?variant=${variant}`}`
  const { label: ncLabel, short: ncShort } = NC_VARIANTS[variant]
  const { user } = useAuth()
  const editable = user?.role === 'admin'
  // woorihip 을 입력하면 숨김 버튼이 나오고, 숨긴 항목도 함께 보인다. 다시 입력하면 원래대로 돌아간다.
  const [secret] = useSecretToggle()
  const [rows, setRows] = useState<CustomerNonconformity[]>([])
  const [loading, setLoading] = useState(true)
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState(emptyCustomerNcForm)
  const [editOpen, setEditOpen] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [editForm, setEditForm] = useState<CustomerNcForm>(emptyCustomerNcForm)
  const [pendingDelete, setPendingDelete] = useState<CustomerNonconformity | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)

  const load = useCallback(async () => {
    const res = await fetch(secret ? `${API}${API.includes('?') ? '&' : '?'}includeHidden=1` : API, { cache: 'no-store' })
    const json = await res.json()
    setRows(sortByOccurrence(json.data ?? []))
    setLoading(false)
  }, [API, secret])

  useEffect(() => {
    load()
  }, [load])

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
  }, [open, editOpen])

  async function patchField(id: string, patch: Partial<CustomerNonconformity>) {
    if (!user) return false
    const res = await fetch(API, {
      method: 'PATCH',
      headers: JSON_HEADERS,
      body: JSON.stringify({ id, ...patch }),
    })
    if (!res.ok) {
      toast.error('저장에 실패했습니다.')
      return false
    }
    const json = await res.json()
    setRows((prev) => sortByOccurrence(prev.map((row) => (row.id === id ? json.data : row))))
    return true
  }

  async function toggleHidden(row: CustomerNonconformity) {
    if (!(await patchField(row.id, { hidden: !row.hidden }))) return
    toast.success(row.hidden ? '숨김을 해제했습니다.' : '숨겼습니다. woorihip 을 다시 입력하면 목록에서 사라집니다.')
  }

  async function submitNew() {
    if (!user) return
    const res = await fetch(API, {
      method: 'POST',
      headers: JSON_HEADERS,
      body: JSON.stringify(formPayload(form)),
    })
    if (!res.ok) {
      const err = await res.json().catch(() => ({}))
      toast.error(err.error ?? '등록에 실패했습니다.')
      return
    }
    const json = await res.json()
    setRows((prev) => sortByOccurrence([json.data, ...prev]))
    setForm(emptyCustomerNcForm())
    setOpen(false)
    setSelectedId(json.data.id)
    toast.success(`${ncLabel} 항목을 등록했습니다.`)
  }

  async function remove(id: string) {
    if (!user) return
    const res = await fetch(API, {
      method: 'DELETE',
      headers: JSON_HEADERS,
      body: JSON.stringify({ id }),
    })
    if (!res.ok) {
      toast.error('삭제에 실패했습니다.')
      return
    }
    setRows((prev) => prev.filter((row) => row.id !== id))
    toast.success('삭제했습니다.')
  }

  function openEdit(row: CustomerNonconformity) {
    setEditId(row.id)
    setEditForm(customerRowToForm(row))
    setEditOpen(true)
  }

  async function submitEdit() {
    if (!user || !editId) return
    const res = await fetch(API, {
      method: 'PATCH',
      headers: JSON_HEADERS,
      body: JSON.stringify({ id: editId, ...formPayload(editForm) }),
    })
    if (!res.ok) {
      const err = await res.json().catch(() => ({}))
      toast.error(err.error ?? '수정에 실패했습니다.')
      return
    }
    const json = await res.json()
    setRows((prev) => sortByOccurrence(prev.map((row) => (row.id === editId ? json.data : row))))
    setEditOpen(false)
    setEditId(null)
    toast.success('수정했습니다.')
  }

  const [periodFrom, setPeriodFrom] = useState(yearStartIso)
  const [periodTo, setPeriodTo] = useState(todayOccurrenceDate)
  const [companyFilter, setCompanyFilter] = useState(FILTER_ALL)
  const [defectTypeFilter, setDefectTypeFilter] = useState(FILTER_ALL)
  const [statusFilter, setStatusFilter] = useState<CustomerNcStatusFilter>('all')
  const [sortKey, setSortKey] = useState<CustomerNcSortKey>('date')
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc')
  const [page, setPage] = useState(0)
  const [exporting, setExporting] = useState(false)
  const [catalogCompanies, setCatalogCompanies] = useState<string[]>([])
  const [productsByCompany, setProductsByCompany] = useState<Record<string, string[]>>({})
  const today = todayOccurrenceDate()

  const companyOptions = useMemo(
    () => [...new Set(rows.map((row) => row.occurrenceCompany.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ko')),
    [rows],
  )
  const companyChoices = useMemo(() => {
    const withProducts = new Set(
      Object.entries(productsByCompany)
        .filter(([, list]) => list.length > 0)
        .map(([key]) => key.trim()),
    )
    const seen = new Set<string>()
    const list: string[] = []
    for (const name of catalogCompanies) {
      const text = name.trim()
      if (!text || seen.has(text) || !withProducts.has(text)) continue
      seen.add(text)
      list.push(text)
    }
    for (const name of companyOptions) {
      const text = name.trim()
      if (!text || seen.has(text)) continue
      seen.add(text)
      list.push(text)
    }
    return list.sort((a, b) => a.localeCompare(b, 'ko'))
  }, [catalogCompanies, companyOptions, productsByCompany])

  const defectTypeOptions = useMemo(() => {
    const fromRows = new Set(rows.map((row) => customerNcDefectType(row)))
    const list: string[] = CUSTOMER_NC_DEFECT_TYPES.filter((type) => fromRows.has(type))
    for (const type of fromRows) {
      if (!list.includes(type)) list.push(type)
    }
    return list.length ? list : [...CUSTOMER_NC_DEFECT_TYPES]
  }, [rows])

  const codeById = useMemo(() => {
    const groups = new Map<string, CustomerNonconformity[]>()
    for (const row of rows) {
      const year = row.occurrenceDate.slice(0, 4)
      const list = groups.get(year) ?? []
      list.push(row)
      groups.set(year, list)
    }
    const map = new Map<string, string>()
    for (const [year, list] of groups) {
      const ordered = [...list].sort(
        (a, b) => a.occurrenceDate.localeCompare(b.occurrenceDate) || a.createdAt.localeCompare(b.createdAt),
      )
      const yy = year.slice(2)
      ordered.forEach((row, index) => {
        map.set(row.id, `CC-${yy}-${String(index + 1).padStart(3, '0')}`)
      })
    }
    return map
  }, [rows])

  const periodFiltered = useMemo(
    () =>
      rows.filter((row) => {
        if (periodFrom && row.occurrenceDate < periodFrom) return false
        if (periodTo && row.occurrenceDate > periodTo) return false
        if (companyFilter !== FILTER_ALL && row.occurrenceCompany !== companyFilter) return false
        if (defectTypeFilter !== FILTER_ALL && customerNcDefectType(row) !== defectTypeFilter) return false
        return true
      }),
    [rows, periodFrom, periodTo, companyFilter, defectTypeFilter],
  )

  const statusCounts = useMemo(
    () => ({
      all: periodFiltered.length,
      in_progress: periodFiltered.filter((row) => !isCustomerNcClosed(row) && !isCustomerNcOverdue(row)).length,
      closed: periodFiltered.filter((row) => isCustomerNcClosed(row)).length,
      overdue: periodFiltered.filter((row) => isCustomerNcOverdue(row)).length,
    }),
    [periodFiltered],
  )

  const visible = useMemo(
    () =>
      periodFiltered.filter((row) => {
        if (statusFilter === 'closed' && !isCustomerNcClosed(row)) return false
        if (statusFilter === 'overdue' && !isCustomerNcOverdue(row)) return false
        if (statusFilter === 'in_progress' && (isCustomerNcClosed(row) || isCustomerNcOverdue(row))) return false
        return true
      }),
    [periodFiltered, statusFilter],
  )

  const sorted = useMemo(
    () => [...visible].sort((a, b) => compareCustomerNc(a, b, sortKey, sortOrder, today, codeById)),
    [visible, sortKey, sortOrder, today, codeById],
  )
  const pageCount = Math.max(1, Math.ceil(sorted.length / PAGE_SIZE))
  const currentPage = Math.min(page, pageCount - 1)
  const pageRows = sorted.slice(currentPage * PAGE_SIZE, (currentPage + 1) * PAGE_SIZE)

  useEffect(() => {
    setPage(0)
  }, [statusFilter, companyFilter, defectTypeFilter, periodFrom, periodTo, sortKey, sortOrder])

  function toggleSort(key: CustomerNcSortKey) {
    if (sortKey === key) {
      setSortOrder((order) => (order === 'asc' ? 'desc' : 'asc'))
      return
    }
    setSortKey(key)
    setSortOrder(key === 'company' || key === 'part' || key === 'type' || key === 'description' || key === 'code' ? 'asc' : 'desc')
  }

  useEffect(() => {
    if (selectedId && visible.some((row) => row.id === selectedId)) return
    setSelectedId(visible[0]?.id ?? null)
  }, [visible, selectedId])

  const selected = visible.find((row) => row.id === selectedId) ?? null

  const summary = useMemo(() => {
    const monthKey = today.slice(0, 7)
    const monthCount = periodFiltered.filter((row) => row.occurrenceDate.startsWith(monthKey)).length
    const qty = periodFiltered.reduce((sum, row) => sum + (typeof row.defectQty === 'number' ? row.defectQty : 0), 0)
    const hasQty = periodFiltered.some((row) => typeof row.defectQty === 'number')
    const open = periodFiltered.filter((row) => !isCustomerNcClosed(row)).length
    const closed = statusCounts.closed
    const rate = periodFiltered.length ? Math.round((closed / periodFiltered.length) * 100) : 0
    const companyCounts = new Map<string, number>()
    for (const row of periodFiltered) {
      const name = row.occurrenceCompany.trim() || '미입력'
      companyCounts.set(name, (companyCounts.get(name) ?? 0) + 1)
    }
    let topName = '—'
    let topCount = 0
    for (const [name, count] of companyCounts) {
      if (count > topCount) {
        topName = name
        topCount = count
      }
    }
    return {
      monthLabel: `${Number(monthKey.slice(5))}월 접수 ${monthCount}건`,
      qty,
      hasQty,
      open,
      closed,
      rate,
      topName,
      topCount,
    }
  }, [periodFiltered, statusCounts.closed, today])

  async function exportExcel() {
    if (!visible.length) {
      toast.error('다운로드할 항목이 없습니다.')
      return
    }
    setExporting(true)
    try {
      const { buildCustomerNcWorkbook } = await import('@/lib/customer-nc-excel')
      const sheetRows = sorted.map((row) => ({
        code: codeById.get(row.id) ?? '',
        occurrenceDate: formatDotDate(row.occurrenceDate, ''),
        company: row.occurrenceCompany,
        partNo: row.partNo ?? '',
        defectType: customerNcDefectType(row),
        defectQty: (typeof row.defectQty === 'number' ? row.defectQty : '') as number | '',
        description: row.description,
        dueDate: formatDotDate(ncResponseDueDate(row), ''),
        stage: STAGES[stageIndex(row)],
        countermeasurePlan: WORKFLOW_STATUS_LABEL[row.countermeasurePlan],
        processingResult: WORKFLOW_STATUS_LABEL[row.processingResult],
        effectivenessVerification: WORKFLOW_STATUS_LABEL[row.effectivenessVerification],
        status: (isCustomerNcClosed(row) ? '종결' : isCustomerNcOverdue(row) ? '기한 초과' : '진행중') as '종결' | '기한 초과' | '진행중',
        remarks: row.remarks ?? '',
      }))
      const periodLabel = `기간 ${formatDotDate(periodFrom, '')} ~ ${formatDotDate(periodTo, '')}`
      const buffer = await buildCustomerNcWorkbook(sheetRows, new Date(), periodLabel)
      const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `${ncShort}_${today.replace(/-/g, '')}.xlsx`
      link.click()
      URL.revokeObjectURL(url)
      toast.success('엑셀 파일을 다운로드했습니다.')
    } catch {
      toast.error('엑셀 파일 생성에 실패했습니다.')
    } finally {
      setExporting(false)
    }
  }

  const registerDialog = (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (!next) setForm(emptyCustomerNcForm())
      }}
    >
      <DialogTrigger render={<Button variant="outline" className="h-9 shrink-0 rounded-lg bg-white px-3 dark:bg-background" />}>
        <Plus className="mr-1 h-4 w-4" />
        {ncLabel} 등록
      </DialogTrigger>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{ncLabel} 등록</DialogTitle>
        </DialogHeader>
        <div className="max-h-[min(70vh,36rem)] space-y-4 overflow-y-auto pr-1">
          <CustomerNcFields
            form={form}
            setForm={setForm}
            companies={companyChoices}
            productsByCompany={productsByCompany}
            onCompaniesChange={setCatalogCompanies}
            wide
          />
          <div className="grid gap-3 rounded-lg border bg-muted/20 p-3 md:grid-cols-3">
            <WorkflowStatusPicker
              label="대책서 수립"
              value={form.countermeasurePlan}
              onChange={(countermeasurePlan) => setForm((f) => ({ ...f, countermeasurePlan }))}
            />
            <WorkflowStatusPicker
              label="처리결과"
              value={form.processingResult}
              onChange={(processingResult) => setForm((f) => ({ ...f, processingResult }))}
            />
            <WorkflowStatusPicker
              label="유효성검증"
              value={form.effectivenessVerification}
              onChange={(effectivenessVerification) => setForm((f) => ({ ...f, effectivenessVerification }))}
            />
          </div>
        </div>
        <DialogFooter>
          <Button onClick={submitNew}>등록</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )

  const selectedCode = selected ? codeById.get(selected.id) ?? '' : ''
  const selectedDue = selected ? ncResponseDueDate(selected) : ''
  const selectedDays = selected ? daysUntil(today, selectedDue) : 0
  const selectedStage = selected ? stageIndex(selected) : 0

  return (
    <>
      <div className="space-y-3">
        <div className="flex flex-wrap items-end gap-2 rounded-xl border bg-slate-50/80 p-3 dark:bg-muted/25">
          <CustomerNcInsetField label="기준기간 (접수일)" className="w-full sm:w-[16.5rem]">
            <div className="grid w-full grid-cols-[minmax(0,1fr)_0.75rem_minmax(0,1fr)] items-center">
              <Input type="date" aria-label="접수 시작일" value={periodFrom} onChange={(e) => setPeriodFrom(e.target.value)} className={dateInputClass} />
              <span className="text-center text-xs text-slate-400">~</span>
              <Input type="date" aria-label="접수 종료일" value={periodTo} onChange={(e) => setPeriodTo(e.target.value)} className={dateInputClass} />
            </div>
          </CustomerNcInsetField>
          <CustomerNcInsetField label="고객사" className="w-full sm:w-36">
            <Select value={companyFilter} onValueChange={(value) => setCompanyFilter(value ?? FILTER_ALL)}>
              <SelectTrigger aria-label="고객사" className={selectTriggerClass}>
                <span className="truncate">{companyFilter === FILTER_ALL ? '전체' : companyFilter}</span>
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  <SelectItem value={FILTER_ALL}>전체</SelectItem>
                  {companyOptions.map((name) => (
                    <SelectItem key={name} value={name}>{name}</SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
          </CustomerNcInsetField>
          <CustomerNcInsetField label="불량유형" className="w-full sm:w-36">
            <Select value={defectTypeFilter} onValueChange={(value) => setDefectTypeFilter(value ?? FILTER_ALL)}>
              <SelectTrigger aria-label="불량유형" className={selectTriggerClass}>
                <span className="truncate">{defectTypeFilter === FILTER_ALL ? '전체' : defectTypeFilter}</span>
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  <SelectItem value={FILTER_ALL}>전체</SelectItem>
                  {defectTypeOptions.map((type) => (
                    <SelectItem key={type} value={type}>{type}</SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
          </CustomerNcInsetField>
          <div className="flex h-11 shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white p-1 dark:border-border dark:bg-background">
            {STATUS_FILTERS.map(({ key, label }) => (
              <button
                key={key}
                type="button"
                onClick={() => setStatusFilter(key)}
                className={cn(
                  'h-9 min-w-[3.25rem] rounded-md px-4 text-sm font-semibold whitespace-nowrap transition-colors',
                  statusFilter === key
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:hover:bg-muted',
                )}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="ml-auto flex items-center gap-2">
            {editable ? registerDialog : null}
            <Button type="button" variant="outline" className="h-9 rounded-lg bg-white px-3 dark:bg-background" disabled={exporting || visible.length === 0} onClick={() => void exportExcel()}>
              <FileSpreadsheet className="mr-1.5 h-4 w-4" />
              {exporting ? '엑셀…' : '엑셀'}
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 lg:grid-cols-5">
          <SummaryCard label={`${ncLabel} 발생`} value={String(periodFiltered.length)} unit="건" hint={summary.monthLabel} />
          <SummaryCard label="불량수량" value={summary.hasQty ? summary.qty.toLocaleString('ko-KR') : '—'} unit={summary.hasQty ? 'EA' : ''} hint="불량 수량 합계" />
          <SummaryCard label="처리 중" value={String(summary.open)} unit="건" hint="미종결 · 대책·유효성 확인" tone="amber" />
          <SummaryCard label="회신기한 초과" value={String(statusCounts.overdue)} unit="건" hint={`접수 후 ${CUSTOMER_NC_RESPONSE_DAYS}일 · 미종결`} tone="rose" />
          <SummaryCard
            label="종결"
            value={String(summary.closed)}
            unit="건"
            hint={`종결율 ${summary.rate}% · 최다 ${summary.topName}${summary.topCount ? ` ${summary.topCount}건` : ''}`}
            tone="emerald"
          />
        </div>

        <div className="grid items-stretch gap-3 lg:grid-cols-[minmax(0,2fr)_minmax(18rem,0.77fr)]">
          <section className="flex min-w-0 flex-col overflow-hidden rounded-xl border bg-card">
            <header className="flex items-baseline justify-between gap-3 border-b px-4 py-3">
              <div>
                <h3 className="text-[15px] font-bold tracking-tight">{ncLabel} 대장</h3>
                <p className="mt-0.5 text-xs text-muted-foreground">{visible.length}건 · 행을 누르면 오른쪽에 상세가 열립니다</p>
              </div>
            </header>
            <div className="flex-1 overflow-x-auto">
              <table className="w-full min-w-[44rem] border-collapse text-center text-[13px]">
                <thead className="bg-slate-50 text-xs font-medium text-slate-500 dark:bg-muted/40">
                  <tr>
                    {SORT_COLUMNS.map(({ key, label }) => {
                      const active = sortKey === key
                      return (
                        <th
                          key={key}
                          aria-sort={active ? (sortOrder === 'asc' ? 'ascending' : 'descending') : 'none'}
                          className="px-1.5 py-1.5 text-center font-medium whitespace-nowrap"
                        >
                          <button
                            type="button"
                            onClick={() => toggleSort(key)}
                            aria-label={`${label} ${active && sortOrder === 'asc' ? '내림차순으로' : '오름차순으로'} 정렬`}
                            className={cn(
                              'inline-flex items-center justify-center gap-0.5 rounded-md px-1 py-1 hover:text-slate-900 dark:hover:text-foreground',
                              active ? 'text-slate-900 dark:text-foreground' : 'text-slate-500',
                            )}
                          >
                            {label}
                            <span aria-hidden className={active ? 'text-emerald-600' : 'text-slate-300'}>
                              {active ? (sortOrder === 'desc' ? '↓' : '↑') : '↕'}
                            </span>
                          </button>
                        </th>
                      )
                    })}
                    <th className="px-1.5 py-1.5 text-center font-medium whitespace-nowrap">증빙</th>
                    {secret && editable ? <th className="px-1.5 py-1.5 text-center font-medium whitespace-nowrap">숨김</th> : null}
                  </tr>
                </thead>
                <tbody>
                  {visible.length === 0 ? (
                    <tr>
                      <td colSpan={secret && editable ? 11 : 10} className="px-4 py-14 text-center text-sm text-muted-foreground">
                        {loading ? '불러오는 중…' : periodFiltered.length > 0 ? '조건에 맞는 항목이 없습니다' : '등록된 항목이 없습니다'}
                      </td>
                    </tr>
                  ) : pageRows.map((row) => {
                    const due = ncResponseDueDate(row)
                    const closed = isCustomerNcClosed(row)
                    const days = closed ? null : daysUntil(today, due)
                    const stage = stageIndex(row)
                    const active = row.id === selectedId
                    return (
                      <tr
                        key={row.id}
                        onClick={() => setSelectedId(row.id)}
                        className={cn(
                          'cursor-pointer border-t transition-colors',
                          active ? 'bg-sky-50 dark:bg-sky-500/10' : 'hover:bg-muted/40',
                          row.hidden && 'opacity-50',
                        )}
                        aria-selected={active}
                      >
                        <td className="px-2.5 py-2.5 font-semibold whitespace-nowrap text-slate-800 dark:text-foreground">{codeById.get(row.id)}</td>
                        <td className="px-2.5 py-2.5 text-center">
                          <span className={cn('inline-flex rounded-full px-2 py-0.5 text-xs font-semibold whitespace-nowrap', STAGE_BADGE[stage])}>
                            {STAGES[stage]}
                          </span>
                        </td>
                        <td className="px-2.5 py-2.5 whitespace-nowrap tabular-nums">{formatDotDate(row.occurrenceDate)}</td>
                        <td className="max-w-[8rem] truncate px-2.5 py-2.5">{row.occurrenceCompany || '—'}</td>
                        <td className="max-w-[8rem] truncate px-2.5 py-2.5 text-muted-foreground">{row.partNo || '—'}</td>
                        <td className="px-2.5 py-2.5 whitespace-nowrap">{customerNcDefectType(row)}</td>
                        <td className="px-2.5 py-2.5 text-center tabular-nums">{formatQty(row.defectQty)}</td>
                        <td className="max-w-[13rem] truncate px-2.5 py-2.5">{row.description || '—'}</td>
                        <td className="px-2.5 py-2.5 whitespace-nowrap tabular-nums">
                          {/* D-day 자리는 늘 같은 너비로 비워 둬서 표시가 없는 행과 날짜 위치가 같게 한다. */}
                          <span className="inline-flex items-center gap-1">
                            {formatDotDate(due)}
                            <span className="flex w-9">{days != null ? <DdayBadge days={days} /> : null}</span>
                          </span>
                        </td>
                        <td className="px-1.5 py-2.5">
                          <EvidenceChips row={row} variant={variant} />
                        </td>
                        {secret && editable ? (
                          <td className="px-1.5 py-2.5 text-center">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="h-7 gap-1 px-2 text-xs"
                              onClick={(event) => { event.stopPropagation(); void toggleHidden(row) }}
                            >
                              {row.hidden ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                              {row.hidden ? '숨김해제' : '숨김'}
                            </Button>
                          </td>
                        ) : null}
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
            {sorted.length > 0 ? (
              <LedgerPager
                page={currentPage}
                pageCount={pageCount}
                total={sorted.length}
                pageSize={PAGE_SIZE}
                onPage={setPage}
              />
            ) : null}
          </section>

          <aside className="flex min-w-0 flex-col rounded-xl border bg-card">
            <header className="flex items-center justify-between gap-2 border-b px-4 py-3">
              <h3 className="text-base font-bold tracking-tight">상세보기 : {selectedCode || '—'}</h3>
              {editable && selected ? (
                <div className="flex items-center">
                  <Button type="button" variant="ghost" size="icon" className="h-8 w-8" title="수정" aria-label="항목 수정" onClick={() => openEdit(selected)}>
                    <Pencil className="h-4 w-4" />
                  </Button>
                  <Button type="button" variant="ghost" size="icon" className="h-8 w-8 text-destructive" title="삭제" aria-label="항목 삭제" onClick={() => setPendingDelete(selected)}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              ) : null}
            </header>
            {selected ? (
              <div className="flex flex-1 flex-col gap-4 p-4">
                <StageTrack
                  current={selectedStage}
                  onSelect={editable ? (index) => { void patchField(selected.id, stageStatuses(index)) } : undefined}
                />
                <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-[13px] sm:grid-cols-3">
                  <DetailField label="고객사" value={selected.occurrenceCompany || '—'} />
                  <DetailField label="접수일" value={formatDotDate(selected.occurrenceDate)} />
                  <DetailField label="품번" value={selected.partNo || '—'} />
                  <DetailField label="불량유형" value={customerNcDefectType(selected)} />
                  <DetailField label="불량수량" value={typeof selected.defectQty === 'number' ? `${formatQty(selected.defectQty)} EA` : '—'} />
                  {editable ? (
                    <label className="space-y-1">
                      <span className="text-xs font-medium text-muted-foreground">회신기한</span>
                      <Input
                        type="date"
                        className="h-8 min-w-0 px-1.5 text-xs tabular-nums tracking-tight [&::-webkit-calendar-picker-indicator]:ml-0.5 [&::-webkit-calendar-picker-indicator]:h-3.5 [&::-webkit-calendar-picker-indicator]:w-3.5"
                        value={selectedDue}
                        onChange={(event) => { void patchField(selected.id, { responseDueDate: event.target.value }) }}
                      />
                      {!isCustomerNcClosed(selected) ? (
                        <span className="text-[11px] text-muted-foreground">
                          {selectedDays < 0 ? `초과 ${Math.abs(selectedDays)}일` : `D-${selectedDays}`}
                        </span>
                      ) : null}
                    </label>
                  ) : (
                    <DetailField
                      label="회신기한"
                      value={
                        isCustomerNcClosed(selected)
                          ? formatDotDate(selectedDue)
                          : `${formatDotDate(selectedDue)} · ${selectedDays < 0 ? `초과 ${Math.abs(selectedDays)}일` : `${selectedDays}일`}`
                      }
                    />
                  )}
                </dl>
                <div className="flex min-h-0 flex-1 flex-col gap-3">
                  <DetailNote label="부적합 내용" tone="rose">
                    {selected.description || '—'}
                  </DetailNote>
                  <DetailNote label="대책 · 처리내용" tone="emerald">
                    {selected.remarks?.trim() ? selected.remarks : (
                      <span className="text-muted-foreground">{editable ? '수정에서 대책을 입력해 주세요.' : '—'}</span>
                    )}
                  </DetailNote>
                </div>
                {/* 등록·수정: 이름표처럼 칸을 나눠 이름·날짜를 굵게 */}
                <div className="flex flex-wrap gap-1.5 text-xs">
                  <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-1 dark:bg-white/5"><span className="text-muted-foreground">등록</span><span className="font-bold text-slate-900 dark:text-white">{selected.createdBy || '—'}</span><span className="ml-1 border-l border-slate-300 pl-2 font-medium tabular-nums text-muted-foreground dark:border-white/15">{formatDotDate(selected.createdAt.slice(0, 10))}</span></span>
                  {selected.updatedAt && selected.updatedAt !== selected.createdAt ? <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-1 dark:bg-white/5"><span className="text-muted-foreground">수정</span><span className="font-bold text-slate-900 dark:text-white"><span className="tabular-nums">{formatDotDate(selected.updatedAt.slice(0, 10))}</span></span></span> : null}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {/* 불량현상 칸은 입고 부적합에만 둔다. 칸이 5개라 좁으면 다음 줄로 넘긴다. */}
                  {(['countermeasure', 'phenomenon', 'car', 'reply', 'validity'] as const).filter((slot) => slot !== 'phenomenon' || variant === 'incoming').map((slot) => (
                    <CountermeasurePdfButton
                      key={slot}
                      kind={variant}
                      slot={slot}
                      recordId={selected.id}
                      file={selected[NC_DOC_SLOTS[slot].field]}
                      editable={editable}
                      onChange={(file) => setRows((prev) => prev.map((row) => (row.id === selected.id ? { ...row, [NC_DOC_SLOTS[slot].field]: file } : row)))}
                      className="flex-auto whitespace-nowrap px-3 py-2 text-sm"
                    />
                  ))}
                </div>
              </div>
            ) : (
              <p className="px-4 py-6 text-center text-sm text-muted-foreground">선택된 항목이 없습니다.</p>
            )}
          </aside>
        </div>
      </div>

      <Dialog
        open={editOpen}
        onOpenChange={(next) => {
          setEditOpen(next)
          if (!next) setEditId(null)
        }}
      >
        <DialogContent className="sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>{ncLabel} 수정</DialogTitle>
          </DialogHeader>
          <div className="max-h-[min(70vh,36rem)] overflow-y-auto pr-1">
            <CustomerNcFields
              key={editId ?? 'edit'}
              form={editForm}
              setForm={setEditForm}
              companies={companyChoices}
              productsByCompany={productsByCompany}
              onCompaniesChange={setCatalogCompanies}
              showCountermeasure
              wide
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditOpen(false)}>
              취소
            </Button>
            <Button onClick={submitEdit}>저장</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={pendingDelete != null} onOpenChange={(next) => { if (!next) setPendingDelete(null) }}>
        <AlertDialogContent className="sm:max-w-xl">
          <AlertDialogHeader className="w-full place-items-stretch text-left">
            <AlertDialogTitle className="text-left">{ncLabel}을 삭제할까요?</AlertDialogTitle>
            {pendingDelete && (
              <dl className="grid grid-cols-[4.25rem_minmax(0,1fr)] gap-x-3 gap-y-1.5 text-sm">
                <dt className="text-muted-foreground">접수일</dt>
                <dd className="min-w-0">{formatDotDate(pendingDelete.occurrenceDate, '')}</dd>
                <dt className="text-muted-foreground">고객사</dt>
                <dd className="min-w-0 truncate">{pendingDelete.occurrenceCompany || '—'}</dd>
                <dt className="text-muted-foreground">내용</dt>
                <dd className="min-w-0 truncate">{pendingDelete.description || '—'}</dd>
              </dl>
            )}
            <AlertDialogDescription className="text-left text-pretty">
              삭제한 뒤에는 되돌릴 수 없습니다.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>취소</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={() => pendingDelete && remove(pendingDelete.id)}>삭제</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
