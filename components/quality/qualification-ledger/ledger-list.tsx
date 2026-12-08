'use client'

import { useMemo, useState, type ReactNode } from 'react'
import { AlarmClock, ArrowUpDown, BookOpen, Calendar, List, Pencil, Users } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { deriveQualificationStatus, displayIsoDate, ledgerRenewalYears, qualificationLedgerBadgeClass, renewalCellText, type QualificationLedgerRow } from '@/lib/qualification-ledger'
import { cn } from '@/lib/utils'
import { LEDGER_ALL, daysUntilIso, renewalScheduleLabel, LEDGER_TH, LEDGER_TD, LEDGER_TD_NUM, LEDGER_TABLE_CLASS, LEDGER_ROW_WHITE, LEDGER_ROW_GRAY, LEDGER_TH_PLANNED, LEDGER_TD_PLANNED } from './model'

export function ledgerRenewalYearAnchor(baseYear: string) {
  if (baseYear !== LEDGER_ALL && /^\d{4}$/.test(baseYear)) return baseYear
  return String(new Date().getFullYear())
}

export const LEDGER_SORTS = [
  { key: 'certNo', label: '인증번호' },
  { key: 'qualification', label: '자격명' },
  { key: 'name', label: '성명' },
  { key: 'department', label: '소속' },
  { key: 'joinDate', label: '입사일자' },
] as const

export type LedgerSortKey = (typeof LEDGER_SORTS)[number]['key']

export function ledgerSortText(row: QualificationLedgerRow, key: LedgerSortKey) {
  if (key === 'certNo') return row.certNo.trim()
  if (key === 'qualification') return row.qualification.trim()
  if (key === 'name') return row.name.trim()
  if (key === 'department') return row.department.trim()
  return row.joinDate.trim()
}

