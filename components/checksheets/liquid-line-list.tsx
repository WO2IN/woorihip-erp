'use client'

import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { FlaskConicalIcon } from 'lucide-react'
import { apiRequest } from '@/lib/auth-client'
import { localIsoDate, shiftIsoDate } from '@/lib/date-nav'
import { lineTitle, type LiquidFloor, type LiquidItem, type LiquidResult } from '@/lib/liquid-analysis'
import type { ProductionLine } from '@/lib/production-lines'
import { TargetRow } from '@/components/shared/target-list-row'
import { itemState } from './liquid-dashboard-tab'

const API = '/api/liquid-analysis'
const DAYS = 30

const day = (date: string) => `${Number(date.slice(5, 7))}.${Number(date.slice(8))}`

/** 액분석 카드 아래에 나오는 라인 목록. 다른 점검 목록(공정 점검 등)과 같은 모양이고, 줄을 누르면 그 라인의 액분석 페이지로 넘어간다. */
export function LiquidLineList({ floor }: { floor: LiquidFloor }) {
  const [data, setData] = useState<{ lines: ProductionLine[]; items: LiquidItem[]; results: LiquidResult[] } | null>(null)
  const today = localIsoDate()

  useEffect(() => {
    let cancelled = false
    Promise.all([
      apiRequest<{ lines: ProductionLine[]; items: LiquidItem[] }>(`${API}?floor=${floor}&date=${today}`, { cache: 'no-store' }, '액분석 자료를 불러오지 못했습니다.'),
      apiRequest<{ results: LiquidResult[] }>(`${API}?floor=${floor}&from=${shiftIsoDate(today, 1 - DAYS)}&to=${today}`, { cache: 'no-store' }, '액분석 자료를 불러오지 못했습니다.'),
    ])
      .then(([base, recent]) => {
        if (!cancelled) setData({ lines: base.lines, items: base.items, results: recent.results })
      })
      .catch((error: Error) => toast.error(error.message))
    return () => {
      cancelled = true
    }
  }, [floor, today])

  if (!data) return <p className="py-16 text-center text-sm text-muted-foreground">불러오는 중...</p>

  const rows = data.lines
    .map((line) => {
      const results = data.results.filter((row) => row.lineNo === line.no).sort((a, b) => a.date.localeCompare(b.date))
      const states = data.items.filter((item) => item.lineNo === line.no).map((item) => itemState(item, results))
      const lastDate = states.reduce((last, state) => (state.date > last ? state.date : last), '')
      return { line, count: states.length, out: states.filter((state) => state.status === 'out').length, lastDate }
    })
    .filter((row) => row.count > 0)

  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card shadow-sm">
      <div className="flex items-center gap-2 border-b border-border/70 bg-muted/30 px-4 py-2.5 text-sm text-muted-foreground">
        <span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-rose-500/15 text-rose-700 dark:text-rose-300">
          <FlaskConicalIcon className="size-3.5" aria-hidden="true" />
        </span>
        라인별 액분석 기록
      </div>
      {rows.length === 0 ? (
        <p className="px-5 py-10 text-center text-sm text-muted-foreground">이 층에 등록된 분석 항목이 없습니다.</p>
      ) : (
        rows.map(({ line, count, out, lastDate }) => {
          const done = lastDate === today
          return (
            <TargetRow
              key={line.no}
              kind="liquid"
              name={lineTitle(floor, line)}
              department={`분석 항목 ${count}개`}
              hidePerson
              status={out > 0 || !done ? 'missing' : 'done'}
              statusLabel={out > 0 ? `관리범위 이탈 ${out}건` : done ? '오늘 완료' : '오늘 미입력'}
              gap={done ? undefined : lastDate ? `최근 분석 ${day(lastDate)}` : '분석 기록 없음'}
              href={`/checksheets/liquid-analysis?floor=${floor}&line=${line.no}`}
            />
          )
        })
      )}
    </div>
  )
}
