'use client'

import { useCallback, useEffect, useState } from 'react'
import { Barcode, CheckCircle2, ClipboardCheck, FileCheck, Layers, Package } from 'lucide-react'
import { WorkPanel, type InventoryLots } from '@/components/dashboard/work-panel'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { BARCODE_STATUS_LABEL, type BarcodeStatus } from '@/lib/trace'
import { cn } from '@/lib/utils'

export type WorkDialogTarget = {
  /** 바코드가 아직 없는 입고는 빈 값 (inventory 로 로트 목록을 보인다) */
  barcode: string
  inventory?: InventoryLots
  /** inventory 로 열 때의 입고 전체 상태 (없으면 입고) */
  status?: BarcodeStatus
  /** inventory 의 모든 로트에 바코드가 이미 있으면 true */
  barcodesIssued?: boolean
  company: string
  product: string
  floor: number
  lotStart?: string
  /** 게이지 100% 기준 (예: '300 Kg') */
  inboundQuantity: string
  /** 검사원 서류 진행 (수입검사 · 이력카드 · 출하성적서) */
  steps?: { label: string; state: 'none' | 'wip' | 'done' | 'defect' }[]
}

/** 바코드 상태별 뱃지 색 */
const STATUS_TONE: Record<BarcodeStatus, string> = {
  received: 'bg-slate-200 text-slate-700 dark:bg-white/10 dark:text-slate-200',
  working: 'bg-amber-500 text-white',
  paused: 'bg-sky-600 text-white',
  done: 'bg-emerald-600 text-white',
  shipReady: 'bg-violet-600 text-white',
  shipped: 'bg-slate-700 text-white',
}

const STEP_ICON = [ClipboardCheck, Barcode, FileCheck]

/**
 * 작업자용 현장 작업 창. 진행현황에서 [작업하기]를 누르면 뜬다.
 * 바코드 스캔 → 제품 이력에서 하던 작업 시작·완료를 여기서 바로 한다.
 */
