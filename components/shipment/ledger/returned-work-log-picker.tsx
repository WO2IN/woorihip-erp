'use client'

import { X } from 'lucide-react'
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger } from '@/components/ui/select'
import { Floor3WorkLog } from '@/lib/floor3-work-log'
import { displayDate } from '@/lib/stock'
import { InventoryForm } from './model'

/**
 * 반품한 자재로 이미 작업한 작업일보를 골라 같이 반품 처리한다.
 * 자재별 작업 기록이 아직 없어서 자동으로 고르지 않고, 같은 업체·품목·층 작업일보 목록에서 직접 고른다.
 * (다른 입고에 이미 이어진 작업일보는 목록에서 뺀다.)
 */
export function ReturnedWorkLogPicker({ form, workLogs, onChange }: { form: InventoryForm; workLogs: Floor3WorkLog[]; onChange: (ids: string[]) => void }) {
  const chosenIds = form.returnedWorkLogIds ?? []
  const options = workLogs
    .filter((log) =>
      log.company === form.company && log.product === form.product && String(log.floor ?? 3) === form.floor &&
      (!log.returnedInventoryId || log.returnedInventoryId === form.id),
    )
    .sort((a, b) => b.workDate.localeCompare(a.workDate))
  const chosen = options.filter((log) => chosenIds.includes(log.id))
  const rest = options.filter((log) => !chosenIds.includes(log.id))
  const summary = (log: Floor3WorkLog) =>
    `작업 ${log.workQuantity.toLocaleString('ko-KR')} · 불량 ${log.defectQuantity.toLocaleString('ko-KR')} · 시료 ${log.sampleQuantity.toLocaleString('ko-KR')}`
  return (
    <div className="space-y-1.5 border-t border-rose-200 pt-2 dark:border-rose-500/30">
      <p className="text-xs font-semibold text-rose-700 dark:text-rose-300">이 자재로 작업한 작업일보도 같이 반품</p>
      {chosen.map((log) => (
        <div key={log.id} className="flex items-center gap-2 rounded-md border border-rose-300 bg-white px-2.5 py-1.5 text-xs dark:bg-transparent">
          <span className="font-semibold tabular-nums">{displayDate(log.workDate)}</span>
          <span className="tabular-nums text-muted-foreground">{summary(log)}</span>
          <button type="button" aria-label="빼기" className="ml-auto rounded-full p-0.5 text-rose-500 hover:bg-rose-100 hover:text-rose-700" onClick={() => onChange(chosenIds.filter((id) => id !== log.id))}>
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ))}
      {rest.length > 0 ? (
        <Select value="" onValueChange={(value) => value && onChange([...chosenIds, String(value)])}>
          <SelectTrigger aria-label="작업일보 고르기" className="h-9 w-full bg-white px-3 text-xs dark:bg-transparent">
            <span className="text-muted-foreground">작업일보 고르기 ({rest.length}건)</span>
          </SelectTrigger>
          <SelectContent className="max-h-72">
            <SelectGroup>
              {rest.map((log) => (
                <SelectItem key={log.id} value={log.id} className="py-2 text-xs">
                  <span className="font-semibold tabular-nums">{displayDate(log.workDate)}</span>
                  <span className="ml-2 tabular-nums text-muted-foreground">{summary(log)}</span>
                </SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </Select>
      ) : chosen.length === 0 ? (
        <p className="text-xs text-muted-foreground">고를 수 있는 작업일보가 없습니다.</p>
      ) : null}
      <p className="text-[11px] text-muted-foreground">고른 작업일보의 불량·시료는 재고에서 다시 빼지 않습니다. 작업일보에는 반품으로 표시됩니다.</p>
    </div>
  )
}
