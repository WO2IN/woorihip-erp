'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { BarChart3, ClipboardList, FileCheck2, HeartHandshake, NotebookPen, Plus, Printer, RefreshCw, Save } from 'lucide-react'
import { toast } from 'sonner'
import { useAuth } from '@/components/auth/auth-context'
import { BTN, BTN_BLUE, Pick } from '@/components/quality/iatf/ui'
import { PAGE_SHELL, PageHeader } from '@/components/shared/page-header'
import { SectionTabs } from '@/components/shared/section-tabs'
import { JSON_HEADERS } from '@/lib/auth-client'
import { blankDoc, type CsDoc, type CsLinked } from '@/lib/customer-satisfaction'
import { cn } from '@/lib/utils'
import { KpiSheet } from './kpi-sheet'
import { PlanSheet } from './plan-sheet'
import { ReportSheet } from './report-sheet'
import { SurveySheet } from './survey-sheet'
import { CS_CSS } from './ui'

type Tab = 'plan' | 'survey' | 'report' | 'kpi'
const TABS = [
  { key: 'plan', label: '평가계획서', icon: NotebookPen },
  { key: 'survey', label: '설문조사서', icon: ClipboardList },
  { key: 'report', label: '평가보고서', icon: FileCheck2 },
  { key: 'kpi', label: '월 성과지표', icon: BarChart3 },
] as const
const API = '/api/customer-satisfaction'
const SAVE_DELAY = 800
const stamp = (iso: string) => new Date(iso).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })

