'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { CalendarDays, ChevronLeft, ChevronRight, FlaskConical, ListOrdered, PenLine, Printer, Wand2, X } from 'lucide-react'
import { toast } from 'sonner'
import { StampApprovalButton } from '@/components/approvals/stamp-approval-button'
import { useAuth } from '@/components/auth/auth-context'
import { BackButton } from '@/components/shared/back-button'
import { SignatureOrName } from '@/components/shared/signature-or-name'
import { canOperateFloor, canWriteLiquidSheet } from '@/lib/access'
import { SectionTabs } from '@/components/shared/section-tabs'
import { LiquidChemicalTab } from '@/components/checksheets/liquid-chemical-tab'
import { LiquidSupplyTab } from '@/components/checksheets/liquid-supply-tab'
import { LiquidFillDialog } from '@/components/checksheets/liquid-fill-dialog'
import { LiquidLineManager } from '@/components/checksheets/liquid-line-manager'
import { LiquidStandardTab } from '@/components/checksheets/liquid-standard-tab'
import { LiquidTrendTab } from '@/components/checksheets/liquid-trend-tab'
import { BAND_BUTTON_PRIMARY, PAGE_SHELL, PageHeader } from '@/components/shared/page-header'
import { Button } from '@/components/ui/button'
import { useSecretToggle } from '@/hooks/use-secret-toggle'
import { JSON_HEADERS, apiRequest } from '@/lib/auth-client'
import { localIsoDate, shiftIsoDate } from '@/lib/date-nav'
import { LIQUID_PROCESSES, LIQUID_SIGN_STEPS, hasSample, lineTitle, tankGroups, type LiquidFloor, type LiquidItem, type LiquidResult, type LiquidSigns, type LiquidSignStep } from '@/lib/liquid-analysis'
import { linesOf, type ProductionLine } from '@/lib/production-lines'
import { cn } from '@/lib/utils'
import { API, CELL, HEADS, printRowHeight, LineRows } from './liquid-record-rows'
import { PrintDialog } from './liquid-print-dialog'

const FLOORS: LiquidFloor[] = [1, 2, 3]
type ViewKey = 'sheet' | 'standard' | 'chemical' | 'trend'
const VIEW_TABS: { key: ViewKey; label: string }[] = [
  { key: 'sheet', label: '기록시트' },
  { key: 'standard', label: '기준정보' },
  { key: 'chemical', label: '약품 관리' },
  { key: 'trend', label: '추이 · SPC' },
]
const WEEKDAY = ['일', '월', '화', '수', '목', '금', '토']

