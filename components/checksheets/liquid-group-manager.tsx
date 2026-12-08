'use client'

import { useState } from 'react'
import { ArrowDown, ArrowUp, ListChecks, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { confirmModal } from '@/components/shared/confirm-modal'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { JSON_HEADERS, apiRequest } from '@/lib/auth-client'
import { lineTitle, type LiquidFloor, type LiquidItem } from '@/lib/liquid-analysis'
import type { ProductionLine } from '@/lib/production-lines'
import { cn } from '@/lib/utils'

const API = '/api/liquid-analysis/groups'
/** 공정 고르기 목록 (항목 관리와 같은 목록). 빈 값 = 전·후처리 */
const PROCESSES = ['', 'Ni', 'Ni S/T', 'Sn', 'Ag', 'Au']
const PLATING = ['Ni', 'Sn', 'Ag', 'Au']

/** 약품명 끝의 '(1#)' → '1#' */
const tankOf = (name: string) => name.match(/\(([^)]*)\)\s*$/)?.[1] ?? ''
/** 화면 제목과 같은 규칙: 빈 공정 = 전·후처리, 도금 공정 = 'Ni 도금', 도금조 '1#' = '#1' */
function titleOf(process: string, tank: string) {
  const base = !process ? '전·후처리' : PLATING.includes(process) ? `${process} 도금` : process
  const digits = tank.trim().match(/^#?\s*(\d+)\s*#?$/)
  return [base, digits ? `#${digits[1]}` : tank.trim()].filter(Boolean).join(' ')
}

type Row = {
  key: string
  process: string
  tank: string
  names: string[]
}

function rowsOf(items: LiquidItem[]): Row[] {
  const map = new Map<string, LiquidItem[]>()
  for (const item of [...items].sort((a, b) => a.order - b.order)) {
    const key = `${item.process}|${tankOf(item.name)}`
    map.set(key, [...(map.get(key) ?? []), item])
  }
  return [...map].map(([key, rows]) => {
    return {
      key,
      process: rows[0].process,
      tank: tankOf(rows[0].name),
      names: rows.map((row) => row.name.replace(/\s*\([^)]*\)\s*$/, '')),
    }
  })
}

/**
 * 라인 전체 항목 관리: 큰 묶음(전·후처리 · Ni S/T · Ni 도금 …)의 공정 · 도금조 · 순서를 고치고, 묶음을 지운다.
 * 묶음 안 항목 하나하나는 [개별 항목 관리]로 넘어가 고친다.
 */
