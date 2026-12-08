'use client'

import { TriangleAlert } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { StockMovement, displayDate } from '@/lib/stock'

export function QuantityEditDialog({
  edit,
  value,
  onValueChange,
  saving,
  onClose,
  onSave,
}: {
  edit: StockMovement | null
  value: string
  onValueChange: (value: string) => void
  saving: boolean
  onClose: () => void
  onSave: () => void
}) {
  return (
    <Dialog open={Boolean(edit)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{edit?.kind || '출고'} 수량 수정</DialogTitle>
          <DialogDescription>
            {edit?.company} · {edit?.product} · {displayDate(edit?.issueDate)}
          </DialogDescription>
        </DialogHeader>
        <div className="flex items-center gap-2 py-2">
          <Input
            type="number"
            min="0"
            step="any"
            value={value}
            onChange={(event) => onValueChange(event.target.value)}
          />
          <span className="text-sm text-muted-foreground">{edit?.unit}</span>
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>취소</Button>
          <Button type="button" disabled={saving} onClick={onSave}>
            {saving ? '저장 중...' : '저장'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export function OutgoingWarningDialog({
  open,
  onOpenChange,
  saving,
  onConfirm,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  saving: boolean
  onConfirm: () => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <TriangleAlert className="h-5 w-5 text-amber-500" aria-hidden="true" />
            출고 수량을 수정하시겠습니까?
          </DialogTitle>
          <DialogDescription className="pt-2 leading-6">
            출고값은 성적서와 연동된 값입니다. 수정하면 연결된 성적서 개수도 함께 변경됩니다.
            그래도 저장하시겠습니까?
          </DialogDescription>
        </DialogHeader>
        <DialogFooter className="gap-2 sm:justify-end">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={saving}
          >
            취소
          </Button>
          <Button
            type="button"
            disabled={saving}
            onClick={onConfirm}
          >
            확인하고 저장
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
