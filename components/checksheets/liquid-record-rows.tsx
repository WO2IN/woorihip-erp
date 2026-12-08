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

export const CELL = 'break-keep border border-slate-300 px-1 py-1 align-middle dark:border-slate-600'

export const HEADS = ['분석항목', '공정', '약품명', '관리범위', '보충기준', '분석 DATA', '보충량', '판정', '조치사항']
// 라인 묶음 사이를 띄워 서로 떨어진 구역으로 보이게 한다.
const LINE_GAP = (
  <tr aria-hidden="true">
    <td colSpan={9} className="liquid-gap h-5 border-0 p-0" />
  </tr>
)
const LINE_BOX = 'border-[3px] border-slate-700 dark:border-slate-300'
const JUDGE_BADGE: Record<LiquidJudge, { label: string; tone: string }> = {
  none: { label: '', tone: '' },
  // 관리범위를 벗어나면 부적합, 안이면 적합. (refill 은 예전 기준으로 저장된 기록이라 적합으로 보인다)
  pass: { label: '적합', tone: 'bg-emerald-100 text-emerald-800' },
  refill: { label: '적합', tone: 'bg-emerald-100 text-emerald-800' },
  dilute: { label: '적합', tone: 'bg-emerald-100 text-emerald-800' },
  low: { label: '부적합', tone: 'bg-red-100 text-red-800' },
  high: { label: '부적합', tone: 'bg-red-100 text-red-800' },
}



/**
 * 라인 묶음이 쪽 중간에서 잘리지 않으므로, 묶음을 차례로 채워 A4 2장에 들어가는 가장 큰 행 높이(mm)를 찾는다.
 * 첫 장은 제목·서명란만큼 좁다. 액용량을 함께 적는 묶음 제목은 두 줄이라 최소 높이가 있다.
 */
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

/** 한 라인의 행 묶음. 왼쪽 라인 칸으로 구역을 나누고, 인쇄할 때 라인 중간에서 쪽이 넘어가지 않는다. */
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
  // 항목 관리 창: 'line' 은 라인 전체 묶음 관리, 'line-items' 는 라인 전체 항목 목록, 'add' 는 공정 추가, 그 밖은 공정·도금조 묶음의 key('Ni|1#').
  const [managing, setManaging] = useState<string | null>(null)
  // 입력을 안 바꾼 라인은 저장 당시의 결과를 그대로 보여 주고, 바꾸면 현재 기준으로 다시 계산한다.
  const changed = lineItems.some((item) => (draft[item.id]?.input ?? '') !== (saved[item.id]?.input ?? ''))
  /**
   * 보충한 날의 재분석 값(저장된 것). 입력 중에 칸 모양이 바뀌면 입력이 끊기므로 입력값과 상관없이 저장된 값으로 정한다.
   * 보충 전 값을 고쳐 저장하면 서버가 재분석 값을 지운다.
   */
  const afterOf = (item: LiquidItem) => stored?.entries[item.id]?.after ?? null
  const resultOf = (item: LiquidItem) => {
    const entry = stored?.entries[item.id]
    if (entry && !changed) {
      // 단위를 L 로 바꾸기 전에 저장한 기록은 kg 으로 남아 있다.
      return { value: entry.value, judge: entry.judge ?? judgeValue(entry.value, item), refill: entry.refill?.replace(/kg$/, 'L') ?? refillText(entry.value, item) }
    }
    const value = toNumberOrNull(draft[item.id]?.input)
    return { value, judge: judgeValue(value, item), refill: refillText(value, item) }
  }

  // 탭으로 거른 행만 그린다. 입력 중인 값(draft)은 가려진 항목 것도 그대로 두고 함께 저장한다.
  const items = process ? lineItems.filter((item) => item.process === process) : lineItems

  const setField = (id: string, key: keyof Draft[string], next: string) =>
    setDraft((current) => ({ ...current, [id]: { ...(current[id] ?? { input: '', confirm: '' }), [key]: next } }))

  // 입력칸을 벗어날 때 바뀐 값이 있으면 라인 전체를 저장한다. 늦게 보낸 값이 덮이지 않게 차례대로 보낸다.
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
        sentRef.current = '' // 다음에 칸을 벗어날 때 다시 보낸다.
        setSaveState('error')
        toast.error(`${lineTitle(floor, line)}: ${error instanceof Error ? error.message : '액분석 기록을 저장하지 못했습니다.'}`)
      }
    })
  }

  const field = (item: LiquidItem, key: keyof Draft[string], label: string, className?: string) => (
    <input
      // 숫자 칸도 text 로 둔다. number 는 스크롤·방향키로 값이 바뀐다.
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

  // 고른 공정이 없는 라인은 감춘다. (컴포넌트는 남아 있어 입력 중인 값이 유지된다)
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
      {/* 라인 전체(전·후처리 · 도금조 묶음 모두)를 한 창에서 관리한다. 묶음마다 버튼도 따로 있다. */}
      {canManage && manageButton(lineItems.length ? 'line' : 'add', lineItems.length ? '전체 항목 관리' : '공정 추가')}
      {/* 항목이 있으면 묶음 관리부터, 없거나 [개별 항목 관리]를 누르면 항목 목록 */}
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

  // 항목이 없는 라인은 화면에만 안내하고 출력에서는 뺀다.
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
          // 관리범위 하한보다 낮으면 보충, 상한보다 높으면 '-'
          const needsRefill = value !== null && item.min !== null && value < item.min
          const needsDilute = value !== null && item.max !== null && value > item.max
          return (
            <tr key={item.id} className={cn('bg-card', index === 0 && groupIndex > 0 && 'border-t-2 border-slate-400')}>
              {groupIndex === 0 && index === 0 && lineCell}
              {index === 0 && (
                <td rowSpan={group.rows.length} className={cn(CELL, 'bg-muted/30 font-bold')}>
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
              {/* 보충량은 이 값(보충 기준 중앙값, 없으면 관리범위 중앙값)까지 채우는 양이다. */}
              <td className={cn(CELL, 'tabular-nums')}>{refillTarget(item) ?? '-'}</td>
              <td className={cn(CELL, 'bg-blue-50/60 p-0 tabular-nums dark:bg-blue-950/20')}>
                {afterOf(item) === null ? (
                  field(item, 'input', '측정값')
                ) : (
                  // 보충한 날: 위에 재분석 값, 아래에 '보충 전 111.6'. 칸이 좁아도 넘치지 않게 두 줄로. 보충 전 값이 분석값이라 그 칸을 고칠 수 있게 둔다.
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
                    {/* 보충한 날(재분석 값이 있는 날)은 배지 오른쪽에 작은 점만 띄운다. 자리를 차지하지 않아 배지 정렬이 그대로다. */}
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
    {/* 공정 추가는 라인 표 테두리 밖에 조금 띄워 둔다. (화면 전용) */}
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
