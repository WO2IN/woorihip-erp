'use client'

import { useMemo } from 'react'
import { formatNumber1 } from '@/lib/format'
import {
  monthKey,
  summarize,
  summarizeReply,
  type KpiKind,
  type InspectionLot,
  type KpiState,
  type PeriodStat,
} from '@/lib/incoming-kpi'
import { cn } from '@/lib/utils'
import {
  CloseStat,
  CloseStatRange,
  DefectGap,
  KpiPeriodPanel,
  PeriodLine,
  QuantityText,
  ReplyGap,
  SummaryRow,
  Verdict,
} from './parts'
import { OutgoingKpiVisual, RateBars, pct, quantityByMonth, rateChartAxis } from './charts'

export function quantityOutcome(lots: InspectionLot[]) {
  const producedQty = lots.reduce((sum, lot) => sum + (Number.isFinite(lot.quantity) ? lot.quantity : 0), 0)
  const defectQty = lots.filter((lot) => lot.result === 'fail').reduce((sum, lot) => sum + (Number.isFinite(lot.quantity) ? lot.quantity : 0), 0)
  const produced = producedQty > 0 ? producedQty : lots.length
  const defect = producedQty > 0 ? defectQty : lots.filter((lot) => lot.result === 'fail').length
  const rate = produced > 0 ? (defect / produced) * 100 : null
  return { produced, defect, rate }
}

export type StandardCloseReportData = {
  variant: 'inspection' | 'customer' | 'process'
  certificates: boolean
  months: PeriodStat[]
  total: PeriodStat
  quarters: PeriodStat[]
  halves: PeriodStat[]
  judged: number
  achieved: number
  zeroMonths?: number
  /** 고객부적합: 조치(완료+진행) 건수 */
  actionTotal?: number
  /** 고객부적합: 접수 없었던 달(연간·경과 월 기준) */
  noNcMonths?: number
  /** 출하검사: 월별 출하 수량(단위별) */
  shipped?: ReturnType<typeof quantityByMonth>
  /** 공정: 판정 월 중 최고·최저 불량률 */
  processRateHigh?: { label: string; rate: number }
  processRateLow?: { label: string; rate: number }
  processLotCount?: number
}

export function periodLine(row: PeriodStat, options?: { outgoing?: boolean }): PeriodLine {
  if (options?.outgoing) {
    const base = row.rateBase ?? 0
    const hasRate = base > 0
    return {
      key: row.key,
      label: row.label,
      counts: [hasRate ? base : null, hasRate || row.defect > 0 ? row.defect : null],
      rate: hasRate ? row.rate : null,
      target: row.target,
      ok: row.ok,
    }
  }
  const has = row.inspected > 0
  return { key: row.key, label: row.label, counts: [has ? row.inspected : null, has ? row.defect : null], rate: has ? row.rate : null, target: row.target, ok: row.ok }
}

export function aggregateProcessPeriod(slice: PeriodStat[], key: string, label: string): PeriodStat {
  const produced = slice.reduce((sum, month) => sum + month.inspected, 0)
  const defect = slice.reduce((sum, month) => sum + month.defect, 0)
  const rate = produced > 0 ? (defect / produced) * 100 : 0
  const target = Math.min(...slice.map((month) => month.target))
  return { key, label, inspected: produced, defect, rate, target, ok: produced > 0 ? rate <= target : null }
}

