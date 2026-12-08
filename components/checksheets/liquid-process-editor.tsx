'use client'

import { useState } from 'react'
import { Plus, Trash2, X } from 'lucide-react'
import { toast } from 'sonner'
import { confirmModal } from '@/components/shared/confirm-modal'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { JSON_HEADERS, apiRequest } from '@/lib/auth-client'
import { lineTitle, midOf, toNumberOrNull, type LiquidFloor, type LiquidItem } from '@/lib/liquid-analysis'
import type { ProductionLine } from '@/lib/production-lines'
import { cn } from '@/lib/utils'

const API = '/api/liquid-analysis/items'
/** 공정 버튼. 빈 값 = 전·후처리. 목록에 없으면 직접 입력. */
const PROCESSES = [
  { value: '', label: '전·후처리' },
  { value: 'Ni', label: 'Ni 도금' },
  { value: 'Ni S/T', label: 'Ni S/T' },
  { value: 'Sn', label: 'Sn 도금' },
  { value: 'Ag', label: 'Ag 도금' },
  { value: 'Au', label: 'Au 도금' },
]
const TANKS = ['', '1#', '2#', '3#', '4#']
const UNITS = ['g/L', 'ml/L', '%', '']

/** 약품명 끝의 '(1#)' 를 떼어 낸다. */
function splitName(name: string) {
  const match = name.match(/^(.*?)\s*\(([^)]*)\)\s*$/)
  return match ? { base: match[1], tank: match[2] } : { base: name, tank: '' }
}
const keyOf = (process: string, tank: string) => `${process}|${tank}`

type Row = {
  /** 저장된 항목이면 그 항목, 새로 넣는 줄이면 없음 */
  item?: LiquidItem
  rowKey: string
  name: string
  unit: string
  min: string
  max: string
  target: string
  volume: string
}

const text = (value: number | null | undefined) => (value == null ? '' : String(value))
let rowSeq = 0
/** 새 줄은 바로 위 줄의 단위·액용량으로 시작한다. */
const blankRow = (above?: Row): Row => ({ rowKey: `new-${++rowSeq}`, name: '', unit: above?.unit ?? 'g/L', min: '', max: '', target: '', volume: above?.volume ?? '' })

/** 보충기준 칸의 회색 안내값: 비워 두면 쓰일 관리범위 중간값. */
function defaultTarget(row: Row) {
  return text(midOf(toNumberOrNull(row.min), toNumberOrNull(row.max)))
}

/**
 * 공정 하나(전·후처리 · Ni 도금 #1 …)를 추가하거나 고치는 창.
 * 공정 · 도금조는 묶음 전체에, 약품(액용량 포함)은 표에서 한 줄씩. [저장]을 누르면 바뀐 것만 한꺼번에 보낸다.
 */
