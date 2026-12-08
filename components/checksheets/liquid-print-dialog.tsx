'use client'

import { useState } from 'react'
import { Check, Printer } from 'lucide-react'
import { BAND_BUTTON_PRIMARY } from '@/components/shared/page-header'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { lineTitle, type LiquidFloor } from '@/lib/liquid-analysis'
import { type ProductionLine } from '@/lib/production-lines'
import { cn } from '@/lib/utils'

/** 출력할 라인 고르기. 처음에는 모두 선택돼 있다. */
export function PrintDialog({ floor, lines, counts, onClose, onPrint }: {
  floor: LiquidFloor
  lines: ProductionLine[]
  /** 라인 번호 → 출력될 항목 수 */
  counts: Record<number, number>
  onClose: () => void
  onPrint: (selected: number[]) => void
}) {
  const [selected, setSelected] = useState(() => lines.map((line) => line.no))
  const all = selected.length === lines.length
  const total = selected.reduce((sum, no) => sum + (counts[no] ?? 0), 0)
  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose() }}>
      <DialogContent className="gap-0 overflow-hidden p-0 sm:max-w-md">
        <DialogHeader className="flex-row items-center gap-3 border-b bg-muted/40 px-5 py-4 text-left">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white">
            <Printer className="h-5 w-5" />
          </span>
          <div>
            <DialogTitle className="text-lg font-extrabold">출력할 라인 선택</DialogTitle>
            <DialogDescription className="mt-0.5">{floor}층 액분석 기록시트</DialogDescription>
          </div>
        </DialogHeader>

        <div className="px-5 pt-4">
          <div className="mb-2.5 flex items-center justify-between">
            <span className="text-sm text-muted-foreground">
              <b className="text-base text-foreground tabular-nums">{selected.length}</b> / {lines.length} 라인 선택
            </span>
            <button
              type="button"
              onClick={() => setSelected(all ? [] : lines.map((line) => line.no))}
              className="rounded-full border px-3 py-1 text-xs font-semibold text-blue-700 transition-colors hover:bg-blue-50 dark:text-blue-300 dark:hover:bg-blue-950/30"
            >
              {all ? '전체 해제' : '전체 선택'}
            </button>
          </div>
          <div className="grid max-h-[50vh] grid-cols-2 gap-2 overflow-y-auto p-0.5">
            {lines.map((line) => {
              const on = selected.includes(line.no)
              return (
                <button
                  key={line.no}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setSelected((current) => on ? current.filter((no) => no !== line.no) : [...current, line.no])}
                  className={cn(
                    'flex items-center justify-between gap-2 rounded-xl border-2 px-3.5 py-3 text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring',
                    on ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/40' : 'border-border hover:border-slate-400',
                  )}
                >
                  <span>
                    <span className={cn('block text-sm font-extrabold', !on && 'text-muted-foreground')}>{lineTitle(floor, line)}</span>
                    <span className="block text-xs text-muted-foreground tabular-nums">{counts[line.no] ?? 0}개 항목</span>
                  </span>
                  <span className={cn('flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2', on ? 'border-blue-600 bg-blue-600 text-white' : 'border-slate-300 dark:border-slate-600')}>
                    {on && <Check className="h-3 w-3" strokeWidth={3.5} />}
                  </span>
                </button>
              )
            })}
          </div>
        </div>

        <div className="mt-4 flex items-center justify-between gap-3 border-t px-5 py-3.5">
          <span className="text-xs text-muted-foreground tabular-nums">총 {total}개 항목</span>
          <div className="flex gap-2">
            <Button type="button" variant="ghost" onClick={onClose}>취소</Button>
            <Button type="button" className={cn('px-5', BAND_BUTTON_PRIMARY)} disabled={selected.length === 0} onClick={() => onPrint(selected)}>
              <Printer className="mr-2 h-4 w-4" />
              출력하기
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