export function buildStandardCloseReport(input: {
  kind: KpiKind
  state: KpiState
  year: number
  certificates: boolean
  summary: ReturnType<typeof summarize>
}): StandardCloseReportData {
  const { kind, state, year, certificates, summary } = input
  if (kind === 'customer') {
    const reply = summarizeReply(state, year)
    const replied = reply.lots.filter((lot) => lot.scar === 'closed').length
    const acting = reply.lots.filter((lot) => lot.scar === 'action').length
    const elapsedMonths = year < new Date().getFullYear() ? 12 : year > new Date().getFullYear() ? 0 : new Date().getMonth() + 1
    const noNcMonths = reply.months.slice(0, elapsedMonths).filter((month) => month.inspected === 0).length
    return {
      variant: 'customer',
      certificates: false,
      months: reply.months,
      quarters: reply.quarters,
      halves: reply.halves,
      total: { ...reply.total, label: '누계' },
      judged: reply.judged,
      achieved: reply.achieved,
      actionTotal: replied + acting,
      noNcMonths,
    }
  }
  if (kind === 'process') {
    const lots = summary.lots
    const months = summary.months.map((month) => {
      const outcome = quantityOutcome(lots.filter((lot) => lot.date.startsWith(month.key)))
      const rate = outcome.rate ?? 0
      return {
        key: month.key,
        label: month.label,
        inspected: outcome.produced,
        defect: outcome.defect,
        rate,
        target: month.target,
        ok: outcome.rate == null ? null : outcome.rate <= month.target,
      }
    })
    const quarters = [0, 1, 2, 3].map((quarter) => aggregateProcessPeriod(months.slice(quarter * 3, quarter * 3 + 3), `Q${quarter + 1}`, `${quarter + 1}분기`))
    const halves = [0, 1].map((half) => aggregateProcessPeriod(months.slice(half * 6, half * 6 + 6), half === 0 ? 'H1' : 'H2', half === 0 ? '상반기' : '하반기'))
    const totalOutcome = quantityOutcome(lots)
    const total: PeriodStat = {
      key: String(year),
      label: '누계',
      inspected: totalOutcome.produced,
      defect: totalOutcome.defect,
      rate: totalOutcome.rate ?? 0,
      target: summary.total.target,
      ok: totalOutcome.rate == null ? null : totalOutcome.rate <= summary.total.target,
    }
    const judgedMonths = months.filter((month) => month.ok != null)
    const judged = judgedMonths.length
    const achieved = judgedMonths.filter((month) => month.ok).length
    const ranked = [...judgedMonths].sort((a, b) => a.rate - b.rate)
    const low = ranked[0]
    const high = ranked[ranked.length - 1]
    return {
      variant: 'process',
      certificates: false,
      months,
      quarters,
      halves,
      total,
      judged,
      achieved,
      processLotCount: lots.length,
      processRateLow: low ? { label: low.label, rate: low.rate } : undefined,
      processRateHigh: high ? { label: high.label, rate: high.rate } : undefined,
    }
  }
  return {
    variant: 'inspection',
    certificates,
    months: summary.months,
    quarters: summary.quarters,
    halves: summary.halves,
    total: { ...summary.total, label: '누계' },
    judged: summary.judged,
    achieved: summary.achieved,
    zeroMonths: summary.zeroMonths,
    ...(certificates ? { shipped: quantityByMonth(summary.lots) } : {}),
  }
}

export const QUANTITY_UNITS = ['Kg', 'EA', 'R'] as const

export type QuantityUnit = (typeof QUANTITY_UNITS)[number]

export function shippedUnits(shipped: ReturnType<typeof quantityByMonth>) {
  return QUANTITY_UNITS.filter((unit) => shipped.total[unit] > 0)
}

