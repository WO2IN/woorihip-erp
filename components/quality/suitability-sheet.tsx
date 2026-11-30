'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { BadgeCheck, CalendarClock, CalendarX2, CircleCheck, ClipboardCheck, Gauge } from 'lucide-react'
import { toast } from 'sonner'
import { useAuth } from '@/components/auth/auth-context'
import { Button } from '@/components/ui/button'
import { JSON_HEADERS } from '@/lib/auth-client'
import type { QualificationLedgerRow } from '@/lib/qualification-ledger'
import {
  extractOverlaysFromPeople,
  mergeLedgerRowsWithSuitabilityStore,
  type SuitabilityDraftPerson,
  type SuitabilitySheetPersisted,
} from '@/lib/suitability-ledger-bridge'
import { JOB_TITLES_MENU } from '@/lib/user-job-titles'
import type { SuitabilityStampBook } from '@/lib/suitability-stamps'
import { cn } from '@/lib/utils'
import {
  ACADEMIC,
  APPROVAL_STATUS_BADGE,
  AUDIT_TYPE_OPTIONS,
  ApprovalStep,
  CAREER,
  DEFAULT_GRANT_STATUSES,
  DEFAULT_PIPELINE_ACTIVE,
  EDUCATION,
  EVAL_EXAM_MAX,
  EVAL_EXAM_SCALE,
  EVAL_FORM_OPTIONS,
  EVAL_SHEET_TABS,
  EvalSheetKind,
  GRANT_MANAGEMENT_ROWS,
  GRANT_PIPELINE,
  GRANT_STATUS_CYCLE,
  GRANT_STEP_AUTO_INDEX,
  GRANT_STEP_STATUS,
  GrantStepStatus,
  INTERNAL_AUDIT_QUAL_CRITERIA,
  InspectorPracticalItemId,
  InspectorPracticalItemState,
  PRACTICAL_GATE_CYCLE,
  Person,
  PracticalGate,
  SCORE_SKILL_GRID,
  SCORE_TABLE_CELL,
  SCORE_TABLE_CRITERIA,
  SCORE_TABLE_GROUP,
  SCORE_TABLE_HEAD,
  SCORE_TABLE_ITEM,
  SCORE_TABLE_SCORE,
  SCORE_TOTAL_MAX,
  SKILL_SCALE,
  Scores,
  emptyInspectorPracticalState,
  evalExamItemLabel,
  evalRoleBadgeClass,
  evalRoleFromKind,
  finalGrantVerdict,
  formatListExpiry,
  grantProcedureRef,
  grantProcedureStepDefs,
  inspectorPracticalGateFromItems,
  mergeGrantSteps,
  passThreshold,
  scoreOptionChoiceTone,
  scoreSkillChoiceTone,
  sheetApprovalStatus,
  skillRowsFor,
  totalOf,
  withCurrentOption,
  writtenVerdict,
} from './suitability/model'
import { DateField, EditableField, ScaleRow, SelectField, SheetSectionHeading } from './suitability/fields'
import {
  GrantFinalVerdictPanel,
  GrantPipelineFlow,
  InspectorPracticalEvalSection,
  SuitabilityApprovalStrip,
  SummaryCard,
} from './suitability/sections'
import { SuitabilityPrintPage } from './suitability/print'

