'use client'

import { useRef, useState } from 'react'
import { Plus, Settings2 } from 'lucide-react'
import { toast } from 'sonner'
import { LiquidGroupManager } from '@/components/checksheets/liquid-group-manager'
import { ProcessEditor } from '@/components/checksheets/liquid-process-editor'
import { ItemManager } from '@/components/checksheets/liquid-standard-tab'
import { Button } from '@/components/ui/button'
import { JSON_HEADERS, apiRequest } from '@/lib/auth-client'
import { judgeValue, lineTitle, splitTank, tankGroups, rangeLabel, refillTarget, refillText, toNumberOrNull, valueText, type LiquidFloor, type LiquidItem, type LiquidJudge, type LiquidResult } from '@/lib/liquid-analysis'
import { type ProductionLine } from '@/lib/production-lines'
import { cn } from '@/lib/utils'

export const API = '/api/liquid-analysis'

type Draft = Record<string, { input: string; confirm: string }>

/** 공정 칸: 공정마다 왼쪽 색 띠와 연한 배경으로 묶음을 한눈에 구분한다 ('' 는 전·후처리) */
const PROCESS_TONE: Record<string, string> = {
  Ni: 'border-l-emerald-500 bg-emerald-50/70 dark:border-l-emerald-400 dark:bg-emerald-950/25',
  Sn: 'border-l-sky-500 bg-sky-50/70 dark:border-l-sky-400 dark:bg-sky-950/25',
  Ag: 'border-l-violet-500 bg-violet-50/70 dark:border-l-violet-400 dark:bg-violet-950/25',
  Au: 'border-l-amber-500 bg-amber-50/70 dark:border-l-amber-400 dark:bg-amber-950/25',
  '': 'border-l-slate-400 bg-slate-100/80 dark:border-l-slate-400 dark:bg-slate-800/40',
}

export const CELL = 'break-keep border border-slate-300 px-1 py-1 align-middle dark:border-slate-600'

export const HEADS = ['분석항목', '공정', '약품명', '관리범위', '보충기준(내부기준)', '분석 DATA', '보충량', '판정', '조치사항']
const LINE_GAP = (
  <tr aria-hidden="true">
    <td colSpan={9} className="liquid-gap h-5 border-0 p-0" />
  </tr>
)
const LINE_BOX = 'border-[3px] border-slate-700 dark:border-slate-300'
const JUDGE_BADGE: Record<LiquidJudge, { label: string; tone: string }> = {
  none: { label: '', tone: '' },
  pass: { label: '적합', tone: 'bg-emerald-100 text-emerald-800' },
  refill: { label: '적합', tone: 'bg-emerald-100 text-emerald-800' },
  dilute: { label: '적합', tone: 'bg-emerald-100 text-emerald-800' },
  low: { label: '부적합', tone: 'bg-red-100 text-red-800' },
  high: { label: '부적합', tone: 'bg-red-100 text-red-800' },
}



export function printRowHeight(blocks: ReturnType<typeof tankGroups>[]) {
  const pages = [230, 264]
  for (let height = 6.5; height > 3.8; height -= 0.05) {
    let page = 0
    let used = 0
    const fits = blocks.every((groups) => {
      const block = 3.5 + groups.reduce((sum, group) => sum + Math.max(group.rows.length * (height + 0.2), group.volume ? 7 : 0), 0)
      if (used + block > pages[page]) {
        page += 1
        used = 0
      }
      used += block
      return page < pages.length && block <= pages[page]
    })
    if (fits) return Number(height.toFixed(2))
  }
  return 3.8
}

