'use client'

import { Pencil, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { formatDefectRate } from '@/lib/format'
import { StockMovement, displayDate, formatQuantity } from '@/lib/stock'
import { cn } from '@/lib/utils'
import { lotLabel, quantityTone } from './model'

export function KindBadge({ kind }: { kind: '입고' | '출고' }) {
  const inbound = kind === '입고'
  return (
    <span
      className={`inline-flex shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold ${
        inbound
          ? 'bg-[oklch(0.52_0.19_258/0.12)] text-[oklch(0.42_0.19_258)] dark:text-[oklch(0.78_0.12_258)]'
          : 'bg-[oklch(0.68_0.17_55/0.16)] text-[oklch(0.46_0.14_55)] dark:text-[oklch(0.82_0.12_55)]'
      }`}
    >
      {kind}
    </span>
  )
}

export function MovementTable({
  loading,
  rows,
  empty,
  note,
  showQuality,
  canManage,
  editFloor,
  onEdit,
  onDelete,
  onDeleteOutbound,
  onOpenLot,
}: {
  loading: boolean
  rows: StockMovement[]
  empty: string
  note?: string
  showQuality?: boolean
  canManage?: boolean
  editFloor?: 1 | 2 | 3 | null
  onEdit?: (row: StockMovement) => void
  onDelete?: (id: string) => void
  /** 출고(성적서) 줄 삭제 */
  onDeleteOutbound?: (row: StockMovement) => void
  onOpenLot?: (row: StockMovement) => void
}) {
  const canEditRow = (row: StockMovement) => Boolean(canManage) && (editFloor == null || String(editFloor) === row.floor)
  return (
    <section className="overflow-hidden rounded-2xl border bg-card shadow-sm">
      {note && <p className="border-b px-5 py-3 text-xs text-muted-foreground">{note}</p>}
      <div className="overflow-x-auto">
        {/* 칸 폭을 고정해 전체·입고·출고 어느 목록이든 칸 위치가 같게 한다. 업체명·품목이 남는 폭을 나눈다. */}
        <table className="w-full min-w-[960px] table-fixed text-sm">
          <colgroup>
            <col className="w-28" />
            <col className="w-36" />
            <col />
            <col />
            <col className="w-16" />
            <col className="w-40" />
            <col className="w-44" />
            {showQuality && (
              <>
                <col className="w-24" />
                <col className="w-24" />
              </>
            )}
            {canManage && <col className="w-48" />}
          </colgroup>
          <thead className="bg-muted/50 text-xs text-muted-foreground">
            <tr>
              {['일자', '구분', '업체명', '품목', '층', '로트', '수량', ...(showQuality ? ['불량', '검사시료'] : []), ...(canManage ? ['관리'] : [])].map((head) => (
                <th key={head} className={`px-4 py-3 ${['수량', '불량', '검사시료'].includes(head) ? 'text-right' : 'text-left'}`}>{head}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y">
            {loading ? (
              Array.from({ length: 5 }).map((_, index) => (
                <tr key={index}>
                  {Array.from({ length: (canManage ? 8 : 7) + (showQuality ? 2 : 0) }).map((__, cell) => (
                    <td key={cell} className="px-4 py-3"><Skeleton className="h-4 w-20" /></td>
                  ))}
                </tr>
              ))
            ) : rows.length === 0 ? (
              <tr>
                <td colSpan={(canManage ? 8 : 7) + (showQuality ? 2 : 0)} className="px-4 py-16 text-center text-muted-foreground">{empty}</td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr
                  key={`${row.source}-${row.id}`}
                  className={cn(onOpenLot && 'cursor-pointer transition-colors hover:bg-muted/70', row.returned && 'bg-rose-50/60 text-muted-foreground dark:bg-rose-950/20')}
                  onClick={onOpenLot ? () => onOpenLot(row) : undefined}
                >
                  <td className="px-4 py-3">{displayDate(row.issueDate)}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1">
                      <KindBadge kind={row.kind} />
                      {row.returnedQuantity ? <span className="shrink-0 whitespace-nowrap rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-bold text-rose-700 dark:bg-rose-500/20 dark:text-rose-300">{row.returned ? '반품' : '일부 반품'}</span> : null}
                    </div>
                  </td>
                  <td className="truncate px-4 py-3 font-medium" title={row.company}>{row.company}</td>
                  <td className="truncate px-4 py-3" title={row.product}>{row.product}</td>
                  <td className="px-4 py-3">{row.floor ? `${row.floor}층` : '-'}</td>
                  <td className="truncate px-4 py-3" title={lotLabel(row.kind, row.lot)}>{lotLabel(row.kind, row.lot)}</td>
                  <td className={cn('px-4 py-3 text-right tabular-nums', row.returned ? 'text-muted-foreground line-through' : quantityTone(row.kind))}>
                    {formatQuantity(row.returned ? row.grossQuantity ?? row.quantity : row.quantity, row.unit)}
                    {/* 일부 반품: 원래 입고 수량과 반품 수량을 아래에 작게 */}
                    {row.returnedQuantity && !row.returned ? (
                      <span className="block whitespace-nowrap text-[11px] font-medium text-rose-600 no-underline dark:text-rose-300">입고 {formatQuantity(row.grossQuantity ?? 0)} · 반품 {formatQuantity(row.returnedQuantity)}</span>
                    ) : null}
                  </td>
                  {showQuality && (
                    <>
                      <td className="px-4 py-3 text-right">
                        <div className="font-semibold tabular-nums" >{formatQuantity(row.defect)}</div>
                        {formatDefectRate(row.defect, row.quantity) && (
                          <div className="text-[11px] leading-4 text-muted-foreground">불량률 {formatDefectRate(row.defect, row.quantity)}</div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold tabular-nums">{formatQuantity(row.sample)}</td>
                    </>
                  )}
                  {canManage && (
                    <td className="px-4 py-3" onClick={(event) => event.stopPropagation()}>
                      {canEditRow(row) && (
                        <div className="flex gap-2">
                        <Button type="button" size="sm" variant="outline" onClick={() => onEdit?.(row)}>
                          <Pencil className="mr-1 h-3.5 w-3.5" /> 수정
                        </Button>
                        {row.source === 'document' && row.kind === '출고' && onDeleteOutbound ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="border-destructive/40 text-destructive hover:bg-destructive/10"
                            onClick={() => onDeleteOutbound(row)}
                          >
                            <Trash2 className="mr-1 h-3.5 w-3.5" /> 삭제
                          </Button>
                        ) : null}
                        {row.source === 'inventory' && onDelete ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="border-destructive/40 text-destructive hover:bg-destructive/10"
                            onClick={() => onDelete(row.id)}
                          >
                            <Trash2 className="mr-1 h-3.5 w-3.5" /> 삭제
                          </Button>
                        ) : null}
                        </div>
                      )}
                    </td>
                  )}
                </tr>
              ))
            )}
          </tbody>
          {!loading && rows.length > 0 && (() => {
            // 합계: 전량 반품된 줄은 빼고, 일부 반품은 남은 수량으로 센다. 단위가 섞이면 단위별로.
            const counted = rows.filter((row) => !row.returned)
            const kinds = (['입고', '출고'] as const)
              .map((kind) => {
                const byUnit = new Map<string, number>()
                for (const row of counted) if (row.kind === kind) byUnit.set(row.unit || 'EA', (byUnit.get(row.unit || 'EA') ?? 0) + row.quantity)
                return { kind, text: [...byUnit].map(([unit, qty]) => formatQuantity(qty, unit)).join(' · ') }
              })
              .filter((item) => item.text)
            const sum = (pick: (row: StockMovement) => number) => counted.reduce((total, row) => total + (pick(row) || 0), 0)
            return (
              <tfoot className="border-t bg-muted/50 text-sm">
                <tr>
                  <td colSpan={6} className="px-4 py-3 font-semibold">
                    합계 <span className="font-normal tabular-nums text-muted-foreground">{counted.length}건</span>
                  </td>
                  <td className="px-4 py-3 text-right font-bold tabular-nums">
                    {kinds.map((item) => (
                      <div key={item.kind} className={cn('whitespace-nowrap', kinds.length > 1 && quantityTone(item.kind))}>
                        {kinds.length > 1 && <span className="mr-1 text-[11px] font-semibold">{item.kind}</span>}
                        {item.text}
                      </div>
                    ))}
                  </td>
                  {showQuality && (
                    <>
                      <td className="px-4 py-3 text-right font-semibold tabular-nums">{formatQuantity(sum((row) => row.defect))}</td>
                      <td className="px-4 py-3 text-right font-semibold tabular-nums">{formatQuantity(sum((row) => row.sample))}</td>
                    </>
                  )}
                  {canManage && <td />}
                </tr>
              </tfoot>
            )
          })()}
        </table>
      </div>
    </section>
  )
}