export function ProcessEditor({
  floor,
  line,
  lineItems,
  groupKey,
  onClose,
  onChanged,
}: {
  floor: LiquidFloor
  line: ProductionLine
  /** 라인의 모든 항목 (같은 공정이 겹치는지 보려고) */
  lineItems: LiquidItem[]
  /** 고칠 묶음의 키('Ni|1#'). 없으면 새 공정 추가. */
  groupKey?: string
  onClose: () => void
  onChanged: () => void
}) {
  const groupItems = groupKey
    ? lineItems.filter((item) => keyOf(item.process, splitName(item.name).tank) === groupKey).sort((a, b) => a.order - b.order)
    : []
  const first = groupItems[0]
  const startProcess = first?.process ?? 'Ni'
  const startTank = first ? splitName(first.name).tank : ''

  const [process, setProcess] = useState(startProcess)
  const [custom, setCustom] = useState(!PROCESSES.some((option) => option.value === startProcess))
  const [tank, setTank] = useState(startTank)
  const [rows, setRows] = useState<Row[]>(() =>
    groupItems.length
      ? groupItems.map((item) => ({
          item,
          rowKey: item.id,
          name: splitName(item.name).base,
          unit: item.unit,
          min: text(item.min),
          max: text(item.max),
          target: text(item.target),
          volume: text(item.volume),
        }))
      : [blankRow(), blankRow(), blankRow()],
  )
  const [busy, setBusy] = useState(false)

  const title = (() => {
    const base = !process ? '전·후처리' : ['Ni', 'Sn', 'Ag', 'Au'].includes(process) ? `${process} 도금` : process
    return [base, tank.replace(/^(\d+)#$/, '#$1')].filter(Boolean).join(' ')
  })()
  // 다른 묶음과 공정·도금조가 같으면 기록시트에서 한 묶음으로 합쳐진다.
  const clash = lineItems.some(
    (item) => keyOf(item.process, splitName(item.name).tank) === keyOf(process.trim(), tank) && keyOf(item.process, splitName(item.name).tank) !== groupKey,
  )

  const setRow = (rowKey: string, patch: Partial<Row>) =>
    setRows((current) => current.map((row) => (row.rowKey === rowKey ? { ...row, ...patch } : row)))

  const save = async () => {
    const filled = rows.filter((row) => row.item || row.name.trim() || row.min || row.max || row.target || row.volume)
    const removed = groupItems.filter((item) => !rows.some((row) => row.item?.id === item.id))
    if (custom && !process.trim()) return toast.error('공정 이름을 입력해 주세요.')
    if (clash) return toast.error(`이 라인에 이미 '${title}' 이(가) 있습니다. 도금조 번호를 바꿔 주세요.`)
    if (filled.some((row) => !row.name.trim())) return toast.error('약품명이 빈 줄이 있습니다. 약품명을 넣거나 줄을 지워 주세요.')
    if (!filled.length && !removed.length) return toast.error('약품을 한 개 이상 입력해 주세요.')
    for (const row of filled) {
      const [min, max] = [toNumberOrNull(row.min), toNumberOrNull(row.max)]
      if (min !== null && max !== null && min > max) return toast.error(`${row.name}: 관리범위 하한이 상한보다 큽니다.`)
      if ((toNumberOrNull(row.volume) ?? 0) < 0) return toast.error(`${row.name}: 액용량은 0 이상이어야 합니다.`)
    }
    if (removed.length) {
      const ok = await confirmModal({
        title: `약품 ${removed.length}개를 삭제할까요?`,
        description: `${removed.map((item) => splitName(item.name).base).join(', ')} · 이미 입력한 측정값은 화면에 보이지 않게 됩니다.`,
        confirmLabel: '삭제하고 저장',
        destructive: true,
      })
      if (!ok) return
    }

    setBusy(true)
    let done = 0
    try {
      const send = (method: 'POST' | 'PATCH' | 'DELETE', body: object) =>
        apiRequest(API, { method, headers: JSON_HEADERS, body: JSON.stringify(body) }, '저장하지 못했습니다.')
      for (const item of removed) {
        await send('DELETE', { id: item.id })
        done += 1
      }
      for (const row of filled) {
        const fields = {
          process: process.trim(),
          name: tank ? `${row.name.trim()} (${tank})` : row.name.trim(),
          unit: row.unit,
          min: row.min,
          max: row.max,
          target: row.target,
          volume: row.volume,
        }
        if (!row.item) {
          await send('POST', { floor, lineNo: line.no, ...fields })
          done += 1
          continue
        }
        const before = row.item
        const same =
          before.process === fields.process &&
          before.name === fields.name &&
          before.unit === fields.unit &&
          text(before.min) === row.min &&
          text(before.max) === row.max &&
          text(before.target) === row.target &&
          text(before.volume) === row.volume
        if (same) continue
        await send('PATCH', { id: before.id, ...fields })
        done += 1
      }
      toast.success(groupKey ? `'${title}' 을(를) 저장했습니다.` : `'${title}' 공정을 추가했습니다.`)
      onChanged()
      onClose()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '저장하지 못했습니다.')
      if (done) onChanged()
    } finally {
      setBusy(false)
    }
  }

  const removeGroup = async () => {
    const ok = await confirmModal({
      title: `'${title}' 공정을 통째로 삭제할까요?`,
      description: `약품 ${groupItems.length}개가 모두 지워집니다. 이미 입력한 측정값은 화면에 보이지 않게 됩니다.`,
      confirmLabel: '공정 삭제',
      destructive: true,
    })
    if (!ok) return
    setBusy(true)
    try {
      for (const item of groupItems) {
        await apiRequest(API, { method: 'DELETE', headers: JSON_HEADERS, body: JSON.stringify({ id: item.id }) }, '삭제하지 못했습니다.')
      }
      toast.success(`'${title}' 공정을 삭제했습니다.`)
      onClose()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '삭제하지 못했습니다.')
    } finally {
      setBusy(false)
      onChanged()
    }
  }

  const pill = (active: boolean) =>
    cn(
      'h-9 rounded-lg border px-3.5 text-sm font-semibold transition-colors',
      active
        ? 'border-slate-800 bg-slate-800 text-white dark:border-slate-100 dark:bg-slate-100 dark:text-slate-900'
        : 'bg-(--color-card) text-muted-foreground hover:border-slate-400 hover:text-foreground', // bg-card 를 쓰면 전역 카드 규칙(globals.css)에 걸려 모서리·그림자가 바뀐다
    )
  const step = (no: number, label: string, hint?: string) => (
    <p className="mb-2 flex items-baseline gap-2 text-sm font-bold">
      <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-blue-600 text-[11px] text-white">{no}</span>
      {label}
      {hint && <span className="text-xs font-normal text-muted-foreground">{hint}</span>}
    </p>
  )
  const cellInput = 'h-9 px-2 text-center text-sm tabular-nums'

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle className="text-xl font-extrabold">{groupKey ? `${title} 수정` : '공정 추가'}</DialogTitle>
          <DialogDescription>
            {floor}층 · {lineTitle(floor, line)}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5">
          <section>
            {step(1, '공정')}
            <div className="flex flex-wrap gap-1.5">
              {PROCESSES.map((option) => (
                <button
                  key={option.value || 'none'}
                  type="button"
                  aria-pressed={!custom && process === option.value}
                  className={pill(!custom && process === option.value)}
                  onClick={() => {
                    setCustom(false)
                    setProcess(option.value)
                  }}
                >
                  {option.label}
                </button>
              ))}
              <button
                type="button"
                aria-pressed={custom}
                className={pill(custom)}
                onClick={() => {
                  if (!custom) setProcess('')
                  setCustom(true)
                }}
              >
                직접 입력
              </button>
            </div>
            {custom && (
              <Input
                autoFocus
                value={process}
                maxLength={20}
                onChange={(event) => setProcess(event.target.value)}
                placeholder="예: Cu 도금, 무전해 Ni"
                className="mt-2 h-9 max-w-xs"
              />
            )}
          </section>

          <section>
            <div>
              {step(2, '도금조 번호', '같은 공정이 여러 조면 번호를 나눕니다')}
              <div className="flex flex-wrap gap-1.5">
                {[...new Set([...TANKS, tank])].map((value) => (
                  <button key={value || 'none'} type="button" aria-pressed={tank === value} className={pill(tank === value)} onClick={() => setTank(value)}>
                    {value ? value.replace(/^(\d+)#$/, '#$1') : '없음'}
                  </button>
                ))}
              </div>
            </div>
          </section>
          {clash && (
            <p className="rounded-lg bg-red-50 px-3 py-2 text-sm font-semibold text-red-700 dark:bg-red-950/30 dark:text-red-300">
              이 라인에 이미 &apos;{title}&apos; 이(가) 있습니다. 도금조 번호를 바꿔 주세요.
            </p>
          )}

          <section>
            {step(3, '약품', '보충기준을 비워 두면 관리범위 중간값으로 계산합니다')}
            <div className="overflow-x-auto rounded-xl border">
              <table className="w-full min-w-[720px] text-sm">
                <thead className="bg-muted/60 text-xs font-bold text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2 text-left">약품명</th>
                    <th className="w-24 px-1 py-2">단위</th>
                    <th className="w-48 px-1 py-2">관리범위 (하한 ~ 상한)</th>
                    <th className="w-24 px-1 py-2">보충기준</th>
                    <th className="w-24 px-1 py-2">액용량 (L)</th>
                    <th className="w-10" />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.rowKey} className="border-t">
                      <td className="px-2 py-1.5">
                        <Input
                          aria-label="약품명"
                          value={row.name}
                          maxLength={30}
                          onChange={(event) => setRow(row.rowKey, { name: event.target.value })}
                          placeholder="예: 염화니켈"
                          className="h-9 text-sm font-semibold"
                        />
                      </td>
                      <td className="px-1 py-1.5">
                        <select
                          aria-label="단위"
                          value={row.unit}
                          onChange={(event) => setRow(row.rowKey, { unit: event.target.value })}
                          className="h-9 w-full rounded-md border bg-background px-1.5 text-sm"
                        >
                          {[...new Set([...UNITS, row.unit])].map((unit) => (
                            <option key={unit || 'none'} value={unit}>
                              {unit || '없음 (pH 등)'}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-1 py-1.5">
                        <span className="flex items-center gap-1">
                          <Input aria-label="관리범위 하한" type="number" step="any" value={row.min} onChange={(event) => setRow(row.rowKey, { min: event.target.value })} placeholder="하한" className={cellInput} />
                          <span className="text-muted-foreground">~</span>
                          <Input aria-label="관리범위 상한" type="number" step="any" value={row.max} onChange={(event) => setRow(row.rowKey, { max: event.target.value })} placeholder="상한" className={cellInput} />
                        </span>
                      </td>
                      <td className="px-1 py-1.5">
                        <Input
                          aria-label="보충기준"
                          type="number"
                          step="any"
                          value={row.target}
                          onChange={(event) => setRow(row.rowKey, { target: event.target.value })}
                          placeholder={defaultTarget(row) || '중간값'}
                          className={cn(cellInput, 'placeholder:text-muted-foreground/70')}
                        />
                      </td>
                      <td className="px-1 py-1.5">
                        <Input
                          aria-label="액용량"
                          type="number"
                          min="0"
                          step="any"
                          value={row.volume}
                          onChange={(event) => setRow(row.rowKey, { volume: event.target.value })}
                          placeholder="예: 800"
                          className={cellInput}
                        />
                      </td>
                      <td className="px-1 py-1.5 text-center">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-muted-foreground hover:text-destructive"
                          aria-label={`${row.name || '빈 줄'} 지우기`}
                          onClick={() => setRows((current) => current.filter((other) => other.rowKey !== row.rowKey))}
                        >
                          <X className="h-4 w-4" />
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <button
                type="button"
                onClick={() => setRows((current) => [...current, blankRow(current.at(-1))])}
                className="flex w-full items-center justify-center gap-1.5 border-t border-dashed py-2.5 text-sm font-bold text-blue-700 hover:bg-blue-50 dark:text-blue-300 dark:hover:bg-blue-950/30"
              >
                <Plus className="h-4 w-4" />
                약품 줄 추가
              </button>
            </div>
          </section>
        </div>

        <div className="flex items-center justify-between gap-2 border-t pt-4">
          {groupKey ? (
            <Button type="button" variant="ghost" className="text-muted-foreground hover:text-destructive" disabled={busy} onClick={() => void removeGroup()}>
              <Trash2 className="mr-1.5 h-4 w-4" />
              공정 삭제
            </Button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <Button type="button" variant="outline" disabled={busy} onClick={onClose}>
              취소
            </Button>
            <Button type="button" className="min-w-24" disabled={busy || clash} onClick={() => void save()}>
              {busy ? '저장 중...' : groupKey ? '저장' : '추가'}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