export function QualificationLedgerList({
  loading,
  rows,
  totalUnfiltered,
  baseYear,
  onShowAll,
  registerAction,
  canManage,
  onEditRow,
}: {
  loading: boolean
  rows: QualificationLedgerRow[]
  totalUnfiltered: number
  baseYear: string
  onShowAll: () => void
  registerAction?: ReactNode
  canManage?: boolean
  onEditRow?: (row: QualificationLedgerRow) => void
}) {
  const renewalYears = useMemo(() => ledgerRenewalYears(ledgerRenewalYearAnchor(baseYear)), [baseYear])
  const [renewalPastA, renewalPastB, renewalPlannedYear] = renewalYears
  const renewalPlannedLabel = `${renewalPlannedYear} 예정`
  const [sort, setSort] = useState<{ key: LedgerSortKey; dir: 'asc' | 'desc' } | null>(null)
  const sortedRows = useMemo(() => {
    if (!sort) return rows
    const direction = sort.dir === 'asc' ? 1 : -1
    return [...rows].sort((a, b) => {
      const left = ledgerSortText(a, sort.key)
      const right = ledgerSortText(b, sort.key)
      if (!left && !right) return 0
      if (!left) return 1
      if (!right) return -1
      return left.localeCompare(right, 'ko', { numeric: true, sensitivity: 'base' }) * direction
    })
  }, [rows, sort])
  const sortLabel = LEDGER_SORTS.find((item) => item.key === sort?.key)?.label
  const chooseSort = (key: LedgerSortKey) => {
    setSort((current) => {
      if (current?.key !== key) return { key, dir: 'asc' }
      if (current.dir === 'asc') return { key, dir: 'desc' }
      return null
    })
  }

  return (
    <section className="rounded-2xl border border-slate-200/80 bg-white shadow-sm dark:border-border dark:bg-card" aria-label="자격인증 등록 목록">
      <header className="flex shrink-0 items-center justify-between gap-4 border-b border-slate-100 px-5 py-3 dark:border-border">
        <div className="min-w-0">
          <h3 className="flex items-center gap-2 text-sm font-bold text-slate-800 dark:text-slate-100">
            <List className="size-4 text-emerald-600" />
            자격인증 등록 목록
          </h3>
          <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-400">
            <span>총 {rows.length.toLocaleString('ko-KR')}건</span>
            <span aria-hidden className="text-slate-200">·</span>
            <span>{baseYear === LEDGER_ALL ? '전체' : `${baseYear}년 기준`}</span>
            <span aria-hidden className="text-slate-200">·</span>
            <button type="button" className="font-semibold text-slate-500 hover:text-emerald-700" onClick={onShowAll}>
              전체보기
            </button>
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <DropdownMenu>
            <DropdownMenuTrigger
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50 dark:border-border dark:bg-card dark:text-slate-200 dark:hover:bg-muted"
            >
              <ArrowUpDown className="size-4" />
              {sortLabel ? `${sortLabel} ${sort?.dir === 'asc' ? '↑' : '↓'}` : '정렬'}
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-40">
              {LEDGER_SORTS.map((item) => (
                <DropdownMenuItem key={item.key} onClick={() => chooseSort(item.key)}>
                  <span className="flex-1">{item.label}</span>
                  {sort?.key === item.key ? <span className="text-xs text-muted-foreground">{sort.dir === 'asc' ? '오름차순' : '내림차순'}</span> : null}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
          {registerAction}
        </div>
      </header>

      {loading ? (
        <p className="px-5 py-10 text-center text-sm text-muted-foreground">불러오는 중…</p>
      ) : rows.length === 0 ? (
        <p className="flex flex-col items-center justify-center gap-2 px-5 py-10 text-center text-sm text-muted-foreground">
          {totalUnfiltered > 0 ? (
            <>
              <span>선택한 연도·필터 조건에 맞는 자격이 없습니다.</span>
              <button type="button" className="font-semibold text-emerald-700 hover:underline" onClick={onShowAll}>
                전체보기
              </button>
            </>
          ) : (
            '등록된 자격이 없습니다.'
          )}
        </p>
      ) : (
        <div className="overflow-x-auto px-3 pb-3">
          <table className={LEDGER_TABLE_CLASS}>
            <colgroup>
              <col className="w-[2.75rem]" />
              <col className="w-[6.25rem]" />
              <col className="w-[10rem]" />
              <col className="w-[5rem]" />
              <col className="w-[5.5rem]" />
              <col className="w-[4.5rem]" />
              <col className="w-[5.25rem]" />
              <col className="w-[4.5rem]" />
              <col className="w-[4.5rem]" />
              <col className="w-[5rem]" />
              <col className="w-[4.75rem]" />
              <col />
              {canManage ? <col className="w-[2.75rem]" /> : null}
            </colgroup>
            <thead className="border-b border-slate-200 dark:border-slate-600">
              <tr>
                <th rowSpan={2} className={LEDGER_TH}>
                  No
                </th>
                <th rowSpan={2} className={LEDGER_TH}>
                  인증번호
                </th>
                <th rowSpan={2} className={LEDGER_TH}>
                  자격명
                </th>
                <th colSpan={3} className={LEDGER_TH}>
                  인증취득자
                </th>
                <th rowSpan={2} className={LEDGER_TH}>
                  입사일자
                </th>
                <th colSpan={3} className={cn(LEDGER_TH, 'bg-blue-50/80 dark:bg-blue-950/30')}>
                  갱신일
                </th>
                <th colSpan={2} className={LEDGER_TH}>
                  인증취소
                </th>
                {canManage ? (
                  <th rowSpan={2} className={cn(LEDGER_TH, 'px-1')}>
                    <span className="sr-only">수정</span>
                  </th>
                ) : null}
              </tr>
              <tr>
                <th className={LEDGER_TH}>성명</th>
                <th className={LEDGER_TH}>소속</th>
                <th className={LEDGER_TH}>직위</th>
                <th className={LEDGER_TH}>{renewalPastA}</th>
                <th className={LEDGER_TH}>{renewalPastB}</th>
                <th className={cn(LEDGER_TH_PLANNED, 'whitespace-nowrap')}>{renewalPlannedLabel}</th>
                <th className={LEDGER_TH}>취소일자</th>
                <th className={LEDGER_TH}>사유</th>
              </tr>
            </thead>
            <tbody>
              {sortedRows.map((row, index) => {
                const cancelDate = displayIsoDate(row.cancelDate)
                const cancelReason = row.cancelReason.trim()
                return (
                  <tr
                    key={row.id}
                    className={cn(
                      'transition-colors',
                      index % 2 === 0 ? LEDGER_ROW_WHITE : LEDGER_ROW_GRAY,
                      'hover:bg-slate-100/90 dark:hover:bg-muted/50',
                    )}
                  >
                    <td className={cn(LEDGER_TD_NUM, 'text-slate-400')}>{index + 1}</td>
                    <td className={cn(LEDGER_TD_NUM, 'whitespace-nowrap text-xs font-medium tracking-tight text-slate-700 dark:text-slate-200')}>
                      {row.certNo || '—'}
                    </td>
                    <td className={cn(LEDGER_TD, 'whitespace-normal break-keep leading-snug')}>
                      <span
                        className={cn(
                          'inline-block max-w-full rounded-full px-2.5 py-1 text-xs font-semibold leading-snug break-keep',
                          qualificationLedgerBadgeClass(row.qualification),
                        )}
                      >
                        {row.qualification}
                      </span>
                    </td>
                    <td className={cn(LEDGER_TD, 'font-semibold')}>{row.name}</td>
                    <td className={LEDGER_TD}>{row.department || '—'}</td>
                    <td className={LEDGER_TD}>{row.rank || '—'}</td>
                    <td className={cn(LEDGER_TD_NUM, 'text-xs')}>{displayIsoDate(row.joinDate)}</td>
                    <td className={cn(LEDGER_TD_NUM, 'text-xs')}>
                      {renewalCellText(row, renewalPastA, false)}
                    </td>
                    <td className={cn(LEDGER_TD_NUM, 'text-xs')}>
                      {renewalCellText(row, renewalPastB, false)}
                    </td>
                    <td className={cn(LEDGER_TD_PLANNED, LEDGER_TD_NUM, 'text-xs')}>
                      {renewalCellText(row, renewalPlannedYear, true)}
                    </td>
                    <td
                      className={cn(
                        LEDGER_TD_NUM,
                        'text-xs',
                        cancelDate !== '—' && 'text-rose-600 dark:text-rose-400',
                      )}
                    >
                      {cancelDate}
                    </td>
                    <td className={cn(LEDGER_TD, 'whitespace-normal break-keep text-xs leading-snug')} title={cancelReason || undefined}>
                      {cancelReason || '—'}
                    </td>
                    {canManage ? (
                      <td className={cn(LEDGER_TD, 'px-1')}>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          className="size-8 text-slate-500 hover:text-emerald-700"
                          aria-label={`${row.name} 수정`}
                          onClick={() => onEditRow?.(row)}
                        >
                          <Pencil className="size-4" />
                        </Button>
                      </td>
                    ) : null}
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}

export const SCHEDULE_DOT: Record<string, string> = {
  expired: 'bg-rose-500',
  expiring: 'bg-amber-500',
  valid: 'bg-emerald-500',
  cancelled: 'bg-slate-300',
}

export function QualificationLedgerSidebar({ rows }: { rows: QualificationLedgerRow[] }) {
  const schedule = useMemo(() => {
    return rows
      .map((row) => {
        const status = deriveQualificationStatus(row)
        const due = row.plannedRenewalDate || row.expiryDate || ''
        return { row, status, due, sortKey: daysUntilIso(due) ?? 99999 }
      })
      .filter(({ status }) => status === 'expired' || status === 'expiring')
      .sort((a, b) => a.sortKey - b.sortKey)
      .slice(0, 3)
  }, [rows])

  const breakdown = useMemo(() => {
    const counts = new Map<string, number>()
    let valid = 0
    let expiring = 0
    let expired = 0
    let cancelled = 0
    let suitability = 0
    for (const row of rows) {
      counts.set(row.qualification, (counts.get(row.qualification) ?? 0) + 1)
      const status = deriveQualificationStatus(row)
      if (status === 'valid') valid += 1
      else if (status === 'expiring') expiring += 1
      else if (status === 'expired') expired += 1
      else cancelled += 1
      if (row.suitabilityOnFile) suitability += 1
    }
    const byQual = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'ko'))
    return { byQual, max: Math.max(1, ...byQual.map(([, count]) => count)), valid, expiring, expired, cancelled, suitability }
  }, [rows])

  return (
    <aside className="flex h-full flex-col gap-4">
      <section className="relative overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-border dark:bg-card" aria-label="갱신 예정 현황">
        <header className="mb-4">
          <h3 className="flex items-center gap-2 text-sm font-bold text-slate-800 dark:text-slate-100">
            <Calendar className="size-4 text-emerald-600" />
            갱신 예정 현황
          </h3>
        </header>
        {schedule.length === 0 ? (
          <p className="text-sm text-slate-400">갱신·만료 예정 건이 없습니다.</p>
        ) : (
          <ul className="relative z-10 space-y-4 pr-10">
            {schedule.map(({ row, status, due }) => (
              <li key={row.id} className="flex gap-2.5">
                <span className={cn('mt-1.5 size-2 shrink-0 rounded-full', SCHEDULE_DOT[status])} />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">{renewalScheduleLabel(due)}</p>
                  <p className="text-[11px] tabular-nums text-slate-400">{due ? due.slice(0, 10).replaceAll('-', '.') : '—'}</p>
                  <p className="mt-0.5 truncate text-sm text-slate-600 dark:text-slate-300">
                    {row.name} {row.qualification}
                  </p>
                </div>
                <span className="shrink-0 text-sm font-bold text-rose-500">1건</span>
              </li>
            ))}
          </ul>
        )}
        <span className="pointer-events-none absolute -bottom-3 -right-1 flex size-24 items-center justify-center rounded-full bg-emerald-50 text-emerald-200 dark:bg-emerald-950/40">
          <AlarmClock className="size-14" strokeWidth={1.25} />
        </span>
      </section>

      <section className="flex min-h-0 flex-1 flex-col rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-border dark:bg-card" aria-label="자격 구성">
        <header className="mb-3 flex items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 text-base font-bold text-slate-800 dark:text-slate-100">
            <Users className="size-4 text-emerald-600" />
            자격 구성
          </h3>
          <span className="text-xs font-semibold tabular-nums text-slate-400">{rows.length}명</span>
        </header>
        <dl className="mb-4 grid grid-cols-4 gap-1.5 text-center">
          {[
            ['유효', breakdown.valid, 'text-emerald-700'],
            ['예정', breakdown.expiring, 'text-amber-700'],
            ['만료', breakdown.expired, 'text-rose-600'],
            ['취소', breakdown.cancelled, 'text-slate-500'],
          ].map(([label, value, tone]) => (
            <div key={label} className="rounded-lg bg-slate-50 px-1 py-2 dark:bg-muted/40">
              <dt className="text-xs text-slate-400">{label}</dt>
              <dd className={cn('text-lg font-extrabold tabular-nums leading-tight', tone)}>{value}</dd>
            </div>
          ))}
        </dl>
        {breakdown.byQual.length === 0 ? (
          <p className="text-sm text-slate-400">표시할 자격이 없습니다.</p>
        ) : (
          <ul className="flex flex-1 flex-col justify-evenly gap-3">
            {breakdown.byQual.map(([name, count]) => (
              <li key={name}>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <span className={cn('truncate rounded-full px-2.5 py-1 text-xs font-bold', qualificationLedgerBadgeClass(name))}>
                    {name}
                  </span>
                  <span className="shrink-0 text-sm font-bold tabular-nums text-slate-700 dark:text-slate-200">{count}</span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-muted">
                  <div
                    className="h-full rounded-full bg-emerald-500"
                    style={{ width: `${Math.max(8, Math.round((count / breakdown.max) * 100))}%` }}
                  />
                </div>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-4 text-xs text-slate-400">적격성평가서 작성 {breakdown.suitability}명</p>
      </section>

      <section className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-border dark:bg-card" aria-label="운영기준">
        <header className="mb-3">
          <h3 className="flex items-center gap-2 text-sm font-bold text-slate-800 dark:text-slate-100">
            <BookOpen className="size-4 text-emerald-600" />
            운영기준
          </h3>
        </header>
        <ul className="space-y-2.5 text-[13px] leading-snug text-slate-500">
          {[
            '자격 적격평가서 작성 후 자격인정서 발행',
            '내부심사원·심사원 평가는 연 1회 이상 실시',
            '감사원 점검 시 「만료예정」 상태 자동 알림',
          ].map((line) => (
            <li key={line} className="flex items-start gap-2">
              <span aria-hidden className="mt-[0.45em] size-1.5 shrink-0 rounded-full bg-emerald-500" />
              <span className="min-w-0 flex-1">{line}</span>
            </li>
          ))}
        </ul>
      </section>
    </aside>
  )
}