export function StandardCloseReport({ year, data, monthlyOnly = false }: {
  year: number
  data: StandardCloseReportData
  closed: Set<string>
  current: string
  canManage: boolean
  saving: boolean
  onToggle: (key: string) => void
  monthlyOnly?: boolean
}) {
  const { variant, certificates, months, total, quarters, halves, judged, achieved, zeroMonths, actionTotal, noNcMonths, shipped, processRateHigh, processRateLow } = data
  const higherBetter = variant === 'customer'
  const rateAxis = useMemo(() => rateChartAxis(months, higherBetter), [months, higherBetter])
  const labels = variant === 'customer'
    ? {
      chart: '월별 회신율 추이',
      chartNote: `막대: 회신율 · 점선: 목표 ${total.target}% 이상 · 초록 달성 · 빨강 미달 · 주황 꺾은선: 발생건수(접수, 우측 축)`,
      periodTitle: '분기 · 반기 회신율',
      heads: ['접수', '조치', '회신율'],
      colA: '접수',
      colB: '조치',
      rate: '회신율',
      unit: '건',
    }
    : variant === 'process'
      ? {
        chart: '월별 공정 불량률 추이',
        chartNote: `점선: 목표 ${total.target}% 이하 · 초록 달성 · 빨강 미달`,
        periodTitle: '분기 · 반기 공정 불량률',
        heads: ['생산량', '불량수량', '불량률'],
        colA: '생산량',
        colB: '불량수량',
        rate: '불량률',
        unit: '',
      }
      : {
        chart: certificates ? '월별 출하검사 현황' : '월별 불량률 추이',
        chartNote: certificates
          ? `막대=출하 Kg/EA + 불량률(%) · 회색 점선=목표`
          : `점선: 목표 ${total.target}% 이하 · 초록 달성 · 빨강 미달`,
        periodTitle: certificates ? '분기 · 반기 출하검사' : '분기 · 반기 수입검사',
        heads: certificates ? ['출하', '불량', '불량률'] : ['검사', '불량', '불량률'],
        colA: certificates ? '출하' : '검사',
        colB: '불량',
        rate: certificates ? '불량률' : '불량률',
        unit: certificates ? '' : 'LOT',
      }

  const formatCount = (value: number) => {
    if (variant === 'process') return formatNumber1(value)
    if (variant === 'customer') return `${value.toLocaleString('ko-KR')}건`
    if (certificates) return value.toLocaleString('ko-KR')
    return `${value.toLocaleString('ko-KR')} LOT`
  }

  const outgoingShipUnits: QuantityUnit[] =
    certificates && shipped ? (shippedUnits(shipped).length ? shippedUnits(shipped) : ['Kg']) : []
  const outgoingSplitShip = outgoingShipUnits.length > 0

  const colAOf = (row: PeriodStat) => (certificates ? row.rateBase ?? 0 : row.inspected)
  const hasRow = (row: PeriodStat) => {
    if (outgoingSplitShip && shipped) {
      if (row === total || row.label === '누계') {
        return outgoingShipUnits.some((unit) => shipped.total[unit] > 0) || row.defect > 0
      }
      const bucket = shipped.byMonth.get(row.key)
      const anyShip = outgoingShipUnits.some((unit) => (bucket?.[unit] ?? 0) > 0)
      return anyShip || row.defect > 0
    }
    return certificates ? (row.rateBase ?? 0) > 0 || row.defect > 0 : row.inspected > 0
  }
  const colAText = (row: PeriodStat) => {
    const value = colAOf(row)
    if (!value) return '—'
    return certificates && row.rateBaseUnit ? `${formatCount(value)} ${row.rateBaseUnit}` : formatCount(value)
  }
  const shipUnitCell = (monthKey: string, unit: QuantityUnit, active: boolean) => {
    if (!shipped || !active) return '—'
    return formatNumber1(shipped.byMonth.get(monthKey)?.[unit] ?? 0)
  }
  const shipUnitTotalCell = (unit: QuantityUnit) => {
    if (!shipped) return '—'
    return formatNumber1(shipped.total[unit] ?? 0)
  }

  const monthlyTable = (
      <article className="kpi-close-card kpi-close-report-card min-w-0 overflow-hidden rounded-2xl border bg-card shadow-sm print:overflow-visible print:shadow-none">
        <div className="kpi-close-report-head border-b px-4 py-3 print:px-2 print:py-1.5">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">월별 KPI 실적</h3>
          <p className="mt-0.5 text-[11px] text-muted-foreground print:hidden">{year}년 · {labels.colA} · {labels.colB} · {labels.rate}</p>
        </div>
        <div className="overflow-x-auto">
          <table className="kpi-close-report w-full table-fixed text-[11px]">
            <colgroup>
              <col className="w-[4.75rem]" />
            </colgroup>
            <thead>
              <tr className="border-b bg-muted/40 text-[11px] text-muted-foreground">
                <th className="py-2 pl-3 pr-2 text-left font-medium">구분</th>
                {months.map((month) => (
                  <th key={month.key} className="px-0.5 py-2 text-right font-medium">{month.label}</th>
                ))}
                <th className="py-2 pl-1 pr-2 text-right font-medium">합계</th>
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {variant === 'customer' ? (
                <>
                  <SummaryRow label="목표" months={months} cell={(month) => `${month.target}%`} total={`${total.target}%`} emphasis />
                  <SummaryRow label="접수" months={months} cell={(month) => (month.inspected ? formatCount(month.inspected) : '—')} total={total.inspected ? formatCount(total.inspected) : '—'} />
                  <SummaryRow label="조치" months={months} cell={(month) => (month.inspected ? formatCount(month.defect) : '—')} total={total.inspected ? formatCount(total.defect) : '—'} />
                  <SummaryRow label="회신율" months={months} cell={(month) => (month.inspected ? pct(month.rate) : '—')} total={total.inspected ? pct(total.rate) : '—'} />
                  <SummaryRow label="목표대비" months={months} cell={(month) => (month.inspected ? <ReplyGap rate={month.rate} target={month.target} /> : '—')} total={total.inspected ? <ReplyGap rate={total.rate} target={total.target} /> : '—'} compare totalOk={total.ok} />
                  <SummaryRow label="판정" months={months} cell={(month) => <Verdict ok={month.ok} compact />} total={`${achieved}/${judged}`} />
                </>
              ) : certificates ? (
                <>
                  <SummaryRow label="목표" months={months} cell={(month) => `${month.target}%`} total={`${total.target}%`} emphasis />
                  {outgoingShipUnits.map((unit) => (
                    <SummaryRow
                      key={unit}
                      label={`출하(${unit})`}
                      months={months}
                      cell={(month) => shipUnitCell(month.key, unit, hasRow(month))}
                      total={shipUnitTotalCell(unit)}
                    />
                  ))}
                  <SummaryRow label="불량" months={months} cell={(month) => (hasRow(month) ? formatCount(month.defect) : '—')} total={hasRow(total) ? formatCount(total.defect) : '—'} />
                  <SummaryRow label="불량률" months={months} cell={(month) => (hasRow(month) ? pct(month.rate) : '—')} total={hasRow(total) ? pct(total.rate) : '—'} danger />
                  <SummaryRow label="목표대비" months={months} cell={(month) => (hasRow(month) ? <DefectGap rate={month.rate} target={month.target} /> : '—')} total={hasRow(total) ? <DefectGap rate={total.rate} target={total.target} /> : '—'} compare totalOk={total.ok} />
                  <SummaryRow label="판정" months={months} cell={(month) => (hasRow(month) ? <Verdict ok={month.ok} compact passLabel="합격" failLabel="불합격" /> : '—')} total={`${achieved}/${judged}`} />
                </>
              ) : variant === 'process' ? (
                <>
                  <SummaryRow label="목표" months={months} cell={(month) => `${month.target}%`} total={`${total.target}%`} emphasis />
                  <SummaryRow label="생산량" months={months} cell={(month) => (hasRow(month) ? colAText(month) : '—')} total={hasRow(total) ? colAText(total) : '—'} />
                  <SummaryRow label="불량수량" months={months} cell={(month) => (hasRow(month) ? formatCount(month.defect) : '—')} total={hasRow(total) ? formatCount(total.defect) : '—'} />
                  <SummaryRow label="불량률" months={months} cell={(month) => (hasRow(month) ? pct(month.rate) : '—')} total={hasRow(total) ? pct(total.rate) : '—'} danger />
                  <SummaryRow label="목표대비" months={months} cell={(month) => (hasRow(month) ? <DefectGap rate={month.rate} target={month.target} /> : '—')} total={hasRow(total) ? <DefectGap rate={total.rate} target={total.target} /> : '—'} compare totalOk={total.ok} />
                  <SummaryRow label="판정" months={months} cell={(month) => (hasRow(month) ? <Verdict ok={month.ok} compact /> : '—')} total={`${achieved}/${judged}`} />
                </>
              ) : (
                <>
                  <SummaryRow label="목표" months={months} cell={(month) => `${month.target}%`} total={`${total.target}%`} emphasis />
                  <SummaryRow label="검사" months={months} cell={(month) => (hasRow(month) ? formatCount(month.inspected) : '—')} total={hasRow(total) ? formatCount(total.inspected) : '—'} />
                  <SummaryRow label="불량" months={months} cell={(month) => (hasRow(month) ? formatCount(month.defect) : '—')} total={hasRow(total) ? formatCount(total.defect) : '—'} />
                  <SummaryRow label="불량률" months={months} cell={(month) => (hasRow(month) ? pct(month.rate) : '—')} total={hasRow(total) ? pct(total.rate) : '—'} danger />
                  <SummaryRow label="목표대비" months={months} cell={(month) => (hasRow(month) ? <DefectGap rate={month.rate} target={month.target} /> : '—')} total={hasRow(total) ? <DefectGap rate={total.rate} target={total.target} /> : '—'} compare totalOk={total.ok} />
                  <SummaryRow label="판정" months={months} cell={(month) => (hasRow(month) ? <Verdict ok={month.ok} compact /> : '—')} total={`${achieved}/${judged}`} />
                </>
              )}
            </tbody>
          </table>
        </div>
      </article>
  )

  if (monthlyOnly) return monthlyTable

  return (
    <div className="kpi-close-delivery grid gap-4 print:gap-2">
      <div className={cn(
        'kpi-close-stats grid grid-cols-2 gap-2',
        'kpi-close-stats-5 sm:grid-cols-3 lg:grid-cols-5',
      )}>
        {variant === 'customer' ? (
          <>
            <CloseStat label="고객부적합 접수" value={total.inspected ? total.inspected.toLocaleString('ko-KR') : '0'} unit="건" tone={total.inspected ? 'rose' : undefined} />
            <CloseStat label="부적합 조치" value={String(actionTotal ?? 0)} unit="건" />
            <CloseStat label="누계 회신율" value={total.inspected ? total.rate.toFixed(3) : '—'} unit={total.inspected ? '%' : ''} tone={total.ok === false ? 'rose' : total.ok ? 'green' : undefined} />
            <CloseStat label="무부적합 월" value={`${noNcMonths ?? 0} / 12`} unit="개월" tone={(noNcMonths ?? 0) > 0 ? 'green' : undefined} />
            <CloseStat label="목표달성" value={`${achieved} / 12`} unit="개월" />
          </>
        ) : variant === 'process' ? (
          <>
            <CloseStat label="총 생산량(검사수량)" value={total.inspected ? formatNumber1(total.inspected) : '—'} unit="" />
            <CloseStat label="총 불량수량" value={total.defect ? formatNumber1(total.defect) : '0'} unit="" tone={total.defect > 0 ? 'rose' : undefined} />
            <CloseStat label="누계 공정 불량률" value={total.inspected ? total.rate.toFixed(3) : '—'} unit={total.inspected ? '%' : ''} tone={total.ok === false ? 'rose' : total.ok ? 'green' : undefined} />
            <CloseStatRange
              label="최고/최저 불량률"
              high={processRateHigh ? { value: `${processRateHigh.rate.toFixed(3)}%`, meta: processRateHigh.label } : undefined}
              low={processRateLow ? { value: `${processRateLow.rate.toFixed(3)}%`, meta: processRateLow.label } : undefined}
            />
            <CloseStat label="목표 달성 월수" value={`${achieved} / 12`} unit="개월" />
          </>
        ) : certificates && shipped ? (
          <>
            <CloseStat
              label="총 출하수량"
              value={<QuantityText bucket={shipped.total} />}
              unit=""
              compact
            />
            <CloseStat label="출하검사 수량" value={total.inspected ? total.inspected.toLocaleString('ko-KR') : '—'} unit="" />
            <CloseStat label="검출 불량수량" value={total.defect ? total.defect.toLocaleString('ko-KR') : '—'} unit="" tone={total.defect > 0 ? 'rose' : undefined} />
            <CloseStat label="출하검사 불량률" value={total.inspected ? total.rate.toFixed(3) : '—'} unit={total.inspected ? '%' : ''} tone={total.ok === false ? 'rose' : total.ok ? 'green' : undefined} />
            <CloseStat label="목표 달성 월수" value={`${achieved} / 12`} unit="개월" />
          </>
        ) : (
          <>
            <CloseStat label="총 검사 LOT" value={total.inspected ? total.inspected.toLocaleString('ko-KR') : '—'} unit={total.inspected ? 'LOT' : ''} />
            <CloseStat label="총 불량 LOT" value={total.defect ? total.defect.toLocaleString('ko-KR') : '—'} unit={total.defect ? 'LOT' : ''} tone={total.defect > 0 ? 'rose' : undefined} />
            <CloseStat label="누계 LOT 불량률" value={total.inspected ? total.rate.toFixed(3) : '—'} unit={total.inspected ? '%' : ''} tone={total.ok === false ? 'rose' : total.ok ? 'green' : undefined} />
            <CloseStat label="무불량(0 LOT) 월수" value={`${zeroMonths ?? 0} / 12`} unit="개월" tone={(zeroMonths ?? 0) > 0 ? 'green' : undefined} />
            <CloseStat label="목표 달성월수" value={`${achieved} / 12`} unit="개월" />
          </>
        )}
      </div>

      <div className="kpi-close-top grid gap-4 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <article className="kpi-close-card kpi-close-chart-card flex min-w-0 flex-col rounded-2xl border bg-card p-4 shadow-sm print:shadow-none">
          <h3 className="mb-3 text-sm font-bold text-slate-900 dark:text-white">{labels.chart}</h3>
          {certificates && shipped ? (
            <OutgoingKpiVisual year={year} months={months} shipped={shipped} target={total.target} />
          ) : (
            <RateBars months={months} target={total.target} min={rateAxis.min} max={rateAxis.max} ticks={rateAxis.ticks} countLine={variant === 'customer'} />
          )}
          <p className="kpi-close-chart-note mt-2 text-[11px] text-muted-foreground">{labels.chartNote}</p>
        </article>
        <KpiPeriodPanel
          className="kpi-close-card"
          title={labels.periodTitle}
          aside={certificates && shipped ? `단위 ${outgoingUnitLegend(shipped)}` : undefined}
          heads={labels.heads}
          quarters={quarters.map((row) => periodLine(row, { outgoing: certificates }))}
          halves={halves.map((row) => periodLine(row, { outgoing: certificates }))}
          total={periodLine(total, { outgoing: certificates })}
          higherBetter={higherBetter}
        />
      </div>

      {monthlyTable}
    </div>
  )
}

