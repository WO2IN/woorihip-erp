'use client'

import { useEffect, useState } from 'react'
import { Printer } from 'lucide-react'
import { toast } from 'sonner'
import { BAND_BUTTON_PRIMARY } from '@/components/shared/page-header'
import { Button } from '@/components/ui/button'
import { LiquidCompareChart } from '@/components/checksheets/liquid-compare-chart'
import { LiquidTrendTable } from '@/components/checksheets/liquid-trend-table'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { apiRequest } from '@/lib/auth-client'
import { localIsoDate, shiftIsoDate } from '@/lib/date-nav'
import { liquidLineName, type LiquidFloor, type LiquidItem, type LiquidResult } from '@/lib/liquid-analysis'
import type { ProductionLine } from '@/lib/production-lines'

const PERIODS = [30, 90, 180, 365]
const TRIGGER = 'bg-card px-3 font-semibold shadow-sm data-[size=default]:h-10 rounded-xl'

/** 추이 탭: 한 라인의 여러 항목 추이 그래프와 항목 × 날짜 표. */
export function LiquidTrendTab({ floor, lines, process, items }: { floor: LiquidFloor; lines: ProductionLine[]; process: string; items: LiquidItem[] }) {
  const options = items.filter((item) => !process || item.process === process)
  const [picked, setPicked] = useState<number | null>(null)
  const [days, setDays] = useState(90)
  const [results, setResults] = useState<LiquidResult[]>([])
  const lineNos = lines.filter((entry) => options.some((option) => option.lineNo === entry.no)).map((entry) => entry.no)
  const line = picked !== null && lineNos.includes(picked) ? picked : lineNos[0]

  useEffect(() => {
    let cancelled = false
    const to = localIsoDate()
    apiRequest<{ results: LiquidResult[] }>(
      `/api/liquid-analysis?floor=${floor}&from=${shiftIsoDate(to, 1 - days)}&to=${to}`,
      { cache: 'no-store' },
      '추이 자료를 불러오지 못했습니다.',
    )
      .then((data) => {
        if (!cancelled) setResults(data.results)
      })
      .catch((error: Error) => toast.error(error.message))
    return () => {
      cancelled = true
    }
  }, [floor, days])

  // 이 탭이 열려 있을 때 출력(버튼·Ctrl+P)하면 추이 출력용 CSS(globals.css 의 liquid-trend-print)를 켠다.
  useEffect(() => {
    const onBefore = () => document.body.classList.add('liquid-trend-print')
    const onAfter = () => document.body.classList.remove('liquid-trend-print')
    window.addEventListener('beforeprint', onBefore)
    window.addEventListener('afterprint', onAfter)
    return () => {
      window.removeEventListener('beforeprint', onBefore)
      window.removeEventListener('afterprint', onAfter)
      onAfter()
    }
  }, [])

  if (line === undefined) {
    return <p className="rounded-xl border bg-card px-4 py-10 text-center text-sm text-muted-foreground">등록된 분석 항목이 없습니다.</p>
  }

  // 고른 라인의 항목 × 날짜(엑셀의 '표' 시트)
  const lineItems = items.filter((other) => other.lineNo === line && (!process || other.process === process))
  const lineResults = results.filter((row) => row.lineNo === line)

  const to = localIsoDate()
  return (
    <section className="liquid-trend space-y-3">
      {/* 출력 전용 머리글 */}
      <header className="hidden items-baseline justify-between border-b-2 border-black pb-1 print:flex">
        <h2 className="text-base font-extrabold">
          액분석 추이 · {floor}층 {liquidLineName(floor, lines, line)}
          {process && ` · ${process}`}
        </h2>
        <span className="text-xs tabular-nums">
          {shiftIsoDate(to, 1 - days)} ~ {to} (최근 {days}일) · 출력 {to}
        </span>
      </header>
      <div className="no-print flex flex-wrap items-center gap-2">
        <Select value={line} onValueChange={(value) => setPicked(Number(value))}>
          <SelectTrigger aria-label="라인" className={`${TRIGGER} min-w-40`}>
            <SelectValue>{() => liquidLineName(floor, lines, line)}</SelectValue>
          </SelectTrigger>
          <SelectContent alignItemWithTrigger={false} className="w-auto min-w-(--anchor-width) rounded-xl p-1">
            {lineNos.map((lineNo) => (
              <SelectItem key={lineNo} value={lineNo} className="py-2 pl-2.5">{liquidLineName(floor, lines, lineNo)}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={days} onValueChange={(value) => setDays(Number(value))}>
          <SelectTrigger aria-label="기간" className={`${TRIGGER} min-w-32`}>
            <SelectValue>{() => `최근 ${days}일`}</SelectValue>
          </SelectTrigger>
          <SelectContent alignItemWithTrigger={false} className="rounded-xl p-1">
            {PERIODS.map((period) => (
              <SelectItem key={period} value={period} className="py-2 pl-2.5">최근 {period}일</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button className={`ml-auto h-10 px-4 ${BAND_BUTTON_PRIMARY}`} onClick={() => window.print()}>
          <Printer className="mr-2 h-4 w-4" />
          출력
        </Button>
      </div>

      <LiquidCompareChart key={`${line}-${process}`} items={lineItems} results={lineResults} />

      {/* 출력에는 그래프만 찍는다. */}
      {lineResults.length > 0 && (
        <div className="no-print">
          <LiquidTrendTable title={`${liquidLineName(floor, lines, line)} 분석 표`} items={lineItems} results={lineResults} />
        </div>
      )}
    </section>
  )
}