/** 고객관리 › 고객만족관리 (WR-COP-0302) */
export function SatisfactionApp() {
  const { user } = useAuth()
  const canEdit = user?.role === 'admin'
  const [tab, setTab] = useState<Tab>('kpi')
  const [year, setYear] = useState(() => new Date().getFullYear())
  const [doc, setDoc] = useState<CsDoc | null>(null)
  const [linked, setLinked] = useState<CsLinked>({})
  const [companies, setCompanies] = useState<string[]>([])
  const [error, setError] = useState('')
  const [status, setStatus] = useState<'saved' | 'pending' | 'saving' | 'failed'>('saved')
  const [savedAt, setSavedAt] = useState('')
  const [customerId, setCustomerId] = useState<string | null>(null)
  const docRef = useRef<CsDoc | null>(null)
  const timer = useRef<number | null>(null)
  const yearRef = useRef(year)
  yearRef.current = year
  // 연동 값은 서버가 저장된 고객사 이름으로 계산한다. 이름이 바뀌어 저장되면 다시 받는다.
  const namesKey = (d: CsDoc | null) => (d?.customers.map((c) => c.name).join('\n') ?? '')
  const linkedNames = useRef('')

  // 문서는 처음 한 번, 연동 성과지표는 연도가 바뀔 때마다 받는다 (고치던 내용은 그대로 둔다)
  const load = useCallback(async (forYear: number, withDoc: boolean) => {
    const response = await fetch(`${API}?year=${forYear}`, { cache: 'no-store' }).catch(() => null)
    const body = await response?.json().catch(() => ({}))
    if (!response?.ok) { setError(body?.error || '고객만족 데이터를 불러오지 못했습니다.'); return }
    setLinked(body.linked ?? {})
    linkedNames.current = namesKey(withDoc ? body.data ?? null : docRef.current)
    setCompanies(Array.isArray(body.companies) ? body.companies : [])
    if (withDoc) {
      const next: CsDoc = body.data ?? blankDoc()
      docRef.current = next
      setDoc(next)
      if (body.data?.updatedAt) setSavedAt(stamp(body.data.updatedAt))
    }
  }, [])

  useEffect(() => { void load(year, docRef.current === null) }, [load, year])

  const save = useCallback(async () => {
    timer.current = null
    const current = docRef.current
    if (!current) return false
    setStatus('saving')
    const response = await fetch(API, { method: 'PUT', headers: JSON_HEADERS, body: JSON.stringify({ doc: current }) }).catch(() => null)
    const body = await response?.json().catch(() => ({}))
    if (!response?.ok) {
      setStatus('failed')
      toast.error(body?.error || '저장하지 못했습니다. 잠시 후 다시 눌러 보세요.')
      return false
    }
    if (docRef.current === current) setStatus('saved')
    setSavedAt(stamp(body.updatedAt))
    if (namesKey(current) !== linkedNames.current) void load(yearRef.current, false)
    return true
  }, [load])

  /** 저장 버튼: 기다리지 않고 바로 저장한다 */
  async function saveNow() {
    if (timer.current) window.clearTimeout(timer.current)
    timer.current = null
    if (await save()) toast.success('저장했습니다.')
  }

  /** 문서를 고치고, 잠깐 멈추면 저장한다 */
  const update = useCallback((recipe: (draft: CsDoc) => void) => {
    const current = docRef.current
    if (!current || !canEdit) return
    const next = structuredClone(current)
    recipe(next)
    docRef.current = next
    setDoc(next)
    setStatus('pending')
    if (timer.current) window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => void save(), SAVE_DELAY)
  }, [canEdit, save])

  // 저장 전에 창을 닫으면 묻는다
  useEffect(() => {
    if (status !== 'pending' && status !== 'saving') return
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault() }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [status])

  // 다른 화면으로 나가면 남은 저장을 바로 한다
  useEffect(() => () => { if (timer.current) { window.clearTimeout(timer.current); void save() } }, [save])

  function print() {
    document.body.classList.add('cs-printing')
    const done = () => { document.body.classList.remove('cs-printing'); window.removeEventListener('afterprint', done) }
    window.addEventListener('afterprint', done)
    window.setTimeout(() => window.print(), 50)
  }

  const years = [...new Set([year, new Date().getFullYear() - 1, new Date().getFullYear(), new Date().getFullYear() + 1, ...Object.keys(doc?.plan ?? {}).map(Number), ...(doc?.surveys.map((s) => s.yr) ?? [])])].sort()

  if (error) return <main className={PAGE_SHELL}><p className="py-20 text-center text-sm text-red-600">{error}</p></main>

  return (
    <main className={cn(PAGE_SHELL, 'cs-root')}>
      <style>{CS_CSS}</style>
      <div className="cs-noprint flex flex-col gap-5">
        <PageHeader tone="blue" icon={HeartHandshake} eyebrow="CUSTOMER · 고객관리" title="고객만족관리" />
        <SectionTabs
          items={TABS}
          value={tab}
          onChange={setTab}
          label="고객만족관리 양식"
          actions={(
            <div className="flex flex-wrap items-center gap-2">
              <span className={cn('text-xs', status === 'failed' ? 'font-semibold text-red-600' : 'text-muted-foreground')}>
                {!canEdit ? '보기 전용' : status === 'pending' || status === 'saving' ? '저장 중…' : status === 'failed' ? '저장 실패' : savedAt ? `저장됨 · ${savedAt}` : '자동 저장'}
              </span>
              <label className="flex items-center gap-1.5 text-sm font-semibold">
                연도
                <Pick className="w-28" menuClass="w-28" value={`${year}년`} options={years.map((y) => `${y}년`)} onChange={(v) => setYear(Number.parseInt(v, 10))} />
              </label>
              <button type="button" className={BTN} title="ERP 기록을 다시 읽어 성과지표를 새로 계산합니다" onClick={() => void load(year, false)}><RefreshCw className="size-4" />새로고침</button>
              <button type="button" className={BTN} onClick={print}><Printer className="size-4" />인쇄</button>
              {canEdit && <button type="button" className={cn(BTN, BTN_BLUE)} disabled={!doc || status === 'saving'} onClick={() => void saveNow()}><Save className="size-4" />저장</button>}
            </div>
          )}
        />
      </div>
      {!doc ? <p className="py-20 text-center text-sm text-muted-foreground">불러오는 중…</p> : (
        <div className="cs-doc">
          {tab !== 'plan' && !doc.customers.length && (
            <div className="cs-noprint mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
              <span><b>등록된 고객사가 없습니다.</b> 설문조사서 · 평가보고서 · 월 성과지표는 평가계획서의 ‘3. 조사 대상 고객’에 넣은 고객사를 가져다 씁니다.</span>
              <button type="button" className={cn(BTN, BTN_BLUE)} onClick={() => setTab('plan')}><Plus className="size-4" />고객사 등록하러 가기</button>
            </div>
          )}
          {tab === 'plan' && <PlanSheet doc={doc} year={year} update={update} canEdit={canEdit} companies={companies} onCompanies={setCompanies} />}
          {tab === 'survey' && <SurveySheet doc={doc} year={year} linked={linked} update={update} canEdit={canEdit} companies={companies} onCompanies={setCompanies} />}
          {tab === 'report' && <ReportSheet doc={doc} year={year} linked={linked} update={update} canEdit={canEdit} />}
          {tab === 'kpi' && <KpiSheet doc={doc} year={year} linked={linked} update={update} canEdit={canEdit} customerId={customerId} onCustomer={setCustomerId} />}
        </div>
      )}
    </main>
  )
}
