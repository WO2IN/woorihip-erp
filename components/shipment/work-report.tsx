'use client'

import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Bar, BarChart, CartesianGrid, Cell, ComposedChart, LabelList, Line, Pie, PieChart, ReferenceLine, Tooltip, XAxis, YAxis } from 'recharts'
import { Printer, X } from 'lucide-react'
import { FilterSelect } from '@/components/shared/list-filters'
import { Button } from '@/components/ui/button'
import { localIsoDate } from '@/lib/date-nav'
import type { Floor3WorkLog } from '@/lib/floor3-work-log'
import { cn } from '@/lib/utils'
import { byDefectType, byPeriod, byProduct, defaultPeriod, defectRate, isoDay, periodKey, UNTYPED, reportEntries, shortNumber, sumTotals, type ReportFilter, type ReportPeriod, type ReportTotals } from '@/lib/work-report'

const WORK_COLOR = '#1baf7a'
const UNTYPED_COLOR = '#cbd5e1'
/** 불량 유형 색 (많은 순서대로). 불량률 선의 파랑은 빼고, 미분류는 회색. */
const TYPE_COLORS = ['#d03b3b', '#eb6834', '#8b5cf6', '#e3a81a', '#1baf7a', '#ec4899', '#a16207', '#0e7490', '#84cc16', '#7f1d1d']
/** 구간이 이보다 많으면 숫자가 겹쳐서 막대 위에 적지 않고 세로축을 둔다. */
const MAX_LABELS = 10
/** 그래프 카드 안의 그래프 크기. 화면과 A4 가로 인쇄가 같은 크기로 나오게 고정한다. */
const WIDE_CHART_WIDTH = 1012
const WIDE_CHART_HEIGHT = 230
const WORK_CHART_HEIGHT = 185
const HALF_CHART_WIDTH = 489
const RATE_COLOR = '#2a78d6'
const TOP_PRODUCTS = 8
const PERIODS: [ReportPeriod, string][] = [['day', '일'], ['week', '주'], ['month', '월']]

