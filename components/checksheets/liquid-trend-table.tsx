'use client'

import { Fragment, useEffect, useRef, useState } from 'react'
import { judgeValue, rangeLabel, valueText, type LiquidItem, type LiquidJudge, type LiquidResult } from '@/lib/liquid-analysis'

const WEEKDAY = ['일', '월', '화', '수', '목', '금', '토']

const CELL_TONE: Partial<Record<LiquidJudge, string>> = {
  refill: 'bg-amber-50 text-amber-900 dark:bg-amber-950/60 dark:text-amber-200',
  dilute: 'bg-amber-50 text-amber-900 dark:bg-amber-950/60 dark:text-amber-200',
  low: 'bg-red-50 font-bold text-red-700 dark:bg-red-950/60 dark:text-red-300',
  high: 'bg-red-50 font-bold text-red-700 dark:bg-red-950/60 dark:text-red-300',
}

function split(name: string) {
  const match = name.match(/^(.*?)\s*\(([^)]*)\)\s*$/)
  return match ? [match[1], match[2]] : [name, '']
}

function formatter(item: LiquidItem, values: number[]) {
  if (/ph/i.test(item.name)) return (value: number) => valueText(value, item.name)
  const digits = Math.min(3, Math.max(0, ...values.map((value) => String(value).split('.')[1]?.length ?? 0)))
  return (value: number) => value.toFixed(digits)
}

