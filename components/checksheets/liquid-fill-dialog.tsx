'use client'

import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { confirmModal } from '@/components/shared/confirm-modal'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { JSON_HEADERS, apiRequest } from '@/lib/auth-client'
import { shiftIsoDate } from '@/lib/date-nav'
import type { LiquidFloor } from '@/lib/liquid-analysis'
import type { LiquidAutoFill } from '@/lib/liquid-sample'

const API = '/api/liquid-analysis/sample'
const INPUT = 'h-10 w-full rounded-lg border border-input bg-background px-3 text-sm'
/** 한 번에 채우는 날 수. 기간을 이만큼씩 나눠 보내며 진행 막대를 채운다. */
const CHUNK_DAYS = 7

/** 시연용 임시 데이터 채우기: 기간, 빈 칸만, 매일 자동, 일괄 삭제. */
export function LiquidFillDialog({ floor, process, onClose, onChanged }: {
  floor: LiquidFloor
  process: string
  onClose: () => void
  onChanged: () => void
}) {
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [emptyOnly, setEmptyOnly] = useState(true)
  const [auto, setAuto] = useState(false)
  const [weekend, setWeekend] = useState(true)
  const [writer, setWriter] = useState('')
  const [busy, setBusy] = useState(true)
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null)

  useEffect(() => {
    apiRequest<LiquidAutoFill>(`${API}?floor=${floor}`, { cache: 'no-store' }, '설정을 불러오지 못했습니다.')
      .then((setting) => {
        setAuto(setting.enabled)
        setEmptyOnly(setting.emptyOnly)
        setWeekend(setting.weekend !== false)
        setWriter(setting.writer ?? '')
        setBusy(false)
      })
      .catch((error: Error) => toast.error(error.message))
  }, [floor])

  const send = <T,>(method: string, body: object) =>
    apiRequest<T>(API, { method, headers: JSON_HEADERS, body: JSON.stringify({ floor, ...body }) }, '처리하지 못했습니다.')

  const run = async (work: () => Promise<string>) => {
    setBusy(true)
    try {
      toast.success(await work())
      onChanged()
      onClose()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '처리하지 못했습니다.')
      setBusy(false)
      setProgress(null)
    }
  }

  /** 기간을 CHUNK_DAYS 씩 차례로 채운다. 앞 구간이 저장된 뒤라 다음 구간이 그 값에서 이어진다. */
  const fill = async () => {
    const start = from || to
    const end = to || from
    if (!start) return send<{ count: number; skipped: number }>('POST', { process, emptyOnly, writer })
    if (start > end) throw new Error('기간이 올바르지 않습니다.')
    let total = 0
    for (let date = start; date <= end; date = shiftIsoDate(date, 1)) total += 1
    const sum = { count: 0, skipped: 0 }
    setProgress({ done: 0, total })
    for (let chunkFrom = start, done = 0; chunkFrom <= end; chunkFrom = shiftIsoDate(chunkFrom, CHUNK_DAYS)) {
      const last = shiftIsoDate(chunkFrom, CHUNK_DAYS - 1)
      const chunkTo = last < end ? last : end
      const result = await send<{ count: number; skipped: number }>('POST', { from: chunkFrom, to: chunkTo, process, emptyOnly, writer })
      sum.count += result.count
      sum.skipped += result.skipped
      done = Math.min(total, done + CHUNK_DAYS)
      setProgress({ done, total })
    }
    return sum
  }

  const saveAuto = () => send('PUT', { enabled: auto, process, emptyOnly, weekend, writer })

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !progress) onClose() }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>자동채우기</DialogTitle>
          <DialogDescription>
            {floor}층 {process || '전체'} 공정. 만든 값은 임시 데이터로 표시되며 서명할 수 없습니다.
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-2 gap-2 text-sm">
          <label className="space-y-1">
            <span className="font-semibold">시작일</span>
            <input type="date" value={from} onChange={(event) => setFrom(event.target.value)} className={INPUT} />
          </label>
          <label className="space-y-1">
            <span className="font-semibold">종료일</span>
            <input type="date" value={to} onChange={(event) => setTo(event.target.value)} className={INPUT} />
          </label>
        </div>
        <p className="text-xs text-muted-foreground">기간을 고르지 않으면 오늘만 채웁니다.</p>

        <label className="space-y-1 text-sm">
          <span className="font-semibold">작성자</span>
          <input value={writer} maxLength={40} onChange={(event) => setWriter(event.target.value)} placeholder="예) 홍길동" className={INPUT} />
          <span className="block text-xs text-muted-foreground">채운 날짜의 작성자로 적습니다. 매일 자동 채우기에도 씁니다. 비우면 작성자는 그대로 둡니다.</span>
        </label>

        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" checked={emptyOnly} onChange={(event) => setEmptyOnly(event.target.checked)} className="mt-1" />
          <span>
            비어 있는 칸만 채우기
            <span className="block text-xs text-muted-foreground">끄면 직접 입력한 값도 임시 값으로 덮어씁니다. 덮어쓴 값은 되돌릴 수 없습니다.</span>
          </span>
        </label>
        <div className="flex items-start justify-between gap-3 text-sm">
          <label className="flex items-start gap-2">
            <input type="checkbox" checked={auto} onChange={(event) => setAuto(event.target.checked)} className="mt-1" />
            <span>
              날짜가 바뀌면 매일 자동으로 채우기
              <span className="block text-xs text-muted-foreground">다음 날부터 적용됩니다.</span>
            </span>
          </label>
          <label className={`flex shrink-0 items-start gap-2 ${auto ? '' : 'opacity-50'}`} title="끄면 토·일요일은 자동으로 채우지 않습니다.">
            <input type="checkbox" checked={weekend} disabled={!auto} onChange={(event) => setWeekend(event.target.checked)} className="mt-1" />
            주말 포함
          </label>
        </div>

        {progress && (
          <div className="space-y-1.5" role="status">
            <div className="flex justify-between text-xs font-semibold">
              <span>채우는 중… 창을 닫지 마세요.</span>
              <span className="tabular-nums text-muted-foreground">
                {progress.done} / {progress.total}일 ({Math.round((progress.done / progress.total) * 100)}%)
              </span>
            </div>
            <div className="h-2.5 overflow-hidden rounded-full bg-muted">
              <div className="h-full rounded-full bg-primary transition-[width] duration-300" style={{ width: `${(progress.done / progress.total) * 100}%` }} />
            </div>
          </div>
        )}

        <div className="flex flex-wrap justify-between gap-2 border-t pt-3">
          <Button
            type="button"
            variant="outline"
            className="border-destructive/40 text-destructive hover:bg-destructive/10 hover:text-destructive"
            disabled={busy}
            onClick={async () => {
              const ok = await confirmModal({
                title: '임시 데이터를 삭제할까요?',
                description: `${floor}층의 모든 날짜에서 임시 데이터를 지우고 매일 자동 채우기를 끕니다.`,
                confirmLabel: '삭제',
                destructive: true,
              })
              if (!ok) return
              void run(async () => `임시 값 ${(await send<{ count: number }>('DELETE', {})).count}개를 지웠습니다.`)
            }}
          >
            데이터 삭제
          </Button>
          <div className="flex gap-2">
            <Button type="button" variant="outline" disabled={busy} onClick={() => void run(async () => { await saveAuto(); return '설정을 저장했습니다.' })}>
              설정만 저장
            </Button>
            <Button
              type="button"
              disabled={busy}
              onClick={() => void run(async () => {
                const { count, skipped } = await fill()
                await saveAuto()
                return `임시 값 ${count}개를 채웠습니다.${skipped ? ` 서명한 ${skipped}일은 건너뛰었습니다.` : ''}`
              })}
            >
              채우기
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
