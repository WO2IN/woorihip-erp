'use client'

import { useEffect, useMemo, useState } from 'react'
import { useSecretToggle } from '@/hooks/use-secret-toggle'
import { ChartColumn, ClipboardList, Pencil, Plus, Trash2, ClipboardCheck } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { SearchableCombobox } from '@/components/ui/searchable-combobox'
import { JSON_HEADERS } from '@/lib/auth-client'
import { formatDefectRate } from '@/lib/format'
import { Floor3WorkLog, defectTotal, sampleTotal, defectTypeText, defectShare } from '@/lib/floor3-work-log'
import {
  ProcessCheckRecord,
  ProcessTemplate,
  recordFloor,
  sectionsOf,
  splitChoiceAnswer,
} from '@/lib/process-checklist'
import { displayDate, formatQuantity } from '@/lib/stock'
import { cn } from '@/lib/utils'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { DefectTypeSelect } from '@/components/quality/defect-type-select'
import { FilterSelect } from '@/components/shared/list-filters'
import { ProcessCheckSheet } from '@/components/shipment/process-check-sheet'
import { confirmModal } from '@/components/shared/confirm-modal'
import { localIsoDate } from '@/lib/date-nav'

const emptyForm = (company: string, product: string, unit: string, floor: 1 | 2 | 3) => ({
  id: '',
  workDate: localIsoDate(),
  company,
  product,
  unit: unit || 'EA',
  floor,
  goodQuantity: '',
  defectQuantity: '',
  defectType: '',
  defectPercents: {} as Record<string, string>,
  /** 개수로 적은 유형만. 저장은 % 로 한다. */
  defectCounts: {} as Record<string, string>,
  sampleQuantity: '',
  testQuantity: '',
  note: '',
})

function compactDate(value: string) {
  return value.replace(/\D/g, '').slice(0, 8)
}

function goodQuantity(row: Floor3WorkLog) {
  return (row.workQuantity || 0) - defectTotal(row) - sampleTotal(row)
}

/** 작업수량은 적지 않는다. 양품 + 불량수 + 검사시료 + TEST시료. */
function workTotal(form: { goodQuantity: string; defectQuantity: string; sampleQuantity: string; testQuantity: string }) {
  const sum = [form.goodQuantity, form.defectQuantity, form.sampleQuantity, form.testQuantity]
    .reduce((total, value) => total + (Number(value) || 0), 0)
  return Math.round(sum * 10000) / 10000
}

type WorkLogUnitTotal = {
  unit: string
  work: number
  defect: number
  sample: number
  test: number
  good: number
}