/** lineNo: 라인 목록에서 라인을 골라 들어왔을 때. 그 라인의 자료만 보여 준다. */
export function LiquidAnalysisView({ initialFloor, lineNo }: { initialFloor: LiquidFloor; lineNo?: number }) {
  const { user } = useAuth()
  const [floor, setFloor] = useState<LiquidFloor>(initialFloor)
  const canManage = user?.role === 'admin'
  const [date, setDate] = useState(localIsoDate())
  const canWrite = canWriteLiquidSheet(user) && canOperateFloor(user, floor)
  const [process, setProcess] = useState('')
  const [items, setItems] = useState<LiquidItem[]>([])
  const [lines, setLines] = useState<ProductionLine[]>(() => linesOf(initialFloor))
  const [managingLines, setManagingLines] = useState(false)
  const [results, setResults] = useState<LiquidResult[]>([])
  const [loading, setLoading] = useState(true)
  const [loadCount, setLoadCount] = useState(0)
  const [view, setView] = useState<ViewKey>('sheet')
  const [chemicalView, setChemicalView] = useState<'base' | 'supply'>('base')
  const chemicalBase = view === 'chemical' && chemicalView === 'base'
  const [secret] = useSecretToggle()
  const [filling, setFilling] = useState(false)

  const [signs, setSigns] = useState<LiquidSigns>({})
  const [writer, setWriter] = useState('')
  const [printLines, setPrintLines] = useState<number[] | null>(null)
  const [picking, setPicking] = useState(false)
  const shown = items.filter((item) => !process || item.process === process)
  const printable = lines.filter((line) => shown.some((item) => item.lineNo === line.no))
  const rowHeight = printRowHeight(
    printable.filter((line) => !printLines || printLines.includes(line.no))
      .map((line) => tankGroups(shown.filter((item) => item.lineNo === line.no))),
  )

  const sign = async (step: LiquidSignStep, action: 'sign' | 'clear') => {
    try {
      const data = await apiRequest<{ signs: LiquidSigns }>(
        `${API}/sign`,
        { method: 'PUT', headers: JSON_HEADERS, body: JSON.stringify({ floor, date, step, action }) },
        '서명하지 못했습니다.',
      )
      setSigns(data.signs)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '서명하지 못했습니다.')
    }
  }

  const saveWriter = async (name: string) => {
    try {
      const data = await apiRequest<{ writer: string }>(
        `${API}/sign`,
        { method: 'PUT', headers: JSON_HEADERS, body: JSON.stringify({ floor, date, action: 'writer', writer: name }) },
        '작성자를 저장하지 못했습니다.',
      )
      setWriter(data.writer)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '작성자를 저장하지 못했습니다.')
    }
  }

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const data = await apiRequest<{ lines: ProductionLine[]; items: LiquidItem[]; results: LiquidResult[]; signs: LiquidSigns; writer: string }>(
        `${API}?floor=${floor}&date=${date}`,
        { cache: 'no-store' },
        '액분석 자료를 불러오지 못했습니다.',
      )
      // 라인을 골라서 들어왔으면 그 라인의 자료만 쓴다 (기록시트·기준정보·약품·추이 모두 그 라인만 나온다)
      setLines(lineNo == null ? data.lines : data.lines.filter((line) => line.no === lineNo))
      setItems(lineNo == null ? data.items : data.items.filter((item) => item.lineNo === lineNo))
      setResults(data.results)
      setSigns(data.signs)
      setWriter(data.writer)
      setLoadCount((count) => count + 1)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '액분석 자료를 불러오지 못했습니다.')
    } finally {
      setLoading(false)
    }
  }, [floor, date, lineNo])

  useEffect(() => {
    void load()
  }, [load])

  const headerRef = useRef<HTMLSpanElement>(null)
  const [headerHidden, setHeaderHidden] = useState(false)
  useEffect(() => {
    const target = headerRef.current
    if (!target) return
    const observer = new IntersectionObserver(([entry]) => setHeaderHidden(!entry.isIntersecting))
    observer.observe(target)
    return () => observer.disconnect()
  }, [])

  const viewRef = useRef(view)
  viewRef.current = view
  useEffect(() => {
    const onBefore = () => {
      if (viewRef.current === 'sheet') document.body.classList.add('liquid-print')
    }
    const onAfter = () => {
      document.body.classList.remove('liquid-print')
      setPrintLines(null)
    }
    window.addEventListener('beforeprint', onBefore)
    window.addEventListener('afterprint', onAfter)
    return () => {
      window.removeEventListener('beforeprint', onBefore)
      window.removeEventListener('afterprint', onAfter)
    }
  }, [])

  return (
    <main className={PAGE_SHELL}>
      <PageHeader
        tone="amber"
        icon={FlaskConical}
        eyebrow="PROCESS · 공정관리"
        leading={<span ref={headerRef} className="flex"><BackButton href={`/checksheets?floor=${floor}&tab=liquid`} label="공정관리로" /></span>}
        title={lineNo == null ? '액분석' : `${lineTitle(floor, lines[0])} 액분석`.trim()}
        className="no-print"
        actions={view === 'sheet' ? <DateStepper date={date} onChange={setDate} /> : undefined}
      />
      <div className="no-print pointer-events-none sticky top-3 z-30 -mt-5 flex h-0 items-start justify-between" inert={!headerHidden}>
        {[
          <BackButton key="back" href={`/checksheets?floor=${floor}&tab=liquid`} label="공정관리로" />,
          view === 'sheet' ? <DateStepper key="date" date={date} onChange={setDate} /> : <span key="none" />,
        ].map((node) => (
          <div
            key={node.key}
            className={cn(
              'h-fit rounded-xl transition-all duration-200',
              node.key !== 'none' && '[&_a]:shadow-lg [&_div.border]:shadow-lg',
              headerHidden ? 'pointer-events-auto translate-y-0 opacity-100' : '-translate-y-2 opacity-0',
            )}
          >
            {node}
          </div>
        ))}
      </div>

      <SectionTabs className="no-print" items={VIEW_TABS} value={view} onChange={setView} label="액분석 화면 선택" />

      {view === 'chemical' && (
        <div className="no-print flex h-10 w-fit items-center gap-0.5 rounded-lg border bg-muted/30 p-1" role="tablist" aria-label="약품 관리 화면 선택">
          {([
            ['base', '기본 약품'],
            ['supply', '라인별 약품'],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={chemicalView === key}
              onClick={() => setChemicalView(key)}
              className={cn(
                'h-full rounded-md px-4 text-sm font-semibold transition-colors',
                chemicalView === key ? 'bg-foreground text-background' : 'text-muted-foreground hover:bg-card hover:text-foreground',
              )}
            >
              {label}
            </button>
          ))}
        </div>
      )}

      <div hidden={chemicalBase} className="no-print flex flex-wrap items-center gap-2">
        {lineNo == null && <div className="flex h-10 items-center gap-0.5 rounded-lg border bg-muted/30 p-1" role="tablist" aria-label="층 선택">
          {FLOORS.map((item) => (
            <button
              key={item}
              type="button"
              role="tab"
              aria-selected={floor === item}
              onClick={() => setFloor(item)}
              className={cn(
                'h-full rounded-md px-3.5 text-sm font-semibold transition-colors',
                floor === item ? 'bg-foreground text-background' : 'text-muted-foreground hover:bg-card hover:text-foreground',
              )}
            >
              {item}층
            </button>
          ))}
        </div>}
        <div className="flex h-10 items-center gap-0.5 rounded-lg border bg-muted/30 p-1" role="tablist" aria-label="공정 선택">
          {['', ...LIQUID_PROCESSES].map((item) => (
            <button
              key={item || 'all'}
              type="button"
              role="tab"
              aria-selected={process === item}
              onClick={() => setProcess(item)}
              className={cn(
                'h-full rounded-md px-3.5 text-sm font-semibold transition-colors',
                process === item ? 'bg-foreground text-background' : 'text-muted-foreground hover:bg-card hover:text-foreground',
              )}
            >
              {item || '전체'}
            </button>
          ))}
        </div>
        {view === 'sheet' && (
          <div className="ml-auto flex gap-2">
            {canManage && (
              <Button variant="outline" className="h-10 px-4" onClick={() => setManagingLines(true)}>
                <ListOrdered className="mr-2 h-4 w-4" />
                라인 관리
              </Button>
            )}
            {secret && canWrite && (
              <Button variant="outline" className="h-10 px-4" disabled={loading} onClick={() => setFilling(true)}>
                <Wand2 className="mr-2 h-4 w-4" />
                자동채우기
              </Button>
            )}
            <Button className={cn('h-10 px-4', BAND_BUTTON_PRIMARY)} onClick={() => setPicking(true)}>
              <Printer className="mr-2 h-4 w-4" />
              출력
            </Button>
          </div>
        )}
      </div>

      {view === 'standard' && (
        <LiquidStandardTab floor={floor} lines={lines} process={process} items={items} canManage={canManage} onChanged={load} />
      )}
      {chemicalBase && <LiquidChemicalTab canEdit={user?.role === 'admin' || user?.role === 'editor'} canManage={canManage} />}
      {view === 'chemical' && chemicalView === 'supply' && (
        <LiquidSupplyTab floor={floor} lines={lines} process={process} items={items} canEdit={user?.role === 'admin' || user?.role === 'editor'} onChanged={load} />
      )}
      {view === 'trend' && <LiquidTrendTab key={floor} floor={floor} lines={lines} process={process} items={items} />}

      <section
        hidden={view !== 'sheet'}
        className="liquid-sheet space-y-3 overflow-x-auto"
        style={{ '--liquid-row': `${rowHeight}mm` } as React.CSSProperties}
      >
        <div className="flex items-stretch justify-between gap-4 border-b-4 border-slate-800 pb-3 dark:border-slate-300">
          <div>
            <div className="flex items-center gap-3">
              <span className="rounded-lg bg-slate-800 px-3 py-1 text-xl font-extrabold text-white dark:bg-slate-200 dark:text-slate-900">{floor}층</span>
              {process && <span className="rounded-lg border-2 border-slate-800 px-3 py-0.5 text-xl font-extrabold dark:border-slate-200">{process}</span>}
              <h2 className="text-3xl font-extrabold tracking-tight">액분석 기록시트</h2>
            </div>
            <dl className="mt-3 flex flex-wrap gap-x-8 gap-y-1 text-base">
              <div className="flex gap-2">
                <dt className="font-semibold text-muted-foreground">작성일</dt>
                <dd className="font-bold tabular-nums">
                  {date.replace(/-/g, '.')} ({WEEKDAY[new Date(`${date}T00:00:00`).getDay()]})
                </dd>
              </div>
              <div className="flex gap-2">
                <dt className="font-semibold text-muted-foreground">작성자</dt>
                <dd>
                  <input
                    key={`${floor}-${date}-${writer}-${loading}`}
                    aria-label="작성자"
                    defaultValue={writer || signs['작성']?.name || user?.displayName || ''}
                    disabled={!canWrite || loading}
                    maxLength={40}
                    onBlur={(event) => {
                      if (event.target.value !== event.target.defaultValue) void saveWriter(event.target.value)
                    }}
                    onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur() }}
                    className="w-32 border-b border-dashed border-slate-400 bg-transparent font-bold outline-none focus:border-solid focus:border-blue-600 print:border-0"
                  />
                </dd>
              </div>
            </dl>
          </div>
          <div className="flex self-end text-center text-sm print:text-[8pt]">
            {LIQUID_SIGN_STEPS.map((step) => {
              const signed = signs[step]
              return (
                <div key={step} className="-ml-px flex w-28 flex-col border border-slate-500 print:w-[18mm]">
                  <div className="border-b border-slate-500 bg-muted py-0.5 font-bold">{step}</div>
                  <div className="p-1 print:p-0">
                    {signed ? (
                      <div className="relative flex h-14 print:h-[11mm] items-center justify-center rounded-md border border-emerald-300 bg-white print:border-transparent dark:border-emerald-400/40">
                        <SignatureOrName
                          key={signed.at}
                          src={`${API}/sign?floor=${floor}&date=${date}&step=${encodeURIComponent(step)}&v=${encodeURIComponent(signed.at)}`}
                          name={`${signed.name} 서명`}
                          className="h-11 w-auto max-w-[90%] object-contain print:h-[9mm]"
                        />
                        {(signed.userId === user?.id || canManage) && (
                          <button
                            type="button"
                            disabled={loading}
                            onClick={() => void sign(step, 'clear')}
                            aria-label={`${step} 서명 해제`}
                            title="서명 해제"
                            className="no-print absolute right-1 top-1 flex size-5 items-center justify-center rounded-full bg-background/90 text-muted-foreground shadow-sm ring-1 ring-border hover:text-destructive"
                          >
                            <X className="size-3" />
                          </button>
                        )}
                      </div>
                    ) : (
                      <div className="h-14 print:h-[11mm]">
                        <button
                          type="button"
                          disabled={loading}
                          onClick={() => void sign(step, 'sign')}
                          className="no-print flex h-full w-full flex-col items-center justify-center gap-1 rounded-md border border-dashed text-muted-foreground transition-colors hover:border-emerald-400 hover:bg-emerald-50/60 hover:text-emerald-700 dark:hover:bg-emerald-400/10 dark:hover:text-emerald-300"
                        >
                          <PenLine className="size-4" />
                          <span className="text-xs font-medium">서명하기</span>
                        </button>
                      </div>
                    )}
                  </div>
                  <div className="flex h-7 items-center justify-center border-t border-slate-500 px-1 text-xs font-semibold print:h-[4.5mm] print:text-[7.5pt]">
                    {signed ? (
                      <span className="truncate">{signed.name}</span>
                    ) : (
                      <span className="no-print">
                        <StampApprovalButton
                          className="text-xs"
                          target={{ kind: 'liquid-analysis', floor, date, step }}
                          title={`액분석 기록시트 ${step}`}
                          body={`${floor}층 ${date} 액분석 기록시트의 ${step} 서명`}
                        />
                      </span>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        </div>

        <table className="liquid-table w-full min-w-[900px] table-fixed border-collapse text-center text-sm">
          <colgroup>
            {['10%', '11%', '14%', '11%', '11%', '10%', '11%', '7%', '15%'].map((width, index) => (
              <col key={index} style={{ width }} />
            ))}
          </colgroup>
          <thead>
            <tr className="bg-muted text-xs font-bold">
              {HEADS.map((head) => (
                <th key={head} className={cn(CELL, 'py-2')}>
                  {head}
                  {head === HEADS[0] && hasSample(results) && <span className="hidden text-[6.5pt] font-normal print:block">SAMPLE</span>}
                </th>
              ))}
            </tr>
          </thead>
          {lines.map((line) => (
            <LineRows
              key={`${floor}-${line.no}-${date}-${loadCount}`}
              floor={floor}
              line={line}
              date={date}
              items={items.filter((item) => item.lineNo === line.no)}
              process={process}
              result={results.find((row) => row.lineNo === line.no)}
              canWrite={canWrite}
              canManage={canManage}
              loading={loading}
              onChanged={load}
              printHidden={!!printLines && !printLines.includes(line.no)}
            />
          ))}
          {process && !loading && !items.some((item) => item.process === process) && (
            <tbody>
              <tr>
                <td colSpan={9} className={cn(CELL, 'py-6 text-muted-foreground')}>
                  {floor}층에 등록된 {process} 항목이 없습니다.
                </td>
              </tr>
            </tbody>
          )}
        </table>
      </section>

      {managingLines && (
        <LiquidLineManager floor={floor} lines={lines} items={items} onClose={() => setManagingLines(false)} onChanged={load} />
      )}

      {filling && <LiquidFillDialog floor={floor} process={process} onClose={() => setFilling(false)} onChanged={load} />}

      {picking && (
        <PrintDialog
          floor={floor}
          lines={printable}
          counts={Object.fromEntries(printable.map((line) => [line.no, shown.filter((item) => item.lineNo === line.no).length]))}
          onClose={() => setPicking(false)}
          onPrint={(selected) => {
            setPrintLines(selected)
            setPicking(false)
            setTimeout(() => window.print(), 300)
          }}
        />
      )}
    </main>
  )
}

function DateStepper({ date, onChange }: { date: string; onChange: (date: string) => void }) {
  const pickerRef = useRef<HTMLInputElement>(null)
  const isToday = date === localIsoDate()
  const navClass = 'flex h-10 w-10 items-center justify-center text-muted-foreground transition-colors hover:text-blue-600'
  return (
    <div className="no-print flex items-center gap-2">
      <div className="inline-flex h-10 items-center overflow-hidden rounded-xl border bg-card shadow-sm">
        <button type="button" aria-label="이전 날짜" className={navClass} onClick={() => onChange(shiftIsoDate(date, -1))}>
          <ChevronLeft className="h-4 w-4" />
        </button>
        <span className="inline-flex h-10 items-center gap-2 px-2 text-sm font-medium tabular-nums">
          <span className="relative flex">
            <button
              type="button"
              aria-label="달력에서 날짜 선택"
              className="-m-1.5 rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-blue-600"
              onClick={() => pickerRef.current?.showPicker()}
            >
              <CalendarDays className="h-4 w-4" />
            </button>
            <input
              ref={pickerRef}
              type="date"
              tabIndex={-1}
              aria-hidden="true"
              value={date}
              onChange={(event) => { if (event.target.value) onChange(event.target.value) }}
              className="pointer-events-none absolute bottom-0 left-0 h-0 w-0 opacity-0"
            />
          </span>
          {date.replace(/-/g, '.')} ({WEEKDAY[new Date(`${date}T00:00:00`).getDay()]})
        </span>
        <button type="button" aria-label="다음 날짜" className={navClass} onClick={() => onChange(shiftIsoDate(date, 1))}>
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>
      {!isToday && (
        <button
          type="button"
          onClick={() => onChange(localIsoDate())}
          className="inline-flex h-10 items-center rounded-xl border bg-card px-3 text-sm font-semibold text-blue-700 shadow-sm transition-colors hover:bg-blue-50 dark:text-blue-300 dark:hover:bg-slate-800"
        >
          오늘
        </button>
      )}
    </div>
  )
}
