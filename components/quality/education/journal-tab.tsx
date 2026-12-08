'use client'

import { Fragment, useMemo, useRef, useState } from 'react'
import { AlertCircle, Camera, CalendarDays, Copy, FileSpreadsheet, Loader2, Flame, LayoutGrid, Pencil, Plus, Printer, Scale, Search, ShieldCheck, Trash2, Users, type LucideIcon } from 'lucide-react'
import { toast } from 'sonner'
import { useAuth } from '@/components/auth/auth-context'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { JournalSheets, SHEET_CSS, sheetTitle } from '@/components/quality/education/journal-sheet'
import { JournalEditor, draftOf, type Draft } from '@/components/quality/education/journal-editor'
import { apiRequest } from '@/lib/auth-client'
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger } from '@/components/ui/select'
import { EDU_CATEGORIES, formatHours, type EduCategory, type EduJournal } from '@/lib/education'
import { cn } from '@/lib/utils'

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토']
/** 2025-06-20 → 2025.06.20 (금) */
function formatDate(date: string) {
  const [y, m, d] = date.split('-').map(Number)
  if (!y || !m || !d) return date
  return `${date.replaceAll('-', '.')} (${WEEKDAYS[new Date(y, m - 1, d).getDay()]})`
}

/** '가, 나, 다' → ['가, 나', '다'] (한 줄에 두 명씩) */
function pairs(text: string) {
  const names = text.split(/\s*,\s*/).filter(Boolean)
  return Array.from({ length: Math.ceil(names.length / 2) }, (_, index) => names.slice(index * 2, index * 2 + 2).join(', '))
}

/** 구분 탭: 아이콘 · 선택됐을 때 밑줄과 숫자 색 */
const CAT_TABS: { id: 'all' | EduCategory; label: string; icon: LucideIcon; accent: string }[] = [
  { id: 'all', label: '전체', icon: LayoutGrid, accent: 'bg-slate-900 dark:bg-white' },
  { id: 'general', label: '일반교육', icon: Users, accent: 'bg-blue-600' },
  { id: 'legal', label: '법정교육', icon: Scale, accent: 'bg-violet-600' },
  { id: 'safety', label: '안전보건교육', icon: ShieldCheck, accent: 'bg-emerald-600' },
  { id: 'fire', label: '소방교육', icon: Flame, accent: 'bg-rose-600' },
]

