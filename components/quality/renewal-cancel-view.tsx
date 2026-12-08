'use client'

import { useEffect, useMemo, useState } from 'react'
import { CalendarRange, CircleCheck, CirclePause, RotateCw, Users } from 'lucide-react'
import { toast } from 'sonner'
import { useAuth } from '@/components/auth/auth-context'
import { JSON_HEADERS } from '@/lib/auth-client'
import {
  deriveQualificationStatus,
  qualificationExamKind,
  type QualificationLedgerRow,
} from '@/lib/qualification-ledger'
import {
  inspectorPracticalLine,
  practicalGateLine,
  suitabilityEvalDate,
  suitabilityScoreTotal,
  type SuitabilitySheetPersisted,
} from '@/lib/suitability-ledger-bridge'
import { cn } from '@/lib/utils'
import { localIsoDate } from '@/lib/date-nav'
import { type RenewalKind, type RenewalVerdict, FILTERS, type ScheduleFilter, CANCEL_REASONS, RETURN_CONDITIONS, CANCEL_LOG, type ExamHit, daysUntil, cancelHistoryReason, dotDate, dLabel, recentRenewal, scheduleDate, basisLabel, passLine, addYears } from './renewal-cancel/model'
import { YearPicker, RenewalBasisHint, RenewalProcess, CancelPanel } from './renewal-cancel/parts'

