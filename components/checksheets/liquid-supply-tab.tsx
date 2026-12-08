'use client'

import { useEffect, useState } from 'react'
import { Pencil, Plus, X } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger } from '@/components/ui/select'
import { JSON_HEADERS, apiRequest } from '@/lib/auth-client'
import { lineTitle, splitTank, type LiquidChemical, type LiquidFloor, type LiquidItem, type LiquidSupply } from '@/lib/liquid-analysis'
import type { ProductionLine } from '@/lib/production-lines'
import { cn } from '@/lib/utils'

const API = '/api/liquid-analysis'

/** 라인별 약품 탭: 분석 항목(조)마다 보충에 쓰는 약품. 기본 약품을 원액 그대로 쓰거나 비율대로 섞어 쓴다. */
export function LiquidSupplyTab({ floor, lines, process, items, canEdit, onChanged }: {
  floor: LiquidFloor
  lines: ProductionLine[]
  process: string
  items: LiquidItem[]
  /** 편집자 이상 */
  canEdit: boolean
  onChanged: () => void
}) {
  const [chemicals, setChemicals] = useState<LiquidChemical[] | null>(null)
  useEffect(() => {
    let cancelled = false
    apiRequest<{ chemicals: LiquidChemical[] }>(`${API}/chemicals`, { cache: 'no-store' }, '약품을 불러오지 못했습니다.')
      .then((data) => {
        if (!cancelled) setChemicals(data.chemicals)
      })
      .catch((error: Error) => toast.error(error.message))
    return () => {
      cancelled = true
    }
  }, [])
  const [picked, setPicked] = useState<number | null>(null)
  const [editing, setEditing] = useState<LiquidItem | null>(null)

  if (!chemicals) return <p className="py-16 text-center text-sm text-muted-foreground">불러오는 중...</p>

  const shown = items.filter((item) => !process || item.process === process)
  const line = lines.find((entry) => entry.no === picked) ?? lines[0]
  const missingOf = (no: number) => shown.filter((item) => item.lineNo === no && !item.supply?.length).length
  const nameOf = (id: string) => chemicals.find((chemical) => chemical.id === id)?.name ?? '삭제된 약품'
  const rows = line ? shown.filter((item) => item.lineNo === line.no) : []

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border bg-card px-5 py-3 shadow-sm">
        <p className="text-sm text-muted-foreground">
          분석 항목마다 보충에 쓰는 약품을 정합니다. 약품은 <b className="text-foreground">약품 관리</b>에 등록한 기본 약품에서 고릅니다.
        </p>
      </div>

      {/* 라인 고르기: 약품을 정하지 않은 항목이 있으면 주황 숫자 */}
      <div role="tablist" aria-label="라인 선택" className="flex flex-wrap gap-1.5">
        {lines.map((entry) => {
          const active = entry.no === line?.no
          const missing = missingOf(entry.no)
          return (
            <button
              key={entry.no}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setPicked(entry.no)}
              className={cn(
                'inline-flex h-9 items-center gap-1.5 rounded-lg border px-3.5 text-sm font-semibold transition-colors',
                active
                  ? 'border-slate-800 bg-slate-800 text-white dark:border-slate-100 dark:bg-slate-100 dark:text-slate-900'
                  : 'bg-(--color-card) text-muted-foreground hover:border-slate-400 hover:text-foreground', // bg-card 는 전역 카드 규칙(globals.css)에 걸린다
              )}
            >
              {lineTitle(floor, entry)}
              {missing > 0 && (
                <span title="약품 미지정 항목" className="rounded-full bg-amber-400 px-1.5 text-[11px] font-bold leading-4 text-amber-950 tabular-nums">{missing}</span>
              )}
            </button>
          )
        })}
      </div>

      {line && (
        <article className="overflow-hidden rounded-2xl border bg-card shadow-sm">
          <header className="flex items-baseline gap-2.5 border-b-2 border-slate-800 px-5 py-2.5 dark:border-slate-300">
            <h3 className="text-lg font-extrabold tracking-tight">{lineTitle(floor, line)}</h3>
            <span className="text-sm text-muted-foreground tabular-nums">
              {rows.length}개 항목{missingOf(line.no) > 0 && ` · 미지정 ${missingOf(line.no)}개`}
            </span>
          </header>
          {rows.length === 0 ? (
            <p className="px-5 py-8 text-center text-sm text-muted-foreground">등록된 분석 항목이 없습니다. 기준정보에서 항목을 추가해 주세요.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] table-fixed text-sm">
                <colgroup>
                  {['12%', '28%', '54%', '6%'].map((width, index) => (
                    <col key={index} style={{ width }} />
                  ))}
                </colgroup>
                <thead className="bg-muted/50 text-xs font-semibold text-muted-foreground">
                  <tr>
                    <th className="px-4 py-2 text-left">공정</th>
                    <th className="px-3 py-2 text-left">분석 항목</th>
                    <th className="px-3 py-2 text-left">보충 약품</th>
                    <th className="px-2 py-2"><span className="sr-only">수정</span></th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {rows.map((item) => {
                    const tank = splitTank(item.name)
                    return (
                      <tr
                        key={item.id}
                        onClick={canEdit ? () => setEditing(item) : undefined}
                        className={cn('group align-middle transition-colors hover:bg-muted/40', canEdit && 'cursor-pointer')}
                      >
                        <td className="px-4 py-2.5 font-semibold text-muted-foreground">{item.process || '-'}</td>
                        <td className="px-3 py-2.5">
                          <span className="font-bold">{tank.name}</span>
                          {tank.tank && <span className="ml-1.5 text-xs text-muted-foreground">{tank.tank}</span>}
                        </td>
                        <td className="px-3 py-2.5">
                          <SupplyText supply={item.supply ?? []} nameOf={nameOf} />
                        </td>
                        <td className="px-2 py-2.5 text-center">
                          {canEdit && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 text-muted-foreground opacity-60 group-hover:opacity-100"
                              aria-label={`${item.name} 보충 약품 수정`}
                              onClick={(event) => {
                                event.stopPropagation()
                                setEditing(item)
                              }}
                            >
                              <Pencil className="h-4 w-4" />
                            </Button>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </article>
      )}

      {editing && (
        <SupplyDialog
          title={`${lineTitle(floor, line)} · ${[editing.process, editing.name].filter(Boolean).join(' ')}`}
          item={editing}
          chemicals={chemicals}
          onClose={() => setEditing(null)}
          onSaved={onChanged}
        />
      )}
    </section>
  )
}

/** 표의 보충 약품 칸: 원액이면 약품 하나, 혼합이면 약품마다 비율과 %. */
function SupplyText({ supply, nameOf }: { supply: LiquidSupply[]; nameOf: (id: string) => string }) {
  if (!supply.length) return <span className="text-xs font-semibold text-amber-700 dark:text-amber-400">미지정</span>
  if (supply.length === 1) {
    return (
      <span className="inline-flex items-center gap-2">
        <Kind mix={false} />
        <b>{nameOf(supply[0].chemicalId)}</b>
      </span>
    )
  }
  const total = supply.reduce((sum, part) => sum + part.ratio, 0)
  return (
    <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1">
      <Kind mix />
      {supply.map((part, index) => (
        <span key={part.chemicalId} className="inline-flex items-center gap-1 whitespace-nowrap">
          {index > 0 && <span className="text-muted-foreground">+</span>}
          <b>{nameOf(part.chemicalId)}</b>
          <span className="rounded bg-muted px-1.5 text-xs tabular-nums text-muted-foreground">
            {part.ratio} · {Math.round((part.ratio / total) * 100)}%
          </span>
        </span>
      ))}
    </span>
  )
}

function Kind({ mix }: { mix: boolean }) {
  return (
    <span
      className={cn(
        'rounded-md px-1.5 py-0.5 text-[11px] font-semibold',
        mix ? 'bg-violet-100 text-violet-800 dark:bg-violet-950/50 dark:text-violet-300' : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200',
      )}
    >
      {mix ? '혼합' : '원액'}
    </span>
  )
}

type Mode = 'none' | 'single' | 'mix'

/** 보충 약품 정하기: 미지정 / 원액 그대로 / 혼합(약품과 비율) */
function SupplyDialog({ title, item, chemicals, onClose, onSaved }: {
  title: string
  item: LiquidItem
  chemicals: LiquidChemical[]
  onClose: () => void
  onSaved: () => void
}) {
  const initial = item.supply ?? []
  const [mode, setMode] = useState<Mode>(initial.length > 1 ? 'mix' : 'single')
  const [single, setSingle] = useState(initial.length === 1 ? initial[0].chemicalId : '')
  // 비율은 입력 글자 그대로 들고 있다가 저장할 때 숫자로 바꾼다.
  const [parts, setParts] = useState(() =>
    initial.length > 1 ? initial.map((part) => ({ chemicalId: part.chemicalId, ratio: String(part.ratio) })) : [{ chemicalId: '', ratio: '1' }, { chemicalId: '', ratio: '1' }],
  )
  const [busy, setBusy] = useState(false)
  const total = parts.reduce((sum, part) => sum + (Number(part.ratio) || 0), 0)

  const save = async () => {
    let supply: LiquidSupply[] = []
    if (mode === 'single') {
      if (!single) return toast.error('약품을 골라 주세요.')
      supply = [{ chemicalId: single, ratio: 1 }]
    }
    if (mode === 'mix') {
      if (parts.some((part) => !part.chemicalId || !(Number(part.ratio) > 0))) return toast.error('약품을 모두 고르고, 비율은 0보다 크게 넣어 주세요.')
      supply = parts.map((part) => ({ chemicalId: part.chemicalId, ratio: Number(part.ratio) }))
    }
    setBusy(true)
    try {
      await apiRequest(`${API}/supply`, { method: 'PUT', headers: JSON_HEADERS, body: JSON.stringify({ id: item.id, supply }) }, '저장하지 못했습니다.')
      toast.success('보충 약품을 저장했습니다.')
      onSaved()
      onClose()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '저장하지 못했습니다.')
      setBusy(false)
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-xl font-extrabold">보충 약품</DialogTitle>
          <DialogDescription>{title}</DialogDescription>
        </DialogHeader>

        <div className="flex gap-1.5">
          {([
            ['single', '원액'],
            ['mix', '혼합'],
            ['none', '미지정'],
          ] as const).map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={mode === value}
              onClick={() => setMode(value)}
              className={cn('rounded-full border px-3.5 py-1.5 text-sm', mode === value ? 'border-foreground bg-foreground font-semibold text-background' : 'text-muted-foreground hover:text-foreground')}
            >
              {label}
            </button>
          ))}
        </div>

        {chemicals.length === 0 && <p className="text-sm text-amber-700 dark:text-amber-400">약품 관리에 등록된 약품이 없습니다. 먼저 약품을 등록해 주세요.</p>}

        {mode === 'single' && (
          <ChemicalSelect label="약품" value={single} chemicals={chemicals} onChange={setSingle} />
        )}

        {mode === 'mix' && (
          <div className="space-y-2 rounded-xl border bg-muted/30 p-3">
            <div className="flex items-center gap-2 px-0.5 text-xs font-semibold text-muted-foreground">
              <span className="flex-1">약품</span>
              <span className="w-20 text-center">비율</span>
              <span className="w-10 text-right">%</span>
              <span className="w-8" />
            </div>
            {parts.map((part, index) => (
              <div key={index} className="flex items-center gap-2">
                <div className="min-w-0 flex-1">
                  <ChemicalSelect
                    label={`약품 ${index + 1}`}
                    value={part.chemicalId}
                    chemicals={chemicals.filter((chemical) => chemical.id === part.chemicalId || !parts.some((other) => other.chemicalId === chemical.id))}
                    onChange={(chemicalId) => setParts(parts.map((other, i) => (i === index ? { ...other, chemicalId } : other)))}
                  />
                </div>
                <Input
                  type="number"
                  min="0"
                  step="any"
                  aria-label={`약품 ${index + 1} 비율`}
                  value={part.ratio}
                  onChange={(event) => setParts(parts.map((other, i) => (i === index ? { ...other, ratio: event.target.value } : other)))}
                  className="h-9 w-20 text-center tabular-nums"
                />
                <span className="w-10 text-right text-xs tabular-nums text-muted-foreground">{total > 0 ? `${Math.round(((Number(part.ratio) || 0) / total) * 100)}%` : ''}</span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 text-muted-foreground hover:text-destructive"
                  aria-label="약품 빼기"
                  disabled={parts.length <= 2}
                  onClick={() => setParts(parts.filter((_, i) => i !== index))}
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
            ))}
            <button
              type="button"
              onClick={() => setParts([...parts, { chemicalId: '', ratio: '1' }])}
              className="flex items-center gap-1 text-xs font-semibold text-blue-700 hover:underline dark:text-blue-300"
            >
              <Plus className="h-3.5 w-3.5" />
              약품 추가
            </button>
          </div>
        )}

        {mode === 'none' && <p className="text-sm text-muted-foreground">이 항목의 보충 약품을 비워 둡니다.</p>}

        <div className="flex justify-end border-t pt-3">
          <Button type="button" className="h-10 min-w-28" disabled={busy} onClick={() => void save()}>
            {busy ? '저장 중...' : '저장'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}

function ChemicalSelect({ label, value, chemicals, onChange }: { label: string; value: string; chemicals: LiquidChemical[]; onChange: (id: string) => void }) {
  const current = chemicals.find((chemical) => chemical.id === value)
  return (
    <Select value={value || null} onValueChange={(next) => onChange(next ? String(next) : '')}>
      <SelectTrigger aria-label={label} className="h-9 w-full bg-background px-3">
        <span className={cn('truncate', current ? 'font-semibold' : 'text-muted-foreground')}>{current?.name ?? '약품 고르기'}</span>
      </SelectTrigger>
      <SelectContent className="max-h-72">
        <SelectGroup>
          {chemicals.map((chemical) => (
            <SelectItem key={chemical.id} value={chemical.id} className="py-2">
              <span className="font-semibold">{chemical.name}</span>
              {chemical.spec && <span className="ml-1.5 text-xs text-muted-foreground">{chemical.spec}</span>}
            </SelectItem>
          ))}
        </SelectGroup>
      </SelectContent>
    </Select>
  )
}