/** 교육일지 탭: 연도·구분·검색으로 거르는 목록. 줄을 누르면 내용과 사진을 보는 창. 편집 권한이 있으면 작성·수정·복제·삭제. */
export function JournalTab({ journals, onChange }: { journals: EduJournal[] | null; onChange: (rows: EduJournal[]) => void }) {
  const [year, setYear] = useState('all')
  const [cat, setCat] = useState<'all' | EduCategory>('all')
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState<EduJournal | null>(null)
  const [editing, setEditing] = useState<Draft | null>(null)
  const [pendingDelete, setPendingDelete] = useState<EduJournal | null>(null)
  const { user } = useAuth()
  const editable = Boolean(user && user.role !== 'viewer')

  const saved = (row: EduJournal) => {
    const rest = (journals ?? []).filter((item) => item.id !== row.id)
    onChange([...rest, row].sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id)))
    setEditing(null)
    setOpen(row)
  }
  const remove = async (row: EduJournal) => {
    try {
      await apiRequest(`/api/education/journals?id=${encodeURIComponent(row.id)}`, { method: 'DELETE' }, '삭제하지 못했습니다.')
      onChange((journals ?? []).filter((item) => item.id !== row.id))
      setOpen(null)
      toast.success('교육일지를 삭제했습니다.')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '삭제하지 못했습니다.')
    }
  }
  // 목록 엑셀: 지금 거른 목록(구분 · 연도 · 검색) 그대로. 원본 교육관리시스템의 목록 엑셀과 같은 칸
  const [exporting, setExporting] = useState(false)
  const exportExcel = async () => {
    setExporting(true)
    try {
      const { buildEduJournalWorkbook } = await import('@/lib/education-excel')
      const rows = list.map((row) => ({
        no: row.no,
        date: row.date,
        dateEnd: row.dateEnd,
        cat: catLabel(row.cat),
        type: row.type,
        subject: row.subject,
        instType: row.instType,
        inst: row.inst,
        target: row.target,
        hours: row.hours ?? ('' as const),
        attend: row.cnt?.dT || row.attend,
        place: row.place,
        content: row.pages.join('\n\n'),
      }))
      const scope = `${cat === 'all' ? '전체' : catLabel(cat)} · ${year === 'all' ? '전체 연도' : `${year}년`}${query.trim() ? ` · 검색 "${query.trim()}"` : ''}`
      const buffer = await buildEduJournalWorkbook(rows, scope)
      const url = URL.createObjectURL(new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }))
      const link = document.createElement('a')
      const now = new Date()
      const stamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`
      link.href = url
      link.download = `교육일지_${cat === 'all' ? '전체' : catLabel(cat)}_${year === 'all' ? '전체연도' : year}_${stamp}.xlsx`
      link.click()
      URL.revokeObjectURL(url)
      toast.success('엑셀 파일을 다운로드했습니다.')
    } catch {
      toast.error('엑셀 파일 생성에 실패했습니다.')
    } finally {
      setExporting(false)
    }
  }
  // 복제: 내용만 가져오고 번호·사진은 새로 (사진은 일지마다 따로 지워지므로 같이 쓰지 않는다)
  const duplicate = (row: EduJournal) => {
    setOpen(null)
    setEditing({ ...draftOf(row, row.cat), id: undefined, no: '', images: [], planId: '' })
  }

  const years = useMemo(() => [...new Set((journals ?? []).map((row) => row.date.slice(0, 4)).filter(Boolean))].sort().reverse(), [journals])
  const list = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return (journals ?? []).filter((row) =>
      (year === 'all' || row.date.startsWith(year))
      && (cat === 'all' || row.cat === cat)
      && (!needle || [row.subject, row.type, row.inst, row.target, row.no].some((text) => text.toLowerCase().includes(needle))))
  }, [journals, year, cat, query])
  const catLabel = (id: EduCategory) => EDU_CATEGORIES.find((item) => item.id === id)?.label ?? ''

  // 구분 탭 숫자는 고른 연도 기준
  const catCounts = useMemo(() => {
    const counts: Record<string, number> = { all: 0 }
    for (const row of journals ?? []) {
      if (year !== 'all' && !row.date.startsWith(year)) continue
      counts.all += 1
      counts[row.cat] = (counts[row.cat] ?? 0) + 1
    }
    return counts
  }, [journals, year])

  return (
    <section className="rounded-2xl border bg-card p-5 shadow-sm">
      {/* 위: 구분 탭(밑줄) · 아래 줄 오른쪽: 연도 고르기 · 검색 */}
      <div className="-mx-5 -mt-5 mb-4 border-b px-5">
        <nav className="-mb-px flex gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" aria-label="교육 구분">
          {CAT_TABS.map((item) => {
            const Icon = item.icon
            const active = cat === item.id
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setCat(item.id)}
                aria-pressed={active}
                className={cn(
                  'group relative flex shrink-0 items-center gap-2 px-4 pb-3 pt-4 text-sm font-semibold transition-colors',
                  active ? 'text-foreground' : 'text-muted-foreground hover:text-foreground',
                )}
              >
                <Icon className={cn('size-4', active ? 'opacity-100' : 'opacity-60 group-hover:opacity-100')} />
                {item.label}
                <span className={cn(
                  'min-w-6 rounded-full px-1.5 py-px text-center text-[11px] font-bold tabular-nums',
                  active ? cn(item.accent, 'text-white dark:text-slate-900') : 'bg-muted text-muted-foreground',
                  active && item.id !== 'all' && 'dark:text-white',
                )}>
                  {catCounts[item.id] ?? 0}
                </span>
                <span className={cn('absolute inset-x-3 bottom-0 h-0.5 rounded-full transition-opacity', item.accent, active ? 'opacity-100' : 'opacity-0')} />
              </button>
            )
          })}
        </nav>
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Select value={year} onValueChange={(value) => setYear(value || 'all')}>
          <SelectTrigger aria-label="연도" className="h-9 w-36 bg-background px-3">
            <span className="flex items-center gap-2 font-semibold">
              <CalendarDays className="size-4 text-muted-foreground" />
              {year === 'all' ? '전체 연도' : `${year}년`}
            </span>
          </SelectTrigger>
          <SelectContent>
            <SelectGroup>
              <SelectItem value="all" className="py-2">전체 연도</SelectItem>
              {years.map((item) => <SelectItem key={item} value={item} className="py-2">{item}년</SelectItem>)}
            </SelectGroup>
          </SelectContent>
        </Select>
        <div className="relative ml-auto w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="과목 · 강사 · 대상 검색" className="h-9 pl-9" />
        </div>
        <Button type="button" variant="outline" className="h-9 gap-1.5 font-semibold" disabled={exporting || !list.length} onClick={() => void exportExcel()}>
          {exporting ? <Loader2 className="size-4 animate-spin" /> : <FileSpreadsheet className="size-4 text-emerald-600" />}Excel
        </Button>
        {editable && (
          <Button type="button" className="h-9 gap-1.5 font-bold" onClick={() => setEditing(draftOf(null, cat === 'all' ? 'general' : cat))}>
            <Plus className="size-4" />일지 작성
          </Button>
        )}
      </div>

      {journals === null ? (
        <p className="py-16 text-center text-sm text-muted-foreground">불러오는 중…</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[56rem] text-sm">
            <thead>
              <tr className="border-b text-left text-xs text-muted-foreground">
                <th className="w-32 px-3 py-2.5 font-semibold">교육일자</th>
                <th className="w-36 px-3 py-2.5 font-semibold">구분</th>
                <th className="px-3 py-2.5 font-semibold">교육과목</th>
                <th className="w-40 px-3 py-2.5 font-semibold">강사</th>
                <th className="w-40 px-3 py-2.5 font-semibold">교육대상</th>
                <th className="w-16 px-3 py-2.5 text-right font-semibold">시간</th>
                <th className="w-14 px-3 py-2.5 text-right font-semibold">사진</th>
                {editable && <th className="w-20 px-3 py-2.5"><span className="sr-only">관리</span></th>}
              </tr>
            </thead>
            <tbody>
              {list.map((row, index) => {
                const year = row.date.slice(0, 4)
                const newYear = index === 0 || list[index - 1].date.slice(0, 4) !== year
                const yearCount = newYear ? list.filter((item) => item.date.startsWith(year)).length : 0
                return (
                  <Fragment key={row.id}>
                    {newYear && (
                      <tr className="bg-muted/40">
                        <td colSpan={editable ? 8 : 7} className="px-3 py-1.5 text-xs font-bold text-muted-foreground">
                          {year}년 <span className="ml-1 font-semibold tabular-nums">{yearCount}건</span>
                        </td>
                      </tr>
                    )}
                    <tr onClick={() => setOpen(row)} className="group cursor-pointer border-b transition-colors last:border-0 hover:bg-blue-50/60 dark:hover:bg-blue-500/10">
                      <td className="whitespace-nowrap px-3 py-3 tabular-nums">
                        {formatDate(row.date)}
                        {row.dateEnd && row.dateEnd !== row.date && <span className="block text-[11px] text-muted-foreground">~ {formatDate(row.dateEnd)}</span>}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3">
                        <span className={cn('inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-bold ring-1', CAT_TONE[row.cat].chip)}>{catLabel(row.cat)}</span>
                      </td>
                      <td className="px-3 py-3">
                        {/* 교육구분은 원본 양식처럼 교육과목 위에 작게 (구분 이름과 같으면 생략) */}
                        {row.type && row.type !== catLabel(row.cat) && <span className="mb-0.5 block text-[11px] font-semibold tracking-tight text-muted-foreground">{row.type}</span>}
                        {row.subject
                          ? <span className="font-semibold text-foreground">{row.subject}</span>
                          : <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-700 ring-1 ring-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-500/30"><AlertCircle className="size-3.5" />과목명 미입력</span>}
                        {(row.form === 'rec' || row.form === 'sh') && <span className="ml-2 rounded bg-muted px-1.5 py-0.5 text-[10px] font-semibold text-muted-foreground">{sheetTitle(row)}</span>}
                      </td>
                      <td className="px-3 py-3 text-muted-foreground">{row.inst || '-'}</td>
                      <td className="px-3 py-3 text-muted-foreground">
                        {/* 여러 명이면 한 줄에 두 명씩, 이름 중간에서는 줄을 바꾸지 않는다 */}
                        {row.target ? pairs(row.target).map((line, lineIndex) => <span key={lineIndex} className="block whitespace-nowrap">{line}</span>) : '-'}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 text-right tabular-nums">{row.hours != null ? <>{formatHours(row.hours)}<span className="ml-0.5 text-xs text-muted-foreground">h</span></> : <span className="text-muted-foreground">-</span>}</td>
                      <td className="px-3 py-3 text-right text-muted-foreground">
                        {row.images.length > 0 && <span className="inline-flex items-center gap-1 tabular-nums"><Camera className="size-3.5" />{row.images.length}</span>}
                      </td>
                      {editable && (
                        <td className="px-2 py-3" onClick={(event) => event.stopPropagation()}>
                          <div className="flex justify-end gap-1">
                            <button type="button" title="수정" aria-label="수정" onClick={() => setEditing(draftOf(row, row.cat))} className="flex size-8 items-center justify-center rounded-lg border bg-background text-muted-foreground transition-colors hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 dark:hover:bg-blue-500/15">
                              <Pencil className="size-3.5" />
                            </button>
                            <button type="button" title="삭제" aria-label="삭제" onClick={() => setPendingDelete(row)} className="flex size-8 items-center justify-center rounded-lg border bg-background text-muted-foreground transition-colors hover:border-rose-300 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/15">
                              <Trash2 className="size-3.5" />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  </Fragment>
                )
              })}
              {list.length === 0 && (
                <tr><td colSpan={editable ? 8 : 7} className="py-12 text-center text-muted-foreground">조건에 맞는 교육일지가 없습니다.</td></tr>
              )}
            </tbody>
          </table>
          <p className="mt-2 text-right text-xs text-muted-foreground">{list.length}건</p>
        </div>
      )}

      <JournalDialog
        journal={open}
        onClose={() => setOpen(null)}
        catLabel={catLabel}
        actions={editable && open ? {
          edit: () => { setEditing(draftOf(open, open.cat)); setOpen(null) },
          duplicate: () => duplicate(open),
          remove: () => setPendingDelete(open),
        } : undefined}
      />
      {editing && <JournalEditor initial={editing} onClose={() => setEditing(null)} onSaved={saved} />}

      <AlertDialog open={pendingDelete != null} onOpenChange={(next) => { if (!next) setPendingDelete(null) }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>교육일지를 삭제할까요?</AlertDialogTitle>
            <AlertDialogDescription>
              {pendingDelete && `${pendingDelete.date} · ${pendingDelete.subject || pendingDelete.type}`} — 사진도 함께 지워지고 되돌릴 수 없습니다.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>취소</AlertDialogCancel>
            <AlertDialogAction className="bg-rose-600 text-white hover:bg-rose-700" onClick={() => { if (pendingDelete) void remove(pendingDelete); setPendingDelete(null) }}>삭제</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  )
}

/** 상세 창 머리의 구분 색 */
const CAT_TONE: Record<EduCategory, { bar: string; chip: string }> = {
  general: { bar: 'from-blue-600 to-blue-400', chip: 'bg-blue-50 text-blue-700 ring-blue-200 dark:bg-blue-500/15 dark:text-blue-300 dark:ring-blue-500/30' },
  legal: { bar: 'from-violet-600 to-violet-400', chip: 'bg-violet-50 text-violet-700 ring-violet-200 dark:bg-violet-500/15 dark:text-violet-300 dark:ring-violet-500/30' },
  safety: { bar: 'from-emerald-600 to-emerald-400', chip: 'bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-500/30' },
  fire: { bar: 'from-rose-600 to-rose-400', chip: 'bg-rose-50 text-rose-700 ring-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:ring-rose-500/30' },
}

/** 양식 장들을 숨은 창에 옮겨 인쇄한다. 사진이 다 뜬 뒤에 인쇄 창을 연다. */
async function printSheets(container: HTMLElement | null, title: string) {
  if (!container) return
  const frame = document.createElement('iframe')
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0'
  document.body.appendChild(frame)
  const doc = frame.contentDocument
  if (!doc) return
  doc.open()
  doc.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>${title.replace(/[<>&"]/g, '')}</title><style>${SHEET_CSS}</style></head><body><div class="edu-sheets">${container.innerHTML}</div></body></html>`)
  doc.close()
  await Promise.all([...doc.images].map((image) => (image.complete ? Promise.resolve() : new Promise((resolve) => { image.onload = image.onerror = resolve }))))
  frame.contentWindow?.focus()
  frame.contentWindow?.print()
  setTimeout(() => frame.remove(), 1000)
}