export function LiquidTrendTable({ title, items, results, tall = false, titleExtra }: { title: string; items: LiquidItem[]; results: LiquidResult[]; tall?: boolean; titleExtra?: React.ReactNode }) {
  const scroller = useRef<HTMLDivElement>(null)
  const drag = useRef<{ x: number; y: number; left: number; top: number } | null>(null)
  const [dragging, setDragging] = useState(false)
  // tall(큰 모달): 스크롤 없이 한눈에 보이게 열 너비·줄 높이·글자를 줄인다
  const L = tall ? { name: 'w-24', nameLeft: 'left-24', range: 'w-20', col: 'min-w-8 px-0.5', cell: 'px-1 py-1.5 text-xs', head: 'px-2 py-1.5 text-xs', text: 'text-xs' } : { name: 'w-32', nameLeft: 'left-32', range: 'w-24', col: 'min-w-14 px-1.5', cell: 'px-2 py-1.5', head: 'px-3 py-1.5', text: 'text-sm' }
  const rows = [...results].sort((a, b) => a.date.localeCompare(b.date))

  useEffect(() => {
    const box = scroller.current
    if (box) box.scrollLeft = box.scrollWidth
  }, [results])

  const groups: { key: string; label: string; items: LiquidItem[] }[] = []
  for (const item of items) {
    const tank = split(item.name)[1]
    const key = `${item.process}|${tank}`
    const group = groups.find((other) => other.key === key)
    if (group) group.items.push(item)
    else groups.push({ key, label: [item.process, tank].filter(Boolean).join(' · ') || '기타', items: [item] })
  }

  const monthStart = (index: number) => index > 0 && rows[index].date.slice(0, 7) !== rows[index - 1].date.slice(0, 7)
  const dayOf = (date: string) => new Date(`${date}T00:00:00`).getDay()
  const weekend = (date: string) => [0, 6].includes(dayOf(date))
  const columnTone = (index: number) =>
    `${monthStart(index) ? 'border-l-2 border-l-slate-400 dark:border-l-slate-500' : ''} ${weekend(rows[index].date) ? 'bg-muted/40' : ''}`

  return (
    <div className="overflow-hidden rounded-2xl border bg-card shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-muted/40 px-4 py-2.5">
        <div className="flex items-center gap-3">
          <p className="text-sm font-bold">{title}</p>
          {titleExtra}
        </div>
        <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
          <span className="flex items-center gap-1.5"><span className="size-3 rounded-sm border bg-amber-50 dark:bg-amber-950" />보충·희석 기준 벗어남</span>
          <span className="flex items-center gap-1.5"><span className="size-3 rounded-sm border bg-red-50 dark:bg-red-950" /><b className="text-red-700 dark:text-red-300">관리범위 이탈</b></span>
          <span className="flex items-center gap-1"><span className="text-[10px] text-red-600 dark:text-red-400">▲</span>전날보다 크게 오름(보충)</span>
          <span className="flex items-center gap-1.5"><span className="size-3 rounded-sm border bg-muted" />주말</span>
        </div>
      </div>
      <div
        ref={scroller}
        // 마우스로 잡아서 끌면 표가 따라 움직인다 (가로·세로)
        onPointerDown={(event) => {
          const box = scroller.current
          if (!box || event.pointerType !== 'mouse' || event.button !== 0) return
          drag.current = { x: event.clientX, y: event.clientY, left: box.scrollLeft, top: box.scrollTop }
        }}
        onPointerMove={(event) => {
          const box = scroller.current
          const start = drag.current
          if (!box || !start) return
          if (!dragging && Math.abs(event.clientX - start.x) + Math.abs(event.clientY - start.y) < 4) return
          if (!dragging) {
            setDragging(true)
            box.setPointerCapture(event.pointerId)
          }
          box.scrollLeft = start.left - (event.clientX - start.x)
          box.scrollTop = start.top - (event.clientY - start.y)
        }}
        onPointerUp={() => { drag.current = null; setDragging(false) }}
        onPointerCancel={() => { drag.current = null; setDragging(false) }}
        className={`${tall ? 'max-h-[calc(92vh-9rem)]' : 'max-h-[70vh]'} overflow-auto ${dragging ? 'cursor-grabbing select-none' : 'cursor-grab'}`}
      >
        <table className={`w-max min-w-full border-separate border-spacing-0 ${L.text}`}>
          <thead className="sticky top-0 z-20">
            <tr className="bg-muted text-xs">
              <th className={`sticky left-0 z-30 ${L.name} border-b border-r bg-muted px-3 py-2 text-left`}>항목</th>
              <th className={`sticky ${L.nameLeft} z-30 ${L.range} border-b border-r bg-muted px-2 py-2 text-left font-semibold text-muted-foreground`}>관리범위</th>
              {rows.map((row, index) => (
                <th key={row.date} className={`${L.col} border-b py-1 text-center font-semibold ${columnTone(index)}`}>
                  {(index === 0 || monthStart(index)) && (
                    <span className="block text-[10px] font-bold text-sky-700 dark:text-sky-400">{Number(row.date.slice(5, 7))}월</span>
                  )}
                  <span className="block tabular-nums">{Number(row.date.slice(8))}</span>
                  <span className={`block text-[10px] font-normal ${dayOf(row.date) === 0 ? 'text-red-500' : 'text-muted-foreground'}`}>
                    {WEEKDAY[dayOf(row.date)]}
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {groups.map((group) => (
              <Fragment key={group.key}>
                {groups.length > 1 && (
                  <tr>
                    <th colSpan={2} className="sticky left-0 z-10 border-b bg-card px-3 pb-1 pt-3 text-left text-xs font-bold text-sky-700 dark:text-sky-400">
                      {group.label}
                    </th>
                    <td colSpan={rows.length} className="border-b bg-card" />
                  </tr>
                )}
                {group.items.map((item) => {
                  const values = rows.flatMap((row) => {
                    const value = row.entries[item.id]?.value
                    return value == null ? [] : [value]
                  })
                  const format = formatter(item, values)
                  const jump = item.min !== null && item.max !== null ? (item.max - item.min) * 0.03 : null
                  let previous: number | null = null
                  return (
                    <tr key={item.id} className="group">
                      <th className={`sticky left-0 z-10 ${L.name} border-b border-r bg-card ${L.head} text-left font-semibold group-hover:bg-muted`}>
                        {groups.length > 1 ? split(item.name)[0] : item.name}
                      </th>
                      <td className={`sticky ${L.nameLeft} z-10 ${L.range} whitespace-nowrap border-b border-r bg-card px-2 py-1.5 text-xs tabular-nums text-muted-foreground group-hover:bg-muted`}>
                        {rangeLabel(item)} <span className="text-[10px]">{item.unit}</span>
                      </td>
                      {rows.map((row, index) => {
                        const entry = row.entries[item.id]
                        const value = entry?.value ?? null
                        const judge = entry?.judge ?? judgeValue(value, item)
                        const rose = value !== null && previous !== null && jump !== null && value - previous > jump
                        if (value !== null) previous = value
                        return (
                          <td
                            key={row.date}
                            className={`relative border-b ${L.cell} text-right tabular-nums group-hover:brightness-95 ${columnTone(index)} ${CELL_TONE[judge] ?? ''}`}
                          >
                            {rose && <span className="absolute left-1 top-0.5 text-[9px] text-red-600 dark:text-red-400" aria-label="보충">▲</span>}
                            {value === null ? <span className="text-muted-foreground/40">-</span> : format(value)}
                          </td>
                        )
                      })}
                    </tr>
                  )
                })}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