export function WorkDialog({ target, onClose, onChanged }: { target: WorkDialogTarget | null; onClose: () => void; onChanged?: () => void }) {
  const [loaded, setStatus] = useState<BarcodeStatus | null>(null)
  const code = target?.barcode ?? ''
  const status = !code && loaded ? target?.status ?? loaded : loaded

  const loadStatus = useCallback(async () => {
    if (!code) { setStatus('received'); return }
    const response = await fetch(`/api/trace?code=${encodeURIComponent(code)}`, { cache: 'no-store' })
    const body = await response.json().catch(() => null)
    setStatus((body?.data?.status as BarcodeStatus | undefined) ?? 'received')
  }, [code])

  useEffect(() => {
    setStatus(null)
    void loadStatus()
  }, [loadStatus])

  return (
    <Dialog open={!!target} onOpenChange={(next) => { if (!next) onClose() }}>
      <DialogContent className="max-h-[92vh] gap-0 overflow-hidden rounded-2xl p-0 sm:max-w-5xl [&>[data-slot=dialog-close]]:right-4 [&>[data-slot=dialog-close]]:top-4 [&>[data-slot=dialog-close]]:text-white [&>[data-slot=dialog-close]:hover]:bg-white/15">
        {target && (
          <div className="flex max-h-[92vh] flex-col">
            {/* 머리: 층 · 제품 · 상태 · 정보 · 서류 진행 */}
            <DialogHeader className="space-y-3 bg-gradient-to-br from-slate-800 to-blue-900 px-6 pb-4 pt-5 text-left text-white">
              <div className="flex items-start gap-3 pr-8">
                <span className="flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-2xl bg-white text-slate-900 shadow-sm">
                  <span className="text-lg font-extrabold leading-none">{target.floor}</span>
                  <span className="mt-0.5 text-[10px] font-semibold leading-none opacity-70">층</span>
                </span>
                <div className="min-w-0 flex-1">
                  <DialogTitle className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-2xl font-extrabold">
                    <span className="truncate">{target.company}</span>
                    <span className="truncate text-xl font-bold text-sky-300">{target.product}</span>
                    {status && (
                      <span className={cn('rounded-full px-2.5 py-0.5 text-xs font-bold', STATUS_TONE[status])}>{BARCODE_STATUS_LABEL[status]}</span>
                    )}
                  </DialogTitle>
                  <DialogDescription className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-white/80">
                    {target.barcode ? (
                      <span className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-1.5 py-0.5 font-mono font-bold tracking-wider text-slate-800 dark:border-white/15 dark:bg-white/5 dark:text-slate-100">
                        <Barcode className="h-3 w-3" />{target.barcode}
                      </span>
                    ) : !target.barcodesIssued && (
                      <span className="inline-flex items-center gap-1 font-semibold text-white/80"><Barcode className="h-3 w-3" />로트마다 바코드를 만듭니다</span>
                    )}
                    {target.lotStart && <span className="inline-flex items-center gap-1"><Layers className="h-3.5 w-3.5" />LOT <b className="font-semibold text-white">{target.lotStart}</b></span>}
                    {target.inboundQuantity && <span className="inline-flex items-center gap-1"><Package className="h-3.5 w-3.5" />입고 <b className="font-semibold text-white">{target.inboundQuantity}</b></span>}
                  </DialogDescription>
                </div>
              </div>

              {target.steps && (
                <ol className="flex flex-wrap items-center gap-y-2 rounded-xl border bg-white px-3 py-2 dark:bg-white/5">
                  <span className="mr-3 text-[11px] font-bold text-muted-foreground">서류 진행</span>
                  {target.steps.map((step, index) => {
                    const Icon = step.state === 'done' ? CheckCircle2 : STEP_ICON[index] ?? FileCheck
                    const prevDone = index > 0 && target.steps?.[index - 1]?.state === 'done'
                    return (
                      <li key={step.label} className="flex items-center">
                        {index > 0 && <span className={cn('mx-2 h-0.5 w-6 rounded-full', prevDone ? 'bg-emerald-400' : 'bg-slate-200 dark:bg-white/10')} />}
                        <span className="flex items-center gap-1.5">
                          <span className={cn(
                            'flex h-6 w-6 items-center justify-center rounded-full ring-2',
                            step.state === 'done' ? 'bg-emerald-500 text-white ring-emerald-500'
                              : step.state === 'defect' ? 'bg-red-500 text-white ring-red-500'
                              : step.state === 'wip' ? 'bg-amber-400 text-white ring-amber-400'
                                : 'bg-white text-slate-400 ring-slate-300 dark:bg-slate-900 dark:ring-slate-600',
                          )}>
                            <Icon className="h-3 w-3" />
                          </span>
                          <span className={cn('text-[13px] font-bold', step.state === 'none' ? 'text-slate-500' : 'text-slate-900 dark:text-white')}>{step.label}</span>
                          <span className={cn(
                            'text-[11px] font-semibold',
                            step.state === 'done' ? 'text-emerald-600 dark:text-emerald-400' : step.state === 'defect' ? 'text-red-600 dark:text-red-400' : step.state === 'wip' ? 'text-amber-600 dark:text-amber-400' : 'text-slate-400',
                          )}>
                            {step.state === 'done' ? '완료' : step.state === 'defect' ? '불량' : step.state === 'wip' ? '작성중' : '대기'}
                          </span>
                        </span>
                      </li>
                    )
                  })}
                </ol>
              )}
            </DialogHeader>

            {/* 몸통: 진행률 + 롤 목록 (길면 여기만 스크롤) */}
            <div className="min-h-0 flex-1 overflow-y-auto bg-slate-100 px-4 py-4 dark:bg-background sm:px-6">
              {status ? (
                <WorkPanel
                  embedded
                  barcode={target.barcode}
                  inventory={target.inventory}
                  status={status}
                  inboundQuantity={target.inboundQuantity}
                  onChanged={() => {
                    void loadStatus()
                    onChanged?.()
                  }}
                />
              ) : (
                <p className="py-16 text-center text-sm text-muted-foreground">불러오는 중…</p>
              )}
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
