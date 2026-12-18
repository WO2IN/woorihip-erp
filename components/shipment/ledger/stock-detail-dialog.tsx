'use client'

import { useRef, useState, type Dispatch, type SetStateAction } from 'react'
import { ArrowDown, ArrowUp, Calendar, Check } from 'lucide-react'
import { StockDashboard } from '@/components/shipment/stock-status-board'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { buildLedger, displayDate, floor1InboundChoices, formatQuantity, type StockGroup, type StockMovement } from '@/lib/stock'
import { cn } from '@/lib/utils'
import { depletionMark, ledgerKey, ledgerSheetClass, lotLabel, scrollLedgerRow } from './model'

/** 재고현황에서 품목을 눌렀을 때 뜨는 상세 창: 추이 그래프 · 거래 내역 · 수량 편집 · 1층 차감 입고 바꾸기 */
export function StockDetailDialog({ group: selectedGroup, onClose, ledger: selectedLedgerView, rangeLabel: ledgerRangeLabel, canEdit, isEditMode, setIsEditMode, editedQuantities, setEditedQuantities, saving, onSave, inboundChoices, savingAssign, assigningKey, setAssigningKey, onAssign, onSelectLot }: {
  group: StockGroup | null
  onClose: () => void
  ledger: ReturnType<typeof buildLedger>
  rangeLabel: string
  canEdit: (floor: string) => boolean
  isEditMode: boolean
  setIsEditMode: (value: boolean) => void
  editedQuantities: Record<string, number>
  setEditedQuantities: Dispatch<SetStateAction<Record<string, number>>>
  saving: boolean
  onSave: () => void
  inboundChoices: ReturnType<typeof floor1InboundChoices>
  savingAssign: boolean
  assigningKey: string
  setAssigningKey: (key: string) => void
  onAssign: (next: { row: StockMovement; inboundId: string }) => void
  onSelectLot: (row: StockMovement) => void
}) {
  const ledgerScrollRef = useRef<HTMLDivElement>(null)
  const [markedLedgerKey, setMarkedLedgerKey] = useState('')
  const selectedLedger = selectedLedgerView.rows

  return (
    <Dialog
      open={Boolean(selectedGroup)}
      onOpenChange={(open) => {
        if (!open) {
          setMarkedLedgerKey('')
          onClose()
        }
      }}
    >
      <DialogContent overlayClassName="!z-[70]" className="stock-status-shell !z-[80] !flex !h-[92vh] !max-h-[92vh] !min-h-0 !w-[min(98vw,1480px)] !max-w-[1480px] !flex-col !gap-4 !overflow-hidden !rounded-2xl !p-5 !ring-0 shadow-[0_8px_40px_oklch(0_0_0/0.18)]">
        <DialogHeader className="shrink-0 gap-3 pr-8 sm:flex-row sm:items-start sm:justify-between sm:space-y-0">
          <div className="min-w-0">
            <DialogTitle className="text-xl font-bold tracking-tight">재고 현황</DialogTitle>
            <p className="mt-1 text-sm font-semibold">
              {selectedGroup?.company} · {selectedGroup?.product}
              {selectedGroup?.floor ? ` · ${selectedGroup.floor}층` : ''}
            </p>
            <DialogDescription className="mt-1">
              입고·출고 내역과 재고 추이를 한눈에 확인할 수 있습니다.
            </DialogDescription>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-2 rounded-lg border bg-card px-3 py-2 text-sm shadow-sm">
              <Calendar className="h-4 w-4 text-muted-foreground" />
              <span className="tabular-nums">{ledgerRangeLabel}</span>
            </div>
          {selectedGroup && canEdit(selectedGroup.floor) && (
            <div className="flex items-center gap-2">
              {isEditMode ? (
                <>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={saving}
                    onClick={() => {
                      setIsEditMode(false)
                      setEditedQuantities({})
                    }}
                  >
                    취소
                  </Button>
                  <Button type="button" disabled={saving} onClick={onSave}>
                    {saving ? '저장 중...' : '저장'}
                  </Button>
                </>
              ) : (
                <Button type="button" variant="outline" onClick={() => setIsEditMode(true)}>
                  편집
                </Button>
              )}
            </div>
          )}
          </div>
        </DialogHeader>
        {selectedGroup && (
          <StockDashboard
            rows={selectedLedgerView.rows}
            rangeLabel={ledgerRangeLabel}
            floor3={selectedGroup.floor === '3'}
            defect={selectedGroup.defect}
            sample={selectedGroup.sample}
            finalStock={selectedGroup.finalStock}
            onSelect={(key) => {
              setMarkedLedgerKey(key)
              requestAnimationFrame(() => scrollLedgerRow(ledgerScrollRef.current, key))
            }}
            list={
              <div ref={ledgerScrollRef} className={`${ledgerSheetClass} h-full min-h-0 overflow-y-auto`}>
                <div data-ledger-sticky className="sticky top-0 z-10 flex items-center justify-between bg-card px-4 py-3">
                  <p className="text-sm font-semibold">최근 거래 내역</p>
                  <span className="text-xs text-muted-foreground">{selectedLedger.length}건</span>
                </div>
                <div className="divide-y divide-border">
                  {[...selectedLedgerView.rows].reverse().map((row) => {
                    const index = selectedLedgerView.rows.indexOf(row)
                    const earlier = selectedLedgerView.rows.slice(0, index)
                    const firstInboundAfterEarlyOut = row.kind === '입고' && earlier.some((item) => item.beforeInbound) && earlier.every((item) => item.beforeInbound)
                    const key = ledgerKey(row)
                    const marked = key === markedLedgerKey
                    const inbound = row.kind === '입고'
                    const assigning = assigningKey === key
                    return (
                      <div
                        key={ledgerKey(row)}
                        id={`ledger-row-${ledgerKey(row)}`}
                        role="button"
                        tabIndex={0}
                        className={`flex w-full cursor-pointer gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/30 ${marked ? 'bg-[oklch(0.52_0.19_258/0.14)] shadow-[inset_4px_0_0_0_oklch(0.52_0.19_258)]' : ''} ${firstInboundAfterEarlyOut ? 'shadow-[inset_0_2px_0_0_oklch(0.62_0.14_55)]' : ''}`}
                        onClick={() => onSelectLot(row)}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter' || event.key === ' ') onSelectLot(row)
                        }}
                      >
                        <span className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${inbound ? 'bg-blue-50 text-blue-600' : 'bg-orange-50 text-orange-500'}`}>
                          {inbound ? <ArrowDown className="h-4 w-4" /> : <ArrowUp className="h-4 w-4" />}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center justify-between gap-2 text-sm text-muted-foreground">
                            <span>{displayDate(row.issueDate)}</span>
                            <span>{row.kind}</span>
                          </span>
                          {isEditMode ? (
                            <Input
                              type="number"
                              min="0"
                              step="any"
                              className="mt-1 h-8 w-28 text-right"
                              value={editedQuantities[ledgerKey(row)] ?? row.quantity}
                              onClick={(event) => event.stopPropagation()}
                              onChange={(event) =>
                                setEditedQuantities((current) => ({
                                  ...current,
                                  [ledgerKey(row)]: Number(event.target.value),
                                }))
                              }
                            />
                          ) : (
                            <span className={`mt-0.5 block text-base font-bold tabular-nums ${inbound ? 'text-blue-600' : 'text-orange-500'}`}>
                              {inbound ? '+' : '-'} {formatQuantity(row.quantity, row.unit)}
                            </span>
                          )}
                          <span className={`mt-0.5 block text-xs ${row.running < 0 ? 'font-semibold text-destructive' : 'text-muted-foreground'}`}>
                            거래 후 재고 {formatQuantity(row.running, row.unit)}
                            {lotLabel(row.kind, row.lot) ? ` · ${lotLabel(row.kind, row.lot)}` : ''}
                          </span>
                          {row.closedLots.map((lot) => (
                            <span key={lot.id} className="mt-1 block text-[11px] font-medium text-[oklch(0.45_0.17_162)] dark:text-[oklch(0.68_0.17_162)]">
                              {depletionMark(lot)}
                            </span>
                          ))}
                          {selectedGroup.floor === '1' && row.kind === '출고' && row.consumedFrom && (
                            <span className="mt-1 block text-[11px] font-medium text-slate-600 dark:text-slate-300">
                              {displayDate(row.consumedFrom.issueDate)} 입고 {formatQuantity(row.consumedFrom.quantity, row.consumedFrom.unit)}에서 차감
                            </span>
                          )}
                          {selectedGroup.floor === '1' && row.kind === '출고' && row.source === 'document' && canEdit(row.floor) && (
                            <span className="mt-1.5 block" onClick={(event) => event.stopPropagation()} onKeyDown={(event) => event.stopPropagation()}>
                              <Popover
                                open={assigning}
                                onOpenChange={(open) => {
                                  if (savingAssign) return
                                  setAssigningKey(open ? key : '')
                                }}
                              >
                                <PopoverTrigger className="inline-flex h-7 items-center rounded-md border border-border bg-background px-2.5 text-[11px] font-semibold text-foreground hover:bg-muted">
                                  다른 입고로 옮기기
                                </PopoverTrigger>
                                <PopoverContent align="start" className="w-[22rem] gap-0 overflow-hidden p-0">
                                  <div className="grid grid-cols-[5.5rem_1fr_6.5rem] border-b border-border px-3 py-2 text-[11px] font-semibold text-muted-foreground">
                                    <span>입고일</span>
                                    <span>입고</span>
                                    <span className="text-right">잔량</span>
                                  </div>
                                  <div className="max-h-64 overflow-y-auto py-1">
                                    {inboundChoices.map((choice) => {
                                      const selected = row.consumedFrom?.id === `inventory-${choice.id}` || row.consumedFrom?.id === `document-${choice.id}`
                                      return (
                                        <button
                                          key={choice.id}
                                          type="button"
                                          disabled={savingAssign}
                                          onClick={() => {
                                            if (selected) {
                                              setAssigningKey('')
                                              return
                                            }
                                            onAssign({ row, inboundId: choice.id })
                                            setAssigningKey('')
                                          }}
                                          className={cn(
                                            'grid w-full grid-cols-[5.5rem_1fr_6.5rem] items-center px-3 py-2 text-left text-xs hover:bg-muted disabled:opacity-60',
                                            selected && 'bg-sky-50 dark:bg-sky-500/15',
                                          )}
                                        >
                                          <span className="font-medium">{displayDate(choice.issueDate)}</span>
                                          <span className="tabular-nums text-muted-foreground">{formatQuantity(choice.quantity, choice.unit)}</span>
                                          <span className={cn(
                                            'flex items-center justify-end gap-1 tabular-nums',
                                            choice.remaining < 0 ? 'font-semibold text-destructive' : 'text-foreground',
                                          )}>
                                            {selected && <Check className="h-3.5 w-3.5 text-sky-700 dark:text-sky-300" />}
                                            {formatQuantity(choice.remaining, choice.unit)}
                                          </span>
                                        </button>
                                      )
                                    })}
                                  </div>
                                </PopoverContent>
                              </Popover>
                            </span>
                          )}
                        </span>
                      </div>
                    )
                  })}
                  {selectedLedger.length === 0 && (
                    <p className="px-4 py-10 text-center text-sm text-muted-foreground">기간 내 이동이 없습니다.</p>
                  )}
                </div>
              </div>
            }
          />
        )}
      </DialogContent>
    </Dialog>
  )
}