export function DeliveryCloseReport({ year, months, ordersByMonth, total, quarters, halves, monthlyOnly = false }: {
  year: number
  months: PeriodStat[]
  ordersByMonth: Record<string, number>
  total: PeriodStat
  quarters: PeriodStat[]
  halves: PeriodStat[]
  closed: Set<string>
  current: string
  canManage: boolean
  saving: boolean
  onToggle: (key: string) => void
  monthlyOnly?: boolean
}) {
  const orderTotal = useMemo(() => Object.values(ordersByMonth).reduce((sum, count) => sum + count, 0), [ordersByMonth])
  const rateAxis = useMemo(() => rateChartAxis(months, true), [months])

  const quarterOrders = [0, 1, 2, 3].map((quarter) =>
    months.slice(quarter * 3, quarter * 3 + 3).reduce((sum, month) => sum + (ordersByMonth[month.key] ?? 0), 0),
  )
  const halfOrders = [0, 1].map((half) =>
    months.slice(half * 6, half * 6 + 6).reduce((sum, month) => sum + (ordersByMonth[month.key] ?? 0), 0),
  )

  const deliveryJudged = months.filter((month) => month.ok != null).length
  const deliveryAchieved = months.filter((month) => month.ok).length

  const monthlyTable = (
      <article className="kpi-close-card kpi-close-report-card min-w-0 overflow-hidden rounded-2xl border bg-card shadow-sm print:overflow-visible print:shadow-none">
        <div className="kpi-close-report-head border-b px-4 py-3 print:px-2 print:py-1.5">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">월별 KPI 실적</h3>
          <p className="mt-0.5 text-[11px] text-muted-foreground print:hidden">{year}년 · 발주·납품·지연·준수율</p>
        </div>
        <div className="overflow-x-auto">
          <table className="kpi-close-report w-full table-fixed text-[11px]">
            <colgroup>
              <col className="w-[4.75rem]" />
            </colgroup>
            <thead>
              <tr className="border-b bg-muted/40 text-[11px] text-muted-foreground">
                <th className="py-2 pl-3 pr-2 text-left font-medium">구분</th>
                {months.map((month) => (
                  <th key={month.key} className="px-0.5 py-2 text-right font-medium">{month.label}</th>
                ))}
                <th className="py-2 pl-1 pr-2 text-right font-medium">합계</th>
              </tr>
            </thead>
            <tbody className="tabular-nums">
              <SummaryRow label="목표" months={months} cell={(month) => `${month.target}%`} total={`${total.target}%`} emphasis />
              <SummaryRow
                label="발주"
                months={months}
                cell={(month) => {
                  const orders = ordersByMonth[month.key] ?? 0
                  return orders ? `${orders.toLocaleString('ko-KR')}건` : '—'
                }}
                total={orderTotal ? `${orderTotal.toLocaleString('ko-KR')}건` : '—'}
              />
              <SummaryRow label="납품" months={months} cell={(month) => (month.inspected ? `${month.inspected.toLocaleString('ko-KR')}건` : '—')} total={total.inspected ? `${total.inspected.toLocaleString('ko-KR')}건` : '—'} />
              <SummaryRow label="지연" months={months} cell={(month) => (month.inspected ? `${month.defect.toLocaleString('ko-KR')}건` : '—')} total={total.inspected ? `${total.defect.toLocaleString('ko-KR')}건` : '—'} />
              <SummaryRow label="준수율" months={months} cell={(month) => (month.inspected ? pct(month.rate) : '—')} total={total.inspected ? pct(total.rate) : '—'} />
              <SummaryRow label="목표대비" months={months} cell={(month) => (month.inspected ? <ReplyGap rate={month.rate} target={month.target} /> : '—')} total={total.inspected ? <ReplyGap rate={total.rate} target={total.target} /> : '—'} compare totalOk={total.ok} />
              <SummaryRow label="판정" months={months} cell={(month) => <Verdict ok={month.ok} compact />} total={`${deliveryAchieved}/${deliveryJudged}`} />
            </tbody>
          </table>
        </div>
      </article>
  )

  if (monthlyOnly) return monthlyTable

  return (
    <div className="kpi-close-delivery grid gap-4 print:gap-2">
      <div className="kpi-close-stats kpi-close-stats-5 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
        <CloseStat label="목표" value={String(total.target)} unit="%" />
        <CloseStat label="발주건" value={orderTotal ? orderTotal.toLocaleString('ko-KR') : '—'} unit={orderTotal ? '건' : ''} />
        <CloseStat label="납품건" value={total.inspected ? total.inspected.toLocaleString('ko-KR') : '—'} unit={total.inspected ? '건' : ''} />
        <CloseStat label="납기지연건" value={total.inspected ? total.defect.toLocaleString('ko-KR') : '—'} unit={total.inspected ? '건' : ''} tone="rose" />
        <CloseStat label="납기준수율" value={total.inspected ? total.rate.toFixed(3) : '—'} unit={total.inspected ? '%' : ''} tone={total.ok === false ? 'rose' : total.ok ? 'green' : undefined} />
      </div>

      <div className="kpi-close-top grid gap-4 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <article className="kpi-close-card kpi-close-chart-card flex min-w-0 flex-col rounded-2xl border bg-card p-4 shadow-sm print:shadow-none">
          <h3 className="mb-3 text-sm font-bold text-slate-900 dark:text-white">월별 납기준수율 추이</h3>
          <RateBars months={months} target={total.target} min={rateAxis.min} max={rateAxis.max} ticks={rateAxis.ticks} />
          <p className="kpi-close-chart-note mt-2 text-[11px] text-muted-foreground">점선: 목표 {total.target}% · 초록 달성 · 빨강 미달</p>
        </article>

        <KpiPeriodPanel
          className="kpi-close-card"
          title="분기 · 반기 납기준수"
          heads={['발주', '납품', '지연', '준수율']}
          quarters={quarters.map((row, index) => deliveryLine(row, quarterOrders[index] ?? 0))}
          halves={halves.map((row, index) => deliveryLine(row, halfOrders[index] ?? 0))}
          total={deliveryLine(total, orderTotal)}
          higherBetter
        />
      </div>

      {monthlyTable}
    </div>
  )
}