export function LiquidGroupManager({ floor, line, items, onClose, onChanged, onOpenItems }: {
  floor: LiquidFloor
  line: ProductionLine
  items: LiquidItem[]
  onClose: () => void
  onChanged: () => void
  onOpenItems: () => void
}) {
  const [rows, setRows] = useState<Row[]>(() => rowsOf(items))
  const [busy, setBusy] = useState(false)
  const start = rowsOf(items)
  const dirty = JSON.stringify(rows.map(({ key, process, tank }) => [key, process, tank]))
    !== JSON.stringify(start.map(({ key, process, tank }) => [key, process, tank]))
  // 고친 뒤 두 묶음이 같은 공정·도금조가 되면 하나로 합쳐진다.
  const titles = rows.map((row) => titleOf(row.process, row.tank))
  const merging = titles.some((title, index) => titles.indexOf(title) !== index)

  const update = (index: number, patch: Partial<Row>) => setRows((current) => current.map((row, i) => (i === index ? { ...row, ...patch } : row)))
  const move = (index: number, step: -1 | 1) => setRows((current) => {
    const next = [...current]
    const target = index + step
    if (target < 0 || target >= next.length) return current
    ;[next[index], next[target]] = [next[target], next[index]]
    return next
  })

  async function save() {
    if (merging) {
      const ok = await confirmModal({
        title: '같은 이름의 묶음이 있습니다',
        description: '저장하면 같은 공정·도금조끼리 하나의 묶음으로 합쳐집니다. 계속할까요?',
        confirmLabel: '저장',
      })
      if (!ok) return
    }
    setBusy(true)
    try {
      await apiRequest(API, {
        method: 'PUT',
        headers: JSON_HEADERS,
        body: JSON.stringify({
          floor,
          lineNo: line.no,
          // 액용량은 보내지 않는다(약품마다 공정 수정 창에서 고친다).
          groups: rows.map((row) => ({ key: row.key, process: row.process, tank: row.tank })),
        }),
      }, '묶음을 저장하지 못했습니다.')
      toast.success('묶음을 저장했습니다.')
      onChanged()
      onClose()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '묶음을 저장하지 못했습니다.')
      setBusy(false)
    }
  }

  async function remove(row: Row) {
    const ok = await confirmModal({
      title: `${titleOf(row.process, row.tank)} 묶음을 삭제할까요?`,
      description: `항목 ${row.names.length}개(${row.names.join(', ')})를 모두 지웁니다. 지난 날짜에 적은 이 항목들의 측정값도 화면에 더 나오지 않습니다.`,
      confirmLabel: '삭제',
      destructive: true,
    })
    if (!ok) return
    setBusy(true)
    try {
      await apiRequest(API, { method: 'DELETE', headers: JSON_HEADERS, body: JSON.stringify({ floor, lineNo: line.no, key: row.key }) }, '묶음을 지우지 못했습니다.')
      toast.success('묶음을 지웠습니다.')
      setRows((current) => current.filter((item) => item.key !== row.key))
      onChanged()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '묶음을 지우지 못했습니다.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !busy) onClose() }}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle className="text-xl font-extrabold">전체 항목 관리</DialogTitle>
          <DialogDescription>
            {floor}층 · {lineTitle(floor, line)} · 묶음 {rows.length}개 · 항목 {items.length}개
          </DialogDescription>
        </DialogHeader>

        <datalist id="liquid-group-process">
          {PROCESSES.filter(Boolean).map((process) => <option key={process} value={process} />)}
        </datalist>

        <div className="overflow-hidden rounded-xl border shadow-sm">
          <div className="grid grid-cols-[3.5rem_1fr_7rem_5rem_2.5rem] items-center gap-3 border-b-2 border-slate-800 bg-muted/60 px-3 py-2 text-xs font-bold text-muted-foreground dark:border-slate-300">
            <span className="text-center">순서</span>
            <span>묶음 (공정)</span>
            <span>도금조</span>
            <span />
            <span />
          </div>
          {rows.map((row, index) => (
            <div key={row.key} className={cn('grid grid-cols-[3.5rem_1fr_7rem_5rem_2.5rem] items-center gap-3 px-3 py-3', index > 0 && 'border-t')}>
              <div className="flex flex-col items-center">
                <button type="button" aria-label="위로" disabled={index === 0 || busy} onClick={() => move(index, -1)} className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-30">
                  <ArrowUp className="size-4" />
                </button>
                <button type="button" aria-label="아래로" disabled={index === rows.length - 1 || busy} onClick={() => move(index, 1)} className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-30">
                  <ArrowDown className="size-4" />
                </button>
              </div>
              <div className="min-w-0">
                <Input
                  list="liquid-group-process"
                  value={row.process}
                  maxLength={20}
                  placeholder="비우면 전·후처리"
                  onChange={(event) => update(index, { process: event.target.value })}
                  className="h-9 font-semibold"
                />
                <p className="mt-1 truncate text-[11px] text-muted-foreground" title={row.names.join(', ')}>
                  <b className="text-foreground">{titleOf(row.process, row.tank)}</b> · {row.names.join(', ')}
                </p>
              </div>
              <Input value={row.tank} maxLength={10} placeholder="예) 1" onChange={(event) => update(index, { tank: event.target.value })} className="h-9" />
              <span className="text-right text-xs text-muted-foreground">{row.names.length}개 항목</span>
              <button type="button" aria-label="묶음 삭제" disabled={busy} onClick={() => void remove(row)} className="justify-self-center rounded-md p-1.5 text-muted-foreground hover:bg-destructive/10 hover:text-destructive disabled:opacity-30">
                <Trash2 className="size-4" />
              </button>
            </div>
          ))}
          {rows.length === 0 && <p className="py-10 text-center text-sm text-muted-foreground">묶음이 없습니다.</p>}
        </div>

        <ul className="space-y-0.5 text-xs text-muted-foreground">
          <li>· 공정을 바꾸면 그 묶음의 모든 항목이 함께 옮겨지고, 위쪽 공정 탭에도 반영됩니다.</li>
          <li>· 액용량은 약품마다 다를 수 있어 기록시트의 공정 [수정]에서 약품별로 고칩니다.</li>
          <li>· 도금조 번호는 약품명 뒤의 (1#) 표시입니다. 같은 공정에 도금조가 여럿일 때만 적습니다.</li>
        </ul>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3">
          <Button type="button" variant="outline" disabled={busy} onClick={onOpenItems}>
            <ListChecks className="size-4" />개별 항목 관리
          </Button>
          <div className="flex gap-2">
            <Button type="button" variant="outline" disabled={busy} onClick={onClose}>닫기</Button>
            <Button type="button" disabled={busy || !dirty} onClick={() => void save()}>{busy ? '저장 중…' : '저장'}</Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