export function LineRows({
  floor,
  line,
  date,
  items: lineItems,
  process,
  result,
  canWrite,
  canManage,
  loading,
  onChanged,
  printHidden,
}: {
  floor: LiquidFloor
  line: ProductionLine
  date: string
  items: LiquidItem[]
  process: string
  result: LiquidResult | undefined
  canWrite: boolean
  canManage: boolean
  loading: boolean
  onChanged: () => void
  printHidden: boolean
}) {
  const [stored, setStored] = useState(result)
  const [saved, setSaved] = useState<Draft>(() =>
    Object.fromEntries(
      Object.entries(result?.entries ?? {}).map(([id, entry]) => [
        id,
        { input: valueText(entry.value, lineItems.find((item) => item.id === id)?.name ?? ''), confirm: entry.confirm ?? '' },
      ]),
    ),
  )
  const [draft, setDraft] = useState<Draft>(saved)
  const [saveState, setSaveState] = useState<'' | 'saving' | 'saved' | 'error'>('')
  const sentRef = useRef(JSON.stringify(saved))
  const queueRef = useRef<Promise<void>>(Promise.resolve())
  const [managing, setManaging] = useState<string | null>(null)
  const changed = lineItems.some((item) => (draft[item.id]?.input ?? '') !== (saved[item.id]?.input ?? ''))
  const afterOf = (item: LiquidItem) => stored?.entries[item.id]?.after ?? null
  const resultOf = (item: LiquidItem) => {
    const entry = stored?.entries[item.id]
    if (entry && !changed) {
      return { value: entry.value, judge: entry.judge ?? judgeValue(entry.value, item), refill: refillText(entry.value, item) }
    }
    const value = toNumberOrNull(draft[item.id]?.input)
    return { value, judge: judgeValue(value, item), refill: refillText(value, item) }
  }

  const items = process ? lineItems.filter((item) => item.process === process) : lineItems

  const setField = (id: string, key: keyof Draft[string], next: string) =>
    setDraft((current) => ({ ...current, [id]: { ...(current[id] ?? { input: '', confirm: '' }), [key]: next } }))

  const autoSave = (snapshot: Draft = draft) => {
    const body = JSON.stringify(snapshot)
    if (!canWrite || body === sentRef.current) return
    sentRef.current = body
    setSaveState('saving')
    queueRef.current = queueRef.current.then(async () => {
      try {
        const response = await apiRequest<{ data: LiquidResult | null }>(
          API,
          { method: 'PUT', headers: JSON_HEADERS, body: JSON.stringify({ floor, lineNo: line.no, date, entries: snapshot }) },
          '액분석 기록을 저장하지 못했습니다.',
        )
        setStored(response.data ?? undefined)
        setSaved(snapshot)
        setSaveState('saved')
      } catch (error) {
        sentRef.current = ''
        setSaveState('error')
        toast.error(`${lineTitle(floor, line)}: ${error instanceof Error ? error.message : '액분석 기록을 저장하지 못했습니다.'}`)
      }
    })
  }

  const field = (item: LiquidItem, key: keyof Draft[string], label: string, className?: string) => (
    <input
      type="text"
      inputMode={key === 'input' ? 'decimal' : undefined}
      aria-label={`${lineTitle(floor, line)} ${item.process} ${item.name} ${label}`}
      value={draft[item.id]?.[key] ?? ''}
      disabled={!canWrite || loading}
      onBlur={() => {
        const current = draft[item.id]
        const input = key === 'input' ? valueText(current?.input, item.name) : ''
        if (!current || !input || input === current.input) return autoSave()
        const next = { ...draft, [item.id]: { ...current, input } }
        setDraft(next)
        autoSave(next)
      }}
      onChange={(event) => {
        if (key === 'input' && !/^-?\d*\.?\d*$/.test(event.target.value)) return
        setField(item.id, key, event.target.value)
      }}
      className={cn('h-full w-full bg-transparent px-1 py-1.5 text-center outline-none focus:ring-2 focus:ring-inset focus:ring-ring', className)}
    />
  )

  if (process && items.length === 0) return null

  const manageButton = (key: string, label = '항목 관리') => (
    <span className="no-print mt-1.5 flex justify-center">
      <Button type="button" variant="outline" size="sm" className="h-6 px-2 text-[11px] font-medium" onClick={() => setManaging(key)}>
        <Settings2 className="mr-1 h-3 w-3" />
        {label}
      </Button>
    </span>
  )

  const lineCell = (
    <th rowSpan={Math.max(items.length, 1)} className={cn(CELL, 'bg-muted/60 text-sm font-extrabold print:text-[8.5pt]')}>
      {lineTitle(floor, line)}
      {saveState && (
        <span role="status" className={cn('no-print mt-1 block text-xs font-semibold', saveState === 'error' ? 'text-red-700 dark:text-red-300' : 'text-muted-foreground')}>
          {saveState === 'saving' ? '저장 중...' : saveState === 'saved' ? '저장됨' : '저장 실패'}
        </span>
      )}
      {canManage && manageButton(lineItems.length ? 'line' : 'add', lineItems.length ? '전체 항목 관리' : '공정 추가')}
      {managing === 'line' && lineItems.length > 0 && (
        <LiquidGroupManager floor={floor} line={line} items={lineItems} onClose={() => setManaging(null)} onChanged={onChanged} onOpenItems={() => setManaging('line-items')} />
      )}
      {managing === 'line-items' && (
        <ItemManager floor={floor} line={line} items={lineItems} onClose={() => setManaging(null)} onChanged={onChanged} />
      )}
    </th>
  )

  const processEditor = managing && managing !== 'line' && managing !== 'line-items' && (
    <ProcessEditor
      floor={floor}
      line={line}
      lineItems={lineItems}
      groupKey={managing === 'add' ? undefined : managing}
      onClose={() => setManaging(null)}
      onChanged={onChanged}
    />
  )

  if (items.length === 0) {
    return (
      <>
      <tbody className="no-print">{LINE_GAP}</tbody>
      <tbody className={cn('no-print', LINE_BOX)}>
        <tr className="bg-card">
          {lineCell}
          <td colSpan={8} className={cn(CELL, 'py-6 text-muted-foreground')}>
            등록된 분석 항목이 없습니다. {canManage ? '왼쪽 [공정 추가]를 눌러 공정과 약품을 넣어 주세요.' : '관리자가 공정을 추가해야 합니다.'}
            {processEditor}
          </td>
        </tr>
      </tbody>
      </>
    )
  }

  const groups = tankGroups(items)
  return (
    <>
    <tbody className={cn(printHidden && 'print:hidden')}>{LINE_GAP}</tbody>
    <tbody className={cn('break-inside-avoid', LINE_BOX, printHidden && 'print:hidden')}>
      {groups.map((group, groupIndex) =>
        group.rows.map((item, index) => {
          const { value, judge, refill } = resultOf(item)
          const isPh = /ph/i.test(item.name)
          const badge = JUDGE_BADGE[judge]
          const needsRefill = value !== null && ((item.min !== null && value < item.min) || afterOf(item) !== null)
          const needsDilute = value !== null && item.max !== null && value > item.max
          return (
            <tr key={item.id} className={cn('bg-card', index === 0 && groupIndex > 0 && 'border-t-2 border-slate-400')}>
              {groupIndex === 0 && index === 0 && lineCell}
              {index === 0 && (
                <td rowSpan={group.rows.length} className={cn(CELL, 'border-l-4 font-bold', PROCESS_TONE[item.process] ?? PROCESS_TONE[''])}>
                  {group.title}
                  {group.volume && <span className="block text-[0.8em] font-normal text-muted-foreground tabular-nums">{group.volume}</span>}
                  {canManage && manageButton(group.editKey, '수정')}
                </td>
              )}
              <td className={cn(CELL, 'px-2 text-left font-semibold')}>
                {splitTank(item.name).name}
                {item.unit && <span className="ml-1 text-[0.8em] font-normal text-muted-foreground">{item.unit}</span>}
              </td>
              <td className={cn(CELL, 'tabular-nums')}>{rangeLabel(item)}</td>
              <td className={cn(CELL, 'tabular-nums')}>{refillTarget(item) ?? '-'}</td>
              <td className={cn(CELL, 'bg-blue-50/60 p-0 tabular-nums dark:bg-blue-950/20')}>
                {afterOf(item) === null ? (
                  field(item, 'input', '측정값')
                ) : (
                  <span className="flex h-full flex-col items-center justify-center px-1 py-0.5 leading-tight">
                    <b className="whitespace-nowrap">{valueText(afterOf(item), item.name)}</b>
                    <span className="flex items-center whitespace-nowrap text-[0.75em] font-normal text-muted-foreground">
                      보충 전
                      {field(item, 'input', '보충 전 측정값', 'w-[6ch] px-0.5 py-0 text-center underline decoration-dotted')}
                    </span>
                  </span>
                )}
              </td>
              <td className={cn(CELL, 'font-bold tabular-nums')}>
                {!isPh && needsRefill && (refill ? (
                  refill
                ) : (
                  <span className="flex flex-col items-center leading-tight">
                    보충
                    {!item.volume && <span className="whitespace-nowrap text-[0.7em] font-normal text-muted-foreground">액용량 미등록</span>}
                  </span>
                ))}
                {!isPh && needsDilute && '-'}
              </td>
              <td className={CELL}>
                {badge.label && (
                  <span className={cn('relative inline-block rounded px-1.5 text-xs font-bold', badge.tone)}>
                    {badge.label}
                    {afterOf(item) !== null && (
                      <span title="보충함" aria-label="보충함" className="absolute -right-2.5 top-1/2 size-1.5 -translate-y-1/2 rounded-full bg-amber-500" />
                    )}
                  </span>
                )}
              </td>
              <td className={cn(CELL, 'p-0')}>{field(item, 'confirm', '조치사항')}</td>
            </tr>
          )
        }),
      )}
    </tbody>
    {canManage && (
      <tbody className="no-print">
        <tr>
          <td colSpan={9} className="border-0 px-0 pb-0 pt-2">
            <button
              type="button"
              onClick={() => setManaging('add')}
              className="flex w-full items-center justify-center gap-1.5 rounded-lg border-2 border-dashed border-slate-300 py-2 text-sm font-semibold text-blue-700 outline-none transition-colors hover:border-blue-400 hover:bg-blue-50 focus-visible:ring-2 focus-visible:ring-ring dark:border-slate-600 dark:text-blue-300 dark:hover:bg-blue-950/30"
            >
              <Plus className="h-4 w-4" />
              {lineTitle(floor, line)}에 공정 추가
            </button>
            {processEditor}
          </td>
        </tr>
      </tbody>
    )}
    </>
  )
}
