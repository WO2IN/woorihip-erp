'use client'

import { useEffect, useMemo, useState } from 'react'
import { BarChart3, Printer } from 'lucide-react'
import { toast } from 'sonner'
import { useAuth } from '@/components/auth/auth-context'
import { PAGE_SHELL, PageHeader } from '@/components/shared/page-header'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { JSON_HEADERS } from '@/lib/auth-client'
import type { Floor3WorkLog } from '@/lib/floor3-work-log'
import {
  EMPTY_STATE,
  FLOORS,
  KPI_KINDS,
  defaultKpiSummaryTableTitle,
  sampleState,
  deliveryOrderCountIndex,
  shipmentCountIndex,
  summarize,
  summarizeOutgoingKpi,
  summarizeDeliveryKpi,
  summarizeReply,
  type OutgoingFloorScope,
  type KpiKind,
  type KpiState,
} from '@/lib/incoming-kpi'
import { cn } from '@/lib/utils'
import { KpiClosePrintSheet, buildStandardCloseReport, quantityOutcome } from './kpi/close-report'
import { TargetTab } from './kpi/target-tab'
import { Overview } from './kpi/overview'

const FIELD = 'h-9 rounded-lg border bg-card px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40'

export function KpiView({ kind = 'incoming' }: { kind?: KpiKind }) {
  const spec = KPI_KINDS[kind]
  const delivery = kind === 'delivery'
  const { user } = useAuth()
  const canManage = user?.role === 'admin'
  const [state, setState] = useState<KpiState>(EMPTY_STATE)
  const [sample, setSample] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [year, setYear] = useState(() => new Date().getFullYear())
  const [printing, setPrinting] = useState(false)
  const [catalog, setCatalog] = useState<{ companies: string[]; productsByCompany: Record<string, string[]> }>({ companies: [], productsByCompany: {} })
  const [savedClosed, setSavedClosed] = useState<string[]>([])
  const [shipmentByMonth, setShipmentByMonth] = useState<Record<string, number>>({})
  const [workLogs, setWorkLogs] = useState<Floor3WorkLog[]>([])
  const [targetsOpen, setTargetsOpen] = useState(false)
  const [outgoingFloor, setOutgoingFloor] = useState<OutgoingFloorScope>('all')

  const derived = kind === 'outgoing'
  const linked = kind === 'outgoing' || kind === 'customer'

  /** 저장된 검사가 하나도 없으면 목표는 저장된 값을 쓰고, LOT만 예시로 보여 준다. 출하·고객부적합은 원본 기록을 쓴다. */
  const apply = (data: KpiState | null, source = catalog, shipmentIndex?: Record<string, number>) => {
    if (linked) {
      setState(data ?? EMPTY_STATE)
      setShipmentByMonth({})
      setSample(false)
      setSavedClosed(data?.closed ?? [])
      return
    }
    if (data && (data.lots.length > 0 || (delivery && Object.keys(shipmentIndex ?? {}).length > 0))) {
      setState(data)
      setShipmentByMonth(shipmentIndex ?? {})
      setSample(false)
      setSavedClosed(data.closed)
      return
    }
    const demo = sampleState(new Date(), source, kind)
    setState(data ? { ...demo, target: data.target, monthTargets: data.monthTargets } : demo)
    setShipmentByMonth(shipmentIndex ?? {})
    setSample(true)
    setSavedClosed(data?.closed ?? [])
  }

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setSample(false)
    fetch(`/api/quality/kpi?kind=${kind}`, { cache: 'no-store' })
      .then((response) => response.json())
      .then((result) => {
        if (cancelled) return
        const source = result.catalog?.companies && result.catalog?.productsByCompany ? result.catalog : catalog
        setCatalog(source)
        apply(result.data ?? null, source, result.shipmentByMonth)
        if (!cancelled && kind === 'outgoing') setWorkLogs(Array.isArray(result.workLogs) ? result.workLogs : [])
      })
      .catch(() => { if (!cancelled) toast.error(`${spec.name} 데이터를 불러오지 못했습니다.`) })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, spec.name])

  const deliveryShipmentByMonth = useMemo(() => {
    if (!delivery) return {}
    if (sample && Object.keys(shipmentByMonth).length === 0) {
      return shipmentCountIndex(state.lots.filter((lot) => lot.date.startsWith(`${year}-`)))
    }
    return shipmentByMonth
  }, [delivery, sample, shipmentByMonth, state.lots, year])
  const summary = useMemo(
    () => (delivery
      ? summarizeDeliveryKpi(state, year, deliveryShipmentByMonth)
      : kind === 'outgoing'
        ? summarizeOutgoingKpi(state, workLogs, year, outgoingFloor)
        : summarize(state, year)),
    [delivery, deliveryShipmentByMonth, kind, outgoingFloor, state, workLogs, year],
  )
  const deliveryOrdersByMonth = useMemo(
    () => (delivery ? deliveryOrderCountIndex(state.lots, deliveryShipmentByMonth, year) : {}),
    [delivery, state.lots, deliveryShipmentByMonth, year],
  )
  const standardCloseReport = useMemo(
    () => (delivery ? undefined : buildStandardCloseReport({ kind, state, year, certificates: derived, summary })),
    [delivery, kind, state, year, derived, summary],
  )
  const years = useMemo(() => {
    const set = new Set([new Date().getFullYear(), ...state.lots.map((lot) => Number(lot.date.slice(0, 4)))])
    if (delivery) {
      for (const key of Object.keys(deliveryShipmentByMonth)) set.add(Number(key.slice(0, 4)))
    }
    return [...set].sort((a, b) => b - a)
  }, [delivery, deliveryShipmentByMonth, state.lots])
  const closed = useMemo(() => new Set(state.closed), [state.closed])

  /** 예시나 성적서 집계를 보는 중이면 LOT는 저장하지 않고 목표·마감만 저장한다 */
  const base = linked || sample
    ? { ...EMPTY_STATE, target: state.target, monthTargets: state.monthTargets, closed: linked ? state.closed : savedClosed }
    : state

  const persist = async (next: KpiState, detail: string) => {
    if (!user) return false
    setSaving(true)
    try {
      const response = await fetch('/api/quality/kpi', {
        method: 'PUT',
        headers: JSON_HEADERS,
        body: JSON.stringify({ kind, state: next, detail }),
      })
      const result = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(result.error || '저장하지 못했습니다.')
      apply(result.data, catalog, result.shipmentByMonth)
      return true
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '저장하지 못했습니다.')
      return false
    } finally {
      setSaving(false)
    }
  }

  const saveTargets = async (target: number, monthTargets: Record<string, number>) => {
    const ok = await persist({ ...base, target, monthTargets }, `${spec.name} 목표 변경: 기본 ${target}%`)
    if (ok) {
      toast.success('목표를 저장했습니다.')
      setTargetsOpen(false)
    }
  }

  const toggleClose = async (key: string) => {
    const isClosed = base.closed.includes(key)
    const next = isClosed ? base.closed.filter((month) => month !== key) : [...base.closed, key]
    const ok = await persist({ ...base, closed: next }, `${spec.name} ${key} ${isClosed ? '마감 해제' : '마감'}`)
    if (ok) toast.success(isClosed ? '마감을 해제했습니다.' : '마감했습니다.')
  }

  const processYear = kind === 'process' ? quantityOutcome(summary.lots) : null
  const reportLayout = Boolean(delivery || standardCloseReport)
  const customerMonths = useMemo(
    () => (kind === 'customer' ? summarizeReply(state, year).months : summary.months),
    [kind, state, year, summary.months],
  )

  const setPrintBodyClasses = (on: boolean) => {
    if (on) {
      document.body.classList.add('kpi-close-print')
      if (reportLayout) document.body.classList.add('kpi-close-print-delivery')
      return
    }
    document.body.classList.remove('kpi-close-print')
    document.body.classList.remove('kpi-close-print-delivery')
  }

  useEffect(() => {
    const onBefore = () => setPrintBodyClasses(true)
    const onAfter = () => {
      setPrinting(false)
      setPrintBodyClasses(false)
    }
    window.addEventListener('beforeprint', onBefore)
    window.addEventListener('afterprint', onAfter)
    return () => {
      setPrinting(false)
      setPrintBodyClasses(false)
      window.removeEventListener('beforeprint', onBefore)
      window.removeEventListener('afterprint', onAfter)
    }
  }, [reportLayout])

  useEffect(() => {
    if (!printing || !reportLayout) return
    let cancelled = false
    const run = () => {
      if (cancelled) return
      window.print()
    }
    const id = window.requestAnimationFrame(() => {
      window.requestAnimationFrame(run)
    })
    return () => {
      cancelled = true
      window.cancelAnimationFrame(id)
    }
  }, [printing, reportLayout])

  const printReport = () => {
    if (!reportLayout) return
    setPrintBodyClasses(true)
    setPrinting(true)
  }

  const headerActions =
    !loading && years.length > 0 ? (
      <>
        {derived ? (
          <div
            className="flex h-10 items-center gap-0.5 rounded-lg border border-border/80 bg-card p-1 shadow-sm"
            role="tablist"
            aria-label="층별 출하검사 KPI"
          >
            {(['all', ...FLOORS] as const).map((floor) => (
              <button
                key={floor}
                type="button"
                role="tab"
                aria-selected={outgoingFloor === floor}
                onClick={() => setOutgoingFloor(floor)}
                className={cn(
                  'h-full rounded-md px-3.5 text-sm font-semibold transition-colors',
                  outgoingFloor === floor
                    ? 'bg-cyan-600 text-white shadow-sm'
                    : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                )}
              >
                {floor === 'all' ? '전체' : `${floor}층`}
              </button>
            ))}
          </div>
        ) : null}
        <div className="flex flex-wrap items-center justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={printReport}
            className="h-[38px] border-border/80 bg-white px-4 text-sm font-semibold text-foreground shadow-sm hover:bg-slate-50 dark:border-white/20 dark:bg-white dark:text-slate-900 dark:hover:bg-white/95"
          >
            <Printer className="h-[1.125rem] w-[1.125rem]" /> 출력
          </Button>
          <select
            aria-label="연도"
            value={year}
            onChange={(event) => setYear(Number(event.target.value))}
            className={`${FIELD} h-[38px]`}
          >
            {years.map((item) => (
              <option key={item} value={item}>
                {item}년
              </option>
            ))}
          </select>
        </div>
      </>
    ) : undefined

  return (
    <>
    {!printing && (
    <div className={cn(PAGE_SHELL, 'box-border min-w-0')}>
        <PageHeader
          tone="cyan"
          icon={BarChart3}
          actions={headerActions}
          eyebrow="KPI · KPI 관리"
          title={spec.title}
          description={spec.description}
          stat={processYear
          ? { label: `${year}년 공정 불량률`, value: processYear.rate == null ? '—' : processYear.rate.toFixed(3), unit: processYear.rate == null ? undefined : '%', sub: `목표 ${state.target}% 이하` }
          : kind === 'customer'
          ? { label: `${year}년 접수`, value: summary.total.inspected.toLocaleString('ko-KR'), unit: '건', sub: summary.total.inspected ? `회신율 ${((summary.lots.filter((lot) => lot.scar === 'closed').length / summary.total.inspected) * 100).toFixed(3)}%` : '접수 없음' }
          : delivery
          ? {
            label: `${year}년 연간 납기준수율`,
            value: summary.total.inspected ? summary.total.rate.toFixed(3) : '—',
            unit: summary.total.inspected ? '%' : undefined,
            sub: summary.total.inspected
              ? `목표 ${state.target}% 이상 · ${summary.total.ok ? '연간 목표 달성' : '연간 목표 미달'}`
              : '납품 실적 없음',
          }
          : derived
          ? {
            label: `${year}년 출하검사 불량률`,
            value: summary.total.rateBase && summary.total.rateBase > 0 ? summary.total.rate.toFixed(3) : '—',
            unit: summary.total.rateBase && summary.total.rateBase > 0 ? '%' : undefined,
            sub: summary.total.rateBase && summary.total.rateBase > 0
              ? `${outgoingFloor === 'all' ? '전체' : `${outgoingFloor}층`} · 불량 ${summary.total.defect.toLocaleString('ko-KR')} ÷ 출하 ${summary.total.rateBase.toLocaleString('ko-KR')} · 목표 ${state.target}% 이하`
              : `${outgoingFloor === 'all' ? '전체' : `${outgoingFloor}층`} · 성적서 출하수량 없음`,
          }
          : { label: `${year}년 LOT 불량률`, value: summary.total.inspected ? summary.total.rate.toFixed(3) : '—', unit: summary.total.inspected ? '%' : undefined, sub: `목표 ${state.target}% 이하` }}
        />

      {loading ? (
        <p className="py-20 text-center text-sm text-muted-foreground">불러오는 중…</p>
      ) : (
        <Overview
          state={state}
          year={year}
          certificates={derived}
          customer={kind === 'customer'}
          process={kind === 'process'}
          delivery={delivery}
          shipmentByMonth={deliveryShipmentByMonth}
          onOpenTargets={canManage ? () => setTargetsOpen(true) : undefined}
          summaryTableTitle={defaultKpiSummaryTableTitle(kind)}
          workLogs={kind === 'outgoing' ? workLogs : undefined}
          outgoingFloor={derived ? outgoingFloor : undefined}
          onSelectOutgoingFloor={derived ? setOutgoingFloor : undefined}
        />
      )}

    </div>
    )}

    <Dialog open={targetsOpen} onOpenChange={setTargetsOpen}>
      <DialogContent className="flex max-h-[min(92vh,880px)] max-w-4xl flex-col gap-0 overflow-hidden p-0 sm:max-w-4xl">
        <DialogHeader className="shrink-0 border-b px-5 py-4 text-left">
          <DialogTitle>목표 설정</DialogTitle>
          <DialogDescription>
            {delivery ? '연간·월별 납기준수율 목표' : kind === 'customer' ? '연간·월별 회신율 목표' : derived ? '연간·월별 출하검사 불량률 목표' : '연간·월별 LOT 불량률 목표'}
            {' · '}{year}년
          </DialogDescription>
        </DialogHeader>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          <TargetTab
            key={`${year}-${state.target}-${JSON.stringify(state.monthTargets)}`}
            state={state}
            year={year}
            canManage={canManage && !sample}
            saving={saving}
            certificates={derived}
            customer={kind === 'customer'}
            delivery={delivery}
            workLogs={kind === 'outgoing' ? workLogs : undefined}
            shipmentByMonth={delivery ? deliveryShipmentByMonth : undefined}
            onSave={saveTargets}
          />
        </div>
      </DialogContent>
    </Dialog>

    {!loading && reportLayout && printing && (
      <KpiClosePrintSheet
        title={spec.title}
        year={year}
        sample={sample}
        delivery={delivery}
        customer={kind === 'customer'}
        months={customerMonths}
        deliveryReport={delivery ? { ordersByMonth: deliveryOrdersByMonth, total: summary.total, quarters: summary.quarters, halves: summary.halves } : undefined}
        standardReport={standardCloseReport}
        closed={closed}
        canManage={canManage && !sample}
        saving={saving}
        onToggle={toggleClose}
      />
    )}
    </>
  )
}
