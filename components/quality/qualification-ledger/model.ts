import { type QualificationLedgerRow } from '@/lib/qualification-ledger'
import { cn } from '@/lib/utils'

export const LEDGER_ALL = 'all'

export type LedgerFilters = {
  year: string
  qualification: string
  department: string
  rank: string
  status: string
  name: string
}

export const LEDGER_STATUS_OPTIONS = [
  { value: LEDGER_ALL, label: '전체' },
  { value: 'valid', label: '정상' },
  { value: 'expiring', label: '갱신예정' },
  { value: 'expired', label: '만료' },
  { value: 'cancelled', label: '취소' },
] as const

export function daysUntilIso(iso: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const due = new Date(`${iso}T00:00:00`)
  return Math.round((due.getTime() - today.getTime()) / 86400000)
}

export function renewalScheduleLabel(iso: string) {
  const d = daysUntilIso(iso)
  if (d == null) return '일정 미정'
  if (d < 0) return `만료 ${Math.abs(d)}일 경과`
  if (d === 0) return '오늘 만료'
  if (d === 1) return '만료 1일 전'
  return `만료 ${d}일 전`
}

export function withSelectedFilterOption(options: string[], selected: string) {
  if (selected === LEDGER_ALL || !selected.trim()) return options
  return options.includes(selected) ? options : [selected, ...options]
}

export function defaultLedgerFilters(): LedgerFilters {
  return {
    year: LEDGER_ALL,
    qualification: LEDGER_ALL,
    department: LEDGER_ALL,
    rank: LEDGER_ALL,
    status: LEDGER_ALL,
    name: '',
  }
}

export function ledgerYearOptions() {
  const y = new Date().getFullYear()
  return [y, y - 1, y - 2, y - 3]
}

export function countLedgerActiveFilters(filters: LedgerFilters) {
  let n = 0
  if (filters.year !== LEDGER_ALL) n += 1
  if (filters.qualification !== LEDGER_ALL) n += 1
  if (filters.department !== LEDGER_ALL) n += 1
  if (filters.rank !== LEDGER_ALL) n += 1
  if (filters.status !== LEDGER_ALL) n += 1
  if (filters.name.trim()) n += 1
  return n
}


export const LEDGER_TABLE_BORDER = 'border-slate-200 dark:border-slate-600'
export const LEDGER_TH = cn(
  'border border-slate-200 px-2 py-2 text-center align-middle text-xs font-semibold leading-snug text-slate-600 dark:border-slate-600',
  'bg-slate-100 dark:bg-muted/80 dark:text-slate-300',
)
export const LEDGER_TD = cn('px-2 py-2.5 text-center align-middle text-sm text-slate-700 dark:text-slate-200')
export const LEDGER_TD_NUM = cn(LEDGER_TD, 'tabular-nums')
export const LEDGER_TABLE_CLASS = cn(
  'w-full min-w-[68rem] table-fixed border-collapse text-sm',
  'overflow-hidden rounded-xl border',
  LEDGER_TABLE_BORDER,
)
export const LEDGER_ROW_WHITE = 'bg-white dark:bg-card'
export const LEDGER_ROW_GRAY = 'bg-slate-50 dark:bg-muted/35'
export const LEDGER_TH_PLANNED = cn(
  LEDGER_TH,
  'bg-blue-100 font-bold text-blue-800 dark:bg-blue-950/70 dark:text-blue-100',
)
export const LEDGER_TD_PLANNED = cn(LEDGER_TD, 'font-medium text-blue-900 dark:text-blue-100')

export type StatTileTone = 'rose' | 'green' | 'blue' | 'violet' | 'amber' | 'sky'

export const STAT_TILE_ICON: Record<StatTileTone, string> = {
  rose: 'bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-400',
  green: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400',
  blue: 'bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-400',
  violet: 'bg-violet-50 text-violet-600 dark:bg-violet-500/15 dark:text-violet-400',
  amber: 'bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-400',
  sky: 'bg-sky-50 text-sky-600 dark:bg-sky-500/15 dark:text-sky-400',
}

export const STAT_TILE_VALUE: Record<StatTileTone, string> = {
  rose: 'text-rose-600 dark:text-rose-400',
  green: 'text-emerald-600 dark:text-emerald-400',
  blue: 'text-blue-600 dark:text-blue-400',
  violet: 'text-violet-600 dark:text-violet-400',
  amber: 'text-amber-600 dark:text-amber-400',
  sky: 'text-sky-600 dark:text-sky-400',
}

export type LedgerRegisterForm = {
  qualification: string
  name: string
  department: string
  rank: string
  joinDate: string
  acquiredDate: string
  expiryDate: string
  idPhotoFileId: string
  /** 저장 시 MinIO 업로드용 data URL */
  idPhotoPending: string
  /** 미리보기 src (pending data URL 또는 /api/files/…) */
  idPhotoPreview: string
}

export type QualificationLedgerSaveRow = QualificationLedgerRow & { idPhotoPending?: string }

export type LedgerEditForm = LedgerRegisterForm & {
  certNo: string
  cancelDate: string
  cancelReason: string
}

export function emptyLedgerRegisterForm(): LedgerRegisterForm {
  return {
    qualification: '',
    name: '',
    department: '',
    rank: '',
    joinDate: '',
    acquiredDate: '',
    expiryDate: '',
    idPhotoFileId: '',
    idPhotoPending: '',
    idPhotoPreview: '',
  }
}

export async function compressIdPhoto(file: File) {
  const bitmap = await createImageBitmap(file)
  const max = 480
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height))
  const width = Math.max(1, Math.round(bitmap.width * scale))
  const height = Math.max(1, Math.round(bitmap.height * scale))
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')
  if (!context) {
    bitmap.close()
    throw new Error('사진을 처리하지 못했습니다.')
  }
  context.drawImage(bitmap, 0, 0, width, height)
  bitmap.close()
  return canvas.toDataURL('image/jpeg', 0.86)
}

/** Select는 value가 undefined면 비제어로 간주 — 등록 폼은 항상 이 값으로 제어 */
export const LEDGER_REGISTER_SELECT_EMPTY = '__ledger_register_empty__'

export function ledgerEditFormFromRow(row: QualificationLedgerRow): LedgerEditForm {
  return {
    certNo: row.certNo,
    qualification: row.qualification,
    name: row.name,
    department: row.department,
    rank: row.rank,
    joinDate: row.joinDate,
    acquiredDate: row.acquiredDate,
    expiryDate: row.expiryDate,
    cancelDate: row.cancelDate,
    cancelReason: row.cancelReason,
    idPhotoFileId: row.idPhotoFileId,
    idPhotoPending: '',
    idPhotoPreview: row.idPhotoFileId ? `/api/files/${row.idPhotoFileId}` : '',
  }
}