const number = (value: number) => value.toLocaleString('ko-KR', { maximumFractionDigits: 2 })
const rateText = (value: number | null) => (value == null ? '-' : `${value}%`)
const label = (key: string, period: ReportPeriod) => (period === 'month' ? key.replace('-', '.') : `${key.slice(5).replace('-', '.')}${period === 'week' ? '~' : ''}`)
const unique = (values: string[]) => [...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ko'))
const control = 'h-10 rounded-lg border border-input bg-white px-2 text-sm text-slate-900'

/**
 * 작업일보 추이 리포트. 업체·품목·층·기간·단위를 골라 작업·불량의 흐름을 보고 그대로 인쇄한다.
 * 화면 전체를 덮는 창으로 띄우고, 인쇄할 때는 이 창만 남긴다 (PRINT_CSS).
 */
export function WorkReport({ workLogs, initial, onClose }: {
  workLogs: Floor3WorkLog[]
  initial: Omit<ReportFilter, 'unit'> & { unit?: string }
  onClose: () => void
}) {
  const units = useMemo(() => unique(workLogs.map((log) => log.unit || 'EA')), [workLogs])
  // 단위가 섞이면 합칠 수 없으므로 하나를 고른다. 작업일보 리포트라, 처음에는 조건에 맞는 작업일보가 가장 많은 단위.
  const [filter, setFilter] = useState<ReportFilter>(() => {
    const count = (unit: string) => reportEntries(workLogs, { ...initial, unit }).length
    const unit = initial.unit || [...units].sort((a, b) => count(b) - count(a))[0] || 'EA'
    // 화면에서 기간을 고르지 않았으면 작업일보가 시작된 날부터 (그 전의 0뿐인 구간은 뺀다. 날짜를 지우면 전체).
    const first = reportEntries(workLogs, { ...initial, unit }).map((entry) => entry.date).sort()[0]
    return { ...initial, unit, start: initial.start || (initial.end ? '' : first ?? '') }
  })
  const [picked, setPicked] = useState<ReportPeriod | ''>('')
  const change = (next: Partial<ReportFilter>) => setFilter((value) => ({ ...value, ...next }))

  useEffect(() => {
    document.body.classList.add('work-report-print')
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.classList.remove('work-report-print')
      window.removeEventListener('keydown', onKey)
    }
  }, [onClose])

  // 메뉴·탭 줄은 두고 본문 자리만 덮는다. 다른 탭으로 가면 본문이 숨으므로 리포트도 같이 숨는다.
  // 인쇄 규칙 때문에 창은 body 에 두고 위치만 본문에 맞춘다.
  const [area, setArea] = useState<{ top: number; left: number; width: number; height: number }>()
  useEffect(() => {
    const main = document.querySelector('.app-shell-main')
    if (!main) return
    const observer = new ResizeObserver(() => {
      const { top, left, width, height } = main.getBoundingClientRect()
      setArea({ top, left, width, height })
    })
    observer.observe(main)
    return () => observer.disconnect()
  }, [])

  // 점선은 공정불량률 KPI 목표. 달마다 목표가 다르면 보이는 마지막 달의 것을 쓴다.
  const [kpi, setKpi] = useState<{ target: number; monthTargets: Record<string, number> }>()
  useEffect(() => {
    fetch('/api/floor3-work-logs?target', { cache: 'no-store' })
      .then((response) => response.json())
      .then((body) => { if (typeof body?.target === 'number') setKpi(body) })
      .catch(() => undefined)
  }, [])

  const entries = useMemo(() => reportEntries(workLogs, filter), [workLogs, filter])
  const period = picked || defaultPeriod(entries.map((entry) => entry.date))
  const series = useMemo(() => byPeriod(entries, period).map((row) => ({ ...row, name: label(row.key, period) })), [entries, period])
  const products = useMemo(() => byProduct(entries), [entries])
  const total = sumTotals(entries)
  const defectTypes = useMemo(() => byDefectType(workLogs, filter), [workLogs, filter])
  const typedDefect = defectTypes.reduce((sum, row) => sum + row.quantity, 0)
  const typeColors = defectTypes.map((row, index) => ({ label: row.type, color: row.type === UNTYPED ? UNTYPED_COLOR : TYPE_COLORS[index % TYPE_COLORS.length] }))
  // 막대를 유형별로 쌓을 수 있게 구간마다 유형별 수량을 붙인다.
  const stacked = series.map((row) => ({
    ...row,
    types: Object.fromEntries(byDefectType(workLogs.filter((log) => periodKey(isoDay(log.workDate), period) === row.key), filter).map((item) => [item.type, item.quantity])),
  }))
  const lastMonth = entries.map((entry) => entry.date.slice(0, 7)).sort().pop() ?? ''
  const limit = kpi ? kpi.monthTargets[lastMonth] ?? kpi.target : null
  const share = (quantity: number) => `${Math.round((quantity / typedDefect) * 1000) / 10}%`
  const periodName = PERIODS.find(([key]) => key === period)?.[1] ?? ''
  const overall = defectRate(total)
  // 품목이 많으면 인쇄가 몇 장씩 늘어나므로 위에서부터 몇 개만 적고 나머지는 한 줄로 합친다.
  const ranked = useMemo(() => [...products].sort((a, b) => b.defect - a.defect || b.work - a.work), [products])
  const top = ranked.slice(0, TOP_PRODUCTS)
  const rest = ranked.slice(TOP_PRODUCTS)

  const companies = unique(workLogs.map((item) => item.company))
  const productNames = unique(workLogs.filter((item) => !filter.company || item.company === filter.company).map((item) => item.product))
  const dates = entries.map((entry) => entry.date).sort()
  const range = `${filter.start || dates[0] || '-'} ~ ${filter.end || dates[dates.length - 1] || '-'}`

  return createPortal(
    <div style={area} className="work-report-root fixed inset-0 z-20 flex overflow-hidden bg-slate-200 text-slate-900" role="dialog" aria-modal="true" aria-label="작업일보 추이 리포트">
      <style>{PRINT_CSS}</style>
      <aside className="no-print flex w-64 shrink-0 flex-col border-r bg-white">
        <div className="flex items-center justify-between border-b px-4 py-3">
          <p className="text-sm font-extrabold">조회 조건</p>
          <button type="button" aria-label="닫기" onClick={onClose} className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100"><X className="h-4 w-4" /></button>
        </div>
        <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4">
          <FilterSelect label="업체" value={filter.company || 'all'} onChange={(value) => change({ company: value === 'all' ? '' : value, product: '' })} allLabel="전체 업체" options={companies} />
          <FilterSelect label="품목" value={filter.product || 'all'} onChange={(value) => change({ product: value === 'all' ? '' : value })} allLabel="전체 품목" options={productNames} />
          <Field label="층">
            <Segmented options={[['', '전체'], ['1', '1층'], ['2', '2층'], ['3', '3층']]} value={filter.floor} onChange={(floor) => change({ floor })} />
          </Field>
          <Field label="단위">
            <Segmented options={units.map((item) => [item, item])} value={filter.unit} onChange={(unit) => change({ unit })} />
          </Field>
          <Field label="기간">
            <span className="flex flex-col gap-1.5">
              <input type="date" aria-label="시작일" className={control} value={filter.start} onChange={(event) => change({ start: isoDay(event.target.value) })} />
              <input type="date" aria-label="종료일" className={control} value={filter.end} onChange={(event) => change({ end: isoDay(event.target.value) })} />
            </span>
          </Field>
          <Field label="묶음">
            <Segmented options={PERIODS} value={period} onChange={(value) => setPicked(value as ReportPeriod)} />
          </Field>
        </div>
        <div className="border-t p-4">
          <Button type="button" className="h-11 w-full" onClick={() => window.print()} disabled={entries.length === 0}><Printer className="h-4 w-4" />출력</Button>
        </div>
      </aside>

      <div className="work-report-main min-w-0 flex-1 overflow-auto px-4">
      <article className="work-report-sheet mx-auto my-5 w-[1088px] rounded-2xl bg-slate-50 p-6 shadow-lg">
        <header className="flex items-center justify-between gap-4">
          {/* eslint-disable-next-line @next/next/no-img-element -- 인쇄에 바로 나오도록 */}
          <img src="/new-logo.png" alt="WOORI-HIP" className="h-16 w-auto shrink-0 translate-y-0.5 object-contain" />
          <div className="mr-auto border-l-2 border-slate-300 pl-4">
            <p className="text-xs font-bold tracking-[0.2em] text-slate-400">작업 추이</p>
            <h2 className="mt-0.5 text-2xl font-extrabold">{[filter.company || '전체 업체', filter.product || '전체 품목'].join(' · ')}</h2>
          </div>
          <p className="shrink-0 text-right text-xs leading-5 text-slate-500">
            <b className="text-sm text-slate-800">{range}</b><br />단위 {filter.unit} · {periodName}별 · 출력일 {localIsoDate()}
          </p>
        </header>

        {entries.length === 0 ? (
          <p className="py-24 text-center text-sm text-slate-500">조건에 맞는 기록이 없습니다.</p>
        ) : (
          <>
            <div className="work-report-block mt-4 grid grid-cols-4 divide-x divide-slate-200 rounded-xl border border-slate-200 bg-white py-3.5">
              <Kpi label="작업" value={number(total.work)} unit={filter.unit} />
              <Kpi label="양품" value={number(total.work - total.defect - total.inspection)} unit={filter.unit} />
              <Kpi label="불량" value={number(total.defect)} unit={filter.unit} />
              <Kpi
                label={limit == null ? '불량률' : `불량률 (목표 ${limit}%)`}
                value={rateText(overall)}
                unit={overall == null || limit == null ? undefined : overall > limit ? '목표 초과' : '목표 달성'}
                tone={overall == null || limit == null ? undefined : overall > limit ? 'text-[#b42318]' : 'text-emerald-600'}
              />
            </div>

            <div className="mt-2.5 space-y-2.5">
              {total.work === 0 && total.defect === 0 ? (
                <p className="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-10 text-center text-sm text-slate-500">이 조건(단위 {filter.unit})에는 작업일보 기록이 없습니다. 위에서 단위나 기간을 바꿔 보세요.</p>
              ) : (
                <>
                  <Card title="불량수 · 불량률" legend={[...typeColors, { label: '불량률', color: RATE_COLOR }]}>
                    <DefectChart data={stacked} types={typeColors} limit={limit} />
                  </Card>
                  <div className="grid grid-cols-2 gap-2.5">
                    <Card title="작업 수량">
                      <WorkBars data={series} />
                    </Card>
                    <Card title="불량 유형">
                      {defectTypes.length === 0 ? (
                        <p className="py-16 text-center text-sm text-slate-400">불량이 없습니다.</p>
                      ) : (
                        <div className="flex items-center gap-4 py-1">
                          <div className="relative shrink-0">
                            <PieChart width={175} height={175}>
                              <Tooltip content={<ChartTip />} />
                              <Pie data={defectTypes} dataKey="quantity" nameKey="type" innerRadius={55} outerRadius={84} startAngle={90} endAngle={-270} stroke="#fff" strokeWidth={2} isAnimationActive={false}>
                                {defectTypes.map((row, index) => <Cell key={row.type} fill={typeColors[index].color} />)}
                              </Pie>
                            </PieChart>
                            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                              <b className="text-xl font-black leading-none tabular-nums">{number(Math.round(typedDefect * 100) / 100)}</b>
                              <span className="mt-1 text-[11px] text-slate-500">불량 {filter.unit}</span>
                            </div>
                          </div>
                          <ul className="min-w-0 flex-1 divide-y divide-slate-100">
                            {defectTypes.map((row, index) => (
                              <li key={row.type} className="flex items-center gap-2 py-1 text-xs tabular-nums">
                                <i className="size-2.5 shrink-0 rounded-sm" style={{ background: typeColors[index].color }} />
                                <span className="min-w-0 flex-1 truncate font-semibold">{row.type}</span>
                                <b className="w-14 shrink-0 text-right">{number(row.quantity)}</b>
                                <span className="w-11 shrink-0 text-right text-slate-500">{share(row.quantity)}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </Card>
                  </div>
                </>
              )}
            </div>

            <div className="work-report-tables mt-2.5 space-y-2.5">
            <Table
              title={`${periodName}별 품질수치`}
              heads={['기간', '작업', '양품', '불량', '검사시료', 'TEST시료', '불량률']}
              rows={[...series.map((row) => productRow(row.name, row)), productRow('합계', total)]}
              limit={limit}
            />
            {/* 품목이 하나면 위 표의 합계와 같은 줄이라 뺀다 */}
            {products.length > 1 && (
              <Table
                title={rest.length ? `품목별 합계 (불량 · 작업 많은 순 ${TOP_PRODUCTS}개)` : '품목별 합계 (불량 · 작업 많은 순)'}
                heads={['업체 · 품목', '작업', '양품', '불량', '검사시료', 'TEST시료', '불량률']}
                rows={[
                  ...top.map((row) => productRow(`${row.company} · ${row.product}`, row)),
                  ...(rest.length ? [productRow(`그 외 ${rest.length}개 품목 합계`, sumTotals(rest))] : []),
                ]}
                limit={limit}
              />
            )}
            </div>
          </>
        )}
      </article>
      </div>
    </div>,
    document.body,
  )
}

const labelStyle = { fontSize: 11, fontWeight: 700, fill: '#0f172a' }
const barLabel = (value: unknown) => (Number(value) > 0 ? shortNumber(Number(value)) : '')
/** 막대·선 위에 겹쳐도 읽히게 흰 테두리를 두른 글씨 */
const haloStyle = { ...labelStyle, stroke: '#fff', strokeWidth: 3, paintOrder: 'stroke' }
const TICK = { fontSize: 11, fill: '#64748b' }
const AXIS = { stroke: '#cbd5e1' }

/** 그래프를 가리키면 뜨는 값 상자 */
function ChartTip({ active, payload, label: name, withWork = false }: { active?: boolean; payload?: { name?: unknown; value?: unknown; color?: string; stroke?: string; fill?: string; payload?: { work?: number } }[]; label?: ReactNode; withWork?: boolean }) {
  if (!active || !payload?.length) return null
  return (
    <div className="min-w-32 rounded-xl border border-slate-200 bg-white px-3 py-2 shadow-lg">
      <p className="text-[11px] font-semibold text-slate-500">{name}</p>
      {withWork && (
        <p className="mt-0.5 flex items-center gap-2 text-xs text-slate-600">
          <i className="size-2 rounded-full" style={{ background: WORK_COLOR }} />
          작업
          <b className="ml-auto pl-3 text-sm text-slate-900">{number(payload[0].payload?.work ?? 0)}</b>
        </p>
      )}
      {payload.filter((item) => item.name != null).map((item) => (
        <p key={String(item.name)} className="mt-0.5 flex items-center gap-2 text-xs text-slate-600">
          <i className="size-2 rounded-full" style={{ background: item.stroke && item.stroke !== 'none' ? item.stroke : item.fill ?? item.color }} />
          {String(item.name)}
          <b className="ml-auto pl-3 text-sm text-slate-900">{number(Number(item.value))}{item.name === '불량률' ? '%' : ''}</b>
        </p>
      ))}
    </div>
  )
}

/** 작업 수량 막대. 구간이 적으면 값을 막대 위에 바로 적고 세로축·격자를 뺀다. */
function WorkBars({ data }: { data: object[] }) {
  const labeled = data.length <= MAX_LABELS
  return (
    <BarChart width={HALF_CHART_WIDTH} height={WORK_CHART_HEIGHT} data={data} margin={{ top: 20, right: 8, left: 8 }}>
      {!labeled && <CartesianGrid vertical={false} stroke="#eef2f7" />}
      <XAxis dataKey="name" tickLine={false} axisLine={AXIS} tick={TICK} />
      <YAxis hide={labeled} width={40} tickLine={false} axisLine={false} tick={TICK} tickFormatter={shortNumber} />
      <Tooltip content={<ChartTip />} cursor={{ fill: '#f1f5f9' }} />
      <Bar dataKey="work" name="작업" fill={WORK_COLOR} radius={[4, 4, 0, 0]} maxBarSize={40} isAnimationActive={false}>
        {labeled && <LabelList dataKey="work" position="top" formatter={barLabel} style={labelStyle} />}
      </Bar>
    </BarChart>
  )
}

/** 불량 유형별로 색을 나눠 쌓은 불량수 막대 위에 불량률 선을 겹쳐 그린다. 불량수 합계는 막대 안쪽 아래에 적는다. */
function DefectChart({ data, types, limit }: { data: { defect: number; rate: number | null; types: Record<string, number> }[]; types: { label: string; color: string }[]; limit: number | null }) {
  const most = Math.max(0, ...data.map((row) => row.defect))
  const top = Math.max(limit ?? 1, ...data.map((row) => row.rate ?? 0))
  const labeled = data.length <= MAX_LABELS
  return (
    <ComposedChart width={WIDE_CHART_WIDTH} height={WIDE_CHART_HEIGHT} data={data} margin={{ top: 22, right: 20, left: 40 }}>
      <XAxis dataKey="name" tickLine={false} axisLine={AXIS} tick={TICK} />
      <YAxis yAxisId="count" hide domain={[0, Math.max(1, most) * 1.15]} />
      <YAxis yAxisId="rate" orientation="right" hide domain={[-top * 0.25, top * 1.15]} />
      <Tooltip content={<ChartTip withWork />} cursor={{ fill: '#f1f5f9' }} />
      {types.map((type) => (
        <Bar key={type.label} yAxisId="count" stackId="defect" dataKey={(row: (typeof data)[number]) => row.types[type.label]} name={type.label} fill={type.color} maxBarSize={40} isAnimationActive={false} />
      ))}
      {/* 쌓은 막대의 합계는 바닥에 맞춘 보이지 않는 선에 적는다 */}
      {labeled && (
        <Line yAxisId="count" dataKey={() => 0} stroke="none" dot={false} activeDot={false} tooltipType="none" isAnimationActive={false}>
          <LabelList dataKey="defect" position="top" offset={6} formatter={barLabel} style={haloStyle} />
        </Line>
      )}
      {limit != null && <ReferenceLine yAxisId="rate" y={limit} stroke="#475569" strokeWidth={1.5} strokeDasharray="6 4" label={{ value: `${limit}%`, position: 'left', ...haloStyle, fill: '#475569' }} />}
      <Line yAxisId="rate" dataKey="rate" name="불량률" stroke={RATE_COLOR} strokeWidth={2} dot={{ r: 3.5, fill: RATE_COLOR, stroke: '#fff', strokeWidth: 2 }} connectNulls isAnimationActive={false}>
        {labeled && <LabelList dataKey="rate" position="top" offset={8} formatter={(value) => (value == null ? '' : `${value}%`)} style={haloStyle} />}
      </Line>
    </ComposedChart>
  )
}

/**
 * 리포트 창만 A4 가로에 여러 장으로 흘려 찍는 규칙. 화면 덮개 창(fixed)이 그대로 찍히면 같은 쪽이 반복되므로,
 * 전역 CSS 가 늦게 반영돼도 어긋나지 않게 리포트와 함께 둔다.
 */
const PRINT_CSS = `
@page work-report {
  size: A4 landscape;
  margin: 7mm;
}

@media print {
  /* 작업일보 추이 리포트: 리포트 창만 A4 가로에 여러 장으로 흘려 찍는다 */
  body.work-report-print {
    page: work-report;
    background: white !important;
  }

  body.work-report-print > *:not(.work-report-root),
  body.work-report-print .work-report-root .no-print {
    display: none !important;
  }

  body.work-report-print .work-report-root,
  body.work-report-print .work-report-main {
    display: block !important;
    position: static !important;
    padding: 0 !important;
    overflow: visible !important;
    background: white !important;
  }

  /* 화면에서 본문 크기에 맞춰 둔 값은 인쇄에 쓰지 않는다 */
  body.work-report-print .work-report-root {
    width: auto !important;
    height: auto !important;
  }

  body.work-report-print .work-report-sheet {
    width: 1040px !important;
    margin: 0 auto !important;
    padding: 0 !important;
    background: white !important;
    box-shadow: none !important;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }

  body.work-report-print .work-report-block {
    break-inside: avoid;
  }

  body.work-report-print .work-report-tables {
    break-before: page;
    margin-top: 0 !important;
  }
}
`

const productRow = (name: string, row: ReportTotals) => [name, number(row.work), number(row.work - row.defect - row.inspection), number(row.defect), number(row.inspection), number(row.test), rateText(defectRate(row))]

function Field({ label: name, children }: { label: string; children: ReactNode }) {
  return (
    <div className="space-y-1.5 text-sm font-medium">
      <span className="block">{name}</span>
      {children}
    </div>
  )
}

function Segmented({ options, value, onChange }: { options: readonly (readonly string[])[]; value: string; onChange: (value: string) => void }) {
  return (
    <span className="flex h-10 items-center gap-0.5 rounded-lg border bg-slate-50 p-1">
      {options.map(([key, name]) => (
        <button key={key} type="button" aria-pressed={value === key} onClick={() => onChange(key)} className={cn('h-full flex-1 rounded-md px-1 text-sm font-semibold transition-colors', value === key ? 'bg-slate-800 text-white shadow-sm' : 'text-slate-500 hover:bg-white hover:text-slate-900')}>{name}</button>
      ))}
    </span>
  )
}

function Kpi({ label: name, value, unit, tone }: { label: string; value: string; unit?: string; tone?: string }) {
  return (
    <div className="px-5">
      <p className="text-xs font-semibold text-slate-500">{name}</p>
      <p className="mt-1 flex items-baseline gap-1.5">
        <span className={cn('text-3xl font-black leading-none', tone)}>{value}</span>
        {unit && <span className={cn('text-xs font-semibold text-slate-400', tone)}>{unit}</span>}
      </p>
    </div>
  )
}

function Card({ title, hint, legend, children }: { title: string; hint?: string; legend?: readonly { label: string; color: string }[]; children: ReactNode }) {
  return (
    <section className="work-report-block rounded-xl border border-slate-200 bg-white px-3 pb-1 pt-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-bold">{title}</h3>
        {hint && <span className="ml-auto text-[11px] text-slate-400">{hint}</span>}
        {legend && (
          <span className="flex flex-wrap justify-end gap-x-3 gap-y-1 text-xs text-slate-600">
            {legend.map((item) => <span key={item.label} className="flex items-center gap-1"><i className="size-2.5 rounded-sm" style={{ background: item.color }} />{item.label}</span>)}
          </span>
        )}
      </div>
      {children}
    </section>
  )
}

function Table({ title, heads, rows, limit }: { title: string; heads: string[]; rows: string[][]; limit: number | null }) {
  return (
    <section className="work-report-block rounded-xl border border-slate-200 bg-white px-3 py-3">
      <h3 className="mb-1.5 text-sm font-bold">{title}</h3>
      <table className="w-full border-collapse text-xs tabular-nums">
        <thead>
          <tr className="border-y border-slate-900">{heads.map((head, index) => <th key={head} className={cn('px-1.5 py-1 font-bold', index ? 'text-right' : 'text-left')}>{head}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row[0]} className={cn('work-report-block border-b border-slate-200', row[0] === '합계' && 'border-slate-900 bg-slate-200 font-extrabold')}>
              {row.map((cell, index) => <td key={index} className={cn('px-1.5 py-[3px]', index ? 'text-right' : 'text-left font-semibold', index > 0 && heads[index] === '불량률' && cell !== '-' && (limit == null || parseFloat(cell) > limit) && 'font-bold text-[#b42318]', row[0] === '합계' && 'py-1.5 font-extrabold')}>{cell}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}