function summarizeWorkLogs(rows: Floor3WorkLog[]): { count: number; units: WorkLogUnitTotal[] } {
  const buckets = new Map<string, { work: number; defect: number; sample: number; test: number }>()
  for (const row of rows) {
    const unit = row.unit?.trim() || 'EA'
    const cur = buckets.get(unit) ?? { work: 0, defect: 0, sample: 0, test: 0 }
    cur.work += row.workQuantity || 0
    cur.defect += defectTotal(row)
    cur.sample += sampleTotal(row)
    cur.test += row.testQuantity || 0
    buckets.set(unit, cur)
  }
  const units = [...buckets.entries()]
    .map(([unit, v]) => ({
      unit,
      work: v.work,
      defect: v.defect,
      sample: v.sample,
      test: v.test,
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
  onReport,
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
  /** 추이 리포트(그래프·출력) 열기 */
  onReport: () => void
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

  /** 다른 유형이 쓰고 남은 비율. 유형 비율은 다 더해 100%를 넘지 못한다. */
  const restPercent = (type: string) => {
    const others = form.defectType.split(', ')
      .filter((item) => item !== type)
      .reduce((sum, item) => sum + (Number(form.defectPercents[item]) || 0), 0)
    return Math.max(0, Math.round((100 - others) * 10000) / 10000)
  }

  // %로 적든 개수로 적든 남은 만큼만 들어간다.
  const setPercent = (type: string, value: string) => {
    const rest = restPercent(type)
    const counts = { ...form.defectCounts }
    delete counts[type]
    setForm({ ...form, defectCounts: counts, defectPercents: { ...form.defectPercents, [type]: Number(value) > rest ? String(rest) : value } })
  }

  const setCount = (type: string, value: string) => {
    const total = Number(form.defectQuantity) || 0
    if (total <= 0) return
    const rest = restPercent(type)
    const percent = Math.round((Number(value) / total) * 1000000) / 10000
    const over = percent > rest + 0.001
    setForm({
      ...form,
      defectCounts: { ...form.defectCounts, [type]: over ? String(defectShare(total, rest, form.unit)) : value },
      defectPercents: { ...form.defectPercents, [type]: value === '' ? '' : String(Math.min(percent, rest)) },
    })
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
          workQuantity: workTotal(form),
          defectQuantity: Number(form.defectQuantity || 0),
          defectType: form.defectType,
          defectPercents: form.defectPercents,
          sampleQuantity: Number(form.sampleQuantity || 0),
          testQuantity: Number(form.testQuantity || 0),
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
      // 입력칸의 양품은 TEST시료를 뺀 수량이다.
      goodQuantity: goodQuantity(row) - (row.testQuantity || 0) > 0 ? String(Math.round((goodQuantity(row) - (row.testQuantity || 0)) * 10000) / 10000) : '',
      defectQuantity: String(row.defectQuantity || ''),
      defectType: row.defectType || '',
      defectPercents: Object.fromEntries(Object.entries(row.defectPercents ?? {}).map(([type, percent]) => [type, String(percent)])),
      defectCounts: {},
      sampleQuantity: String(sampleTotal(row) || ''),
      testQuantity: String(row.testQuantity || ''),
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
        <div className="flex shrink-0 items-center gap-2">
          <Button type="button" variant="outline" onClick={onReport}>
            <ChartColumn className="mr-2 h-4 w-4" /> 추이 리포트 · 출력
          </Button>
          {editable && (
            <Button type="button" onClick={openCreate}>
              <Plus className="mr-2 h-4 w-4" /> 작업일보 추가
            </Button>
          )}
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[1140px] text-sm">
          <thead className="border-b bg-slate-50 text-left text-xs font-medium text-slate-500 dark:bg-muted dark:text-slate-400">
            <tr>
              {['날짜', ...(floor === 'all' ? ['층'] : []), '업체', '품목', '작업수량', '불량수', '검사시료', 'TEST시료', '양품', '총 작업수량', '비고', ...(editable ? [''] : [])].map((head) => (
                <th key={head || 'actions'} className={cn('px-4 py-2.5 font-medium', ['작업수량', '불량수', '검사시료', 'TEST시료', '양품', '총 작업수량'].includes(head) && 'text-right')}>{head}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-white/10">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={editable ? (floor === 'all' ? 12 : 11) : (floor === 'all' ? 11 : 10)} className="px-4 py-16 text-center text-muted-foreground">
                  등록된 작업일보가 없습니다.
                </td>
              </tr>
            ) : rows.map((row) => {
              const defect = defectTotal(row)
              const rate = formatDefectRate(defect, row.workQuantity)
              const records = checksForWork(row, checks, templates)
              return (
              <tr key={row.id} className={cn('hover:bg-slate-50 dark:hover:bg-white/[0.03]', row.returnedInventoryId && 'bg-rose-50/60 text-muted-foreground dark:bg-rose-950/20 [&>td.text-right]:line-through [&>td.text-right]:opacity-60')}>
                <td className="whitespace-nowrap px-4 py-3 tabular-nums text-slate-700 dark:text-slate-200">
                  <span>{displayDate(row.workDate)}</span>
                  {row.returnedInventoryId && <span className="ml-2 rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-bold text-rose-700 dark:bg-rose-500/20 dark:text-rose-300" title="이 작업에 쓴 자재가 반품돼 작업분도 같이 반품됨 (재고 계산에서 제외)">반품</span>}
                  {records.length > 0 && (
                    <button
                      type="button"
                      className="ml-2 inline-flex size-7 items-center justify-center rounded-md border border-slate-200 bg-card align-middle text-blue-600 hover:bg-blue-50 dark:border-border dark:text-blue-400 dark:hover:bg-blue-950/40"
                      title="공정검사 보기"
                      aria-label="공정검사 보기"
                      onClick={() => setCheckView({ row, records })}
                    >
                      <ClipboardCheck className="h-4 w-4" />
                    </button>
                  )}
                </td>
                {floor === 'all' && <td className="whitespace-nowrap px-4 py-3 text-slate-600 dark:text-slate-300">{row.floor ?? 3}층</td>}
                <td className="whitespace-nowrap px-4 py-3 font-medium text-slate-900 dark:text-white">{row.company}</td>
                <td className="px-4 py-3 text-slate-700 dark:text-slate-200" title={row.product}>{row.product}</td>
                <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums text-slate-900 dark:text-white">{formatQuantity(row.workQuantity, row.unit)}</td>
                <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums">
                  <span className={defect > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-400'}>{formatQuantity(defect)}</span>
                  {rate ? <span className="ml-1.5 text-xs text-slate-400">{rate}</span> : null}
                  {row.defectType && (
                    <Popover>
                      <PopoverTrigger className="mt-1 ml-auto block max-w-32 cursor-pointer truncate rounded-full border border-slate-200 bg-card px-2 py-0.5 align-middle text-xs text-slate-600 hover:bg-muted dark:border-border dark:text-slate-300" title="불량 유형 보기">
                        {row.defectType.split(', ')[0]}{row.defectType.includes(', ') ? ` 외 ${row.defectType.split(', ').length - 1}` : ''}
                      </PopoverTrigger>
                      <PopoverContent align="end" className="w-64 gap-0 overflow-hidden rounded-xl border border-slate-300 p-0 shadow-lg dark:border-border">
                        <div className="flex items-baseline justify-between border-b bg-muted/50 px-3.5 py-2.5">
                          <span className="text-sm font-semibold">불량 유형</span>
                          <span className="text-xs text-muted-foreground">불량 <b className="text-sm tabular-nums text-rose-600 dark:text-rose-400">{formatQuantity(defect)}</b></span>
                        </div>
                        <ul className="space-y-3 px-3.5 py-3">
                          {row.defectType.split(', ').map((type) => {
                            const percent = row.defectPercents?.[type]
                            return (
                              <li key={type}>
                                <div className="flex items-baseline gap-2 text-sm">
                                  <span className="min-w-0 flex-1 truncate font-medium">{type}</span>
                                  {percent ? (
                                    <>
                                      <b className="tabular-nums">{formatQuantity(defectShare(defect, percent, row.unit))}</b>
                                      <span className="w-12 text-right text-xs tabular-nums text-muted-foreground">{Math.round(percent * 10) / 10}%</span>
                                    </>
                                  ) : null}
                                </div>
                                {percent ? (
                                  <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-muted">
                                    <div className="h-full rounded-full bg-rose-500" style={{ width: `${percent}%` }} />
                                  </div>
                                ) : null}
                              </li>
                            )
                          })}
                        </ul>
                      </PopoverContent>
                    </Popover>
                  )}
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums text-slate-600 dark:text-slate-300">{formatQuantity(sampleTotal(row))}</td>
                <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums text-slate-600 dark:text-slate-300">{formatQuantity(row.testQuantity ?? 0)}</td>
                <td className={cn('whitespace-nowrap px-4 py-3 text-right font-medium tabular-nums', goodQuantity(row) < 0 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-900 dark:text-white')}>{formatQuantity(goodQuantity(row), row.unit)}</td>
                <td className="whitespace-nowrap px-4 py-3 text-right font-medium tabular-nums text-slate-900 dark:text-white">{formatQuantity(row.totalQuantity, row.unit)}</td>
                <td className="max-w-44 px-4 py-3 text-slate-600 dark:text-slate-300">
                  {row.note && (
                    <Popover>
                      <PopoverTrigger className="block w-full cursor-pointer truncate text-left hover:underline" title="비고 전체 보기">{row.note}</PopoverTrigger>
                      <PopoverContent align="end" className="w-max max-w-96 whitespace-pre-wrap break-keep [overflow-wrap:anywhere] rounded-xl border border-slate-300 p-3 text-sm shadow-lg dark:border-border">{row.note}</PopoverContent>
                    </Popover>
                  )}
                </td>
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
                <td className="px-4 py-2.5 text-right font-medium tabular-nums text-slate-700 dark:text-slate-200">
                  {formatUnitTotals(summary.units, 'test')}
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
        <DialogContent className="flex max-h-[92dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-[520px]">
          <DialogHeader className="shrink-0 gap-1 border-b px-5 py-4">
            <DialogTitle className="text-lg font-semibold">{form.id ? '작업일보 수정' : '작업일보 추가'}</DialogTitle>
            <DialogDescription>
              {form.company && form.product ? `${form.company} · ${form.product}` : '설정에 등록된 업체·품목에서 고릅니다.'}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={save} className="flex min-h-0 flex-1 flex-col">
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">
              {(!company || !product) && (
                <div className={cn('grid gap-3', !company && !product && 'sm:grid-cols-2')}>
                  {!company && (
                    <label className="space-y-1.5 text-sm font-medium">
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
                    <label className="space-y-1.5 text-sm font-medium">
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
                </div>
              )}
              <div className={cn('grid gap-3', floor === 'all' && lockedFloor == null ? 'grid-cols-[1.6fr_1fr_1fr]' : 'grid-cols-[1.6fr_1fr]')}>
                <label className="space-y-1.5 text-sm font-medium">
                  <span>날짜</span>
                  <Input type="date" className="h-10" value={form.workDate} onChange={(event) => setForm({ ...form, workDate: event.target.value })} required />
                </label>
                {floor === 'all' && lockedFloor == null && (
                  <label className="space-y-1.5 text-sm font-medium">
                    <span>층</span>
                    <FilterSelect
                      compact
                      label="층"
                      className="h-10 rounded-md"
                      value={String(form.floor)}
                      options={['1', '2', '3']}
                      format={(value) => `${value}층`}
                      onChange={(value) => setForm({ ...form, floor: Number(value) as 1 | 2 | 3 })}
                    />
                  </label>
                )}
                <label className="space-y-1.5 text-sm font-medium">
                  <span>단위</span>
                  <FilterSelect
                    compact
                    label="단위"
                    className="h-10 rounded-md"
                    value={form.unit}
                    options={['EA', 'Kg', 'R']}
                    onChange={(value) => setForm({ ...form, unit: value })}
                  />
                </label>
              </div>
              <div className="overflow-hidden rounded-xl border">
                <div className="grid grid-cols-2 gap-3 p-3">
                  <label className="space-y-1.5 text-sm font-medium">
                    <span className="text-emerald-700 dark:text-emerald-300">양품</span>
                    <Input type="number" min="0" step="any" inputMode="decimal" className="h-11 text-right text-base font-semibold tabular-nums" value={form.goodQuantity} onChange={(event) => setForm({ ...form, goodQuantity: event.target.value })} placeholder="0" />
                  </label>
                  <label className="space-y-1.5 text-sm font-medium">
                    <span className="text-rose-600 dark:text-rose-400">불량수</span>
                    <Input type="number" min="0" step="any" inputMode="decimal" className="h-11 text-right text-base font-semibold tabular-nums" value={form.defectQuantity} onChange={(event) => setForm({ ...form, defectQuantity: event.target.value, defectCounts: {} })} placeholder="0" />
                  </label>
                  <label className="space-y-1.5 text-sm font-medium">
                    <span className="text-muted-foreground">검사시료</span>
                    <Input type="number" min="0" step="any" inputMode="decimal" className="h-11 text-right text-base font-semibold tabular-nums" value={form.sampleQuantity} onChange={(event) => setForm({ ...form, sampleQuantity: event.target.value })} placeholder="0" />
                  </label>
                  <label className="space-y-1.5 text-sm font-medium">
                    <span className="text-emerald-700 dark:text-emerald-300">TEST시료 <span className="text-xs font-normal"></span></span>
                    <Input type="number" min="0" step="any" inputMode="decimal" className="h-11 text-right text-base font-semibold tabular-nums" value={form.testQuantity} onChange={(event) => setForm({ ...form, testQuantity: event.target.value })} placeholder="0" />
                  </label>
                </div>
                <div className="flex items-center justify-between border-t bg-muted/50 px-4 py-3">
                  <span className="text-sm font-medium text-muted-foreground">작업수량 (자동 합계)</span>
                  <span className="text-xl font-bold tabular-nums">{formatQuantity(workTotal(form), form.unit)}</span>
                </div>
              </div>
              <div className="space-y-1.5 text-sm font-medium">
                <span>불량 유형</span>
                <DefectTypeSelect list="work" multiple className="h-10" value={form.defectType} onChange={(defectType) => setForm((current) => ({ ...current, defectType }))} />
                {form.defectType.split(', ').filter(Boolean).map((type) => {
                  const percent = form.defectPercents[type] ?? ''
                  const typedCount = form.defectCounts[type]
                  const total = Number(form.defectQuantity) || 0
                  return (
                    <div key={type} className="flex items-center gap-2 rounded-lg bg-muted/50 py-1.5 pl-3 pr-2">
                      <span className="min-w-0 flex-1 truncate font-normal">{type}</span>
                      <Input type="number" min="0" max="100" step="any" inputMode="decimal" aria-label={`${type} 비율`} className="h-9 w-24 bg-background text-right tabular-nums" value={typedCount === undefined || percent === '' ? percent : String(Math.round(Number(percent) * 100) / 100)} onChange={(event) => setPercent(type, event.target.value)} placeholder="0" />
                      <span className="w-4 text-muted-foreground">%</span>
                      <Input type="number" min="0" step="any" inputMode="decimal" aria-label={`${type} 개수`} className="h-9 w-24 bg-background text-right tabular-nums" value={typedCount ?? (percent && total > 0 ? String(defectShare(total, Number(percent), form.unit)) : '')} onChange={(event) => setCount(type, event.target.value)} disabled={total <= 0} placeholder="0" />
                      <span className="w-8 text-muted-foreground">{form.unit === 'EA' ? '개' : form.unit}</span>
                    </div>
                  )
                })}
              </div>
              <label className="block space-y-1.5 text-sm font-medium">
                <span>비고</span>
                <Input className="h-10" value={form.note} maxLength={200} onChange={(event) => setForm({ ...form, note: event.target.value })} placeholder="(선택)" />
              </label>
            </div>
            <div className="flex shrink-0 justify-end gap-2 border-t bg-muted/30 px-5 py-3">
              <Button type="button" variant="outline" className="h-10 min-w-20 bg-background" onClick={() => setOpen(false)}>취소</Button>
              <Button type="submit" className="h-10 min-w-24" disabled={saving}>{saving ? '저장 중...' : form.id ? '수정' : '등록'}</Button>
            </div>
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

  return (
    <Dialog open={Boolean(view)} onOpenChange={(next) => { if (!next) onClose() }}>
      <DialogContent className="flex max-h-[94vh] w-[min(96vw,960px)] flex-col overflow-hidden sm:max-w-[960px]">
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
            <ProcessCheckSheet record={record} template={template} secretReveal={secretReveal} />
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