export function RenewalCancelView() {
  const { user } = useAuth()
  const today = localIsoDate()
  const defaultYear = String(Number(today.slice(0, 4)) + 1)
  const [rows, setRows] = useState<QualificationLedgerRow[]>([])
  const [exams, setExams] = useState<ExamHit[]>([])
  const [suitabilityStore, setSuitabilityStore] = useState<SuitabilitySheetPersisted | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [year, setYear] = useState(defaultYear)
  const [filter, setFilter] = useState<ScheduleFilter>('전체')
  const [selectedId, setSelectedId] = useState('')
  const [centerTab, setCenterTab] = useState<'process' | 'history'>('process')
  const [stepOverride, setStepOverride] = useState<Record<string, number>>({})
  const [reevalDate, setReevalDate] = useState(today)
  const [nextExpiry, setNextExpiry] = useState('')
  const [renewalKind, setRenewalKind] = useState<RenewalKind>('정기')
  const [participationDate, setParticipationDate] = useState('')
  const [certRenewalDate, setCertRenewalDate] = useState('')
  const [verdict, setVerdict] = useState<RenewalVerdict>('적격')
  const [participationNote, setParticipationNote] = useState('')
  const [gapChecked, setGapChecked] = useState(false)
  const [attach, setAttach] = useState({ ledger: true, cert: false, edu: false, exam: false })
  const [cancelFlags, setCancelFlags] = useState({ record: true, recall: false, roster: false, assign: false })
  const [approvals, setApprovals] = useState({ draft: false, review: false, approve: false })
  const [actionKind, setActionKind] = useState<'취소' | '정지'>('취소')
  const [reasonPick, setReasonPick] = useState<string>(CANCEL_REASONS[0])
  const [cancelDate, setCancelDate] = useState(today)
  const [returnCondition, setReturnCondition] = useState<string>(RETURN_CONDITIONS[0])
  const [cancelOpen, setCancelOpen] = useState(false)

  useEffect(() => {
    Promise.all([
      fetch('/api/quality/qualifications', { cache: 'no-store' }).then((response) => response.json()),
      fetch('/api/quality/suitability', { cache: 'no-store' }).then((response) => response.json()).catch(() => ({ data: null })),
      fetch('/api/quality/internal-auditor-exams', { cache: 'no-store' }).then((response) => response.json()).catch(() => ({ data: [] })),
      fetch('/api/quality/inspector-exams', { cache: 'no-store' }).then((response) => response.json()).catch(() => ({ data: [] })),
    ])
      .then(([ledger, suitability, auditor, inspector]) => {
        setRows(Array.isArray(ledger.data) ? ledger.data : [])
        setSuitabilityStore(suitability?.data ?? null)
        type RawExam = Omit<ExamHit, 'passScore' | 'source'> & { paperStep?: string }
        const toExam = (item: RawExam, passScore: number, source: ExamHit['source'], index: number): ExamHit => ({
          id: item.id || `${source}-${index}`,
          examineeId: item.examineeId,
          examinee: item.examinee,
          examDate: item.examDate,
          score: item.score,
          passed: item.passed,
          paperTitle: item.paperTitle,
          paperStep: item.paperStep?.trim() || '',
          passScore,
          source,
        })
        const auditorExams: ExamHit[] = Array.isArray(auditor.data)
          ? auditor.data.map((item: RawExam, index: number) => toExam(item, 80, 'auditor', index))
          : []
        const inspectorExams: ExamHit[] = Array.isArray(inspector.data)
          ? inspector.data.map((item: RawExam, index: number) => toExam(item, 60, 'inspector', index))
          : []
        setExams([...auditorExams, ...inspectorExams])
      })
      .catch(() => toast.error('자격인증 대장을 불러오지 못했습니다.'))
      .finally(() => setLoading(false))
  }, [])

  const schedule = useMemo(() => {
    return rows
      .map((row) => {
        const date = scheduleDate(row)
        const recent = recentRenewal(row)
        return {
          row,
          date,
          recent,
          acquired: row.acquiredDate || recent,
          days: date ? daysUntil(date, today) : null,
          cancelled: deriveQualificationStatus(row, today) === 'cancelled' || Boolean(row.cancelDate),
        }
      })
      .sort((a, b) => {
        if (a.cancelled !== b.cancelled) return a.cancelled ? 1 : -1
        if (!a.date && !b.date) return a.row.name.localeCompare(b.row.name, 'ko')
        if (!a.date) return 1
        if (!b.date) return -1
        return a.date.localeCompare(b.date) || a.row.name.localeCompare(b.row.name, 'ko')
      })
  }, [rows, today])

  const yearRows = schedule.filter((item) => !item.date || item.date.startsWith(year))
  const within90 = yearRows.filter((item) => !item.cancelled && item.days != null && item.days >= 0 && item.days <= 90)
  const visible = yearRows.filter((item) => {
    if (filter === 'D-90') return !item.cancelled && item.days != null && item.days >= 0 && item.days <= 90
    return true
  })

  const selected = schedule.find((item) => item.row.id === selectedId) ?? visible[0] ?? null
  const years = useMemo(() => {
    const set = new Set<string>([defaultYear, today.slice(0, 4)])
    for (const item of schedule) {
      if (item.date) set.add(item.date.slice(0, 4))
    }
    return [...set].sort()
  }, [schedule, defaultYear, today])

  useEffect(() => {
    if (!selected) return
    setReevalDate(today)
    setNextExpiry(addYears(today, 1))
    setRenewalKind('정기')
    setParticipationDate(selected.recent || '')
    setCertRenewalDate(selected.row.acquiredDate || '')
    setVerdict('적격')
    setParticipationNote('')
    setGapChecked(false)
    setAttach({ ledger: true, cert: false, edu: false, exam: false })
    setCancelFlags({ record: true, recall: false, roster: false, assign: false })
    setApprovals({ draft: false, review: false, approve: false })
    setActionKind('취소')
    setReasonPick(CANCEL_REASONS[0])
    setCancelDate(today)
    setReturnCondition(RETURN_CONDITIONS[0])
  }, [selected?.row.id, selected?.date, selected?.recent, selected?.row.acquiredDate, today])

  const completed = schedule.filter((item) => {
    const age = item.recent ? daysUntil(item.recent, today) : null
    return age != null && age <= 0 && age >= -365
  })
  const cancelled = schedule.filter((item) => item.cancelled)
  const dueSpan = within90.length
    ? `D-${Math.min(...within90.map((item) => item.days ?? 0))} ~ D-90`
    : 'D-90 이내 없음'

  const examSource = selected ? qualificationExamKind(selected.row.qualification) : null
  const personExams = selected
    ? exams
        .filter((exam) => {
          if (!examSource || exam.source !== examSource) return false
          if (exam.examineeId) return exam.examineeId === selected.row.id
          return exam.examinee.trim() === selected.row.name.trim()
        })
        .sort((a, b) => b.examDate.localeCompare(a.examDate))
    : []
  const latestExam = personExams[0] ?? null
  const practicalLine = useMemo(() => {
    if (!selected) return { actual: '미평가', judge: '미확인' }
    if (examSource === 'auditor') return practicalGateLine(suitabilityStore?.practicalGateByPerson?.[selected.row.id])
    if (examSource === 'inspector') return inspectorPracticalLine(suitabilityStore?.inspectorPracticalByPerson?.[selected.row.id])
    return { actual: '해당 없음', judge: '미확인' }
  }, [examSource, selected, suitabilityStore])
  const suitabilityLine = useMemo(() => {
    if (!selected) return { actual: '—', judge: '미확인' as const }
    const overlay = suitabilityStore?.overlays?.[selected.row.id]
    const total = suitabilityScoreTotal(overlay?.scores ?? null)
    const evalDate = suitabilityEvalDate(overlay)
    const pass = passLine(selected.row.qualification)
    if (total == null) {
      return {
        actual: selected.row.suitabilityOnFile ? '평가서만 등록됨' : '미평가',
        judge: (selected.row.suitabilityOnFile ? '미확인' : '재평가 필요') as '미확인' | '재평가 필요',
      }
    }
    const actual = evalDate ? `${total}점 (${dotDate(evalDate)} 평가)` : `${total}점`
    return { actual, judge: (total >= pass ? '충족' : '재평가 필요') as '충족' | '재평가 필요' }
  }, [selected, suitabilityStore])
  const derivedStep = !selected ? 0 : approvals.approve ? 3 : latestExam ? 2 : 1
  const currentStep = selected ? (stepOverride[selected.row.id] ?? derivedStep) : 0

  const persist = async (nextRows: QualificationLedgerRow[], detail: string) => {
    if (user?.role !== 'admin') {
      toast.error('관리자만 저장할 수 있습니다.')
      return false
    }
    setSaving(true)
    try {
      const response = await fetch('/api/quality/qualifications', {
        method: 'PUT',
        headers: JSON_HEADERS,
        body: JSON.stringify({ rows: nextRows, detail }),
      })
      const body = await response.json().catch(() => ({}))
      if (!response.ok) {
        toast.error(typeof body.error === 'string' ? body.error : '저장하지 못했습니다.')
        return false
      }
      setRows(Array.isArray(body.data) ? body.data : nextRows)
      toast.success(detail)
      return true
    } catch {
      toast.error('저장하지 못했습니다.')
      return false
    } finally {
      setSaving(false)
    }
  }

  const registerRenewal = () => {
    if (!selected) return
    const expiry = nextExpiry || addYears(selected.date || today, 1)
    if (!reevalDate || !expiry) {
      toast.error('갱신일과 다음 만료일을 확인해 주세요.')
      return
    }
    const renewalYear = reevalDate.slice(0, 4)
    const nextRows = rows.map((row) =>
      row.id === selected.row.id
        ? {
            ...row,
            renewals: { ...row.renewals, [renewalYear]: reevalDate },
            expiryDate: expiry,
            plannedRenewalDate: expiry,
            acquiredDate: certRenewalDate || row.acquiredDate,
            note: participationNote.trim() ? `${verdict} · ${participationNote.trim()}` : row.note,
            status: 'valid' as const,
            cancelDate: '',
            cancelReason: '',
          }
        : row,
    )
    void persist(nextRows, `${selected.row.name || '대상'} 자격을 ${dotDate(expiry)}까지 갱신했습니다.`).then((ok) => {
      if (ok) setStepOverride((prev) => ({ ...prev, [selected.row.id]: 4 }))
    })
  }

  const cancelSelected = () => {
    if (!selected) return
    if (reasonPick === '선택하세요') {
      toast.error('취소·정지 사유를 선택해 주세요.')
      return
    }
    const reasonLabel = reasonPick !== '선택하세요' ? reasonPick : actionKind
    const nextRows = rows.map((row) =>
      row.id === selected.row.id
        ? { ...row, status: 'cancelled' as const, cancelDate: cancelDate || today, cancelReason: reasonLabel }
        : row,
    )
    void persist(nextRows, `${selected.row.name || '대상'} 자격을 ${actionKind}했습니다.`).then((ok) => {
      if (ok) setCancelOpen(false)
    })
  }

  const historyRows = [
    ...cancelled
      .filter((item) => !CANCEL_LOG.some((entry) => entry.certNo === item.row.certNo && entry.name === item.row.name))
      .map((item) => ({
        name: item.row.name || '이름 없음',
        certNo: item.row.certNo || '—',
        date: item.row.cancelDate,
        reason: cancelHistoryReason(item.row.cancelReason),
      })),
    ...CANCEL_LOG,
  ]
  const undatedCancels = historyRows.filter((item) => !item.date).length

  return (
    <div className="mt-4 space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-black text-slate-950 dark:text-white">자격 갱신·취소 관리</h2>
          <p className="text-[13px] text-slate-500">자격 보유자의 갱신 심사 및 자격 상태를 관리합니다.</p>
        </div>
        <YearPicker year={year} years={years} onChange={setYear} />
      </div>

      <div className="grid grid-cols-2 gap-2 xl:grid-cols-4">
        {[
          { icon: Users, label: '전체 대상', value: `${rows.length}명`, sub: '자격 보유자 전체', tone: 'bg-sky-50 text-sky-700' },
          { icon: RotateCw, label: '갱신 예정', value: `${within90.length}명`, sub: dueSpan, tone: 'bg-sky-50 text-sky-700' },
          { icon: CircleCheck, label: '갱신 완료', value: `${completed.length}명`, sub: '최근 1년 이내', tone: 'bg-emerald-50 text-emerald-700' },
          { icon: CirclePause, label: '취소·정지', value: `${cancelled.length}명`, sub: '자격 정지 대상', tone: 'bg-rose-50 text-rose-600' },
        ].map((item) => (
          <article key={item.label} className="flex items-center gap-3 rounded-2xl border bg-card px-4 py-3 shadow-sm">
            <span className={cn('flex size-10 shrink-0 items-center justify-center rounded-full', item.tone)}>
              <item.icon className="size-5" />
            </span>
            <div className="min-w-0">
              <p className="text-[12px] text-slate-500">{item.label}</p>
              <p className="text-xl font-black tabular-nums text-slate-950 dark:text-white">{item.value}</p>
              <p className="truncate text-[11px] text-slate-400">{item.sub}</p>
            </div>
          </article>
        ))}
      </div>

      <div className="grid items-stretch gap-3 xl:grid-cols-[26rem_minmax(0,1fr)]">
        <section className="flex h-full min-h-0 flex-col overflow-hidden rounded-2xl border bg-card shadow-sm">
          <header className="flex items-center justify-between bg-slate-800 px-3 py-2.5 text-white">
            <h3 className="flex items-center gap-1.5 text-sm font-bold">
              <CalendarRange className="size-4" />
              갱신 일정
            </h3>
            <p className="text-[11px] text-slate-300">기준일 {dotDate(today)}</p>
          </header>
          <div className="flex gap-1 px-3 pt-2">
            {FILTERS.map((item) => {
              const count = item.id === '전체' ? yearRows.length : within90.length
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setFilter(item.id)}
                  className={cn(
                    'rounded-md px-2 py-1 text-[12px] font-semibold',
                    filter === item.id ? 'bg-slate-800 text-white' : 'bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-slate-300',
                  )}
                >
                  {item.label} {count}
                </button>
              )
            })}
          </div>
          <div className="mt-2 min-h-0 flex-1 overflow-auto">
            <table className="w-full border-collapse text-sm">
              <thead className="sticky top-0 bg-card text-left text-[13px] text-slate-400">
                <tr className="border-y border-slate-100 dark:border-white/10">
                  {['이름', '소속', '자격 번호', '다음 갱신일', 'D-day'].map((label, index) => (
                    <th key={label} className={cn('py-1.5 font-semibold', index === 0 ? 'pl-4 pr-1.5' : 'px-1.5')}>{label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr><td colSpan={5} className="px-3 py-8 text-slate-500">일정을 불러오는 중입니다.</td></tr>
                ) : visible.length === 0 ? (
                  <tr><td colSpan={5} className="px-3 py-8 text-slate-500">이 조건의 갱신 대상이 없습니다.</td></tr>
                ) : visible.map((item) => {
                  const active = selected?.row.id === item.row.id
                  return (
                    <tr
                      key={item.row.id}
                      onClick={() => setSelectedId(item.row.id)}
                      className={cn(
                        'cursor-pointer border-b border-slate-100 dark:border-white/10',
                        active ? 'bg-sky-50 dark:bg-sky-500/10' : 'hover:bg-slate-50 dark:hover:bg-white/5',
                      )}
                    >
                      <td className="py-1.5 pl-4 pr-1.5 font-semibold text-slate-900 dark:text-slate-100">{item.row.name || '이름 없음'}</td>
                      <td className="px-1.5 py-1.5 text-slate-600 dark:text-slate-300">{item.row.department || '—'}</td>
                      <td className="px-1.5 py-1.5 text-slate-600 dark:text-slate-300">
                        <span className="block tabular-nums">{item.row.certNo || '—'}</span>
                        <span className="text-[10px] text-slate-400">{basisLabel(item.row.qualification)}</span>
                      </td>
                      <td className="px-1.5 py-1.5 tabular-nums text-slate-700 dark:text-slate-200">{item.date ? dotDate(item.date) : '—'}</td>
                      <td className="px-1.5 py-1.5">
                        {item.cancelled ? (
                          <span className="rounded-full bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold text-rose-700">정지</span>
                        ) : item.days == null ? (
                          <span className="text-slate-400">—</span>
                        ) : (
                          <span className={cn(
                            'rounded-full px-1.5 py-0.5 text-[13px] font-bold tabular-nums',
                            item.days <= 90 ? 'bg-rose-100 text-rose-600' : 'bg-slate-100 text-slate-500 dark:bg-white/10',
                          )}>
                            {dLabel(item.days)}
                          </span>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <div className="shrink-0 border-t px-3 py-2 text-[12px] leading-relaxed text-slate-500">
            <p>
              ※ 다음 갱신 = 대장 2027년 열 · [부표2] 내부심사원 연 1회 역량 재평가 ·
              <br />
              [부표3] 검사원 연 1회 정기 재평가
            </p>
            <p className="mt-1">
              <span className="font-bold text-amber-600">!</span>
              {' '}단: 대장 2026년 열에 2025.01.03 입력 · 품질검사원 3명: 대장 2027년 열 날짜의 연도 확인 필요
            </p>
          </div>
        </section>

        <section className="flex h-full min-h-0 flex-col rounded-2xl border bg-card p-4 shadow-sm">
          <div className="flex items-center gap-4 border-b border-slate-200 dark:border-white/10">
            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={() => setCenterTab('process')}
                className={cn(
                  '-mb-px border-b-2 pb-2 text-base font-bold',
                  centerTab === 'process' ? 'border-sky-600 text-sky-700' : 'border-transparent text-slate-400',
                )}
              >
                갱신 처리
              </button>
              <button
                type="button"
                onClick={() => setCenterTab('history')}
                className={cn(
                  '-mb-px border-b-2 pb-2 text-base font-bold',
                  centerTab === 'history' ? 'border-sky-600 text-sky-700' : 'border-transparent text-slate-400',
                )}
              >
                취소 이력
              </button>
            </div>
            <div className="mb-px ml-auto shrink-0">
              <RenewalBasisHint align="end" />
            </div>
          </div>
          {centerTab === 'history' ? (
            <div className="mt-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
                  <span className="flex size-6 items-center justify-center rounded-md bg-rose-600 text-[11px] text-white">05</span>
                  취소 이력
                </h3>
                <p className="text-sm text-slate-500">대장(2026.01.05) 인증취소 기록</p>
              </div>
              <table className="mt-3 w-full border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-left text-[13px] text-slate-500">
                    {['성명', '번호', '취소일자', '사유'].map((label) => (
                      <th key={label} className="px-2 py-2 font-semibold">{label}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {historyRows.map((item) => (
                    <tr key={`${item.certNo}-${item.name}`} className="border-b border-slate-100 dark:border-white/10">
                      <td className="px-2 py-2 font-semibold text-slate-900 dark:text-slate-100">{item.name}</td>
                      <td className="px-2 py-2 tabular-nums text-slate-600">{item.certNo}</td>
                      <td className="px-2 py-2 tabular-nums text-slate-700">{item.date ? dotDate(item.date) : '미기재'}</td>
                      <td className="px-2 py-2 text-rose-700">{item.reason}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="mt-2 text-[13px] leading-relaxed text-slate-500">
                {undatedCancels}건은 사유가 ‘퇴사’만 기재되어 있습니다. 실제 퇴사일 확인 후 입력합니다.
              </p>
            </div>
          ) : null}
          {centerTab === 'process' && selected ? (
            <RenewalProcess
              selected={selected}
              latestExam={latestExam}
              suitabilityActual={suitabilityLine.actual}
              suitabilityJudge={suitabilityLine.judge}
              practicalActual={practicalLine.actual}
              practicalJudge={practicalLine.judge}
              currentStep={currentStep}
              renewalKind={renewalKind}
              participationDate={participationDate}
              certRenewalDate={certRenewalDate}
              reevalDate={reevalDate}
              nextExpiry={nextExpiry}
              verdict={verdict}
              participationNote={participationNote}
              gapChecked={gapChecked}
              attach={attach}
              saving={saving}
              onStep={(index) => setStepOverride((prev) => ({ ...prev, [selected.row.id]: index }))}
              onRenewalKind={setRenewalKind}
              onParticipationDate={setParticipationDate}
              onCertRenewalDate={setCertRenewalDate}
              onReevalDate={(value) => {
                setReevalDate(value)
                setNextExpiry(addYears(value, 1))
              }}
              onVerdict={setVerdict}
              onParticipationNote={setParticipationNote}
              onGapChecked={setGapChecked}
              onAttach={(key) => setAttach((prev) => ({ ...prev, [key]: !prev[key] }))}
              onSave={registerRenewal}
              onOpenCancel={() => setCancelOpen(true)}
            />
          ) : null}
          {centerTab === 'process' && !selected ? (
            <p className="py-16 text-center text-sm text-slate-500">{loading ? '대장을 불러오는 중입니다.' : '갱신할 자격을 일정에서 고르세요.'}</p>
          ) : null}
        </section>
      </div>
      {selected ? (
        <CancelPanel
          open={cancelOpen}
          onOpenChange={setCancelOpen}
          person={selected}
          actionKind={actionKind}
          reasonPick={reasonPick}
          cancelDate={cancelDate}
          returnCondition={returnCondition}
          cancelFlags={cancelFlags}
          saving={saving}
          onActionKind={setActionKind}
          onReasonPick={setReasonPick}
          onCancelDate={setCancelDate}
          onReturnCondition={setReturnCondition}
          onCancelFlag={(key) => setCancelFlags((prev) => ({ ...prev, [key]: !prev[key] }))}
          onCancel={cancelSelected}
        />
      ) : null}
    </div>
  )
}
