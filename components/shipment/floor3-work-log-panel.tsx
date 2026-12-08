'use client'

import { useEffect, useMemo, useState } from 'react'
import { useSecretToggle } from '@/hooks/use-secret-toggle'
import { ClipboardList, Pencil, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { SearchableCombobox } from '@/components/ui/searchable-combobox'
import { JSON_HEADERS } from '@/lib/auth-client'
import { formatDefectRate } from '@/lib/format'
import { Floor3WorkLog } from '@/lib/floor3-work-log'
import {
  ProcessAnswer,
  ProcessCheckRecord,
  ProcessFieldSpec,
  ProcessTemplate,
  answersForDisplay,
  displayProcessAnswer,
  fieldStandardText,
  isOutOfRange,
  processValuesRevealed,
  recordFloor,
  sectionsOf,
  splitChoiceAnswer,
} from '@/lib/process-checklist'
import { displayDate, formatQuantity } from '@/lib/stock'
import { cn } from '@/lib/utils'
import { confirmModal } from '@/components/shared/confirm-modal'
import { localIsoDate } from '@/lib/date-nav'

const emptyForm = (company: string, product: string, unit: string, floor: 1 | 2 | 3) => ({
  id: '',
  workDate: localIsoDate(),
  company,
  product,
  unit: unit || 'EA',
  floor,
  workQuantity: '',
  defectQuantity: '',
  sampleQuantity: '',
  note: '',
})

function compactDate(value: string) {
  return value.replace(/\D/g, '').slice(0, 8)
}

function goodQuantity(row: Floor3WorkLog) {
  return (row.workQuantity || 0) - (row.defectQuantity || 0) - (row.sampleQuantity || 0)
}

type WorkLogUnitTotal = {
  unit: string
  work: number
  defect: number
  sample: number
  good: number
}

function summarizeWorkLogs(rows: Floor3WorkLog[]): { count: number; units: WorkLogUnitTotal[] } {
  const buckets = new Map<string, { work: number; defect: number; sample: number }>()
  for (const row of rows) {
    const unit = row.unit?.trim() || 'EA'
    const cur = buckets.get(unit) ?? { work: 0, defect: 0, sample: 0 }
    cur.work += row.workQuantity || 0
    cur.defect += row.defectQuantity || 0
    cur.sample += row.sampleQuantity || 0
    buckets.set(unit, cur)
  }
  const units = [...buckets.entries()]
    .map(([unit, v]) => ({
      unit,
      work: v.work,
      defect: v.defect,
      sample: v.sample,
      good: v.work - v.defect - v.sample,
    }))
    .sort((a, b) => a.unit.localeCompare(b.unit, 'ko'))
  return { count: rows.length, units }
}

function formatUnitTotals(units: WorkLogUnitTotal[], pick: keyof WorkLogUnitTotal) {
  if (units.length === 0) return '—'
  return units.map((row) => formatQuantity(row[pick] as number, row.unit)).join(' · ')
}

function formatDefectTotals(units: WorkLogUnitTotal[]) {
  if (units.length === 0) return null
  return units.map((row) => {
    const rate = formatDefectRate(row.defect, row.work)
    const base = formatQuantity(row.defect, row.unit)
    return rate ? `${base} (${rate})` : base
  }).join(' · ')
}

function selectedProducts(record: ProcessCheckRecord, template?: ProcessTemplate) {
  if (!template) return []
  const field = sectionsOf(template)
    .flatMap((section) => section.fields)
    .find((item) => item.type === 'choice' && item.label === '생산품목')
  return field ? splitChoiceAnswer(record.answers[field.id]) : []
}

function checksForWork(row: Floor3WorkLog, checks: ProcessCheckRecord[], templates: ProcessTemplate[]) {
  const date = compactDate(row.workDate)
  return checks
    .filter((record) => {
      if (recordFloor(record) !== (row.floor ?? 3) || compactDate(record.writtenDate) !== date) return false
      const template = templates.find((item) => item.id === record.lineId)
      const picked = selectedProducts(record, template)
      if (picked.length > 0) return picked.includes(row.product)
      return (template?.name || record.product || '').trim() === row.product
    })
    .sort((a, b) => a.writtenTime.localeCompare(b.writtenTime))
}

export function Floor3WorkLogPanel({
  logs,
  checks,
  templates,
  catalog,
  editable,
  company,
  product,
  unit,
  floor,
  lockedFloor = null,
  onSaved,
}: {
  logs: Floor3WorkLog[]
  checks: ProcessCheckRecord[]
  templates: ProcessTemplate[]
  catalog: { company: string; product: string }[]
  editable: boolean
  company: string
  product: string
  unit: string
  floor: '1' | '2' | '3' | 'all'
  lockedFloor?: 1 | 2 | 3 | null
  onSaved: () => Promise<void> | void
}) {
  const writingFloor: 1 | 2 | 3 = floor === 'all' ? (lockedFloor ?? 3) : Number(floor) as 1 | 2 | 3
  const [settingCompanies, setSettingCompanies] = useState<string[]>([])
  const [platingPairs, setPlatingPairs] = useState<{ company: string; product: string }[]>([])
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState(() => emptyForm(company, product, unit, writingFloor))
  const [saving, setSaving] = useState(false)
  const [checkView, setCheckView] = useState<{ row: Floor3WorkLog; records: ProcessCheckRecord[] } | null>(null)

  useEffect(() => {
    let cancelled = false
    Promise.all([
      fetch('/api/config?name=companies', { cache: 'no-store' }).then((response) => response.json()),
      fetch('/api/plating-info', { cache: 'no-store' }).then((response) => response.json()),
    ]).then(([companies, plating]) => {
      if (cancelled) return
      setSettingCompanies(Array.isArray(companies.data) ? companies.data : [])
      const rows = Array.isArray(plating.rows) ? plating.rows : []
      setPlatingPairs(rows.flatMap((row: { company?: string; product?: string }) => {
        const companyName = String(row.company ?? '').trim()
        const productName = String(row.product ?? '').trim()
        return companyName && productName ? [{ company: companyName, product: productName }] : []
      }))
    }).catch(() => {})
    return () => { cancelled = true }
  }, [])

  const rows = useMemo(
    () => [...logs].sort((a, b) => b.workDate.localeCompare(a.workDate) || a.company.localeCompare(b.company, 'ko')),
    [logs],
  )

  // 자재와 같이 반품된 작업일보는 합계에서 뺀다.
  const summary = useMemo(() => summarizeWorkLogs(rows.filter((row) => !row.returnedInventoryId)), [rows])
  const companyOptions = useMemo(() => {
    const values = new Set([...settingCompanies, ...catalog.map((item) => item.company)].filter(Boolean))
    return [...values].sort((a, b) => a.localeCompare(b, 'ko'))
  }, [catalog, settingCompanies])
  const selectedCompany = company || form.company
  const productOptions = useMemo(() => {
    if (!selectedCompany) return []
    const values = new Set([
      ...platingPairs.filter((item) => item.company === selectedCompany).map((item) => item.product),
      ...catalog.filter((item) => item.company === selectedCompany).map((item) => item.product),
      ...(form.product ? [form.product] : []),
    ].filter(Boolean))
    return [...values].sort((a, b) => a.localeCompare(b, 'ko'))
  }, [catalog, form.product, platingPairs, selectedCompany])

  const openCreate = () => {
    setForm(emptyForm(company, product, unit, writingFloor))
    setOpen(true)
  }

  const save = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!form.company || !form.product) {
      toast.error('업체와 품목을 선택해주세요.')
      return
    }
    setSaving(true)
    try {
      const response = await fetch('/api/floor3-work-logs', {
        method: 'POST',
        headers: JSON_HEADERS,
        body: JSON.stringify({
          id: form.id || undefined,
          company: form.company,
          product: form.product,
          unit: form.unit,
          floor: form.floor,
          workDate: form.workDate,
          workQuantity: Number(form.workQuantity || 0),
          defectQuantity: Number(form.defectQuantity || 0),
          sampleQuantity: Number(form.sampleQuantity || 0),
          note: form.note,
        }),
      })
      const result = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(result.error || '저장에 실패했습니다.')
      toast.success(result.updated ? '수정되었습니다.' : '등록되었습니다.')
      setOpen(false)
      await onSaved()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '저장에 실패했습니다.')
    } finally {
      setSaving(false)
    }
  }

  const editRow = (row: Floor3WorkLog) => {
    setForm({
      id: row.id,
      workDate: row.workDate,
      company: row.company,
      product: row.product,
      unit: row.unit || 'EA',
      floor: row.floor ?? 3,
      workQuantity: String(row.workQuantity || ''),
      defectQuantity: String(row.defectQuantity || ''),
      sampleQuantity: String(row.sampleQuantity || ''),
      note: row.note || '',
    })
    setOpen(true)
  }

  const remove = async (row: Floor3WorkLog) => {
    if (!(await confirmModal({ title: '작업일보를 삭제할까요?', description: `${displayDate(row.workDate)} ${row.product}`, confirmLabel: '삭제', destructive: true }))) return
    try {
      const response = await fetch('/api/floor3-work-logs', {
        method: 'DELETE',
        headers: JSON_HEADERS,
        body: JSON.stringify({ id: row.id }),
      })
      const result = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(result.error || '삭제에 실패했습니다.')
      toast.success('삭제되었습니다.')
      await onSaved()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '삭제에 실패했습니다.')
    }
  }

  return (
    <section className="overflow-hidden rounded-xl border bg-card shadow-sm">
      <div className="flex items-center justify-between gap-3 border-b px-5 py-4">
        <div className="flex items-center gap-2">
          <ClipboardList className="h-4 w-4 text-muted-foreground" />
          <h2 className="text-sm font-semibold tracking-wide uppercase">{floor === 'all' ? '작업일보' : `작업일보 · ${floor}층`}</h2>
        </div>
        {editable && (
          <Button type="button" onClick={openCreate} className="shrink-0">
            <Plus className="mr-2 h-4 w-4" /> 작업일보 추가
          </Button>
        )}
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[1040px] text-sm">
          <thead className="border-b bg-slate-50 text-left text-xs font-medium text-slate-500 dark:bg-muted dark:text-slate-400">
            <tr>
              {['날짜', ...(floor === 'all' ? ['층'] : []), '업체', '품목', '작업수량', '불량수', '검사시료', '양품', '총 작업수량', '비고', ...(editable ? [''] : [])].map((head) => (
                <th key={head || 'actions'} className={cn('px-4 py-2.5 font-medium', ['작업수량', '불량수', '검사시료', '양품', '총 작업수량'].includes(head) && 'text-right')}>{head}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-white/10">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={editable ? (floor === 'all' ? 11 : 10) : (floor === 'all' ? 10 : 9)} className="px-4 py-16 text-center text-muted-foreground">
                  등록된 작업일보가 없습니다.
                </td>
              </tr>
            ) : rows.map((row) => {
              const rate = formatDefectRate(row.defectQuantity, row.workQuantity)
              const records = checksForWork(row, checks, templates)
              return (
              <tr key={row.id} className={cn('hover:bg-slate-50 dark:hover:bg-white/[0.03]', row.returnedInventoryId && 'bg-rose-50/60 text-muted-foreground dark:bg-rose-950/20 [&>td.text-right]:line-through [&>td.text-right]:opacity-60')}>
                <td className="whitespace-nowrap px-4 py-3 tabular-nums text-slate-700 dark:text-slate-200">
                  <span>{displayDate(row.workDate)}</span>
                  {row.returnedInventoryId && <span className="ml-2 rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-bold text-rose-700 dark:bg-rose-500/20 dark:text-rose-300" title="이 작업에 쓴 자재가 반품돼 작업분도 같이 반품됨 (재고 계산에서 제외)">반품</span>}
                  {records.length > 0 && (
                    <button
                      type="button"
                      className="ml-2 text-xs font-medium text-blue-600 underline-offset-2 hover:underline dark:text-blue-400"
                      onClick={() => setCheckView({ row, records })}
                    >
                      검사
                    </button>
                  )}
                </td>
                {floor === 'all' && <td className="whitespace-nowrap px-4 py-3 text-slate-600 dark:text-slate-300">{row.floor ?? 3}층</td>}
                <td className="whitespace-nowrap px-4 py-3 font-medium text-slate-900 dark:text-white">{row.company}</td>
                <td className="px-4 py-3 text-slate-700 dark:text-slate-200" title={row.product}>{row.product}</td>
                <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums text-slate-900 dark:text-white">{formatQuantity(row.workQuantity, row.unit)}</td>
                <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums">
                  <span className={row.defectQuantity > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-400'}>{formatQuantity(row.defectQuantity)}</span>
                  {rate ? <span className="ml-1.5 text-xs text-slate-400">{rate}</span> : null}
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums text-slate-600 dark:text-slate-300">{formatQuantity(row.sampleQuantity)}</td>
                <td className={cn('whitespace-nowrap px-4 py-3 text-right font-medium tabular-nums', goodQuantity(row) < 0 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-900 dark:text-white')}>{formatQuantity(goodQuantity(row), row.unit)}</td>
                <td className="whitespace-nowrap px-4 py-3 text-right font-medium tabular-nums text-slate-900 dark:text-white">{formatQuantity(row.totalQuantity, row.unit)}</td>
                <td className="max-w-60 whitespace-pre-wrap break-words px-4 py-3 text-slate-600 dark:text-slate-300">{row.note}</td>
                {editable && (
                  <td className="px-3 py-2">
                    <div className="flex justify-end gap-0.5">
                      <Button type="button" size="icon" variant="ghost" className="h-8 w-8 text-slate-500 hover:text-slate-900" aria-label="수정" onClick={() => editRow(row)}>
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button type="button" size="icon" variant="ghost" className="h-8 w-8 text-slate-400 hover:text-destructive" aria-label="삭제" onClick={() => void remove(row)}>
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </td>
                )}
              </tr>
              )
            })}
          </tbody>
          {rows.length > 0 && (
            <tfoot className="border-t bg-slate-50 text-sm text-slate-600 dark:border-white/10 dark:bg-muted dark:text-slate-300">
              <tr>
                <td className="px-4 py-2.5" colSpan={floor === 'all' ? 4 : 3}>
                  합계 <span className="tabular-nums text-slate-400">{summary.count}건</span>
                  {summary.units.length > 1 ? (
                    <span className="mt-0.5 block text-[11px] font-normal text-slate-400">단위별 합산</span>
                  ) : null}
                </td>
                <td className="px-4 py-2.5 text-right font-medium tabular-nums text-slate-900 dark:text-white">
                  {formatUnitTotals(summary.units, 'work')}
                </td>
                <td className="px-4 py-2.5 text-right tabular-nums">
                  {formatDefectTotals(summary.units) ? (
                    <span className={cn('font-medium', summary.units.some((row) => row.defect > 0) ? 'text-rose-600 dark:text-rose-400' : 'text-slate-400')}>
                      {formatDefectTotals(summary.units)}
                    </span>
                  ) : (
                    <span className="text-slate-400">—</span>
                  )}
                </td>
                <td className="px-4 py-2.5 text-right font-medium tabular-nums text-slate-700 dark:text-slate-200">
                  {formatUnitTotals(summary.units, 'sample')}
                </td>
                <td className={cn(
                  'px-4 py-2.5 text-right font-medium tabular-nums',
                  summary.units.some((row) => row.good < 0) ? 'text-rose-600 dark:text-rose-400' : 'text-slate-900 dark:text-white',
                )}>
                  {formatUnitTotals(summary.units, 'good')}
                </td>
                <td className="px-4 py-2.5 text-right text-xs text-slate-400" title="누적 작업수량은 항목마다 달라 합산하지 않습니다.">
                  —
                </td>
                <td />
                {editable && <td />}
              </tr>
            </tfoot>
          )}
        </table>
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-[440px]">
          <DialogHeader>
            <DialogTitle>{form.id ? '작업일보 수정' : '작업일보 추가'}</DialogTitle>
            <DialogDescription>
              {form.company && form.product ? `${form.company} · ${form.product}` : '설정에 등록된 업체·품목에서 고릅니다.'}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={save} className="grid gap-3 sm:grid-cols-2">
            {!company && (
              <label className="space-y-1.5 text-sm font-medium sm:col-span-2">
                <span>업체</span>
                <SearchableCombobox
                  configName="companies"
                  listAll
                  options={companyOptions}
                  value={form.company}
                  onChange={(value) => {
                    const products = new Set([
                      ...platingPairs.filter((item) => item.company === value).map((item) => item.product),
                      ...catalog.filter((item) => item.company === value).map((item) => item.product),
                    ])
                    setForm({ ...form, company: value, product: products.has(form.product) ? form.product : '' })
                  }}
                  onOptionsChange={setSettingCompanies}
                  placeholder="업체 검색 또는 입력..."
                  className="h-10"
                />
              </label>
            )}
            {!product && (
              <label className="space-y-1.5 text-sm font-medium sm:col-span-2">
                <span>품목</span>
                <SearchableCombobox
                  configName="products"
                  listAll
                  options={productOptions}
                  value={form.product}
                  onChange={(value) => {
                    const matched = catalog.find((item) => item.product === value && (!form.company || item.company === form.company))
                    setForm({ ...form, product: value, company: form.company || matched?.company || '' })
                  }}
                  placeholder={selectedCompany ? '품목 검색 또는 입력...' : '업체를 먼저 선택하세요'}
                  className="h-10"
                />
              </label>
            )}
            {floor === 'all' && lockedFloor == null && (
              <label className="space-y-1.5 text-sm font-medium">
                <span>층</span>
                <select
                  value={form.floor}
                  onChange={(event) => setForm({ ...form, floor: Number(event.target.value) as 1 | 2 | 3 })}
                  className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                >
                  <option value={1}>1층</option>
                  <option value={2}>2층</option>
                  <option value={3}>3층</option>
                </select>
              </label>
            )}
            <label className="space-y-1.5 text-sm font-medium">
              <span>날짜</span>
              <Input type="date" value={form.workDate} onChange={(event) => setForm({ ...form, workDate: event.target.value })} required />
            </label>
            <label className="space-y-1.5 text-sm font-medium">
              <span>단위</span>
              <select
                value={form.unit}
                onChange={(event) => setForm({ ...form, unit: event.target.value })}
                className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
              >
                <option value="EA">EA</option>
                <option value="Kg">Kg</option>
                <option value="R">R</option>
              </select>
            </label>
            <label className="space-y-1.5 text-sm font-medium">
              <span>작업수량</span>
              <Input type="number" min="0" step="any" value={form.workQuantity} onChange={(event) => setForm({ ...form, workQuantity: event.target.value })} placeholder="0" />
            </label>
            <label className="space-y-1.5 text-sm font-medium">
              <span>불량수</span>
              <Input type="number" min="0" step="any" value={form.defectQuantity} onChange={(event) => setForm({ ...form, defectQuantity: event.target.value })} placeholder="0" />
            </label>
            <label className="space-y-1.5 text-sm font-medium">
              <span>검사시료</span>
              <Input type="number" min="0" step="any" value={form.sampleQuantity} onChange={(event) => setForm({ ...form, sampleQuantity: event.target.value })} placeholder="0" />
            </label>
            <label className="space-y-1.5 text-sm font-medium sm:col-span-2">
              <span>비고</span>
              <Input value={form.note} maxLength={200} onChange={(event) => setForm({ ...form, note: event.target.value })} placeholder="(선택)" />
            </label>
            <DialogFooter className="sm:col-span-2">
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>취소</Button>
              <Button type="submit" disabled={saving}>{saving ? '저장 중...' : form.id ? '수정' : '등록'}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ProcessCheckDialog
        view={checkView}
        templates={templates}
        onClose={() => setCheckView(null)}
      />
    </section>
  )
}

function answerText(field: ProcessFieldSpec, value: ProcessAnswer | undefined) {
  return displayProcessAnswer(field, value)
}

function ProcessCheckDialog({
  view,
  templates,
  onClose,
}: {
  view: { row: Floor3WorkLog; records: ProcessCheckRecord[] } | null
  templates: ProcessTemplate[]
  onClose: () => void
}) {
  const [recordId, setRecordId] = useState('')
  useEffect(() => {
    setRecordId(view?.records[0]?.id || '')
  }, [view])
  const [secretReveal] = useSecretToggle()
  const record = view?.records.find((item) => item.id === recordId) || view?.records[0]
  const template = templates.find((item) => item.id === record?.lineId)
  const sections = template ? sectionsOf(template) : []

  return (
    <Dialog open={Boolean(view)} onOpenChange={(next) => { if (!next) onClose() }}>
      <DialogContent className="flex max-h-[85vh] w-[min(96vw,720px)] flex-col overflow-hidden sm:max-w-[720px]">
        <DialogHeader>
          <DialogTitle>공정검사</DialogTitle>
          <DialogDescription>
            {view ? `${displayDate(view.row.workDate)} · ${view.row.company} · ${view.row.product}` : ''}
          </DialogDescription>
        </DialogHeader>
        {view && view.records.length > 1 && (
          <div className="flex gap-2 overflow-x-auto">
            {view.records.map((item) => {
              const name = templates.find((templateItem) => templateItem.id === item.lineId)?.name || item.product || '공정검사'
              const active = item.id === record?.id
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setRecordId(item.id)}
                  className={cn('shrink-0 rounded-full border px-3 py-1.5 text-sm', active ? 'border-primary bg-primary text-primary-foreground' : 'bg-background')}
                >
                  {name} {item.writtenTime}
                </button>
              )
            })}
          </div>
        )}
        {record && (
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain pr-1">
            <p className="text-sm text-muted-foreground">
              {template?.name || record.product || '공정검사'} · {record.writtenTime} · {record.author}
            </p>
            {(() => {
              const allFields = sections.flatMap((section) => section.fields)
              const displayed = answersForDisplay(record, allFields, secretReveal)
              return sections.map((section) => (
              <section key={section.id}>
                <h3 className="mb-2 text-sm font-semibold">{section.title}</h3>
                <ul className="divide-y overflow-hidden rounded-lg border">
                  {section.fields.map((field) => {
                    const value = displayed[field.id]
                    const raw = record.answers[field.id]
                    const out = processValuesRevealed(record, secretReveal) && isOutOfRange(field, raw ?? '', true)
                    return (
                      <li key={field.id} className="flex items-start justify-between gap-3 px-3 py-2 text-sm">
                        <span className="min-w-0">
                          {field.label}
                          {fieldStandardText(field) ? <span className="mt-0.5 block text-xs font-normal text-muted-foreground">기준 {fieldStandardText(field)}</span> : null}
                          {out && typeof raw === 'number' ? (
                            <span className="mt-0.5 block text-xs font-medium text-rose-600 dark:text-rose-400">원본 {Math.round(raw)}{field.unit ? ` ${field.unit}` : ''} · 이탈</span>
                          ) : null}
                        </span>
                        <span className={cn(
                          'shrink-0 font-semibold tabular-nums',
                          value === 'no' && 'text-rose-700 dark:text-rose-300',
                          out && 'text-rose-700 dark:text-rose-300',
                        )}>
                          {answerText(field, value)}
                        </span>
                      </li>
                    )
                  })}
                </ul>
              </section>
            ))
            })()}
            {sections.length === 0 && (
              <p className="text-sm text-muted-foreground">점검표 항목을 찾지 못했습니다.</p>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