export function KpiClosePrintSheet({ title, year, months, closed, sample, delivery, customer, deliveryReport, standardReport, canManage, saving, onToggle }: {
  title: string
  year: number
  months: PeriodStat[]
  closed: Set<string>
  sample: boolean
  delivery: boolean
  customer: boolean
  deliveryReport?: { ordersByMonth: Record<string, number>; total: PeriodStat; quarters: PeriodStat[]; halves: PeriodStat[] }
  standardReport?: StandardCloseReportData
  canManage: boolean
  saving: boolean
  onToggle: (key: string) => void
}) {
  const today = new Date()
  const current = monthKey(today.getFullYear(), today.getMonth() + 1)
  const reportLayout = Boolean((delivery && deliveryReport) || standardReport)

  return (
    <section className={cn('kpi-close-sheet grid gap-4', reportLayout && 'kpi-close-sheet-delivery')}>
      <div className="kpi-close-head">
        <p className="text-xs font-semibold text-muted-foreground">WOORI-HIP · {title}</p>
        <h2 className="mt-0.5 text-lg font-bold text-slate-900 dark:text-white">
          {delivery ? `${year}년 납기준수 보고서` : reportLayout ? `${year}년 KPI 보고서` : `${year}년 월마감`}
        </h2>
        <p className="mt-1 text-xs text-muted-foreground">
          출력일 {today.toLocaleDateString('ko-KR')}
          {sample ? ' · 예시 데이터' : ''}
        </p>
      </div>

      {delivery && deliveryReport ? (
        <DeliveryCloseReport
          year={year}
          months={months}
          ordersByMonth={deliveryReport.ordersByMonth}
          total={deliveryReport.total}
          quarters={deliveryReport.quarters}
          halves={deliveryReport.halves}
          closed={closed}
          current={current}
          canManage={canManage}
          saving={saving}
          onToggle={onToggle}
        />
      ) : standardReport ? (
        <StandardCloseReport
          year={year}
          data={standardReport}
          closed={closed}
          current={current}
          canManage={canManage}
          saving={saving}
          onToggle={onToggle}
        />
      ) : null}
    </section>
  )
}

export function outgoingUnitLegend(shipped: ReturnType<typeof quantityByMonth>) {
  const units = shippedUnits(shipped)
  if (!units.length) return 'KG / EA'
  return units.map((unit) => (unit === 'Kg' ? 'KG' : unit)).join(' / ')
}

export function deliveryLine(row: PeriodStat, orders: number): PeriodLine {
  const has = row.inspected > 0
  return {
    key: row.key,
    label: row.label,
    counts: [orders || null, has ? row.inspected : null, has ? row.defect : null],
    rate: has ? row.rate : null,
    target: row.target,
    ok: row.ok,
  }
}