/** 교육일지 상세: 원본과 같은 첨부 양식(교육일지 · 산업안전보건교육일지)을 A4 장으로 보여 주고 인쇄한다. */
function JournalDialog({ journal, onClose, catLabel, actions }: {
  journal: EduJournal | null
  onClose: () => void
  catLabel: (id: EduCategory) => string
  actions?: { edit: () => void; duplicate: () => void; remove: () => void }
}) {
  const sheetsRef = useRef<HTMLDivElement>(null)
  const tone = CAT_TONE[journal?.cat ?? 'general']

  return (
    <Dialog open={!!journal} onOpenChange={(next) => { if (!next) onClose() }}>
      <DialogContent className="max-h-[94vh] gap-0 overflow-hidden p-0 sm:max-w-[56rem]">
        {journal && (
          <div className="flex max-h-[94vh] flex-col">
            <div className={cn('h-1.5 shrink-0 bg-gradient-to-r', tone.bar)} />
            <DialogHeader className="shrink-0 flex-row items-center gap-3 space-y-0 border-b px-6 py-3.5 pr-14 text-left">
              <span className={cn('shrink-0 rounded-full px-2.5 py-0.5 text-xs font-bold ring-1', tone.chip)}>{catLabel(journal.cat)}</span>
              <div className="min-w-0 flex-1">
                <DialogTitle className="truncate text-lg font-extrabold">{journal.subject}</DialogTitle>
                <DialogDescription className="text-xs">
                  {sheetTitle(journal)} · {journal.date}{journal.dateEnd && journal.dateEnd !== journal.date ? ` ~ ${journal.dateEnd}` : ''}
                  {journal.pages.length > 1 ? ` · ${journal.pages.length}장` : ''}
                </DialogDescription>
              </div>
              {actions && (
                <div className="flex shrink-0 items-center gap-1">
                  <Button type="button" variant="outline" size="icon" className="size-10" title="수정" aria-label="수정" onClick={actions.edit}><Pencil className="size-4" /></Button>
                  <Button type="button" variant="outline" size="icon" className="size-10" title="복제해서 새로 작성" aria-label="복제" onClick={actions.duplicate}><Copy className="size-4" /></Button>
                  <Button type="button" variant="outline" size="icon" className="size-10 text-rose-600 hover:text-rose-700" title="삭제" aria-label="삭제" onClick={actions.remove}><Trash2 className="size-4" /></Button>
                </div>
              )}
              <Button type="button" className="h-10 shrink-0 gap-2 rounded-lg px-5 text-sm font-bold" onClick={() => void printSheets(sheetsRef.current, `${sheetTitle(journal)}_${journal.date}_${journal.subject}`)}>
                <Printer className="size-[18px]" />인쇄
              </Button>
            </DialogHeader>
            <div className="min-h-0 flex-1 overflow-y-auto bg-slate-200/70 px-4 py-6 dark:bg-slate-900">
              <style>{SHEET_CSS}</style>
              <div ref={sheetsRef} className="edu-sheets">
                <JournalSheets journal={journal} />
              </div>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
