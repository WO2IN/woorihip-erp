'use client'

import { useMemo } from 'react'
import { BarChart3, CheckCircle2, Package, Target, TriangleAlert, Trophy } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { formatNumber1 } from '@/lib/format'
import type { Floor3WorkLog } from '@/lib/floor3-work-log'
import {
  kpiMonthNotYetArrived,
  deliveryOrderCountIndex,
  shipmentCountForYear,
  summarize,
  summarizeOutgoingKpi,
  summarizeDeliveryKpi,
  summarizeReply,
  formatKpiRateFromParts,
  type OutgoingFloorScope,
  type Floor,
  type KpiState,
  type PeriodStat,
} from '@/lib/incoming-kpi'
import { cn } from '@/lib/utils'
import {
  Card,
  DefectGap,
  Empty,
  KpiPeriodPanel,
  Legend,
  ReplyGap,
  StatTile,
  StatTileRange,
  SummaryRow,
  Verdict,
} from './parts'
import { KpiRateBarChart, OutgoingKpiVisual, pct, quantityByMonth } from './charts'
import {
  QuantityUnit,
  deliveryLine,
  outgoingUnitLegend,
  periodLine,
  quantityOutcome,
  shippedUnits,
} from './close-report'

export function Overview({
  state,
  year,
  certificates = false,
  customer = false,
  process = false,
  delivery = false,
  shipmentByMonth = {},
  onOpenTargets,
  summaryTableTitle,
  workLogs = [],
  outgoingFloor = 'all',
  onSelectOutgoingFloor,
}: {
  state: KpiState
  year: number
  certificates?: boolean
  customer?: boolean
  process?: boolean
  delivery?: boolean
  shipmentByMonth?: Record<string, number>
  onOpenTargets?: () => void
  summaryTableTitle: string
  workLogs?: Floor3WorkLog[]
  outgoingFloor?: OutgoingFloorScope
  onSelectOutgoingFloor?: (floor: OutgoingFloorScope) => void
}) {
  const summary = useMemo(() => {
    if (delivery) return summarizeDeliveryKpi(state, year, shipmentByMonth)
    if (certificates) return summarizeOutgoingKpi(state, workLogs, year, outgoingFloor)
    return summarize(state, year)
  }, [certificates, delivery, outgoingFloor, shipmentByMonth, state, workLogs, year])
  const { total, months, quarters, halves, judged, achieved, zeroMonths } = summary
  const scopedSummaryTitle =
    certificates && outgoingFloor !== 'all' ? `${summaryTableTitle} · ${outgoingFloor}층` : summaryTableTitle
  const deliveryOrderByMonth = useMemo(() => {
    if (!delivery) return { map: new Map<string, number>(), total: 0 }
    const index = deliveryOrderCountIndex(state.lots, shipmentByMonth, year)
    const map = new Map(Object.entries(index))
    return { map, total: Object.values(index).reduce((sum, count) => sum + count, 0) }
  }, [delivery, shipmentByMonth, state.lots, year])
  const deliveryPeriodOrders = useMemo(() => {
    if (!delivery) return { quarters: [] as number[], halves: [] as number[] }
    const sumKeys = (keys: string[]) => keys.reduce((sum, key) => sum + (deliveryOrderByMonth.map.get(key) ?? 0), 0)
    return {
      quarters: [0, 1, 2, 3].map((quarter) => sumKeys(months.slice(quarter * 3, quarter * 3 + 3).map((month) => month.key))),
      halves: [0, 1].map((half) => sumKeys(months.slice(half * 6, half * 6 + 6).map((month) => month.key))),
    }
  }, [delivery, deliveryOrderByMonth.map, months])
  const replySummary = useMemo(() => (customer ? summarizeReply({ ...state, lots: summary.lots }, year) : null), [customer, state, summary.lots, year])
  const shipped = useMemo(() => quantityByMonth(summary.lots), [summary.lots])
  const outgoingMonthOpen = (key: string) => {
    const month = months.find((item) => item.key === key)
    if (!kpiMonthNotYetArrived(year, key)) return true
    if (!month) return false
    const rateBase = 'rateBase' in month && typeof month.rateBase === 'number' ? month.rateBase : 0
    return rateBase > 0 || month.defect > 0 || month.inspected > 0
  }
  const achieveRate = judged ? Math.round((achieved / judged) * 100) : 0
  const received = customer ? summary.lots.filter((lot) => lot.result === 'fail') : []
  const replied = received.filter((lot) => lot.scar === 'closed').length
  const acting = received.filter((lot) => lot.scar === 'action').length
  const replyRate = received.length ? (replied / received.length) * 100 : null
  const customerChart = useMemo(() => months.map((month) => {
    const lots = summary.lots.filter((lot) => lot.date.startsWith(month.key) && lot.result === 'fail')
    return { ...month, received: lots.length, closed: lots.filter((lot) => lot.scar === 'closed').length }
  }), [months, summary.lots])
  const elapsedMonths = year < new Date().getFullYear() ? 12 : year > new Date().getFullYear() ? 0 : new Date().getMonth() + 1
  const quietMonths = customerChart.slice(0, elapsedMonths).filter((month) => month.received === 0).length
  const processTotals = process ? quantityOutcome(summary.lots) : null
  const processMonths = process
    ? months.map((month) => {
        const outcome = quantityOutcome(summary.lots.filter((lot) => lot.date.startsWith(month.key)))
        return {
          ...month,
          produced: outcome.produced,
          defectQty: outcome.defect,
          qtyRate: outcome.rate,
          ok: outcome.rate == null ? null : outcome.rate <= month.target,
        }
      })
    : []
  const processJudged = processMonths.filter((month) => month.ok != null)
  const processAchievedMonths = processJudged.filter((month) => month.ok)
  const processRanked = [...processJudged].sort((a, b) => (a.qtyRate ?? 0) - (b.qtyRate ?? 0))
  const processLow = processRanked[0]
  const processHigh = processRanked[processRanked.length - 1]
  const processAchieveRate = processJudged.length ? Math.round((processAchievedMonths.length / processJudged.length) * 100) : 0
  const processPeriods = (size: number, labelOf: (index: number) => string) => Array.from({ length: 12 / size }, (_, index) => {
    const slice = processMonths.slice(index * size, index * size + size)
    const produced = slice.reduce((sum, month) => sum + month.produced, 0)
    const defect = slice.reduce((sum, month) => sum + month.defectQty, 0)
    const rate = produced > 0 ? (defect / produced) * 100 : 0
    const target = Math.min(...slice.map((month) => month.target))
    return { key: `${labelOf(index)}`, label: labelOf(index), inspected: produced, defect, rate, target, ok: produced > 0 ? rate <= target : null }
  })
  const periodHeads = customer ? ['접수', '조치', '회신율'] : process ? ['생산량', '불량수량', '불량률'] : certificates ? ['출하', '불량', '불량률'] : ['검사', '불량', '불량률']
  const periodQuarters: PeriodStat[] = customer ? replySummary?.quarters ?? [] : process ? processPeriods(3, (index) => `${index + 1}분기`) : quarters
  const periodHalves: PeriodStat[] = customer ? replySummary?.halves ?? [] : process ? processPeriods(6, (index) => (index === 0 ? '상반기' : '하반기')) : halves
  const periodTotal: PeriodStat = customer && replySummary
    ? replySummary.total
    : process && processTotals
      ? { key: 'total', label: '누계', inspected: processTotals.produced, defect: processTotals.defect, rate: processTotals.rate ?? 0, target: total.target, ok: processTotals.rate == null ? null : processTotals.rate <= total.target }
      : total
  const deliveryShipTotal = useMemo(
    () => (delivery ? shipmentCountForYear(shipmentByMonth, year, months.map((month) => month.key)) : 0),
    [delivery, shipmentByMonth, year, months],
  )
  const overviewRateMonths = useMemo((): PeriodStat[] => {
    if (customer && replySummary) return replySummary.months
    if (process) {
      return processMonths.map((month) => ({
        key: month.key,
        label: month.label,
        inspected: month.produced,
        defect: month.defectQty,
        rate: month.qtyRate ?? 0,
        target: month.target,
        ok: month.ok,
      }))
    }
    return months
  }, [customer, replySummary, process, processMonths, months])
  const overviewChartTarget = customer && replySummary ? replySummary.total.target : total.target
  const overviewRateJudged = customer && replySummary ? replySummary.judged : process ? processJudged.length : judged
  const overviewChartTitle = delivery
    ? '월별 납기준수율 추이'
    : customer
      ? '월별 회신율 추이'
      : process
        ? '월별 공정 불량률 추이'
        : certificates
          ? '월별 출하검사 현황'
          : '월별 LOT 불량률'
  const outgoingLegend: [string, string][] = [
    ['bg-blue-600', '출하 Kg 막대'],
    ['bg-violet-500', '출하 EA 막대'],
    ['bg-emerald-500', '불량률(목표 이하)'],
    ['bg-rose-500', '불량률(목표 초과)'],
    ['border border-dashed border-blue-400 bg-transparent', `목표 ${total.target}%`],
  ]
  const rateLegend: [string, string][] = [
    ['bg-emerald-600', '목표 달성'],
    ['bg-rose-500', '미달'],
    ['border border-dashed border-slate-400 bg-transparent', '목표'],
  ]
  const shipUnits = shippedUnits(shipped)
  const primaryShipUnit = defaultShipUnit(shipped)
  const otherShipText = shipUnits
    .filter((unit) => unit !== primaryShipUnit)
    .map((unit) => `${formatNumber1(shipped.total[unit])} ${unit}`)
    .join(' · ')

  return (
    <div className="space-y-3">
      <section className="grid min-w-0 gap-3 sm:grid-cols-2 xl:grid-cols-5 xl:gap-4">
        {delivery ? (
          <>
            <StatTile
              icon={Target}
              label="목표"
              value={String(total.target)}
              unit="%"
              sub={`${year}년 연간 KPI · 이상`}
            />
            <StatTile
              icon={Package}
              label="발주건"
              value={deliveryOrderByMonth.total ? deliveryOrderByMonth.total.toLocaleString('ko-KR') : '—'}
              unit={deliveryOrderByMonth.total ? '건' : undefined}
              sub={`${year}년 누계`}
            />
            <StatTile
              icon={Package}
              label="납품건"
              value={deliveryShipTotal ? deliveryShipTotal.toLocaleString('ko-KR') : '—'}
              unit={deliveryShipTotal ? '건' : undefined}
              sub="성적서(출고) 기준"
            />
            <StatTile
              icon={TriangleAlert}
              label="납기지연건"
              value={total.inspected ? total.defect.toLocaleString('ko-KR') : '—'}
              unit={total.inspected ? '건' : undefined}
              sub={total.inspected ? `약 ${((total.defect / total.inspected) * 100).toFixed(3)}%` : '납품 없음'}
              tone="rose"
            />
            <StatTile
              icon={CheckCircle2}
              label="납기준수율"
              value={total.inspected ? total.rate.toFixed(3) : '—'}
              unit={total.inspected ? '%' : undefined}
              sub={total.inspected ? (total.ok ? '연간 목표 달성' : '연간 목표 미달') : '납품 실적 없음'}
              tone={total.ok === false ? 'rose' : total.ok ? 'green' : undefined}
            />
          </>
        ) : process && processTotals ? (
          <>
            <StatTile
              icon={Package}
              label="총 생산량(검사수량)"
              value={formatNumber1(processTotals.produced)}
              sub={`${year}년 누계 · 검사 ${summary.lots.length.toLocaleString('ko-KR')}건`}
            />
            <StatTile icon={TriangleAlert} label="총 불량수량" value={formatNumber1(processTotals.defect)} sub={`${year}년 누계`} tone={processTotals.defect > 0 ? 'rose' : undefined} />
            <StatTile icon={CheckCircle2} label="누계 공정 불량률" value={processTotals.rate == null ? '—' : processTotals.rate.toFixed(3)} unit={processTotals.rate == null ? undefined : '%'} sub={`목표 ${total.target}% 이하`} tone={processTotals.rate == null ? undefined : processTotals.rate <= total.target ? 'green' : 'rose'} />
            <StatTileRange
              icon={BarChart3}
              title="최고/최저 불량률"
              high={processJudged.length && processHigh?.qtyRate != null ? { value: `${processHigh.qtyRate.toFixed(3)}%`, meta: processHigh.label, tone: processHigh.ok === false ? 'rose' : undefined } : undefined}
              low={processJudged.length && processLow?.qtyRate != null ? { value: `${processLow.qtyRate.toFixed(3)}%`, meta: processLow.label, tone: 'green' } : undefined}
              emptyLabel="판정할 달 없음"
            />
            <StatTile
              icon={Trophy}
              label="목표 달성 월수"
              value={`${processAchievedMonths.length} / 12`}
              unit="개월"
              sub={processJudged.length ? `달성률 ${processAchieveRate}% · 판정 ${processJudged.length}개월` : '판정할 달 없음'}
            />
          </>
        ) : customer ? (
          <>
            <StatTile icon={Package} label="고객부적합 접수" value={received.length.toLocaleString('ko-KR')} unit="건" sub={`${year}년 누계`} tone={received.length ? 'rose' : undefined} />
            <StatTile icon={TriangleAlert} label="부적합 조치" value={(replied + acting).toLocaleString('ko-KR')} unit="건" sub={`완료 ${replied} · 진행 ${acting}`} />
            <StatTile icon={CheckCircle2} label="누계 회신율" value={replyRate == null ? '—' : replyRate.toFixed(3)} unit={replyRate == null ? undefined : '%'} sub={received.length ? `완료 ${replied} / 접수 ${received.length}` : '접수 없음'} tone={replyRate == null ? undefined : replyRate >= total.target ? 'green' : 'rose'} />
            <StatTile
              icon={CheckCircle2}
              label="무부적합 월"
              value={`${quietMonths} / 12`}
              unit="개월"
              sub={`${year}년 · 경과 ${elapsedMonths}개월 중`}
              tone={quietMonths > 0 ? 'green' : undefined}
            />
            <StatTile
              icon={Trophy}
              label="목표달성"
              value={`${replySummary?.achieved ?? 0} / 12`}
              unit="개월"
              sub={replySummary?.judged ? `달성률 ${Math.round((replySummary.achieved / replySummary.judged) * 100)}% · 판정 ${replySummary.judged}개월` : '접수된 달 없음'}
            />
          </>
        ) : certificates ? (
          <>
            {outgoingFloor === 'all' && 'floors' in summary && summary.floors.length > 0 && (
              <div className="col-span-full grid gap-2 sm:grid-cols-3">
                {summary.floors.map((row) => (
                  <button
                    key={row.key}
                    type="button"
                    onClick={() => onSelectOutgoingFloor?.(row.key as Floor)}
                    className="rounded-xl border bg-card px-3 py-2.5 text-left shadow-sm transition-colors hover:border-cyan-500/40 hover:bg-cyan-50/50 dark:hover:bg-cyan-950/20"
                  >
                    <p className="text-xs font-semibold text-muted-foreground">{row.label}</p>
                    <p className="mt-1 text-lg font-bold tabular-nums text-foreground">
                      {row.rateBase && row.rateBase > 0 ? row.rate.toFixed(3) : '—'}
                      {row.rateBase && row.rateBase > 0 ? <span className="ml-0.5 text-xs font-medium text-muted-foreground">%</span> : null}
                    </p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                      불량 {row.defect.toLocaleString('ko-KR')} · 출하 {row.rateBase ? row.rateBase.toLocaleString('ko-KR') : '—'}
                      {row.rateBaseUnit ? ` ${row.rateBaseUnit}` : ''}
                    </p>
                  </button>
                ))}
              </div>
            )}
            <StatTile
              icon={Package}
              label="총 출하수량"
              value={shipUnits.length ? formatNumber1(shipped.total[primaryShipUnit]) : '—'}
              unit={shipUnits.length ? primaryShipUnit : undefined}
              sub={otherShipText ? `+ ${otherShipText}` : `${year}년 성적서 누계`}
            />
            <StatTile
              icon={BarChart3}
              label="출하검사 수량"
              value={total.inspected ? total.inspected.toLocaleString('ko-KR') : '—'}
              sub={`${year}년 작업일보 검사시료`}
            />
            <StatTile
              icon={TriangleAlert}
              label="검출 불량수량"
              value={total.defect ? total.defect.toLocaleString('ko-KR') : '—'}
              sub={`${year}년 작업일보 불량수`}
              tone={total.defect > 0 ? 'rose' : undefined}
            />
            <StatTile
              icon={CheckCircle2}
              label="출하검사 불량률"
              value={total.rateBase && total.rateBase > 0 ? total.rate.toFixed(3) : '—'}
              unit={total.rateBase && total.rateBase > 0 ? '%' : undefined}
              sub={`불량 ÷ 출하 · 목표 ${total.target}% 이하`}
              tone={total.ok === false ? 'rose' : total.ok ? 'green' : undefined}
            />
            <StatTile
              icon={Trophy}
              label="목표 달성 월수"
              value={`${achieved} / 12`}
              unit="개월"
              sub={judged ? `달성률 ${achieveRate}% · 판정 ${judged}개월` : '출하 실적 있는 달 없음'}
            />
          </>
        ) : (
          <>
            <StatTile
              icon={Package}
              label="총 검사 LOT"
              value={total.inspected.toLocaleString('ko-KR')}
              unit="LOT"
              sub={`${year}년 누계`}
            />
            <StatTile
              icon={TriangleAlert}
              label="총 불량 LOT"
              value={total.defect.toLocaleString('ko-KR')}
              unit="LOT"
              sub={`${year}년 누계`}
              tone={total.defect > 0 ? 'rose' : undefined}
            />
            <StatTile
              icon={CheckCircle2}
              label="누계 LOT 불량률"
              value={total.inspected ? total.rate.toFixed(3) : '—'}
              unit={total.inspected ? '%' : undefined}
              sub={`목표 ${total.target}% 이하`}
              tone={total.ok === false ? 'rose' : total.ok ? 'green' : undefined}
            />
            <StatTile
              icon={CheckCircle2}
              label="무불량(0 LOT) 월수"
              value={`${zeroMonths} / 12`}
              unit="개월"
              sub={judged ? `판정 ${judged}개월` : '판정한 달 없음'}
              tone={zeroMonths > 0 ? 'green' : undefined}
            />
            <StatTile
              icon={Trophy}
              label="목표 달성월수"
              value={`${achieved} / 12`}
              unit="개월"
              sub={judged ? `달성률 ${achieveRate}% · 판정 ${judged}개월` : '검사한 달 없음'}
            />
          </>
        )}
      </section>

      <section className={cn(
        'grid min-w-0 gap-4 xl:min-h-[22rem] xl:items-stretch',
        certificates
          ? 'xl:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]'
          : 'xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]',
      )}>
        <Card
          className="flex h-full min-h-[18rem] flex-col xl:min-h-0"
          title={overviewChartTitle}
          aside={<Legend items={certificates ? outgoingLegend : customer ? [...rateLegend, ['bg-amber-500', '발생건수(접수)']] : rateLegend} />}
        >
          {certificates ? (
            <OutgoingKpiVisual year={year} months={months} shipped={shipped} target={total.target} className="min-h-0 flex-1" />
          ) : overviewRateJudged === 0 ? (
            <div className="flex min-h-[280px] flex-1 items-center justify-center">
              <Empty text={customer ? `${year}년 접수된 고객부적합이 없습니다.` : delivery ? `${year}년 납품 기록이 없습니다.` : `${year}년 검사 기록이 없습니다.`} />
            </div>
          ) : (
            <div className="flex min-h-0 flex-1 flex-col">
              <KpiRateBarChart
                months={overviewRateMonths}
                target={overviewChartTarget}
                customer={customer}
                process={process}
                delivery={delivery}
                certificates={false}
              />
            </div>
          )}
        </Card>

        <div className="flex min-h-0 min-w-0 flex-col xl:h-full">
          {delivery ? (
            <KpiPeriodPanel
              title="분기 · 반기 납기준수"
              heads={['발주', '납품', '지연', '준수율']}
              quarters={quarters.map((row, index) => deliveryLine(row, deliveryPeriodOrders.quarters[index] ?? 0))}
              halves={halves.map((row, index) => deliveryLine(row, deliveryPeriodOrders.halves[index] ?? 0))}
              total={deliveryLine(total, deliveryOrderByMonth.total)}
              higherBetter
            />
          ) : (
            <KpiPeriodPanel
              title={customer ? '분기 · 반기 회신율' : process ? '분기 · 반기 공정 불량률' : certificates ? '분기 · 반기 출하검사' : '분기 · 반기 수입검사'}
              aside={certificates ? `단위 ${outgoingUnitLegend(shipped)}` : undefined}
              heads={periodHeads}
              quarters={periodQuarters.map((row) => periodLine(row, { outgoing: certificates }))}
              halves={periodHalves.map((row) => periodLine(row, { outgoing: certificates }))}
              total={periodLine(periodTotal, { outgoing: certificates })}
              higherBetter={customer}
            />
          )}
        </div>
      </section>

      <section className="min-w-0">
        <Card
          title={scopedSummaryTitle}
          aside={onOpenTargets ? (
            <Button type="button" variant="outline" size="sm" onClick={onOpenTargets}>
              <Target /> 목표 설정
            </Button>
          ) : undefined}
        >
          <div className="overflow-x-auto">
          <table className="w-full text-[13px] leading-snug">
            <colgroup>
              <col className={customer ? 'w-[7rem]' : delivery ? 'w-[7.25rem]' : 'w-[5.5rem]'} />
            </colgroup>
            <thead>
              <tr className="border-b text-[13px] text-muted-foreground">
                <th className="py-2 pr-2 text-left font-medium">구분</th>
                {months.map((month) => <th key={month.key} className="px-1 py-2 text-right font-medium">{month.label}</th>)}
                <th className="py-2 pl-1 text-right font-medium">합계</th>
              </tr>
            </thead>
              <tbody className="tabular-nums">
                {customer ? (
                  <>
                    <SummaryRow label="회신율 목표" months={customerChart} cell={(month) => `${month.target}%`} total={`${total.target}%`} emphasis />
                    <SummaryRow label="발생건수" months={customerChart} cell={(month) => (month.inspected || month.received ? String(month.received) : '—')} total={String(received.length)} />
                    <SummaryRow label="조치건수" months={customerChart} cell={(month) => (month.inspected || month.received ? String(month.closed) : '—')} total={String(replied)} />
                    <SummaryRow label="회신율(원본)" months={customerChart} cell={(month) => replyText(month.closed, month.received)} total={replyRate == null ? '—' : pct(replyRate)} />
                    <SummaryRow label="목표대비" months={customerChart} cell={(month) => <ReplyGap rate={replyOf(month.closed, month.received)} target={month.target} />} total={replyRate == null ? '—' : <ReplyGap rate={replyRate} target={total.target} />} />
                  </>
                ) : process && processTotals ? (
                  <>
                    <SummaryRow label="목표" months={processMonths} cell={(month) => `${month.target}%`} total={`${total.target}%`} emphasis />
                    <SummaryRow label="생산량" months={processMonths} cell={(month) => (month.inspected ? formatNumber1(month.produced) : '—')} total={processTotals.produced ? formatNumber1(processTotals.produced) : '—'} />
                    <SummaryRow label="검사수량" months={processMonths} cell={(month) => (month.inspected ? String(month.inspected) : '—')} total={String(summary.lots.length)} />
                    <SummaryRow label="불량수량" months={processMonths} cell={(month) => (month.inspected ? formatNumber1(month.defectQty) : '—')} total={formatNumber1(processTotals.defect)} />
                    <SummaryRow label="불량률" months={processMonths} cell={(month) => (month.qtyRate == null ? '—' : pct(month.qtyRate))} total={processTotals.rate == null ? '—' : pct(processTotals.rate)} danger />
                    <SummaryRow label="목표 대비" months={processMonths} cell={(month) => (month.qtyRate == null ? '—' : <DefectGap rate={month.qtyRate} target={month.target} />)} total={processTotals.rate == null ? '—' : <DefectGap rate={processTotals.rate} target={total.target} />} compare totalOk={processTotals.rate == null ? null : processTotals.rate <= total.target} />
                  </>
                ) : certificates ? (
                  <>
                    <SummaryRow label="목표 불량률" months={months} cell={(month) => `${month.target}%`} total={`${total.target}%`} emphasis />
                    {(shipUnits.length ? shipUnits : (['Kg'] as QuantityUnit[])).map((unit) => (
                      <SummaryRow
                        key={unit}
                        label={`출하수량(${unit})`}
                        months={months}
                        cell={(month) => (outgoingMonthOpen(month.key) ? formatNumber1(shipped.byMonth.get(month.key)?.[unit] ?? 0) : '—')}
                        total={formatNumber1(shipped.total[unit] ?? 0)}
                      />
                    ))}
                    <SummaryRow label="검사수량" months={months} cell={(month) => (outgoingMonthOpen(month.key) ? formatNumber1(month.inspected) : '—')} total={formatNumber1(total.inspected)} />
                    <SummaryRow label="불량수량" months={months} cell={(month) => (outgoingMonthOpen(month.key) ? formatNumber1(month.defect) : '—')} total={formatNumber1(total.defect)} />
                    <SummaryRow
                      label="불량률"
                      months={months}
                      cell={(month) => (outgoingMonthOpen(month.key)
                        ? <span title={outgoingRateHint(month)}>{pct(month.rate)}{(month as PeriodStat).rateBaseUnit ? ` (${(month as PeriodStat).rateBaseUnit})` : ''}</span>
                        : '—')}
                      total={(total.rateBase ?? 0) > 0 ? <span title={outgoingRateHint(total)}>{pct(total.rate)}{total.rateBaseUnit ? ` (${total.rateBaseUnit})` : ''}</span> : '—'}
                      danger
                    />
                    <SummaryRow
                      label="목표대비"
                      months={months}
                      cell={(month) => (outgoingMonthOpen(month.key) ? <span title={outgoingRateHint(month)}><DefectGap rate={month.rate} target={month.target} /></span> : '—')}
                      total={<span title={outgoingRateHint(total)}><DefectGap rate={total.rate} target={total.target} /></span>}
                      compare
                      totalOk={total.ok}
                    />
                    <SummaryRow label="판정" months={months} cell={(month) => (outgoingMonthOpen(month.key) ? <Verdict ok={month.ok} compact passLabel="합격" failLabel="불합격" /> : '—')} total={`${achieved}/${judged}`} />
                  </>
                ) : delivery ? (
                  <>
                    <SummaryRow label="목표" months={months} cell={(month) => <SummaryUnit value={month.target} unit="%" />} total={<SummaryUnit value={total.target} unit="%" />} emphasis />
                    <SummaryRow
                      label="발주건"
                      months={months}
                      cell={(month) => {
                        const count = deliveryOrderByMonth.map.get(month.key) ?? 0
                        return count ? <SummaryUnit value={count} unit="건" /> : '—'
                      }}
                      total={deliveryOrderByMonth.total ? <SummaryUnit value={deliveryOrderByMonth.total} unit="건" /> : '—'}
                    />
                    <SummaryRow
                      label="납품건"
                      months={months}
                      cell={(month) => {
                        const count = shipmentByMonth[month.key] ?? 0
                        return count ? <SummaryUnit value={count} unit="건" /> : '—'
                      }}
                      total={(() => {
                        const sum = shipmentCountForYear(shipmentByMonth, year, months.map((month) => month.key))
                        return sum ? <SummaryUnit value={sum} unit="건" /> : '—'
                      })()}
                    />
                    <SummaryRow label="납기지연건" months={months} cell={(month) => (month.inspected ? <SummaryUnit value={month.defect} unit="건" /> : '—')} total={<SummaryUnit value={total.defect} unit="건" />} />
                    <SummaryRow label="납기준수율" months={months} cell={(month) => (month.inspected ? <SummaryUnit value={month.rate.toFixed(3)} unit="%" /> : '—')} total={total.inspected ? <SummaryUnit value={total.rate.toFixed(3)} unit="%" /> : '—'} />
                    <SummaryRow label="목표대비" months={months} cell={(month) => (month.inspected ? <ReplyGap rate={month.rate} target={month.target} /> : '—')} total={total.inspected ? <ReplyGap rate={total.rate} target={total.target} /> : '—'} compare totalOk={total.ok} />
                    <SummaryRow label="판정" months={months} cell={(month) => <Verdict ok={month.ok} compact />} total={`${achieved}/${judged}`} />
                  </>
                ) : (
                  <>
                    <SummaryRow label="목표" months={months} cell={(month) => `${month.target}%`} total={`${total.target}%`} emphasis />
                    <SummaryRow label="검사 LOT" months={months} cell={(month) => (month.inspected ? String(month.inspected) : '—')} total={String(total.inspected)} />
                    <SummaryRow label="불량 LOT" months={months} cell={(month) => (month.inspected ? String(month.defect) : '—')} total={String(total.defect)} />
                    <SummaryRow label="LOT 불량률" months={months} cell={(month) => (month.inspected ? formatKpiRateFromParts(month.defect, month.inspected) : '—')} total={total.inspected ? pct(total.rate) : '—'} danger />
                    <SummaryRow
                      label="목표대비"
                      months={months}
                      cell={(month) => (month.inspected ? <DefectGap rate={month.rate} target={month.target} /> : '—')}
                      total={total.inspected ? <DefectGap rate={total.rate} target={total.target} /> : '—'}
                      compare
                      totalOk={total.ok}
                    />
                    <SummaryRow label="판정" months={months} cell={(month) => <Verdict ok={month.ok} compact />} total={`${achieved}/${judged}`} />
                  </>
                )}
                {!delivery && (process || customer) && (
                  <tr>
                    <td className="py-2 pr-2 font-medium">판정</td>
                    {process ? processMonths.map((month) => (
                      <td key={month.key} className="px-1 py-2 text-right"><Verdict ok={month.ok} compact /></td>
                    )) : customerChart.map((month) => {
                      const rate = replyOf(month.closed, month.received)
                      return <td key={month.key} className="px-1 py-2 text-right"><Verdict ok={rate == null ? null : rate >= month.target} compact /></td>
                    })}
                    <td className="py-2 pl-1 text-right font-semibold">
                      {process
                        ? `${processAchievedMonths.length}/${processJudged.length}`
                        : `${customerChart.filter((month) => { const rate = replyOf(month.closed, month.received); return rate != null && rate >= month.target }).length}/${customerChart.filter((month) => month.received > 0).length}`}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </Card>
      </section>
    </div>
  )
}

/** 데이터가 있는 달이 가장 많은 단위 */
export function defaultShipUnit(shipped: ReturnType<typeof quantityByMonth>): QuantityUnit {
  const units = shippedUnits(shipped)
  if (!units.length) return 'Kg'
  const monthsWith = (unit: QuantityUnit) => [...shipped.byMonth.values()].filter((bucket) => bucket[unit] > 0).length
  return [...units].sort((a, b) => monthsWith(b) - monthsWith(a))[0]
}

export function SummaryUnit({ value, unit }: { value: number | string; unit: '건' | '%' }) {
  return (
    <span className="inline-flex items-baseline justify-end gap-0.5 tabular-nums">
      <span>{typeof value === 'number' ? value.toLocaleString('ko-KR') : value}</span>
      <span className="text-[11px] font-medium text-muted-foreground">{unit}</span>
    </span>
  )
}

export function outgoingRateHint(month: PeriodStat) {
  if (!(month.rateBase ?? 0)) return undefined
  const unit = month.rateBaseUnit ?? ''
  return `불량 ${month.defect.toLocaleString('ko-KR')} ÷ 출하 ${month.rateBase!.toLocaleString('ko-KR')}${unit ? ` ${unit}` : ''} · 같은 단위 불량이 없으면 그달 작업일보 불량 합계를 출하량으로 나눔`
}

export function replyOf(closed: number, received: number) {
  return received > 0 ? (closed / received) * 100 : null
}

export function replyText(closed: number, received: number) {
  const rate = replyOf(closed, received)
  return rate == null ? '—' : pct(rate)
}