export function SuitabilitySheet() {
  const { user } = useAuth()
  const canPersist = user?.role === 'admin'
  const [people, setPeople] = useState<Person[]>([])
  const [sheetLoading, setSheetLoading] = useState(true)
  const [hydrated, setHydrated] = useState(false)
  const ledgerIdsRef = useRef<Set<string>>(new Set())
  const [departments, setDepartments] = useState<string[]>([])
  const [selectedId, setSelectedId] = useState('')
  const [sheetTab, setSheetTab] = useState<'all' | EvalSheetKind>('all')
  const [formKind, setFormKind] = useState<EvalSheetKind>('inspector')
  const [step, setStep] = useState<ApprovalStep>('작성')
  const [approvalNames, setApprovalNames] = useState<Record<ApprovalStep, string>>({ 작성: '', 검토: '', 승인: '' })
  const [approvalSigns, setApprovalSigns] = useState<Partial<Record<ApprovalStep, string>>>({})
  const [stampBook, setStampBook] = useState<SuitabilityStampBook>({})
  const stampWrites = useRef(0)
  const [grantStatusesByPerson, setGrantStatusesByPerson] = useState<Record<string, GrantStepStatus[]>>({})
  const [practicalGateByPerson, setPracticalGateByPerson] = useState<Record<string, PracticalGate>>({})
  const [inspectorPracticalByPerson, setInspectorPracticalByPerson] = useState<
    Record<string, Record<InspectorPracticalItemId, InspectorPracticalItemState>>
  >({})
  const [pipelineActiveByPerson, setPipelineActiveByPerson] = useState<Record<string, string>>({})
  const [cancelledIds, setCancelledIds] = useState<Set<string>>(new Set())
  const visiblePeople = useMemo(() => people.filter((item) => !cancelledIds.has(item.id)), [cancelledIds, people])
  const filteredPeople = useMemo(() => {
    if (sheetTab === 'all') return visiblePeople
    return visiblePeople.filter((item) => item.evalType === sheetTab)
  }, [sheetTab, visiblePeople])

  const tabCounts = useMemo(
    () => ({
      all: visiblePeople.length,
      'internal-audit': visiblePeople.filter((item) => item.evalType === 'internal-audit').length,
      inspector: visiblePeople.filter((item) => item.evalType === 'inspector').length,
    }),
    [visiblePeople],
  )

  useEffect(() => {
    if (!filteredPeople.some((item) => item.id === selectedId) && filteredPeople[0]) {
      setSelectedId(filteredPeople[0].id)
    }
  }, [filteredPeople, selectedId])

  useEffect(() => {
    fetch('/api/organization', { cache: 'no-store' })
      .then((response) => response.json())
      .then((result) => {
        const list = Array.isArray(result.data?.departments) ? result.data.departments : []
        const names = list
          .map((department: { name?: string }) => (typeof department.name === 'string' ? department.name.trim() : ''))
          .filter(Boolean)
          .sort((a: string, b: string) => a.localeCompare(b, 'ko'))
        setDepartments(names)
      })
      .catch(() => setDepartments([]))
  }, [])

  useEffect(() => {
    let cancelled = false
    setSheetLoading(true)
    Promise.all([
      fetch('/api/quality/qualifications', { cache: 'no-store' }),
      fetch('/api/quality/suitability', { cache: 'no-store' }),
      fetch('/api/quality/suitability-stamps', { cache: 'no-store' }),
    ])
      .then(async ([ledgerRes, storeRes, stampRes]) => {
        const ledgerJson = await ledgerRes.json()
        const storeJson = await storeRes.json()
        const stampJson = await stampRes.json().catch(() => null)
        if (cancelled) return

        const rows: QualificationLedgerRow[] = Array.isArray(ledgerJson.data) ? ledgerJson.data : []
        const store = (storeJson.data ?? null) as SuitabilitySheetPersisted | null
        const hidden = new Set(rows.filter((row) => row.status === 'cancelled').map((row) => row.id))
        setCancelledIds(hidden)
        ledgerIdsRef.current = new Set(rows.map((row) => row.id))
        const merged = mergeLedgerRowsWithSuitabilityStore(rows, store)
        setPeople(merged as Person[])

        if (store?.grantStatusesByPerson) {
          setGrantStatusesByPerson(store.grantStatusesByPerson as Record<string, GrantStepStatus[]>)
        }
        if (store?.practicalGateByPerson) {
          setPracticalGateByPerson(store.practicalGateByPerson as Record<string, PracticalGate>)
        }
        if (store?.inspectorPracticalByPerson) {
          setInspectorPracticalByPerson(
            store.inspectorPracticalByPerson as Record<
              string,
              Record<InspectorPracticalItemId, InspectorPracticalItemState>
            >,
          )
        }
        if (store?.pipelineActiveByPerson) {
          setPipelineActiveByPerson(store.pipelineActiveByPerson)
        }
        if (stampWrites.current === 0 && stampJson?.data && typeof stampJson.data === 'object') {
          setStampBook(stampJson.data as SuitabilityStampBook)
        }

        setHydrated(true)
        const firstVisible = merged.find((item) => !hidden.has(item.id))
        setSelectedId((prev) => (prev && merged.some((item) => item.id === prev) && !hidden.has(prev) ? prev : firstVisible?.id ?? ''))
      })
      .catch(() => toast.error('적격성평가서·대장 데이터를 불러오지 못했습니다.'))
      .finally(() => {
        if (!cancelled) setSheetLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    const load = () => {
      const seen = stampWrites.current
      fetch('/api/quality/suitability-stamps', { cache: 'no-store' })
        .then((response) => response.json())
        .then((body: { data?: SuitabilityStampBook }) => {
          if (stampWrites.current !== seen || !body?.data || typeof body.data !== 'object') return
          setStampBook(body.data)
        })
        .catch(() => {})
    }
    window.addEventListener('focus', load)
    return () => window.removeEventListener('focus', load)
  }, [])

  useEffect(() => {
    if (!selectedId) return
    const entry = stampBook[selectedId]
    setApprovalSigns(entry?.signs ?? {})
    setApprovalNames({
      작성: entry?.names?.작성 ?? '',
      검토: entry?.names?.검토 ?? '',
      승인: entry?.names?.승인 ?? '',
    })
  }, [selectedId, stampBook])

  const persistSuitability = useCallback(async (): Promise<boolean> => {
    if (!user || !canPersist) return false
    const ledgerIds = ledgerIdsRef.current
    const payload: SuitabilitySheetPersisted = {
      overlays: extractOverlaysFromPeople(people as SuitabilityDraftPerson[], ledgerIds),
      extraPeople: people.filter((item) => !ledgerIds.has(item.id)) as SuitabilityDraftPerson[],
      grantStatusesByPerson: grantStatusesByPerson as Record<string, string[]>,
      practicalGateByPerson,
      inspectorPracticalByPerson,
      pipelineActiveByPerson,
    }

    const response = await fetch('/api/quality/suitability', {
      method: 'PUT',
      headers: JSON_HEADERS,
      body: JSON.stringify({ data: payload }),
    })
    if (!response.ok) return false

    const ledgerRes = await fetch('/api/quality/qualifications', { cache: 'no-store' })
    const ledgerJson = await ledgerRes.json()
    if (!Array.isArray(ledgerJson.data)) return false

    const ledgerRows = ledgerJson.data as QualificationLedgerRow[]
    let ledgerDirty = false
    const nextRows = ledgerRows.map((row) => {
      if (!ledgerIds.has(row.id)) return row
      const linked = people.find((item) => item.id === row.id)
      const suitabilityOnFile = linked?.scores != null
      if (row.suitabilityOnFile !== suitabilityOnFile) ledgerDirty = true
      return { ...row, suitabilityOnFile }
    })

    if (!ledgerDirty) return true

    const ledgerPut = await fetch('/api/quality/qualifications', {
      method: 'PUT',
      headers: JSON_HEADERS,
      body: JSON.stringify({ rows: nextRows, detail: '적격성평가서 연동', silent: true }),
    })
    return ledgerPut.ok
  }, [
    canPersist,
    grantStatusesByPerson,
    people,
    pipelineActiveByPerson,
    practicalGateByPerson,
    inspectorPracticalByPerson,
    user,
  ])

  const persistRef = useRef(persistSuitability)
  persistRef.current = persistSuitability
  const persistTimerRef = useRef<number | null>(null)

  const schedulePersist = useCallback(() => {
    if (!hydrated || !canPersist) return
    if (persistTimerRef.current) window.clearTimeout(persistTimerRef.current)
    persistTimerRef.current = window.setTimeout(() => {
      void persistRef.current()
    }, 900)
  }, [canPersist, hydrated])

  const person = visiblePeople.find((item) => item.id === selectedId) ?? null
  const total = totalOf(person?.scores ?? null)
  const passLine = passThreshold(formKind)
  const writtenOk = (total ?? 0) >= passLine
  const grantStepDefs = useMemo(() => grantProcedureStepDefs(formKind, total), [formKind, total])
  const grantStatuses = person ? grantStatusesByPerson[person.id] ?? DEFAULT_GRANT_STATUSES : DEFAULT_GRANT_STATUSES
  const grantSteps = useMemo(
    () => mergeGrantSteps(grantStepDefs, grantStatuses, writtenOk),
    [grantStepDefs, grantStatuses, writtenOk],
  )
  const grantRef = grantProcedureRef(formKind)

  const cycleGrantStepStatus = (index: number) => {
    if (!person || index === GRANT_STEP_AUTO_INDEX) return
    setGrantStatusesByPerson((prev) => {
      const current = [...(prev[person.id] ?? DEFAULT_GRANT_STATUSES)]
      const status = current[index]
      const next = GRANT_STATUS_CYCLE[(GRANT_STATUS_CYCLE.indexOf(status) + 1) % GRANT_STATUS_CYCLE.length]
      current[index] = next
      return { ...prev, [person.id]: current }
    })
    schedulePersist()
  }

  const inspectorPracticalItems = useMemo(
    () =>
      person
        ? { ...emptyInspectorPracticalState(), ...(inspectorPracticalByPerson[person.id] ?? {}) }
        : emptyInspectorPracticalState(),
    [person, inspectorPracticalByPerson],
  )
  const practicalGate = useMemo(() => {
    if (person && formKind === 'inspector') {
      return inspectorPracticalGateFromItems(inspectorPracticalItems)
    }
    return person ? practicalGateByPerson[person.id] ?? 'unevaluated' : 'unevaluated'
  }, [person, formKind, inspectorPracticalItems, practicalGateByPerson])
  const pipelineSteps = GRANT_PIPELINE[formKind]
  const pipelineActive = person ? pipelineActiveByPerson[person.id] ?? DEFAULT_PIPELINE_ACTIVE[formKind] : DEFAULT_PIPELINE_ACTIVE[formKind]
  const grantManagementRows = GRANT_MANAGEMENT_ROWS[formKind]
  const hasScores = person?.scores != null
  const scoreCriterionMet = hasScores && writtenOk
  const finalVerdict = finalGrantVerdict(hasScores, writtenOk, practicalGate)

  const cyclePracticalGate = () => {
    if (!person || formKind === 'inspector') return
    setPracticalGateByPerson((prev) => {
      const current = prev[person.id] ?? 'unevaluated'
      const next = PRACTICAL_GATE_CYCLE[(PRACTICAL_GATE_CYCLE.indexOf(current) + 1) % PRACTICAL_GATE_CYCLE.length]
      return { ...prev, [person.id]: next }
    })
    schedulePersist()
  }

  const patchInspectorPractical = (
    itemId: InspectorPracticalItemId,
    patch: Partial<InspectorPracticalItemState>,
  ) => {
    if (!person) return
    setInspectorPracticalByPerson((prev) => {
      const current = { ...emptyInspectorPracticalState(), ...(prev[person.id] ?? {}) }
      const nextItems = { ...current, [itemId]: { ...current[itemId], ...patch } }
      return { ...prev, [person.id]: nextItems }
    })
    schedulePersist()
  }

  const setPipelineActive = (stepId: string) => {
    if (!person) return
    setPipelineActiveByPerson((prev) => ({ ...prev, [person.id]: stepId }))
    schedulePersist()
  }
  const scoreQualified = total != null && writtenOk
  const formMeta = EVAL_FORM_OPTIONS.find((item) => item.id === formKind) ?? EVAL_FORM_OPTIONS[0]
  const skillRows = skillRowsFor(formKind)

  useEffect(() => {
    if (!person) return
    setFormKind(person.evalType)
  }, [person])

  const selectSheetTab = (tab: 'all' | EvalSheetKind) => {
    setSheetTab(tab)
    if (tab === 'all') return
    setFormKind(tab)
    const pool = visiblePeople.filter((item) => item.evalType === tab)
    if (pool.length && !pool.some((item) => item.id === selectedId)) {
      setSelectedId(pool[0].id)
    }
  }

  const writeStamp = async (label: ApprovalStep, action: 'sign' | 'clear' | 'name') => {
    if (!person || !user) {
      toast.error('로그인 후 서명할 수 있습니다.')
      return
    }
    stampWrites.current += 1
    const response = await fetch('/api/quality/suitability-stamps', {
      method: 'PATCH',
      headers: JSON_HEADERS,
      body: JSON.stringify({
        personId: person.id,
        step: label,
        action,
        name: action === 'sign' ? (approvalNames[label].trim() || user.displayName || '') : approvalNames[label],
      }),
    })
    const result = await response.json().catch(() => null)
    if (!response.ok || !result?.data) {
      toast.error(typeof result?.error === 'string' ? result.error : '서명을 저장하지 못했습니다.')
      return
    }
    setStampBook(result.data as SuitabilityStampBook)
  }

  const signApproval = (label: ApprovalStep) => {
    if (!approvalSigns[label] && !user?.hasSignature) {
      toast.error('오른쪽 위 내 정보에서 서명 그림을 먼저 올려 주세요.')
      return
    }
    void writeStamp(label, approvalSigns[label] ? 'clear' : 'sign')
  }

  const summary = useMemo(() => {
    const withSheet = visiblePeople.filter((item) => totalOf(item.scores) != null)
    const written = withSheet.length
    const passed = withSheet.filter((item) => (totalOf(item.scores) ?? 0) >= 60).length
    const failed = written - passed
    const totals = withSheet.map((item) => totalOf(item.scores)!)
    const average = totals.length ? Math.round(totals.reduce((sum, value) => sum + value, 0) / totals.length) : 0
    const expiring2027 = visiblePeople.filter((item) => item.competencyReeval.replace(/\D/g, '').startsWith('2027')).length
    const missingExpiry = visiblePeople.filter((item) => !item.competencyReeval.trim() && !item.expiryDate.trim())
    const missingSheet = visiblePeople.filter((item) => totalOf(item.scores) == null)
    return {
      written,
      passed,
      failed,
      average,
      expiring2027,
      missingExpiry,
      missingSheet,
      writtenNames: withSheet.map((item) => item.name).join(' · '),
      missingExpiryNames: missingExpiry.map((item) => item.name).join(' · '),
    }
  }, [visiblePeople])

  const patchScores = (next: Scores) => {
    if (!person) return
    setPeople((prev) => prev.map((item) => (item.id === person.id ? { ...item, scores: next } : item)))
    schedulePersist()
  }

  const patchPerson = (updates: Partial<Person>) => {
    if (!person) return
    setPeople((prev) =>
      prev.map((item) => {
        if (item.id !== person.id) return item
        const merged = { ...item, ...updates }
        if (updates.dept !== undefined || updates.title !== undefined) {
          const dept = updates.dept ?? item.dept
          const title = updates.title ?? item.title
          if (dept.trim() || title.trim()) {
            merged.meta = [dept.trim(), title.trim()].filter(Boolean).join(' · ')
          }
        }
        return merged
      }),
    )
    schedulePersist()
  }

  const changePersonEvalType = (kind: EvalSheetKind) => {
    if (!person) return
    const { role, qual } = evalRoleFromKind(kind)
    const skills = person.scores?.skills ?? [0, 0, 0, 0]
    patchPerson({
      evalType: kind,
      role,
      qual,
      scores: person.scores ? { ...person.scores, skills: skills.map(() => 0) } : null,
    })
    setPipelineActiveByPerson((prev) => ({
      ...prev,
      [person.id]: DEFAULT_PIPELINE_ACTIVE[kind],
    }))
    schedulePersist()
  }

  const baseScores = (): Scores =>
    person?.scores ?? { academic: 0, education: 0, skills: [0, 0, 0, 0], career: 0, evalExam: 0 }

  const bars = person?.scores
    ? [
        { label: '학력', value: person.scores.academic, max: 25 },
        { label: '교육', value: person.scores.education, max: 20 },
        { label: '숙련도', value: person.scores.skills.reduce((sum, value) => sum + value, 0), max: 20 },
        { label: '경력', value: person.scores.career, max: 25 },
        { label: '평가구분', value: person.scores.evalExam ?? 0, max: EVAL_EXAM_MAX },
      ]
    : []

  const printEvaluationSheet = useCallback(() => {
    if (!person) {
      toast.error('출력할 평가 대상을 선택하세요.')
      return
    }
    const previousTitle = document.title
    const root = document.documentElement
    const sheet = document.querySelector('.suitability-one-page')
    const hidden: HTMLElement[] = []
    const conceal = (element: Element) => {
      if (!(element instanceof HTMLElement)) return
      if (element === sheet) return
      if (sheet && element.contains(sheet)) {
        ;[...element.children].forEach(conceal)
        return
      }
      hidden.push(element)
      element.dataset.printHidden = element.style.display
      element.style.setProperty('display', 'none', 'important')
    }
    if (sheet) conceal(document.body)
    root.classList.add('suitability-print-root')
    document.body.classList.add('suitability-print')
    document.title = `적격성평가서_${person.name}`
    const restore = () => {
      hidden.forEach((element) => {
        element.style.display = element.dataset.printHidden ?? ''
        delete element.dataset.printHidden
      })
      document.body.classList.remove('suitability-print')
      root.classList.remove('suitability-print-root')
      document.title = previousTitle
      window.removeEventListener('afterprint', restore)
    }
    window.addEventListener('afterprint', restore)
    window.print()
  }, [person])

  const approvalBadge = sheetApprovalStatus(approvalSigns)

  return (
    <div className="suitability-sheet-print flex flex-col gap-3">
      {person && (
        <SuitabilityPrintPage
          person={person}
          formKind={formKind}
          approvalSigns={approvalSigns}
          approvalNames={approvalNames}
          inspectorPracticalItems={inspectorPracticalItems}
          grantSteps={grantSteps}
        />
      )}
      <div className="no-print grid grid-cols-6 gap-2">
        <SummaryCard
          icon={ClipboardCheck}
          tone="bg-sky-50 text-sky-700 dark:bg-sky-950/40 dark:text-sky-300"
          label="적격성평가서"
          value={`${summary.written}건`}
          sub={summary.writtenNames || '작성 완료 없음'}
          subNames={summary.written > 0}
        />
        <SummaryCard
          icon={CircleCheck}
          tone="bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300"
          label="적격판정"
          value={`${summary.passed}건`}
          sub={summary.failed > 0 ? `적격 ${summary.passed} · 미달 ${summary.failed}` : '60점 이상 적격'}
        />
        <SummaryCard
          icon={Gauge}
          tone="bg-sky-50 text-sky-700 dark:bg-sky-950/40 dark:text-sky-300"
          label="평균 점수"
          value={summary.written > 0 ? `${summary.average}점` : '—'}
          sub={summary.written > 0 ? `작성 ${summary.written}명 기준` : '평가서 작성 후 집계'}
        />
        <SummaryCard
          icon={CalendarClock}
          tone="bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300"
          label="2027년 만료"
          value={`${summary.expiring2027}건`}
          sub="갱신·만료 예정"
        />
        <SummaryCard
          icon={CalendarX2}
          tone="bg-rose-50 text-rose-600 dark:bg-rose-950/40 dark:text-rose-300"
          label="만료일 미기재"
          value={`${summary.missingExpiry.length}명`}
          sub={summary.missingExpiryNames || '—'}
          subNames={summary.missingExpiry.length > 0}
        />
        <SummaryCard
          icon={BadgeCheck}
          tone="bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300"
          label="합격 기준"
          value="60점"
          sub="점수 + 실기·절차 충족"
        />
      </div>

      <div className="suitability-print-layout grid items-start gap-3 lg:grid-cols-[minmax(15rem,17.5rem)_minmax(0,1fr)_280px] lg:items-stretch">
        <section className="no-print flex min-h-0 flex-col rounded-2xl border border-slate-200 bg-card p-3 shadow-sm dark:border-slate-700">
          <div className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-100 pb-2.5 dark:border-border">
            <SheetSectionHeading no="01">평가서 목록</SheetSectionHeading>
            <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-slate-600 dark:bg-muted dark:text-slate-300">
              {filteredPeople.length}명
            </span>
          </div>
          <div
            role="tablist"
            aria-label="평가서 구분"
            className="mt-3 flex gap-1 rounded-full bg-slate-100 p-1 dark:bg-muted"
          >
            {EVAL_SHEET_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={sheetTab === tab.id}
                onClick={() => selectSheetTab(tab.id)}
                className={cn(
                  'flex flex-1 items-center justify-center gap-1 rounded-full px-1 py-1.5 text-xs transition-colors',
                  sheetTab === tab.id
                    ? 'bg-white font-bold text-emerald-700 shadow-sm dark:bg-card dark:text-emerald-400'
                    : 'font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400',
                )}
              >
                <span>{tab.label}</span>
                <span className={cn('tabular-nums', sheetTab === tab.id ? 'text-emerald-600' : 'text-slate-400')}>
                  {tabCounts[tab.id]}
                </span>
              </button>
            ))}
          </div>
          <ul className="mt-3 min-h-0 flex-1 space-y-2 overflow-y-auto pr-0.5">
            {sheetLoading && (
              <li className="rounded-xl border border-dashed border-slate-200 px-3 py-8 text-center text-xs text-slate-400">
                불러오는 중…
              </li>
            )}
            {!sheetLoading && filteredPeople.length === 0 && (
              <li className="rounded-xl border border-dashed border-slate-200 px-3 py-8 text-center text-xs text-slate-400">
                등록된 평가 대상이 없습니다.
              </li>
            )}
            {filteredPeople.map((item) => {
              const itemTotal = totalOf(item.scores)
              const verdict = writtenVerdict(item.evalType, itemTotal)
              const active = item.id === person?.id
              const place = [item.dept, item.title].filter(Boolean).join(' · ')
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => setSelectedId(item.id)}
                    className={cn(
                      'flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition-colors',
                      active
                        ? 'border-emerald-200 bg-emerald-50 shadow-[inset_3px_0_0_0_#059669] dark:border-emerald-800 dark:bg-emerald-950/40'
                        : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50 dark:border-slate-700 dark:bg-card dark:hover:bg-muted/40',
                    )}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-sm font-bold text-slate-900 dark:text-slate-100">{item.name}</span>
                        <span
                          className={cn(
                            'shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none',
                            evalRoleBadgeClass(item.evalType),
                          )}
                        >
                          {item.role}
                        </span>
                      </div>
                      <p className="mt-1 truncate text-[11px] text-slate-500 dark:text-slate-400">
                        {place || '부서 미지정'}
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-400">만료 {formatListExpiry(item.expiryDate)}</p>
                      {(item.badge || item.note) && (
                        <div className="mt-1.5 flex flex-wrap gap-1">
                          {item.badge && (
                            <span className="rounded-md bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">
                              {item.badge}
                            </span>
                          )}
                          {item.note && (
                            <span className="rounded-md bg-rose-50 px-1.5 py-0.5 text-[10px] font-semibold text-rose-600 dark:bg-rose-500/15 dark:text-rose-300">
                              {item.note}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                    <div className="flex w-11 shrink-0 flex-col items-end">
                      <span
                        className={cn(
                          'font-bold tabular-nums leading-none',
                          itemTotal != null ? 'text-xl text-slate-900 dark:text-slate-100' : 'text-lg text-slate-300',
                        )}
                      >
                        {itemTotal ?? '—'}
                      </span>
                      {verdict && (
                        <span
                          className={cn(
                            'mt-1.5 rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none',
                            verdict === '적격'
                              ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                              : 'bg-rose-100 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300',
                          )}
                        >
                          {verdict}
                        </span>
                      )}
                    </div>
                  </button>
                </li>
              )
            })}
          </ul>
        </section>

        {person ? (
        <>
        <section className="suitability-print-main min-w-0 rounded-2xl border bg-card p-4 shadow-sm print:border-0 print:p-0 print:shadow-none">
          <div className="mb-4 hidden text-center print:block">
            <p className="text-base font-bold text-slate-900">적격성평가서 ({formMeta.label})</p>
            <p className="mt-0.5 text-xs text-slate-600">
              평가대상 {person.name} · {formMeta.basis}
            </p>
          </div>
          <header className="no-print flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3 dark:border-border">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-lg font-bold tracking-tight text-slate-900 dark:text-slate-50">
                  적격성평가서 ({formMeta.label})
                </h3>
                <span
                  className={cn(
                    'rounded-full border px-2.5 py-0.5 text-[11px] font-bold',
                    APPROVAL_STATUS_BADGE[approvalBadge.tone],
                  )}
                >
                  {approvalBadge.label}
                </span>
              </div>
              <dl className="mt-2 flex flex-wrap gap-x-5 gap-y-1.5 text-[13px] leading-snug">
                <div className="flex gap-2">
                  <dt className="font-semibold text-slate-600 dark:text-slate-300">문서번호</dt>
                  <dd className="text-muted-foreground">—</dd>
                </div>
                <div className="flex gap-2">
                  <dt className="font-semibold text-slate-600 dark:text-slate-300">평가대상</dt>
                  <dd className="font-semibold text-slate-800 dark:text-slate-100">{person.name}</dd>
                </div>
                <div className="flex gap-2">
                  <dt className="font-semibold text-slate-600 dark:text-slate-300">평가양식</dt>
                  <dd className="font-medium text-slate-700 dark:text-slate-200">{formMeta.label}용</dd>
                </div>
                <div className="flex gap-2">
                  <dt className="font-semibold text-slate-600 dark:text-slate-300">근거</dt>
                  <dd className="font-medium text-slate-700 dark:text-slate-200">{formMeta.basis}</dd>
                </div>
              </dl>
            </div>
            <SuitabilityApprovalStrip
              step={step}
              onStep={setStep}
              names={approvalNames}
              signs={approvalSigns}
              onNameChange={(label, value) => setApprovalNames((prev) => ({ ...prev, [label]: value }))}
              onNameBlur={(label) => { void writeStamp(label, 'name') }}
              onSign={signApproval}
              personId={person.id}
              personName={person.name}
            />
          </header>

          <div className="suitability-print-target mt-4 print:mt-0">
          <SheetSectionHeading no="02">평가 대상자</SheetSectionHeading>
          <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6 print:grid-cols-6 print:gap-1">
            <EditableField label="성명" value={person.name} onChange={(value) => patchPerson({ name: value })} />
            <SelectField
              label="부서명"
              value={person.dept}
              allowEmpty
              emptyLabel="부서 선택"
              options={withCurrentOption(departments, person.dept).map((item) => ({ value: item, label: item }))}
              onChange={(value) => patchPerson({ dept: value })}
            />
            <SelectField
              label="직책"
              value={person.title}
              allowEmpty
              emptyLabel="직책 선택"
              options={withCurrentOption(JOB_TITLES_MENU, person.title).map((item) => ({ value: item, label: item }))}
              onChange={(value) => patchPerson({ title: value })}
            />
            <EditableField label="현 직무" value={person.duty} onChange={(value) => patchPerson({ duty: value })} />
            <SelectField
              label="자격 구분"
              value={person.evalType}
              options={[
                { value: 'inspector', label: '검사원' },
                { value: 'internal-audit', label: '내부심사원' },
              ]}
              onChange={(value) => changePersonEvalType(value as EvalSheetKind)}
            />
            <SelectField
              label="심사 유형"
              value={person.auditType || AUDIT_TYPE_OPTIONS[0]}
              options={AUDIT_TYPE_OPTIONS.map((item) => ({ value: item, label: item }))}
              onChange={(value) => patchPerson({ auditType: value })}
            />
            <SelectField
              label="요청 부서"
              value={person.requestDept}
              allowEmpty
              emptyLabel="부서 선택"
              options={withCurrentOption(departments, person.requestDept).map((item) => ({ value: item, label: item }))}
              onChange={(value) => patchPerson({ requestDept: value })}
            />
            <DateField label="요청 일자" value={person.requested} onChange={(value) => patchPerson({ requested: value })} />
            <DateField label="자격 발급일" value={person.issued} onChange={(value) => patchPerson({ issued: value })} />
            <DateField label="자격 만료일" value={person.expiryDate} onChange={(value) => patchPerson({ expiryDate: value })} />
            <EditableField
              label="인증번호 (대장 연계)"
              value={person.certNo}
              placeholder="미입력"
              onChange={(value) => patchPerson({ certNo: value })}
            />
            <DateField
              label="역량 재평가"
              value={person.competencyReeval}
              onChange={(value) => patchPerson({ competencyReeval: value })}
            />
          </div>
          <p className="no-print mt-2 text-[11px] text-muted-foreground">
            역량 재평가 연 1회 · 입력 내용은 새로고침 시 초기화됩니다
          </p>
          </div>

          <div className="suitability-print-scores mt-5 border-t border-slate-200 pt-4 print:mt-3 print:border-0 print:pt-2 dark:border-border">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <SheetSectionHeading no="03">적격성 평가 항목 및 점수</SheetSectionHeading>
              <p className="no-print text-xs text-muted-foreground">선택 시 점수 자동 반영 · 합격 {passLine}점 이상</p>
            </div>
            <div className="mt-2 overflow-x-auto rounded-lg border border-slate-200 bg-white shadow-sm print:overflow-visible print:rounded-md print:shadow-none dark:border-slate-600 dark:bg-card">
            <table className="suitability-score-table w-full min-w-[36rem] table-fixed border-collapse print:min-w-0 print:text-[10px]">
              <colgroup>
                <col style={{ width: '8%' }} />
                <col style={{ width: '36%' }} />
                <col style={{ width: '9%' }} />
                <col style={{ width: '9%' }} />
                <col style={{ width: '9%' }} />
                <col style={{ width: '9%' }} />
                <col style={{ width: '9%' }} />
                <col style={{ width: '11%' }} />
              </colgroup>
              <thead>
                <tr>
                  <th className={cn(SCORE_TABLE_HEAD, 'text-center')}>구분</th>
                  <th className={cn(SCORE_TABLE_HEAD, 'text-left')}>평가 항목</th>
                  <th className={cn(SCORE_TABLE_HEAD, 'text-center')} colSpan={5}>
                    평가 기준 (배점)
                  </th>
                  <th className={cn(SCORE_TABLE_HEAD, 'text-center')}>점수</th>
                </tr>
              </thead>
              <tbody>
                <ScaleRow
                  group="학력"
                  weight="25점"
                  item="최종학력"
                  options={ACADEMIC}
                  selected={person.scores?.academic ?? 0}
                  onSelect={(point) => patchScores({ ...baseScores(), academic: point })}
                />
                <ScaleRow
                  group="교육"
                  weight="20점"
                  item={formKind === 'inspector' ? '검사원 교육 이수' : '내부심사원 교육 이수'}
                  options={EDUCATION}
                  selected={person.scores?.education ?? 0}
                  onSelect={(point) => patchScores({ ...baseScores(), education: point })}
                />
                {skillRows.map((label, index) => (
                  <tr key={label}>
                    {index === 0 && (
                      <td rowSpan={skillRows.length} className={SCORE_TABLE_GROUP}>
                        숙련도
                        <div className="mt-0.5 text-[11px] font-medium text-muted-foreground">20점</div>
                      </td>
                    )}
                    <td className={cn(SCORE_TABLE_CELL, SCORE_TABLE_ITEM)}>{label}</td>
                    <td className={cn(SCORE_TABLE_CRITERIA)} colSpan={5}>
                      <span className="hidden font-semibold print:inline">
                        선택 {person.scores?.skills[index] ?? '—'}점
                      </span>
                      <div className={SCORE_SKILL_GRID}>
                        {SKILL_SCALE.map((point) => (
                          <button
                            key={point}
                            type="button"
                            className={cn(scoreSkillChoiceTone(point, person.scores?.skills[index] ?? 0), 'mx-auto')}
                            onClick={() => {
                              const current = baseScores()
                              const skills = [...current.skills]
                              skills[index] = point
                              patchScores({ ...current, skills })
                            }}
                          >
                            {point}
                          </button>
                        ))}
                      </div>
                    </td>
                    <td className={SCORE_TABLE_SCORE}>{person.scores?.skills[index] ?? '—'}</td>
                  </tr>
                ))}
                <ScaleRow
                  group="경력"
                  weight="25점"
                  item="근무기간"
                  options={CAREER}
                  selected={person.scores?.career ?? 0}
                  onSelect={(point) => patchScores({ ...baseScores(), career: point })}
                />
                <tr>
                  <td className={SCORE_TABLE_GROUP}>
                    평가구분
                    <div className="mt-0.5 text-[10px] font-medium text-muted-foreground">{EVAL_EXAM_MAX}점</div>
                  </td>
                  <td className={cn(SCORE_TABLE_CELL, SCORE_TABLE_ITEM)}>{evalExamItemLabel(person.evalType)}</td>
                  <td className={cn(SCORE_TABLE_CRITERIA)} colSpan={5}>
                    <span className="hidden font-semibold print:inline">
                      {person.scores?.evalExam ? `${person.scores.evalExam}점` : '—'}
                    </span>
                    <div className="grid grid-cols-5 gap-1.5 print:hidden">
                      {EVAL_EXAM_SCALE.map((point) => (
                        <button
                          key={point}
                          type="button"
                          className={cn(scoreOptionChoiceTone(point, person.scores?.evalExam ?? 0), 'min-w-0 w-full')}
                          onClick={() => patchScores({ ...baseScores(), evalExam: point })}
                        >
                          {point}
                          <span className="font-medium">점</span>
                        </button>
                      ))}
                    </div>
                  </td>
                  <td className={SCORE_TABLE_SCORE}>{person.scores?.evalExam || '—'}</td>
                </tr>
              </tbody>
            </table>
            </div>
            <p className="mt-2 hidden text-right text-xs font-bold tabular-nums print:block">
              합계 {total ?? '—'} / {SCORE_TOTAL_MAX}점 · 합격 기준 {passLine}점
            </p>
          </div>
          {!person.scores && (
            <p className="no-print mt-2 text-xs font-semibold text-rose-600">평가서가 없습니다. 항목을 선택하면 점수가 기록됩니다.</p>
          )}

          <div className="no-print mt-4">
            {formKind === 'inspector' ? (
              <InspectorPracticalEvalSection
                items={inspectorPracticalItems}
                onPatch={patchInspectorPractical}
              />
            ) : (
              <>
                <SheetSectionHeading no="04">자격부여 절차</SheetSectionHeading>
                <p className="text-xs text-muted-foreground">{grantRef} · 단계별 기록 확인 후 자격 등재</p>
                <div className="mt-2 grid grid-cols-6 gap-2">
                  {grantSteps.map((step, stepIndex) => {
                    const badge = GRANT_STEP_STATUS[step.status]
                    const badgeClass = `shrink-0 rounded-md border px-2 py-0.5 text-[11px] font-semibold leading-none ${badge.className}`
                    return (
                      <div
                        key={step.title}
                        className="min-w-0 rounded-lg border border-slate-200 bg-white px-2.5 py-2.5 shadow-sm dark:border-border dark:bg-card"
                      >
                        <div className="flex items-start justify-between gap-1.5">
                          <p className="text-[13px] font-bold leading-snug text-slate-800 dark:text-slate-100">
                            {step.no} {step.title}
                          </p>
                          {step.statusEditable ? (
                            <button
                              type="button"
                              title="클릭하여 상태 변경 (확인필요 → 완료 → 대기)"
                              onClick={() => cycleGrantStepStatus(stepIndex)}
                              className={`${badgeClass} transition-opacity hover:opacity-90`}
                            >
                              {badge.label}
                            </button>
                          ) : (
                            <span className={badgeClass} title="평가 점수에 따라 자동 반영">
                              {badge.label}
                            </span>
                          )}
                        </div>
                        <p className="mt-2 text-xs leading-snug text-slate-600 dark:text-slate-300">{step.requirement}</p>
                        <p className="mt-1.5 text-xs leading-snug text-muted-foreground">
                          <span className="font-semibold text-slate-500">기록:</span> {step.record}
                        </p>
                      </div>
                    )
                  })}
                </div>
              </>
            )}
          </div>

        </section>

        <aside className="no-print suitability-print-aside flex h-full min-h-0 flex-col gap-3 lg:sticky lg:top-4 lg:self-stretch">
          <section className="rounded-2xl border border-slate-200 bg-slate-50/80 p-4 shadow-sm dark:border-border dark:bg-muted/20">
            <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">평가 결과</h3>
            <div className="mt-3 flex items-start justify-between gap-2">
              <p className="text-[2.5rem] font-extrabold leading-none tabular-nums text-blue-600 dark:text-blue-400">
                {total ?? '—'}
                <span className="ml-1 text-sm font-semibold text-slate-400">/ {SCORE_TOTAL_MAX}점</span>
              </p>
              {total != null && (
                <span
                  className={cn(
                    'mt-1 shrink-0 rounded-full border px-2.5 py-0.5 text-xs font-bold',
                    scoreQualified
                      ? 'border-emerald-200 bg-white text-emerald-700 dark:border-emerald-500/40 dark:bg-emerald-500/10 dark:text-emerald-400'
                      : 'border-rose-200 bg-white text-rose-700 dark:border-rose-500/40 dark:bg-rose-500/10 dark:text-rose-400',
                  )}
                >
                  {scoreQualified ? '적격' : '미적격'}
                </span>
              )}
            </div>

            <div className="relative mt-4">
              <div className="relative h-4 overflow-hidden rounded-full bg-slate-200/90 dark:bg-muted">
                <div
                  className="absolute inset-y-0 left-0 rounded-full bg-blue-500 transition-[width]"
                  style={{ width: `${Math.min(((total ?? 0) / SCORE_TOTAL_MAX) * 100, 100)}%` }}
                />
                <div
                  className="absolute inset-y-0 z-[1] w-0.5 bg-amber-500"
                  style={{ left: `${passLine}%` }}
                  title={`합격 ${passLine}점`}
                />
              </div>
              <p
                className="absolute -bottom-4 text-[10px] font-semibold text-amber-600 dark:text-amber-400"
                style={{ left: `${passLine}%`, transform: 'translateX(-50%)' }}
              >
                합격 {passLine}
              </p>
            </div>

            <ul className="mt-8 space-y-2.5">
              {bars.map((bar) => (
                <li key={bar.label}>
                  <div className="flex justify-between text-[11px] font-medium text-slate-700 dark:text-slate-300">
                    <span>{bar.label}</span>
                    <span className="tabular-nums text-slate-500">
                      {bar.value}/{bar.max}
                    </span>
                  </div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-200/90 dark:bg-muted">
                    <div
                      className="h-full rounded-full bg-blue-500/90"
                      style={{ width: `${bar.max ? (bar.value / bar.max) * 100 : 0}%` }}
                    />
                  </div>
                </li>
              ))}
            </ul>

            {person.scores ? (
              formKind === 'internal-audit' ? (
                <div className="mt-4 space-y-2 border-t border-slate-200/80 pt-3 dark:border-border">
                  <p className="text-[11px] leading-relaxed text-slate-700 dark:text-slate-300">
                    {scoreQualified ? (
                      <>
                        상기자는 해당 부문의 업무를 수행하는 데 자격사항이 적격하므로 자격인증 등록대장에 등록하며, 자격인증의
                        유효기간은 2년으로 한다.
                      </>
                    ) : (
                      <>
                        상기자는 합격 기준({passLine}점)에 미달하여 자격인증 등록대장 등재를 보류한다. 항목별 배점 보완 후
                        재평가
                      </>
                    )}
                  </p>
                  <p className="text-[10px] text-muted-foreground">
                    ※ 합격 기준: {passLine}점 이상 ({formMeta.passDoc})
                  </p>
                </div>
              ) : (
                <GrantFinalVerdictPanel
                  className="mt-4"
                  passLine={passLine}
                  formKind={formKind}
                  hasScores={hasScores}
                  scoreCriterionMet={scoreCriterionMet}
                  practicalGate={practicalGate}
                  finalVerdict={finalVerdict}
                  onCyclePracticalGate={cyclePracticalGate}
                />
              )
            ) : (
              <p className="mt-4 text-[11px] text-muted-foreground">평가 항목을 선택하면 결과가 집계됩니다.</p>
            )}
          </section>

          {formKind === 'internal-audit' ? (
            <section className="shrink-0 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-border dark:bg-card">
              <h3 className="border-b border-slate-200 bg-slate-50/80 px-3 py-2 text-sm font-bold text-slate-900 dark:border-border dark:bg-muted/20 dark:text-slate-100">
                자격 관리 기준
              </h3>
              <dl className="divide-y divide-slate-200 text-sm dark:divide-border">
                {INTERNAL_AUDIT_QUAL_CRITERIA.map((row) => (
                  <div key={row.term} className="grid grid-cols-[4.5rem_minmax(0,1fr)] gap-2 px-3 py-2.5">
                    <dt className="font-bold text-slate-800 dark:text-slate-200">{row.term}</dt>
                    <dd className="whitespace-pre-wrap leading-relaxed text-slate-600 dark:text-slate-400">{row.detail}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ) : (
            <section className="shrink-0 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-border dark:bg-card">
              <h3 className="border-b border-slate-200 bg-slate-50/80 px-3 py-2 text-sm font-bold text-slate-900 dark:border-border dark:bg-muted/20 dark:text-slate-100">
                자격 부여 · 관리 기준
              </h3>
              <div className="border-b border-dashed border-slate-200 px-2.5 py-2.5 dark:border-border">
                <GrantPipelineFlow steps={pipelineSteps} activeId={pipelineActive} onSelect={setPipelineActive} />
              </div>
              <dl className="divide-y divide-dashed divide-slate-200 text-sm dark:divide-border">
                {grantManagementRows.map((row) => (
                  <div key={row.term} className="grid grid-cols-[3.5rem_minmax(0,1fr)] gap-2 px-3 py-2.5">
                    <dt className="font-bold text-slate-800 dark:text-slate-200">{row.term}</dt>
                    <dd className="whitespace-pre-wrap leading-relaxed text-slate-600 dark:text-slate-400">{row.detail}</dd>
                  </div>
                ))}
              </dl>
            </section>
          )}

          <section className="no-print mt-auto shrink-0 rounded-2xl border border-slate-200 bg-card p-4 shadow-sm dark:border-border">
            <p className="whitespace-pre-wrap text-center text-xs leading-relaxed text-muted-foreground">
              {'결재 승인 후 평가 점수 수정 불가 · 수정 시\n사유 입력 및 이력 기록'}
            </p>
            <div className="mt-3 space-y-2.5">
              <Button
                type="button"
                className="h-10 w-full text-sm font-semibold bg-slate-600 text-white shadow-sm hover:bg-slate-700 dark:bg-slate-500 dark:hover:bg-slate-400"
                onClick={printEvaluationSheet}
              >
                출력
              </Button>
              <div className="grid grid-cols-2 gap-2.5">
                <Button
                  type="button"
                  className="h-10 text-sm font-semibold bg-blue-600 text-white shadow-sm hover:bg-blue-700"
                  onClick={() => toast.message('결재 요청 기능은 준비 중입니다.')}
                >
                  결재 요청
                </Button>
                <Button
                  type="button"
                  className="h-10 text-sm font-semibold bg-emerald-700 text-white shadow-sm hover:bg-emerald-800"
                  disabled
                  title="준비 중"
                >
                  자격인정서 발행
                </Button>
              </div>
            </div>
          </section>
        </aside>
        </>
        ) : (
          <section className="flex min-h-80 items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-card px-6 py-16 text-center lg:col-span-2 dark:border-slate-700">
            <div>
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">등록된 평가 대상이 없습니다.</p>
              <p className="mt-1 text-xs text-muted-foreground">왼쪽에서 평가 대상을 추가한 뒤 내용을 입력하세요.</p>
            </div>
          </section>
        )}
      </div>
    </div>
  )
}
