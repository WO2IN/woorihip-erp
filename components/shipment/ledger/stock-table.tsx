'use client'

import { useEffect, useState } from 'react'
import { PackageCheck } from 'lucide-react'
import { Skeleton } from '@/components/ui/skeleton'
import { formatDefectRate } from '@/lib/format'
import { StockGroup, displayDate, formatQuantity } from '@/lib/stock'

export const STOCK_SORT = {
  company: {},
  product: {},
  floor: {},
  unit: {},
  opening: { numeric: true },
  incoming: { numeric: true },
  outgoing: { numeric: true },
  stock: { numeric: true },
  workQuantity: { numeric: true },
  defect: { numeric: true },
  sample: { numeric: true },
  finalStock: { numeric: true },
  lastDate: {},
} as const

export type StockSortKey = keyof typeof STOCK_SORT

export const STOCK_SORT_LABELS: Record<string, StockSortKey> = {
  업체명: 'company',
  품목: 'product',
  층: 'floor',
  단위: 'unit',
  기초: 'opening',
  입고: 'incoming',
  출고: 'outgoing',
  현재고: 'stock',
  작업수량: 'workQuantity',
  불량: 'defect',
  검사시료: 'sample',
  '현 재고수량': 'stock',
  '최종 재고수량': 'finalStock',
  최근일자: 'lastDate',
}

export function compareStock(a: StockGroup, b: StockGroup, key: StockSortKey) {
  if (key === 'company' || key === 'product' || key === 'unit') return a[key].localeCompare(b[key], 'ko')
  if (key === 'floor') return a.floor.localeCompare(b.floor, 'ko', { numeric: true })
  if (key === 'lastDate') return a.lastDate.localeCompare(b.lastDate)
  return a[key] - b[key]
}

