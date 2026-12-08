'use client'

import { useState } from 'react'
import { ChevronDown, CircleHelp, Download, Pencil, Plus, Trash2, TriangleAlert } from 'lucide-react'
import { toast } from 'sonner'
import { confirmModal } from '@/components/shared/confirm-modal'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { JSON_HEADERS, apiRequest } from '@/lib/auth-client'
import { lineTitle, midOf, rangeLabel, refillTarget, toNumberOrNull, type LiquidFloor, type LiquidItem } from '@/lib/liquid-analysis'
import type { ProductionLine } from '@/lib/production-lines'
import { cn } from '@/lib/utils'

const API = '/api/liquid-analysis'

const PROCESS_TONE: Record<string, string> = {
  Ni: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300',
  'Ni S/T': 'bg-teal-100 text-teal-800 dark:bg-teal-950/50 dark:text-teal-300',
  Sn: 'bg-sky-100 text-sky-800 dark:bg-sky-950/50 dark:text-sky-300',
  Ag: 'bg-violet-100 text-violet-800 dark:bg-violet-950/50 dark:text-violet-300',
  Au: 'bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300',
}

/** 대화상자에서 보여 줄 것: 라인 전체, 새 항목만, 또는 항목 하나. */
type Editing = { line: ProductionLine; only: 'new' | string }

