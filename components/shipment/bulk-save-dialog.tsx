'use client'

import { Loader2 } from 'lucide-react'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'

/**
 * 여러 장을 문서탐색기에 한꺼번에 저장하는 동안 띄우는 진행 창.
 * 저장은 장마다 화면을 바꿔 가며 서식을 그림으로 만들기 때문에, 이 창으로 화면을 덮어 목록이 움직이는 걸 가리고 진행 상황을 보여 준다.
 * 닫을 수 없고, 저장이 끝나면 저절로 사라진다.
 */
export function BulkSaveDialog({ open, noun, total, done, current }: { open: boolean; noun: string; total: number; done: number; current?: string }) {
  const percent = total > 0 ? Math.min(100, Math.round((done / total) * 100)) : 0
  return (
    <Dialog open={open} onOpenChange={() => undefined}>
      <DialogContent showCloseButton={false} className="sm:max-w-sm" aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Loader2 className="h-4 w-4 animate-spin text-teal-600" /> {noun} 저장 중
          </DialogTitle>
          <DialogDescription>문서탐색기에 한 장씩 저장하고 있습니다. 끝날 때까지 창을 닫지 마세요.</DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          <div className="h-3 overflow-hidden rounded-full bg-slate-100 dark:bg-white/10" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}>
            <div className="h-full rounded-full bg-gradient-to-r from-teal-500 to-emerald-500 transition-all duration-300" style={{ width: `${percent}%` }} />
          </div>
          <div className="flex items-baseline justify-between text-sm tabular-nums">
            <span className="min-w-0 truncate font-mono text-xs text-muted-foreground">{current ? `${current} 저장 중…` : ''}</span>
            <span className="shrink-0 font-bold">{Math.min(done, total)} / {total}장 <span className="ml-1 text-teal-600">{percent}%</span></span>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
