'use client'

import { useEffect, useState } from 'react'
import { Printer, Table2 } from 'lucide-react'
import { toast } from 'sonner'
import { BAND_BUTTON_PRIMARY } from '@/components/shared/page-header'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { LiquidCompareChart } from '@/components/checksheets/liquid-compare-chart'
import { LiquidTrendTable } from '@/components/checksheets/liquid-trend-table'
import { FilterSelect } from '@/components/shared/list-filters'
import { apiRequest } from '@/lib/auth-client'
import { localIsoDate, shiftIsoDate } from '@/lib/date-nav'
import { liquidLineName, type LiquidFloor, type LiquidItem, type LiquidResult } from '@/lib/liquid-analysis'
import type { ProductionLine } from '@/lib/production-lines'

const PERIODS = [30, 90, 180, 365]
const TABLE_PERIODS = [14, 30, 60, 90, 180, 365]
const TRIGGER = 'h-10 rounded-xl bg-card px-3 shadow-sm'

export function LiquidTrendTab({ floor, lines, process, items }: { floor: LiquidFloor; lines: ProductionLine[]; process: string; items: LiquidItem[] }) {
  const options = items.filter((item) => !process || item.process === process)
  const [picked, setPicked] = useState<number | null>(null)
  const [days, setDays] = useState(90)
  const [tableOpen, setTableOpen] = useState(false)
  const [tableDays, setTableDays] = useState(30)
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

  const lineItems = items.filter((other) => other.lineNo === line && (!process || other.process === process))
  const lineResults = results.filter((row) => row.lineNo === line)

  const to = localIsoDate()
  return (
    <section className="liquid-trend space-y-3">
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
        {lineNos.length > 1 && (
        <FilterSelect
          compact
          label="라인"
          className={`${TRIGGER} min-w-40`}
          value={String(line)}
          options={lineNos.map(String)}
          format={(value) => liquidLineName(floor, lines, Number(value))}
          onChange={(value) => setPicked(Number(value))}
        />
        )}
        <FilterSelect
          compact
          label="기간"
          className={`${TRIGGER} min-w-32`}
          value={String(days)}
          options={PERIODS.map(String)}
          format={(value) => `최근 ${value}일`}
          onChange={(value) => setDays(Number(value))}
        />
        {lineResults.length > 0 && (
          <Button variant="outline" className="ml-auto h-10 px-4" onClick={() => setTableOpen(true)}>
            <Table2 className="mr-2 h-4 w-4" />
            분석 표 보기
          </Button>
        )}
        <Button className={`${lineResults.length > 0 ? '' : 'ml-auto '}h-10 px-4 ${BAND_BUTTON_PRIMARY}`} onClick={() => window.print()}>
          <Printer className="mr-2 h-4 w-4" />
          출력
        </Button>
      </div>

      <LiquidCompareChart key={`${line}-${process}`} items={lineItems} results={lineResults} />

      <Dialog open={tableOpen} onOpenChange={setTableOpen}>
        <DialogContent overlayClassName="z-[80]" className="no-print z-[80] flex h-[92vh] w-[96vw] max-w-none flex-col gap-0 overflow-hidden p-3 sm:max-w-none">
          <DialogTitle className="sr-only">{liquidLineName(floor, lines, line)} 분석 표</DialogTitle>
          <div className="min-h-0 flex-1 pt-6">
            <LiquidTrendTable
              tall
              title={`${liquidLineName(floor, lines, line)} 분석 표`}
              titleExtra={
                <FilterSelect
                  compact
                  label="기간"
                  className="h-8 min-w-28 rounded-lg bg-card px-2.5 text-xs"
                  value={String(Math.min(tableDays, days))}
                  options={TABLE_PERIODS.filter((period) => period <= days).map(String)}
                  format={(value) => `최근 ${value}일`}
                  onChange={(value) => setTableDays(Number(value))}
                />
              }
              items={lineItems}
              results={lineResults.filter((row) => row.date >= shiftIsoDate(localIsoDate(), 1 - Math.min(tableDays, days)))}
            />
          </div>
        </DialogContent>
      </Dialog>
    </section>
  )
}
