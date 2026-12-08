'use client'

import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { StockMovement, displayDate, formatQuantity } from '@/lib/stock'
import { cn } from '@/lib/utils'

export type AssignPreviewView = {
  row: StockMovement
  inboundId: string
  target: { issueDate: string } | null
  changes: {
    id: string
    issueDate: string
    quantity: number
    unit: string
    before: number
    after: number
    target: boolean
  }[]
}

export function AssignPreviewDialog({
  preview,
  saving,
  onCancel,
  onConfirm,
}: {
  preview: AssignPreviewView | null
  saving: boolean
  onCancel: () => void
  onConfirm: (row: StockMovement, inboundId: string) => void
}) {
  return (
    <Dialog
      open={Boolean(preview)}
      onOpenChange={(open) => {
        if (!open && !saving) onCancel()
      }}
    >
      <DialogContent overlayClassName="!z-[100]" className="!z-[110] sm:max-w-md">
        <DialogHeader>
          <DialogTitle>잔량 확인</DialogTitle>
          <DialogDescription>
            {preview && (
              <>
                {displayDate(preview.row.issueDate)} 출고 {formatQuantity(preview.row.quantity, preview.row.unit)}를{' '}
                {preview.target ? `${displayDate(preview.target.issueDate)} 입고` : '선택한 입고'}로 옮깁니다.
              </>
            )}
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-2">
          {preview?.changes.map((item) => (
            <div key={item.id} className="rounded-lg border border-border px-3 py-2.5">
              <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                <span>{displayDate(item.issueDate)} 입고 {formatQuantity(item.quantity, item.unit)}</span>
                <span className={cn('font-semibold', item.target ? 'text-sky-700 dark:text-sky-300' : 'text-foreground')}>
                  {item.target ? '옮길 입고' : item.after > item.before ? '빠지는 입고' : '새로 붙는 입고'}
                </span>
              </div>
              <p className="mt-1.5 flex items-baseline gap-2 text-sm tabular-nums">
                <span className="text-muted-foreground">{formatQuantity(item.before, item.unit)}</span>
                <span className="text-muted-foreground">→</span>
                <span className={cn('text-base font-bold', item.after < 0 ? 'text-destructive' : 'text-foreground')}>
                  {formatQuantity(item.after, item.unit)}
                </span>
              </p>
            </div>
          ))}
          {preview && preview.changes.length === 0 && (
            <p className="text-sm text-muted-foreground">잔량은 그대로입니다.</p>
          )}
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" disabled={saving} onClick={onCancel}>취소</Button>
          <Button
            type="button"
            disabled={saving || !preview}
            onClick={() => preview && onConfirm(preview.row, preview.inboundId)}
          >
            {saving ? '옮기는 중...' : '옮기기'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