/** 기준정보 탭: 층의 라인별 분석 항목과 관리범위·보충기준·액용량. 고치는 것은 관리자만. */
export function LiquidStandardTab({
  floor,
  lines,
  process,
  items,
  canManage,
  onChanged,
}: {
  floor: LiquidFloor
  lines: ProductionLine[]
  process: string
  items: LiquidItem[]
  canManage: boolean
  onChanged: () => void
}) {
  const [editing, setEditing] = useState<Editing | null>(null)
  const [reviewOnly, setReviewOnly] = useState(false)
  const [importing, setImporting] = useState(false)
  const shown = items.filter((item) => !process || item.process === process)
  const reviewCount = shown.filter((item) => item.note).length
  // 한 번에 한 라인만 보여 준다. 고른 라인이 없어졌으면 첫 라인.
  const [picked, setPicked] = useState<number | null>(null)
  const line = lines.find((entry) => entry.no === picked) ?? lines[0]
  const countOf = (no: number, onlyNotes = false) => shown.filter((item) => item.lineNo === no && (!onlyNotes || item.note)).length

  const importPresets = async () => {
    const ok = await confirmModal({
      title: '액보충기준서 기준을 불러올까요?',
      description: '1~3층에서 항목이 하나도 없는 라인에만 채웁니다. 이미 항목이 있는 라인은 바꾸지 않습니다.',
      confirmLabel: '불러오기',
    })
    if (!ok) return
    setImporting(true)
    try {
      const result = await apiRequest<{ lines: number; count: number }>(
        `${API}/items/import`,
        { method: 'POST', headers: JSON_HEADERS },
        '기준을 불러오지 못했습니다.',
      )
      toast.success(result.count ? `${result.lines}개 라인에 ${result.count}개 항목을 넣었습니다.` : '채울 빈 라인이 없습니다.')
      onChanged()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '기준을 불러오지 못했습니다.')
    } finally {
      setImporting(false)
    }
  }

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border bg-card px-5 py-3 shadow-sm">
        <p className="text-sm text-muted-foreground">
          {floor}층 항목 <b className="text-lg font-extrabold text-foreground tabular-nums">{shown.length}</b>개
        </p>
        <button
          type="button"
          aria-pressed={reviewOnly}
          onClick={() => setReviewOnly((value) => !value)}
          disabled={!reviewCount && !reviewOnly}
          className={cn(
            'inline-flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-sm font-semibold transition-colors disabled:opacity-50',
            reviewOnly
              ? 'border-amber-500 bg-amber-500 text-white'
              : 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-300',
          )}
        >
          <TriangleAlert className="h-4 w-4" />
          확인 필요 {reviewCount}건{reviewOnly ? ' 만 보는 중' : ''}
        </button>
        {canManage && (
          <Button type="button" variant="outline" className="ml-auto" disabled={importing} onClick={() => void importPresets()}>
            <Download className="mr-2 h-4 w-4" />
            {importing ? '불러오는 중...' : '액보충기준서 불러오기 (빈 라인만)'}
          </Button>
        )}
      </div>

      {/* 라인 고르기: 라인마다 항목 수, 확인 필요가 있으면 주황 숫자 */}
      <div role="tablist" aria-label="라인 선택" className="flex flex-wrap gap-1.5">
        {lines.map((entry) => {
          const active = entry.no === line?.no
          const notes = countOf(entry.no, true)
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
                  : 'bg-(--color-card) text-muted-foreground hover:border-slate-400 hover:text-foreground', // bg-card 를 쓰면 전역 카드 규칙(globals.css)에 걸려 모서리·그림자가 바뀐다
              )}
            >
              {lineTitle(floor, entry)}
              <span className={cn('text-xs font-normal tabular-nums', active ? 'opacity-80' : 'text-muted-foreground')}>{countOf(entry.no)}</span>
              {notes > 0 && (
                <span className="rounded-full bg-amber-400 px-1.5 text-[11px] font-bold leading-4 text-amber-950 tabular-nums">{notes}</span>
              )}
            </button>
          )
        })}
      </div>

      {line && (() => {
        const rows = shown.filter((item) => item.lineNo === line.no && (!reviewOnly || item.note))
        return (
          <article className="overflow-hidden rounded-2xl border bg-card shadow-sm">
            <header className="flex items-center justify-between gap-3 border-b-2 border-slate-800 px-5 py-2.5 dark:border-slate-300">
              <div className="flex items-baseline gap-2.5">
                <h3 className="text-lg font-extrabold tracking-tight">{lineTitle(floor, line)}</h3>
                <span className="text-sm text-muted-foreground tabular-nums">{rows.length}개 항목</span>
              </div>
              {canManage && (
                <Button type="button" variant="outline" size="sm" onClick={() => setEditing({ line, only: 'new' })}>
                  <Plus className="mr-1 h-3.5 w-3.5" />
                  항목 추가
                </Button>
              )}
            </header>
            {rows.length === 0 ? (
              <p className="px-5 py-8 text-center text-sm text-muted-foreground">
                {reviewOnly ? '이 라인에는 확인 필요 항목이 없습니다.' : '등록된 분석 항목이 없습니다.'}
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[760px] table-fixed text-sm">
                  <colgroup>
                    {['12%', '36%', '17%', '19%', '10%', '6%'].map((width, index) => (
                      <col key={index} style={{ width }} />
                    ))}
                  </colgroup>
                  <thead className="bg-muted/50 text-xs font-semibold text-muted-foreground">
                    <tr>
                      <th className="px-4 py-1.5 text-left">공정</th>
                      <th className="px-3 py-1.5 text-left">약품명</th>
                      <th className="px-3 py-1.5 text-center">관리범위</th>
                      <th className="px-3 py-1.5 text-center">
                        <span className="inline-flex items-center gap-1">
                          보충기준
                          {/* 마우스를 올리거나 키보드로 고르면 바로 아래에 설명이 뜬다. */}
                          <span tabIndex={0} aria-label="보충기준 설명" className="group/help relative cursor-help rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring">
                            <CircleHelp className="h-3.5 w-3.5" />
                            <span
                              role="tooltip"
                              className="pointer-events-none absolute left-1/2 top-full z-20 mt-1.5 hidden w-max max-w-56 -translate-x-1/2 rounded-md bg-slate-900 px-2.5 py-1.5 text-left text-xs font-medium normal-case text-white shadow-lg group-hover/help:block group-focus-visible/help:block dark:bg-slate-100 dark:text-slate-900"
                            >
                              직접 넣지 않은 항목은 관리범위 중간값을 씁니다.
                            </span>
                          </span>
                        </span>
                      </th>
                      <th className="px-3 py-1.5 text-right">액용량(L)</th>
                      <th className="px-2 py-1.5"><span className="sr-only">수정</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((item, index) => {
                      // 같은 공정·도금조가 이어지면 공정 칸을 합치고, 묶음이 바뀌는 곳에 진한 선을 긋는다.
                      const groupOf = (other: LiquidItem) => `${other.process}|${other.name.match(/\(([^)]*)\)\s*$/)?.[1] ?? ''}`
                      const startsGroup = index === 0 || groupOf(rows[index - 1]) !== groupOf(item)
                      let span = 1
                      while (startsGroup && index + span < rows.length && groupOf(rows[index + span]) === groupOf(item)) span += 1
                      return (
                        <tr
                          key={item.id}
                          className={cn('align-middle hover:bg-muted/30', startsGroup ? index > 0 && 'border-t-2 border-slate-300 dark:border-slate-600' : 'border-t')}
                        >
                          {startsGroup && (
                            <td rowSpan={span} className="border-r bg-muted/20 px-4 py-1.5 align-middle">
                              {item.process ? (
                                <span className={cn('inline-block rounded-md px-2 py-0.5 text-xs font-bold', PROCESS_TONE[item.process] ?? 'bg-muted')}>
                                  {item.process}
                                </span>
                              ) : (
                                <span className="text-xs text-muted-foreground">전·후처리</span>
                              )}
                            </td>
                          )}
                          <td className="px-3 py-1.5">
                            <p className="truncate font-semibold">
                              {item.name}
                              {item.unit && <span className="ml-1.5 text-xs font-normal text-muted-foreground">{item.unit}</span>}
                            </p>
                            {item.note && (
                              <p className="mt-0.5 flex items-start gap-1 text-xs text-amber-700 dark:text-amber-400">
                                <TriangleAlert className="mt-px h-3 w-3 shrink-0" />
                                {item.note}
                              </p>
                            )}
                          </td>
                          <td className="px-3 py-1.5 text-center font-bold tabular-nums">{rangeLabel(item) || '-'}</td>
                          <td className="px-3 py-1.5 text-center tabular-nums">
                            <RefillCell item={item} />
                          </td>
                          <td className="px-3 py-1.5 text-right tabular-nums">{item.volume ?? '-'}</td>
                          <td className="px-2 py-1 text-center">
                            {canManage && (
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7"
                                aria-label={`${item.name} 수정`}
                                onClick={() => setEditing({ line, only: item.id })}
                              >
                                <Pencil className="h-3.5 w-3.5" />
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
        )
      })()}
      {editing && (
        <ItemManager
          floor={floor}
          line={editing.line}
          only={editing.only}
          items={items.filter((item) => item.lineNo === editing.line.no)}
          onClose={() => setEditing(null)}
          onChanged={onChanged}
        />
      )}
    </section>
  )
}

/** 보충기준 칸: 기록시트와 같은 값. (직접 넣지 않았으면 관리범위 중간값, 설명은 표 머리의 ? 에) */
function RefillCell({ item }: { item: LiquidItem }) {
  const target = refillTarget(item)
  if (target === null) return <span className="text-muted-foreground">-</span>
  return <span className="font-semibold tabular-nums">{target}</span>
}

/** 기록시트의 공정·도금조 묶음('Ni 도금 #1'). 새 항목은 이 공정·액용량으로 시작하고 약품명 뒤에 (1#) 을 붙인다. */
export type ItemGroup = { title: string; process: string; tank: string; volume: number | null }

type ItemForm = Record<
  'process' | 'name' | 'unit' | 'min' | 'max' | 'target' | 'volume',
  string
>

function itemToForm(item?: LiquidItem): ItemForm {
  const text = (value: number | null | undefined) => (value == null ? '' : String(value))
  return {
    process: item?.process ?? '',
    name: item?.name ?? '',
    unit: item?.unit ?? 'g/L',
    min: text(item?.min),
    max: text(item?.max),
    target: text(item?.target),
    volume: text(item?.volume),
  }
}

const LIST_GRID = 'grid grid-cols-[4.5rem_1fr_8rem_1.5rem] items-center gap-3 px-4 sm:grid-cols-[5rem_1fr_10rem_8rem_5rem_1.5rem]'

/** 라인의 분석 항목(공정·약품명·기준·액용량)을 추가·수정·삭제한다. */
export function ItemManager({
  floor,
  line,
  items,
  only,
  group,
  onClose,
  onChanged,
}: {
  floor: LiquidFloor
  line: ProductionLine
  items: LiquidItem[]
  /** 비우면 라인 전체 + 새 항목, 'new' 면 새 항목만, id 면 그 항목만 */
  only?: string
  /** 주면 그 묶음의 항목만 다룬다(items 도 그 묶음 것만 넘긴다). */
  group?: ItemGroup
  onClose: () => void
  onChanged: () => void
}) {
  // 라인 전체를 열면 목록만 보여 주고, 누른 항목 하나만 펼친다. ('new' 는 새 항목 칸)
  const [openId, setOpenId] = useState('')
  const row = (item?: LiquidItem) => (
    <ItemRow
      key={item ? JSON.stringify(item) : `new-${items.length}`}
      floor={floor}
      line={line}
      item={item}
      group={group}
      onChanged={onChanged}
      // 항목 하나만 열었으면 저장·삭제 뒤에 창을 닫는다.
      onDone={only && only !== 'new' ? onClose : undefined}
    />
  )
  const toggle = (id: string, className: string, children: React.ReactNode) => (
    <button
      type="button"
      aria-expanded={openId === id}
      onClick={() => setOpenId(openId === id ? '' : id)}
      className={cn(
        'w-full text-left text-sm outline-none transition-colors hover:bg-blue-50/60 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring dark:hover:bg-blue-950/20',
        openId === id && 'bg-blue-50 dark:bg-blue-950/30',
        className,
      )}
    >
      {children}
      <ChevronDown className={cn('h-4 w-4 justify-self-end text-muted-foreground transition-transform', openId === id && 'rotate-180')} />
    </button>
  )

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className={cn('max-h-[92vh] overflow-y-auto', only ? 'sm:max-w-2xl' : 'sm:max-w-4xl')}>
        <DialogHeader>
          <DialogTitle className="text-xl font-extrabold">
            {only === 'new' ? '항목 추가' : only ? '항목 수정' : '분석 항목 관리'}
          </DialogTitle>
          <DialogDescription>
            {floor}층 · {lineTitle(floor, line)}
            {group && ` · ${group.title}`}
            {!only && ` · 항목 ${items.length}개`}
            {!only && items.some((item) => item.note) && (
              <span className="ml-1 font-semibold text-amber-700 dark:text-amber-400">
                · 확인 필요 {items.filter((item) => item.note).length}개
              </span>
            )}
          </DialogDescription>
        </DialogHeader>
        {only === 'new' ? (
          row()
        ) : only ? (
          items.some((item) => item.id === only) ? (
            row(items.find((item) => item.id === only))
          ) : (
            <p className="py-6 text-center text-sm text-muted-foreground">삭제된 항목입니다. 창을 닫아 주세요.</p>
          )
        ) : (
          <div className="overflow-hidden rounded-xl border shadow-sm">
            <div className={cn(LIST_GRID, 'border-b-2 border-slate-800 bg-muted/60 py-2 text-xs font-bold text-muted-foreground dark:border-slate-300')}>
              <span>공정</span>
              <span>약품명</span>
              <span className="text-center">관리범위</span>
              <span className="hidden text-center sm:block">보충 기준</span>
              <span className="hidden text-right sm:block">액용량</span>
              <span />
            </div>
            {items.map((item, index) => (
              <div
                key={item.id}
                // 공정이 바뀌는 곳은 선을 진하게 해 묶음이 보이게 한다.
                className={cn(index > 0 && (items[index - 1].process === item.process ? 'border-t' : 'border-t-2 border-slate-300 dark:border-slate-600'))}
              >
                {toggle(item.id, cn(LIST_GRID, 'py-2.5'), (
                  <>
                    <span>
                      {item.process ? (
                        <span className={cn('inline-block whitespace-nowrap rounded-md px-2 py-0.5 text-xs font-bold', PROCESS_TONE[item.process] ?? 'bg-muted')}>
                          {item.process}
                        </span>
                      ) : (
                        <span className="px-2 text-muted-foreground">-</span>
                      )}
                    </span>
                    <span className="flex min-w-0 items-center gap-1.5">
                      <span className="truncate text-[15px] font-bold">{item.name}</span>
                      {item.note && (
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:bg-amber-950/40 dark:text-amber-300">
                          <TriangleAlert className="h-3 w-3" />
                          확인
                        </span>
                      )}
                    </span>
                    <span className="text-center font-semibold tabular-nums">
                      {rangeLabel(item) || '-'}
                      {item.unit && <span className="ml-1 text-xs font-normal text-muted-foreground">{item.unit}</span>}
                    </span>
                    <span className="hidden text-center sm:block">
                      <RefillCell item={item} />
                    </span>
                    <span className="hidden text-right tabular-nums text-muted-foreground sm:block">{item.volume ? `${item.volume} L` : '-'}</span>
                  </>
                ))}
                {openId === item.id && <div className="border-t bg-blue-50/40 p-3 dark:bg-blue-950/10">{row(item)}</div>}
              </div>
            ))}
            <div className="border-t-2 border-dashed">
              {toggle('new', 'flex items-center justify-between px-4 py-3', (
                <span className="flex items-center gap-1.5 font-bold text-blue-700 dark:text-blue-300">
                  <Plus className="h-4 w-4" />
                  새 항목 추가
                </span>
              ))}
              {openId === 'new' && <div className="border-t bg-blue-50/40 p-3 dark:bg-blue-950/10">{row()}</div>}
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}

const UNITS = ['g/L', 'ml/L', '']
const INPUT = 'h-9 text-sm tabular-nums'

/** 여러 개 중 하나를 고르는 알약 버튼 줄 */
function Choices({
  label,
  value,
  options,
  onChange,
}: {
  label: string
  value: string
  options: { value: string; label: string }[]
  onChange: (value: string) => void
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-1 rounded-xl bg-muted/50 p-1">
      {options.map((option) => (
        <button
          key={option.value || 'none'}
          type="button"
          role="radio"
          aria-checked={value === option.value}
          onClick={() => onChange(option.value)}
          className={cn(
            'h-8 flex-1 whitespace-nowrap rounded-lg px-3 text-sm font-semibold transition-colors',
            value === option.value
              ? 'bg-slate-800 text-white shadow-sm dark:bg-slate-100 dark:text-slate-900'
              : 'text-muted-foreground hover:bg-card hover:text-foreground',
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}

function Group({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <fieldset className="border-t pt-3 first:border-t-0 first:pt-0">
      <legend className="float-left mb-2.5 w-full">
        <span className="text-sm font-bold">{title}</span>
        {hint && <span className="ml-2 text-xs text-muted-foreground">{hint}</span>}
      </legend>
      <div className="clear-both space-y-2">{children}</div>
    </fieldset>
  )
}

function Labeled({ label, className, children }: { label: string; className?: string; children: React.ReactNode }) {
  return (
    <label className={cn('flex flex-col gap-2 text-xs font-medium text-muted-foreground', className)}>
      <span>{label}</span>
      {children}
    </label>
  )
}

/** 하한 ~ 상한 한 줄 */
function RangeInputs({
  label,
  tone,
  low,
  high,
  onLow,
  onHigh,
}: {
  label: string
  tone: string
  low: string
  high: string
  onLow: (event: React.ChangeEvent<HTMLInputElement>) => void
  onHigh: (event: React.ChangeEvent<HTMLInputElement>) => void
}) {
  return (
    <div className="grid grid-cols-[6.5rem_1fr_auto_1fr] items-center gap-2">
      <span className="flex items-center gap-1.5 text-sm font-semibold">
        <span className={cn('h-2.5 w-2.5 rounded-full', tone)} />
        {label}
      </span>
      <Input type="number" step="any" aria-label={`${label} 하한`} placeholder="하한" value={low} onChange={onLow} className={cn(INPUT, 'text-center')} />
      <span className="text-muted-foreground">~</span>
      <Input type="number" step="any" aria-label={`${label} 상한`} placeholder="상한" value={high} onChange={onHigh} className={cn(INPUT, 'text-center')} />
    </div>
  )
}

/** 관리범위(회색) 위에 보충기준(선)을 겹쳐 보여 준다. 범위를 벗어난 보충기준을 바로 알아볼 수 있다. */
function RangeBar({ form }: { form: ItemForm }) {
  const [min, max] = [form.min, form.max].map(toNumberOrNull)
  const target = toNumberOrNull(form.target) ?? midOf(min, max)
  if (min === null || max === null || max <= min) return null
  const points = [min, max, target].filter((value): value is number => value !== null)
  const pad = (max - min) * 0.1
  const from = Math.min(...points) - pad
  const span = Math.max(...points) + pad - from
  const left = (value: number) => `${((value - from) / span) * 100}%`
  const width = (start: number, end: number) => `${(Math.max(0, end - start) / span) * 100}%`
  return (
    <div className="relative h-3 rounded-full bg-muted" aria-hidden>
      <span className="absolute inset-y-0 rounded-full bg-slate-400/60" style={{ left: left(min), width: width(min, max) }} />
      {target !== null && <span className="absolute -inset-y-1 w-0.5 bg-slate-900 dark:bg-white" style={{ left: left(target) }} />}
    </div>
  )
}

function ItemRow({
  floor,
  line,
  item,
  group,
  onChanged,
  onDone,
}: {
  floor: LiquidFloor
  line: ProductionLine
  item?: LiquidItem
  group?: ItemGroup
  onChanged: () => void
  onDone?: () => void
}) {
  const [form, setForm] = useState<ItemForm>(() => {
    const initial = itemToForm(item)
    // 묶음에서 새로 추가하면 그 묶음의 공정·액용량으로 시작한다.
    return !item && group ? { ...initial, process: group.process, volume: group.volume == null ? '' : String(group.volume) } : initial
  })
  // 묶음에 넣으려면 약품명 끝에 (1#) 같은 도금조 표시가 있어야 한다. 직접 적지 않았으면 붙인다.
  const newName = group?.tank && !/\([^)]*\)\s*$/.test(form.name.trim()) ? `${form.name.trim()} (${group.tank})` : form.name
  const [busy, setBusy] = useState(false)
  const set = (key: keyof ItemForm) => (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm({ ...form, [key]: event.target.value })
  const pick = (key: keyof ItemForm) => (value: string) => setForm({ ...form, [key]: value })

  const run = async (method: 'POST' | 'PATCH' | 'DELETE', body: object, done: string, fallback: string) => {
    setBusy(true)
    try {
      await apiRequest(`${API}/items`, { method, headers: JSON_HEADERS, body: JSON.stringify(body) }, fallback)
      toast.success(done)
      onChanged()
      onDone?.()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : fallback)
    } finally {
      setBusy(false)
    }
  }

  const processes = ['', 'Ni', 'Ni S/T', 'Sn', 'Ag', 'Au']
  if (!processes.includes(form.process)) processes.push(form.process)

  return (
    <div className="space-y-3 rounded-xl border bg-card p-3">
      {item?.note && (
        <p className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
          <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            <b>확인 필요</b> · {item.note}
            <span className="block text-xs opacity-80">값을 확인하고 저장하면 이 표시가 사라집니다.</span>
          </span>
        </p>
      )}

      <Group title="기본 정보">
        <Choices
          label="공정"
          value={form.process}
          options={processes.map((value) => ({ value, label: value || '없음' }))}
          onChange={pick('process')}
        />
        <div className="grid gap-2 sm:grid-cols-[1fr_13rem]">
          <Labeled label="약품명" className="font-bold text-black dark:text-white">
            <Input value={form.name} onChange={set('name')} placeholder="예: 염화니켈" className={cn(INPUT, 'font-semibold text-black dark:text-white')} />
          </Labeled>
          <div className="flex flex-col gap-2">
            <span className="text-xs font-medium text-muted-foreground">단위</span>
            <Choices
              label="단위"
              value={form.unit}
              options={[...new Set([...UNITS, form.unit])].map((value) => ({ value, label: value || '없음' }))}
              onChange={pick('unit')}
            />
          </div>
        </div>
      </Group>

      <Group title="기준" hint="관리범위로 적합·부적합을 판정합니다">
        <RangeInputs label="관리범위" tone="bg-slate-400" low={form.min} high={form.max} onLow={set('min')} onHigh={set('max')} />
        <RangeBar form={form} />
      </Group>

      <Group title="보충량 계산" hint="(보충기준 − 입력값) × 액용량 ÷ 1000 (L)">
        <div className="grid grid-cols-2 gap-2">
          <Labeled label="보충기준 (비우면 관리범위 중간값)">
            <Input
              type="number"
              step="any"
              value={form.target}
              onChange={set('target')}
              placeholder={String(midOf(toNumberOrNull(form.min), toNumberOrNull(form.max)) ?? '')}
              className={INPUT}
            />
          </Labeled>
          <Labeled label="액용량 (L)">
            <Input type="number" min="0" step="any" value={form.volume} onChange={set('volume')} className={INPUT} />
          </Labeled>
        </div>
      </Group>

      <div className="flex items-center justify-between gap-2 border-t pt-3">
        {item ? (
          <Button
            type="button"
            variant="ghost"
            className="text-muted-foreground hover:text-destructive"
            disabled={busy}
            onClick={async () => {
              const ok = await confirmModal({
                title: `'${item.name}' 항목을 삭제할까요?`,
                description: '이미 입력한 측정값은 화면에 보이지 않게 됩니다.',
                confirmLabel: '삭제',
                destructive: true,
              })
              if (ok) void run('DELETE', { id: item.id }, '항목을 삭제했습니다.', '항목을 삭제하지 못했습니다.')
            }}
          >
            <Trash2 className="mr-1.5 h-4 w-4" />
            삭제
          </Button>
        ) : (
          <span />
        )}
        <Button
          type="button"
          className="h-10 min-w-28"
          disabled={busy}
          onClick={() =>
            void (item
              ? run('PATCH', { id: item.id, ...form }, '항목을 저장했습니다.', '항목을 저장하지 못했습니다.')
              : run('POST', { floor, lineNo: line.no, ...form, name: newName }, '항목을 추가했습니다.', '항목을 추가하지 못했습니다.'))
          }
        >
          {busy ? '처리 중...' : item ? '저장' : '추가'}
        </Button>
      </div>
    </div>
  )
}
