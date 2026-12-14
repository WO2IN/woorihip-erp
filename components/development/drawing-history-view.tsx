'use client'

import { DrawingDialog } from '@/components/development/drawing/drawing-dialog'
import { PreviewDialog } from '@/components/development/drawing/preview-dialog'
import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { Building2, ChevronDown, DraftingCompass, FileStack, History, Pencil, Plus, Search, SlidersHorizontal, Trash2, Upload, X } from 'lucide-react'
import { day, current, NO_FILTERS, changedOn, FileBadge, SpecChips, IconAction, FileLinks, type Target, type Removal, type Preview } from '@/components/development/drawing/shared'
import { toast } from 'sonner'
import { FilterChip, FilterSelect } from '@/components/shared/list-filters'
import { ConfirmDeleteDialog } from '@/components/shared/confirm-delete-dialog'
import { BAND_BUTTON_PRIMARY, PAGE_SHELL, PageHeader } from '@/components/shared/page-header'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { localIsoDate } from '@/lib/date-nav'
import { type Drawing, type DrawingRevision } from '@/lib/drawings'
import { cn } from '@/lib/utils'

export function DrawingHistoryView() {
  const [rows, setRows] = useState<Drawing[]>([])
  const [ready, setReady] = useState(false)
  const [query, setQuery] = useState('')
  const [filters, setFilters] = useState(NO_FILTERS)
  const [filtersOpen, setFiltersOpen] = useState(false)
  const setFilter = (next: Partial<typeof NO_FILTERS>) => setFilters((value) => ({ ...value, ...next }))
  const [openId, setOpenId] = useState('')
  const [target, setTarget] = useState<Target | null>(null)
  const [preview, setPreview] = useState<Preview | null>(null)
  const [removal, setRemoval] = useState<Removal | null>(null)
  const [removing, setRemoving] = useState(false)
  const [saving, setSaving] = useState(false)

  const load = useCallback(async () => {
    const response = await fetch('/api/development/drawings', { cache: 'no-store' })
    const body = await response.json().catch(() => null)
    if (response.ok && Array.isArray(body?.data)) setRows(body.data)
    else toast.error(body?.error ?? '도면 목록을 불러오지 못했습니다.')
    setReady(true)
  }, [])
  useEffect(() => { void load() }, [load])

  async function save(form: FormData) {
    if (!target) return
    if (target.mode !== 'new') form.set('drawingId', target.drawing.id)
    if (target.mode === 'fix') form.set('revisionId', target.revision.id)
    // 목록 줄의 '수정'은 도면 정보와 현재 도면을 함께 고친다.
    if (target.mode === 'info') form.set('revisionId', current(target.drawing).id)
    const editing = target.mode === 'info' || target.mode === 'fix'
    setSaving(true)
    try {
      const response = await fetch('/api/development/drawings', { method: editing ? 'PATCH' : 'POST', body: form })
      const body = await response.json().catch(() => null)
      if (!response.ok) throw new Error(body?.error ?? '저장하지 못했습니다.')
      toast.success(editing ? '수정했습니다.' : target.mode === 'new' ? '도면을 등록했습니다.' : '개정 도면을 등록했습니다.')
      setOpenId(body.data.id)
      setTarget(null)
      await load()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '저장하지 못했습니다.')
    } finally {
      setSaving(false)
    }
  }

  async function remove() {
    if (!removal) return
    setRemoving(true)
    try {
      const response = await fetch('/api/development/drawings', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ drawingId: removal.drawing.id, revisionId: removal.revision?.id }) })
      const body = await response.json().catch(() => null)
      if (!response.ok) throw new Error(body?.error ?? '삭제하지 못했습니다.')
      toast.success('삭제했습니다.')
      setRemoval(null)
      await load()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '삭제하지 못했습니다.')
    } finally {
      setRemoving(false)
    }
  }

  const needle = query.trim().toUpperCase()
  const matches = (row: Drawing, skip?: 'company' | 'product' | 'material' | 'spec') =>
    (skip === 'company' || filters.company === 'all' || row.company === filters.company)
    && (skip === 'product' || filters.product === 'all' || row.product === filters.product)
    && (skip === 'material' || filters.material === 'all' || current(row).material === filters.material)
    && (skip === 'spec' || filters.spec === 'all' || current(row).platingSpec === filters.spec)
    && (!filters.from || changedOn(row) >= filters.from)
    && (!filters.to || changedOn(row) <= filters.to)
  /** 필터 목록: 다른 필터에 맞는 도면에 있는 값과 건수 (고른 값은 늘 남긴다) */
  const choices = (key: 'company' | 'product' | 'material' | 'spec', value: (row: Drawing) => string | undefined) => {
    const counts = new Map<string, number>()
    for (const row of rows) {
      const item = value(row)
      if (item && matches(row, key)) counts.set(item, (counts.get(item) ?? 0) + 1)
    }
    if (filters[key] !== 'all' && !counts.has(filters[key])) counts.set(filters[key], 0)
    return { options: [...counts.keys()].sort((a, b) => a.localeCompare(b, 'ko')), counts }
  }
  const chips = [
    ...(['company', 'product', 'material', 'spec'] as const).filter((key) => filters[key] !== 'all').map((key) => ({ key, label: filters[key], clear: { [key]: 'all' } })),
    ...(filters.from || filters.to ? [{ key: 'date', label: `변경일 ${filters.from || '처음'} ~ ${filters.to || '오늘'}`, clear: { from: '', to: '' } }] : []),
  ]
  const shown = rows
    .filter((row) => matches(row))
    .filter((row) => !needle || [row.company, row.product, row.drawingNo, current(row).material ?? '', current(row).platingSpec ?? ''].some((value) => value.toUpperCase().includes(needle)))
    .sort((a, b) => current(b).registeredAt.localeCompare(current(a).registeredAt))
  const month = localIsoDate().slice(0, 7)
  const inMonth = (revision: DrawingRevision) => (revision.changeDate || day(revision.registeredAt)).startsWith(month)
  const newThisMonth = rows.filter((row) => inMonth(row.revisions[0])).length
  const revisedThisMonth = rows.flatMap((row) => row.revisions.slice(1)).filter(inMonth).length
  const companyCount = new Set(rows.map((row) => row.company)).size

  return (
    <div className={PAGE_SHELL}>
      <PageHeader
        tone="green"
        icon={DraftingCompass}
        eyebrow="개발관리"
        title="도면 이력관리"
        actions={<Button className={BAND_BUTTON_PRIMARY} onClick={() => setTarget({ mode: 'new' })}><Plus className="h-4 w-4" />도면 등록</Button>}
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <Stat icon={FileStack} label="관리 중인 도면" value={rows.length} unit="건" />
        <Stat icon={Building2} label="도면 있는 업체" value={companyCount} unit="곳" />
        <Stat icon={History} label="이번 달 신규 · 개정" value={`${newThisMonth} · ${revisedThisMonth}`} unit="건" />
      </div>

      <section className="rounded-2xl border bg-card p-4 shadow-sm">
        <div className="flex flex-wrap items-center gap-2">
          <label className="relative min-w-56 flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="업체 · 품명 · 도면번호 · 재질 · 도금스펙 검색" className="h-10 rounded-lg bg-background pl-9 pr-10" />
            {query && (
              <button type="button" onClick={() => setQuery('')} aria-label="검색어 지우기" className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-muted-foreground hover:bg-muted"><X className="h-4 w-4" /></button>
            )}
          </label>
          <Button
            variant="outline"
            className={cn('h-10', filtersOpen || chips.length ? 'border-foreground/30 bg-muted' : 'bg-background')}
            onClick={() => setFiltersOpen((value) => !value)}
            aria-expanded={filtersOpen}
          >
            <SlidersHorizontal className="mr-2 h-4 w-4" />
            필터
            {chips.length > 0 && <span className="ml-1.5 rounded-full bg-foreground px-1.5 text-[11px] font-bold tabular-nums text-background">{chips.length}</span>}
            <ChevronDown className={cn('ml-1.5 h-4 w-4 transition-transform', filtersOpen && 'rotate-180')} />
          </Button>
          <span className="text-sm tabular-nums text-muted-foreground">{shown.length.toLocaleString('ko-KR')}건</span>
        </div>

        {filtersOpen && (
          <div className="mt-3 grid gap-3 border-t pt-3 sm:grid-cols-2 lg:grid-cols-4">
            <FilterSelect label="업체명" value={filters.company} onChange={(company) => setFilter({ company, product: 'all' })} allLabel="전체 업체" {...choices('company', (row) => row.company)} />
            <FilterSelect label="품명" value={filters.product} onChange={(product) => setFilter({ product })} allLabel="전체 품명" {...choices('product', (row) => row.product)} />
            <FilterSelect label="재질" value={filters.material} onChange={(material) => setFilter({ material })} allLabel="전체 재질" {...choices('material', (row) => current(row).material)} />
            <FilterSelect label="도금스펙" value={filters.spec} onChange={(spec) => setFilter({ spec })} allLabel="전체 도금스펙" {...choices('spec', (row) => current(row).platingSpec)} />
            <label className="space-y-1.5 text-sm font-medium sm:col-span-2">
              <span>변경일 범위</span>
              <div className="flex items-center gap-2">
                <input type="date" aria-label="변경일 시작" value={filters.from} onChange={(event) => setFilter({ from: event.target.value })} className="h-10 min-w-0 flex-1 rounded-lg border border-input bg-background px-2 text-sm" />
                <span className="text-muted-foreground">~</span>
                <input type="date" aria-label="변경일 끝" value={filters.to} onChange={(event) => setFilter({ to: event.target.value })} className="h-10 min-w-0 flex-1 rounded-lg border border-input bg-background px-2 text-sm" />
              </div>
            </label>
          </div>
        )}

        {chips.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t pt-3">
            {chips.map((chip) => <FilterChip key={chip.key} label={chip.label} onClear={() => setFilter(chip.clear)} />)}
            <button type="button" onClick={() => setFilters(NO_FILTERS)} className="ml-1 text-xs font-semibold text-muted-foreground underline-offset-2 hover:text-foreground hover:underline">초기화</button>
          </div>
        )}
      </section>

      {!ready ? (
        <p className="py-16 text-center text-sm text-muted-foreground">불러오는 중…</p>
      ) : shown.length === 0 ? (
        <div className="flex flex-col items-center rounded-2xl border border-dashed bg-card/60 px-6 py-16 text-center">
          <span className="flex size-14 items-center justify-center rounded-full bg-teal-50 text-teal-600 dark:bg-teal-500/10 dark:text-teal-300"><DraftingCompass className="size-6" /></span>
          <p className="mt-3 text-base font-semibold">{rows.length ? '검색 결과가 없습니다' : '등록된 도면이 없습니다'}</p>
          <p className="mt-1 text-sm text-muted-foreground">도면을 등록하면 개정될 때마다 이전 도면과 변경 내용이 이력으로 쌓입니다.</p>
          {!rows.length && <Button className="mt-4" onClick={() => setTarget({ mode: 'new' })}><Plus className="h-4 w-4" />첫 도면 등록</Button>}
        </div>
      ) : (
        <ul className="flex flex-col gap-3">
          {shown.map((row) => {
            const now = current(row)
            const open = openId === row.id
            return (
              <li key={row.id} className={cn('overflow-hidden rounded-2xl border bg-card shadow-sm transition-shadow', open ? 'border-teal-300 shadow-md ring-1 ring-teal-300 dark:border-teal-700 dark:ring-teal-700' : 'hover:shadow-md')}>
                <div className="flex flex-wrap items-center gap-x-5 gap-y-3 px-5 py-4">
                  <button type="button" aria-expanded={open} onClick={() => setOpenId(open ? '' : row.id)} className="flex min-w-0 flex-1 items-center gap-4 text-left">
                    <span className="relative flex size-12 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-500 dark:bg-white/5">
                      <DraftingCompass className="size-5" />
                      <FileBadge name={now.fileName} className="absolute -bottom-1.5 -right-1.5 h-4 bg-card" />
                    </span>
                    <span className="min-w-0">
                      <span className="flex items-baseline gap-2">
                        <span className="truncate text-base font-extrabold">{row.product}</span>
                        <span className="truncate text-sm font-medium text-muted-foreground">{row.company}</span>
                      </span>
                      <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                        {row.drawingNo && <span className="font-mono font-semibold text-foreground/80">{row.drawingNo}</span>}
                        <span>최초 {day(row.revisions[0].registeredAt)}</span>
                        <span>최근 변경 {now.changeDate || day(now.registeredAt)}</span>
                      </span>
                      <SpecChips revision={now} />
                    </span>
                  </button>
                  <span className="flex flex-col items-center">
                    <span className="rounded-lg bg-slate-900 px-2.5 py-1 font-mono text-sm font-bold text-white dark:bg-white dark:text-slate-900">Rev.{now.rev}</span>
                    <span className="mt-1 text-[11px] text-muted-foreground">개정 {row.revisions.length - 1}회</span>
                  </span>
                  <span className="flex items-center gap-1.5">
                    <FileLinks fileId={now.fileId} onView={() => setPreview({ title: `${row.company} · ${row.product}`, revision: now })} />
                    <Button type="button" size="sm" className="h-8 bg-teal-600 text-white hover:bg-teal-700" onClick={() => setTarget({ mode: 'revise', drawing: row })}><Upload className="h-3.5 w-3.5" />개정 등록</Button>
                    <IconAction label="도면 수정" icon={Pencil} onClick={() => setTarget({ mode: 'info', drawing: row })} />
                    <IconAction label="도면 삭제" icon={Trash2} danger onClick={() => setRemoval({ drawing: row })} />
                    <button type="button" aria-label={open ? '이력 닫기' : '이력 보기'} onClick={() => setOpenId(open ? '' : row.id)} className="flex size-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted">
                      <ChevronDown className={cn('size-4 transition-transform', open && 'rotate-180')} />
                    </button>
                  </span>
                </div>
                {open && (
                  <div className="border-t bg-muted/30 px-5 py-4">
                    <p className="mb-3 flex items-center gap-1.5 text-xs font-bold text-muted-foreground"><History className="size-3.5" />개정 이력 {row.revisions.length}건</p>
                    <ol className="relative ml-2 border-l-2 border-slate-200 dark:border-white/10">
                      {[...row.revisions].reverse().map((revision, index) => {
                        const latest = index === 0
                        return (
                          <li key={revision.id} className="relative pb-4 pl-6 last:pb-0">
                            <span className={cn('absolute -left-[9px] top-3 size-4 rounded-full border-2', latest ? 'border-teal-600 bg-teal-500' : 'border-slate-300 bg-card dark:border-white/20')} />
                            <div className={cn('flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border bg-card px-4 py-3', latest && 'border-teal-200 dark:border-teal-800')}>
                              <span className={cn('rounded-md px-2 py-0.5 font-mono text-sm font-bold', latest ? 'bg-teal-600 text-white' : 'bg-slate-100 text-slate-700 dark:bg-white/10 dark:text-slate-200')}>Rev.{revision.rev}</span>
                              <span className="min-w-48 flex-1">
                                <span className="flex items-center gap-2 text-sm font-semibold">
                                  {revision.note || <span className="font-normal text-muted-foreground">{index === row.revisions.length - 1 ? '최초 등록' : '변경 내용 없음'}</span>}
                                  {latest && <span className="rounded bg-teal-100 px-1.5 py-px text-[10px] font-bold text-teal-700 dark:bg-teal-500/15 dark:text-teal-300">현재 도면</span>}
                                </span>
                                <SpecChips revision={revision} />
                                <span className="mt-0.5 flex flex-wrap items-center gap-x-3 text-xs text-muted-foreground">
                                  <span>변경일 <b className="font-semibold text-foreground/80">{revision.changeDate || '-'}</b></span>
                                  <span>{day(revision.registeredAt)} {revision.registeredBy} 등록</span>
                                  <span className="inline-flex items-center gap-1"><FileBadge name={revision.fileName} className="h-4" />{revision.fileName}</span>
                                </span>
                              </span>
                              <FileLinks fileId={revision.fileId} onView={() => setPreview({ title: `${row.company} · ${row.product}`, revision })} />
                              <span className="flex">
                                <IconAction label={`Rev.${revision.rev} 수정`} icon={Pencil} onClick={() => setTarget({ mode: 'fix', drawing: row, revision })} />
                                {row.revisions.length > 1 && <IconAction label={`Rev.${revision.rev} 삭제`} icon={Trash2} danger onClick={() => setRemoval({ drawing: row, revision })} />}
                              </span>
                            </div>
                          </li>
                        )
                      })}
                    </ol>
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}

      <PreviewDialog preview={preview} onClose={() => setPreview(null)} />
      <DrawingDialog target={target} saving={saving} onClose={() => setTarget(null)} onSave={save} />
      <ConfirmDeleteDialog
        open={removal != null}
        onOpenChange={(open) => { if (!open && !removing) setRemoval(null) }}
        title={removal?.revision ? `Rev.${removal.revision.rev} 삭제` : '도면 삭제'}
        onConfirm={() => void remove()}
        pending={removing}
        keepOpenOnConfirm
      >
        {removal && `${removal.drawing.company} · ${removal.drawing.product}의 ${removal.revision ? `Rev.${removal.revision.rev} 도면을` : `도면과 개정 이력 ${removal.drawing.revisions.length}건을`} 목록에서 삭제합니다.`}
      </ConfirmDeleteDialog>
    </div>
  )
}

function Stat({ icon: Icon, label, value, unit }: { icon: typeof History; label: string; value: ReactNode; unit?: string }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl border bg-card px-4 py-3 shadow-sm">
      <span className="flex size-10 items-center justify-center rounded-xl bg-teal-50 text-teal-600 dark:bg-teal-500/10 dark:text-teal-300"><Icon className="size-5" /></span>
      <span>
        <span className="block text-xs font-semibold text-muted-foreground">{label}</span>
        <span className="text-xl font-extrabold tabular-nums">{value}</span>
        {unit && <span className="ml-0.5 text-sm font-semibold text-muted-foreground">{unit}</span>}
      </span>
    </div>
  )
}