export function StockTable({
  loading,
  floor3,
  showOpening,
  rows,
  onOpen,
}: {
  loading: boolean
  floor3: boolean
  showOpening: boolean
  rows: StockGroup[]
  onOpen: (row: StockGroup) => void
}) {
  const [sortKey, setSortKey] = useState<StockSortKey>('lastDate')
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc')
  useEffect(() => {
    if (!showOpening && sortKey === 'opening') {
      setSortKey('lastDate')
      setSortOrder('desc')
    }
  }, [showOpening, sortKey])
  // 층과 관계없이 같은 칸을 보여 준다. 작업일보가 없는 층은 작업수량·불량·검사시료가 0으로 나온다.
  const headers = ['업체명', '품목', '층', '단위', ...(showOpening ? ['기초'] : []), '작업수량', '입고', '출고', '불량', '검사시료', '현 재고수량', '최종 재고수량', '최근일자']
  function toggleSort(key: StockSortKey) {
    if (sortKey === key) {
      setSortOrder((order) => order === 'asc' ? 'desc' : 'asc')
      return
    }
    setSortKey(key)
    setSortOrder('numeric' in STOCK_SORT[key] || key === 'lastDate' ? 'desc' : 'asc')
  }
  const sorted = [...rows].sort((a, b) => {
    const direction = sortOrder === 'asc' ? 1 : -1
    const primary = compareStock(a, b, sortKey)
    if (primary !== 0) return primary * direction
    const company = a.company.localeCompare(b.company, 'ko')
    if (company !== 0) return company
    return a.product.localeCompare(b.product, 'ko') || b.lastDate.localeCompare(a.lastDate)
  })
  return (
    <section className="overflow-hidden rounded-2xl border bg-card shadow-[0_1px_3px_oklch(0_0_0/0.06)]">
      <div className="flex items-center gap-2 border-b px-5 py-4">
        <PackageCheck className="h-4 w-4 text-muted-foreground" />
        <div>
          <h2 className="text-sm font-semibold">{floor3 ? '재고관리 3층' : '재고 현황'}</h2>
          <p className="text-xs text-muted-foreground">
            {floor3
              ? '불량·검사시료는 작업일보에 적습니다. 불량과 검사시료 수량은 현 재고에서 빠지고, 작업수량은 재고에 더하지 않습니다.'
              : '날짜 범위를 지정하면 기간 전 수량은 기초재고로 잡힙니다.'}
          </p>
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[1080px] text-sm">
          <thead className="text-xs text-muted-foreground">
            <tr className="border-b">
              {headers.map((head) => {
                const key = STOCK_SORT_LABELS[head]
                const active = key === sortKey
                const numeric = key ? 'numeric' in STOCK_SORT[key] : false
                return (
                  <th
                    key={head}
                    aria-sort={active ? (sortOrder === 'asc' ? 'ascending' : 'descending') : 'none'}
                    className={`whitespace-nowrap px-4 py-3 font-medium ${numeric ? 'text-right' : 'text-left'}`}
                  >
                    <button type="button" className={`inline-flex items-center gap-1 hover:text-foreground ${numeric ? 'ml-auto' : ''}`} onClick={() => key && toggleSort(key)}>
                      {head}
                      <span aria-hidden="true" className={active ? 'text-foreground' : 'opacity-40'}>
                        {active ? (sortOrder === 'desc' ? '↓' : '↑') : '↕'}
                      </span>
                    </button>
                  </th>
                )
              })}
            </tr>
          </thead>
          <tbody className="divide-y">
            {loading ? (
              Array.from({ length: 4 }).map((_, index) => (
                <tr key={index}>
                  {headers.map((head) => (
                    <td key={head} className="px-4 py-3"><Skeleton className="h-4 w-20" /></td>
                  ))}
                </tr>
              ))
            ) : rows.length === 0 ? (
              <tr>
                <td colSpan={headers.length} className="px-4 py-16 text-center text-muted-foreground">표시할 재고가 없습니다.</td>
              </tr>
            ) : (
              sorted.map((row) => {
                const rate = formatDefectRate(row.defect, row.workQuantity > 0 ? row.workQuantity : row.incoming)
                return (
                  <tr
                    key={row.key}
                    className="cursor-pointer hover:bg-muted/40"
                    onClick={() => onOpen(row)}
                  >
                    <td className="px-4 py-3 font-medium">{row.company}</td>
                    <td className="px-4 py-3">{row.product}</td>
                    <td className="px-4 py-3">{row.floor ? `${row.floor}층` : '-'}</td>
                    <td className="px-4 py-3">{row.unit}</td>
                    {showOpening && <td className="px-4 py-3 text-right tabular-nums">{formatQuantity(row.opening)}</td>}
                    <td className="px-4 py-3 text-right tabular-nums">{formatQuantity(row.workQuantity)}</td>
                    <td className="px-4 py-3 text-right font-semibold tabular-nums text-blue-700 dark:text-blue-300">{formatQuantity(row.incoming)}</td>
                    <td className="px-4 py-3 text-right font-semibold tabular-nums text-orange-700 dark:text-orange-300">{formatQuantity(row.outgoing)}</td>
                    <td className="px-4 py-3 text-right">
                      <div className="font-semibold tabular-nums">{formatQuantity(row.defect)}</div>
                      {rate && <div className="text-[11px] leading-4 text-muted-foreground">불량률 {rate}</div>}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold tabular-nums">{formatQuantity(row.sample)}</td>
                    <td className="px-4 py-3 text-right">
                      {row.stock < 0 ? (
                        <span className="inline-flex min-w-12 justify-center rounded-full bg-rose-50 px-2 py-0.5 font-bold text-rose-600 tabular-nums dark:bg-rose-950/50 dark:text-rose-300">
                          {formatQuantity(row.stock)}
                        </span>
                      ) : (
                        <span className="font-bold tabular-nums">{formatQuantity(row.stock)}</span>
                      )}
                    </td>
                    <td className={`px-4 py-3 text-right font-bold tabular-nums ${row.finalStock < 0 ? 'text-destructive' : 'text-[oklch(0.45_0.17_162)] dark:text-[oklch(0.68_0.17_162)]'}`}>
                      {formatQuantity(row.finalStock)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">{displayDate(row.lastDate)}</td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>
    </section>
  )
}
