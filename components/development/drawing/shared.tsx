'use client'

import { type ReactNode } from 'react'
import { Download, Eye, History } from 'lucide-react'
import { normName } from '@/lib/company-products'
import { type Drawing, type DrawingRevision } from '@/lib/drawings'
import { fileExtension } from '@/lib/file-types'
import { cn } from '@/lib/utils'
import { seoulIsoDate } from '@/lib/date-nav'

export const day = (iso: string) => (iso ? seoulIsoDate(new Date(iso)) : '-')
export const current = (row: Drawing) => row.revisions[row.revisions.length - 1]

/** 등록·개정 창이 하는 일 */
export type Target =
  | { mode: 'new' }
  | { mode: 'revise'; drawing: Drawing }
  | { mode: 'info'; drawing: Drawing }
  | { mode: 'fix'; drawing: Drawing; revision: DrawingRevision }
export type Removal = { drawing: Drawing; revision?: DrawingRevision }
export type Preview = { title: string; revision: DrawingRevision }
export const NO_FILTERS = { company: 'all', product: 'all', material: 'all', spec: 'all', from: '', to: '' }
/** 현재 도면이 바뀐 날 */
export const changedOn = (row: Drawing) => current(row).changeDate || day(current(row).registeredAt)
export type PlatingRow = { company: string; product: string; material?: string; specification?: string }

/** 설정 > 도금 정보에서 업체·품명의 재질·도금스펙을 찾는다. 값이 여러 가지면 고르게 비워 둔다. */
export function platingOf(rows: PlatingRow[], company: string, product: string) {
  const matches = rows.filter((row) => normName(row.company) === normName(company) && normName(row.product) === normName(product))
  const only = (key: 'material' | 'specification') => {
    const values = [...new Set(matches.map((row) => row[key]?.trim()).filter((value): value is string => !!value))]
    return values.length === 1 ? values[0] : ''
  }
  return { material: only('material'), platingSpec: only('specification') }
}

/** 다음 개정번호 제안: 숫자면 +1, 알파벳 한 글자면 다음 글자. 그 밖에는 비워 둔다. */
export function nextRev(rev: string) {
  if (/^\d+$/.test(rev)) return String(Number(rev) + 1)
  if (/^[A-Ya-y]$/.test(rev)) return String.fromCharCode(rev.charCodeAt(0) + 1)
  return ''
}

/** 파일 종류 표시 (PDF 빨강, CAD 파랑, 이미지 초록) */
export function FileBadge({ name, className }: { name: string; className?: string }) {
  const ext = fileExtension(name).toUpperCase() || 'FILE'
  const tone = ext === 'PDF'
    ? 'bg-rose-50 text-rose-600 ring-rose-200 dark:bg-rose-500/10 dark:text-rose-300 dark:ring-rose-500/30'
    : ext === 'DWG' || ext === 'DXF'
      ? 'bg-sky-50 text-sky-600 ring-sky-200 dark:bg-sky-500/10 dark:text-sky-300 dark:ring-sky-500/30'
      : 'bg-emerald-50 text-emerald-600 ring-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-300 dark:ring-emerald-500/30'
  return <span className={cn('inline-flex items-center justify-center rounded-md px-1.5 text-[10px] font-extrabold tracking-wide ring-1', tone, className)}>{ext}</span>
}

export function SpecChips({ revision }: { revision: DrawingRevision }) {
  const items = [['재질', revision.material], ['도금스펙', revision.platingSpec]].filter(([, value]) => value)
  if (!items.length) return null
  return (
    <span className="mt-1 flex flex-wrap gap-1.5">
      {items.map(([label, value]) => (
        <span key={label} className="inline-flex items-center gap-1.5 rounded-md border bg-muted/40 px-2 py-0.5 text-xs">
          <span className="font-semibold text-muted-foreground">{label}</span>
          <b className="font-bold text-foreground">{value}</b>
        </span>
      ))}
    </span>
  )
}

export function IconAction({ label, icon: Icon, danger = false, onClick }: { label: string; icon: typeof History; danger?: boolean; onClick: () => void }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick} className={cn('flex size-8 items-center justify-center rounded-lg text-muted-foreground', danger ? 'hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10' : 'hover:bg-muted hover:text-foreground')}>
      <Icon className="size-4" />
    </button>
  )
}

export function Field({ label, required = false, children }: { label: string; required?: boolean; children: ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <span className="text-[13px] font-bold">{label}{required && <span className="ml-0.5 text-rose-500">*</span>}</span>
      {children}
    </label>
  )
}

/** 보기(미리보기 창) · 내려받기 */
export function FileLinks({ fileId, onView }: { fileId: string; onView: () => void }) {
  const link = 'inline-flex h-8 items-center gap-1 rounded-lg border bg-card px-2.5 text-[13px] font-semibold shadow-xs hover:bg-muted'
  return (
    <span className="flex gap-1.5">
      <button type="button" className={link} onClick={onView}><Eye className="h-3.5 w-3.5" />보기</button>
      <a className={link} href={`/api/files/${fileId}?download=true`} aria-label="내려받기"><Download className="h-3.5 w-3.5" /></a>
    </span>
  )
}
