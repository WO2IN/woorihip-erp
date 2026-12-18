'use client'

import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { PenLine } from 'lucide-react'
import { toast } from 'sonner'
import { useAuth } from '@/components/auth/auth-context'
import { APPROVAL_STEPS, type ApprovalStep } from '@/lib/internal-auditor-exam'
import { qualificationExamKind, type QualificationLedgerRow } from '@/lib/qualification-ledger'
import type { InspectorSkillRecord, SkillSheet } from '@/lib/inspector-skill'
import { FilterSelect } from '@/components/shared/list-filters'
import { JSON_HEADERS } from '@/lib/auth-client'
import { nextDueDate, type Gauge } from '@/lib/gauges'
import { personNames } from '@/lib/organization'
import { localIsoDate } from '@/lib/date-nav'
import { cn } from '@/lib/utils'

export type RosterPerson = { id: string; name: string; meta: string }

/** 자격인증대장에서 검사원 자격이 있는 사람 (응시자 선택). 관리자가 아니면 본인만 고른다. */
export function useExaminee(initialId = '') {
  const { user } = useAuth()
  const [roster, setRoster] = useState<RosterPerson[]>([])
  const [examineeId, setExamineeId] = useState(initialId)
  useEffect(() => {
    let ignore = false
    fetch('/api/quality/qualifications', { cache: 'no-store' })
      .then((response) => response.json())
      .then((body: { data?: QualificationLedgerRow[] }) => {
        if (ignore) return
        const rows = Array.isArray(body.data) ? body.data : []
        const matched = rows
          .filter((row) => row.status !== 'cancelled' && qualificationExamKind(row.qualification) === 'inspector' && row.name.trim())
          .map((row) => ({ id: row.id, name: row.name.trim(), meta: [row.department, row.rank, row.certNo].filter(Boolean).join(' · ') }))
        setRoster(matched)
        setExamineeId((current) => (matched.some((person) => person.id === current) ? current : (matched.find((person) => person.name === user?.displayName) ?? matched[0])?.id ?? ''))
      })
      .catch(() => {
        if (ignore) return
        setRoster([])
        setExamineeId('')
      })
    return () => { ignore = true }
  }, [user?.displayName])
  const ownOnly = user?.role !== 'admin'
  const choices = ownOnly ? roster.filter((person) => person.name === user?.displayName) : roster
  const ownId = ownOnly ? choices[0]?.id ?? '' : ''
  useEffect(() => {
    if (ownOnly) setExamineeId(ownId)
  }, [ownOnly, ownId, examineeId])
  const person = roster.find((item) => item.id === examineeId)
  const emptyLabel = choices.length ? '응시자 선택' : ownOnly ? '대장에 본인이 없습니다' : '대장 인원 없음'
  const label = (id: string) => {
    const found = roster.find((item) => item.id === id)
    return found ? [found.name, found.meta].filter(Boolean).join(' ') : emptyLabel
  }
  return { choices, examineeId, setExamineeId, examinee: person?.name ?? '', meta: person?.meta ?? '', label, isAdmin: user?.role === 'admin' }
}

/** 저장한 기록: 불러오기 · 저장 · 응시자별 가장 최근 기록 */
export function useSkillRecords(sheet: SkillSheet) {
  const [records, setRecords] = useState<InspectorSkillRecord[]>([])
  const [saving, setSaving] = useState(false)
  useEffect(() => {
    let ignore = false
    fetch('/api/quality/inspector-skill-exams', { cache: 'no-store' })
      .then((response) => response.json())
      .then((body: { data?: InspectorSkillRecord[] }) => {
        if (!ignore) setRecords(Array.isArray(body.data) ? body.data.filter((row) => row.paperId === sheet) : [])
      })
      .catch(() => undefined)
    return () => { ignore = true }
  }, [sheet])
  const latestFor = useCallback((examineeId: string, examinee: string) => records
    .filter((row) => (row.examineeId && examineeId ? row.examineeId === examineeId : row.examinee === examinee))
    .sort((a, b) => (b.savedAt || '').localeCompare(a.savedAt || ''))[0] ?? null, [records])
  const save = async (payload: Record<string, unknown>) => {
    setSaving(true)
    try {
      const response = await fetch('/api/quality/inspector-skill-exams', { method: 'POST', headers: JSON_HEADERS, body: JSON.stringify({ ...payload, paperId: sheet }) })
      const body = await response.json().catch(() => ({}))
      if (!response.ok) {
        toast.error(typeof body.error === 'string' ? body.error : '저장하지 못했습니다.')
        return null
      }
      const saved = body.data as InspectorSkillRecord
      setRecords((prev) => [saved, ...prev.filter((item) => item.id !== saved.id)])
      return saved
    } catch {
      toast.error('저장하지 못했습니다.')
      return null
    } finally {
      setSaving(false)
    }
  }
  return { records, latestFor, save, saving }
}

/** 결재(감독·검토·승인): 칸을 누르면 내 서명이 들어가고, 다시 누르면 빠진다 (기존 시험지와 같은 방식). */
export function useApprovals(saved: InspectorSkillRecord | null) {
  const { user } = useAuth()
  const [signs, setSigns] = useState<Partial<Record<ApprovalStep, string>>>({})
  const [names, setNames] = useState<Partial<Record<ApprovalStep, string>>>({})
  const load = useCallback((record: InspectorSkillRecord | null) => {
    const nextSigns: Partial<Record<ApprovalStep, string>> = {}
    const nextNames: Partial<Record<ApprovalStep, string>> = {}
    for (const item of record?.approvals ?? []) {
      if (item.signedById) nextSigns[item.step] = item.signedById
      if (item.signedByName) nextNames[item.step] = item.signedByName
    }
    setSigns(nextSigns)
    setNames(nextNames)
  }, [])
  // 저장한 기록의 결재가 바뀌면(다른 사람이 서명) 다시 읽는다.
  const key = `${saved?.id ?? ''}:${(saved?.approvals ?? []).map((item) => `${item.step}:${item.signedById}`).join('|')}`
  useEffect(() => { load(saved) }, [key]) // eslint-disable-line react-hooks/exhaustive-deps
  const toggle = (step: ApprovalStep) => {
    if (signs[step]) {
      setSigns((prev) => { const next = { ...prev }; delete next[step]; return next })
      setNames((prev) => ({ ...prev, [step]: '' }))
      return
    }
    if (!user?.hasSignature || !user.id) {
      toast.error('오른쪽 위 내 정보에서 서명 그림을 먼저 올려 주세요.')
      return
    }
    setSigns((prev) => ({ ...prev, [step]: user.id }))
    setNames((prev) => ({ ...prev, [step]: user.displayName || prev[step] || '' }))
  }
  const list = APPROVAL_STEPS.flatMap((step) => (signs[step] ? [{ step, signedById: signs[step] as string, signedByName: names[step] ?? '' }] : []))
  return { signs, names, toggle, list }
}

/** 서식 머리의 결재칸 */
export function ApprovalBox({ approvals }: { approvals: ReturnType<typeof useApprovals> }) {
  return (
    <table className="ml-auto border-collapse border border-slate-800 text-[11px] dark:border-zinc-600">
      <tbody>
        <tr>
          <th rowSpan={3} className="w-6 border border-slate-800 bg-slate-50 px-1 font-bold [writing-mode:vertical-rl] dark:border-zinc-600 dark:bg-zinc-800/80">결재</th>
          {APPROVAL_STEPS.map((step) => <th key={step} className="w-16 border border-slate-800 px-1 py-0.5 text-center font-semibold dark:border-zinc-600">{step}</th>)}
        </tr>
        <tr>
          {APPROVAL_STEPS.map((step) => {
            const signUserId = approvals.signs[step]
            return (
              <td key={step} className="border border-slate-800 bg-white p-0.5 align-top dark:border-zinc-600 dark:bg-zinc-900">
                <button
                  type="button"
                  onClick={() => approvals.toggle(step)}
                  aria-label={signUserId ? `${step} 서명 해제` : `${step} 서명`}
                  className={cn('flex h-8 w-full items-center justify-center rounded-[3px]', !signUserId && 'flex-col gap-0.5 border border-dashed border-slate-300 text-slate-400 hover:border-slate-500 hover:text-slate-600 dark:border-zinc-600')}
                >
                  {signUserId ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={`/api/auth/signature?userId=${encodeURIComponent(signUserId)}`} alt={`${step} 서명`} className="max-h-8 max-w-[90%] object-contain" />
                  ) : (
                    <>
                      <PenLine className="size-3" />
                      <span className="text-[8px] font-medium leading-none">서명</span>
                    </>
                  )}
                </button>
              </td>
            )
          })}
        </tr>
        <tr>
          {APPROVAL_STEPS.map((step) => (
            <td key={step} className="h-5 border border-slate-800 bg-white px-1 text-center text-[10px] dark:border-zinc-600 dark:bg-zinc-900">
              {approvals.names[step] ? <span className="font-semibold">{approvals.names[step]}</span> : <span className="text-slate-400">성명</span>}
            </td>
          ))}
        </tr>
      </tbody>
    </table>
  )
}

/** 서식 맨 위: 제목 영역 (왼쪽 비움 / 가운데 제목 / 오른쪽 결재) */
export function PaperHead({ left, title, subtitle, note, approvals }: { left?: ReactNode; title: string; subtitle: string; note: ReactNode; approvals: ReturnType<typeof useApprovals> }) {
  return (
    <header className="grid items-center gap-3 border-b-2 border-slate-800 px-4 py-4 sm:grid-cols-[1fr_auto_1fr] dark:border-zinc-600">
      <div className="hidden sm:block">{left}</div>
      <div className="text-center">
        <p className="text-[11px] tracking-[0.38em] text-slate-500 dark:text-zinc-400">WOORI-HIP · 품질관리</p>
        <h2 className="mt-1 text-[1.7rem] leading-none font-black tracking-[0.22em]">{title}</h2>
        <p className="mt-2 text-sm font-bold">{subtitle}</p>
        <p className="mt-0.5 text-[11px] text-slate-500 dark:text-zinc-400">{note}</p>
      </div>
      <ApprovalBox approvals={approvals} />
    </header>
  )
}

/** 서식의 응시자·시험일 같은 칸 표: 행마다 [이름 칸 + 값 칸] 여러 쌍 */
export function MetaTable({ rows }: { rows: { label: string; value: ReactNode; span?: number }[][] }) {
  return (
    <table className="w-full border-collapse border-b-2 border-slate-800 text-[12px] dark:border-zinc-600">
      <tbody>
        {rows.map((row, index) => (
          <tr key={index} className="border-b border-slate-300 last:border-b-0 dark:border-zinc-700">
            {row.map((cell) => (
              <FragmentCells key={cell.label} {...cell} />
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  )
}
function FragmentCells({ label, value, span }: { label: string; value: ReactNode; span?: number }) {
  return (
    <>
      <th className="w-[4.5rem] whitespace-nowrap bg-slate-100 px-2 py-2 text-center font-bold dark:bg-zinc-800/70">{label}</th>
      <td colSpan={span} className="px-2 py-2 font-semibold tabular-nums">{value}</td>
    </>
  )
}

/** 우측 결과 카드 한 줄 표 */
export function KeyValueTable({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <table className="mt-2 w-full overflow-hidden rounded-lg border border-slate-200 text-[12px] dark:border-white/10">
      <tbody>
        {rows.map(([label, value]) => (
          <tr key={label} className="border-b border-slate-200 last:border-b-0 dark:border-white/10">
            <th className="w-[48%] bg-slate-50 px-2 py-1.5 text-left font-semibold text-slate-500 dark:bg-white/[0.03] dark:text-slate-400">{label}</th>
            <td className="px-2 py-1.5 text-right font-extrabold tabular-nums">{value}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

export function Pill({ tone, children }: { tone: 'ok' | 'w' | 'ng' | ''; children: ReactNode }) {
  return (
    <span className={cn(
      'inline-block rounded-full px-3 py-1 text-xs font-bold',
      tone === 'ok' && 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
      tone === 'w' && 'bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300',
      tone === 'ng' && 'bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300',
      tone === '' && 'bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-slate-300',
    )}>{children}</span>
  )
}

export const cardClass = 'sticky top-3 z-10 max-h-[calc(100dvh-5.5rem)] self-start overflow-y-auto rounded-2xl border bg-card p-3 shadow-sm'
export const labelClass = 'mt-2.5 block text-[13px] font-semibold text-slate-900 dark:text-slate-100'
export const paperClass = 'skill-print-area overflow-hidden border-2 border-slate-800 bg-white text-slate-900 shadow-[0_10px_28px_rgba(15,23,42,0.08)] dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100'
export function SectionBadge({ no, children }: { no: string; children: ReactNode }) {
  return (
    <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-slate-100">
      <span className="flex size-6 items-center justify-center rounded-md bg-sky-600 text-[10px] text-white">{no}</span>
      {children}
    </h2>
  )
}
export function StitleBar({ children }: { children: ReactNode }) {
  return <h3 className="mb-1.5 mt-4 flex items-center gap-1.5 text-sm font-extrabold before:h-3.5 before:w-1 before:rounded-sm before:bg-sky-600">{children}</h3>
}

export const today = () => localIsoDate()
export const num = (value: string) => {
  const parsed = parseFloat(value)
  return Number.isNaN(parsed) ? NaN : parsed
}
export const fmt = (value: number | null | undefined, digits = 2) => (value == null || Number.isNaN(value) ? '—' : value.toFixed(digits))

/**
 * 서식만 인쇄한다 (나머지 화면은 숨김). fit 이면 한 장에 들어가게 줄인다 (R&R 은 A4 가로 1장).
 * 용지 방향은 서식 쪽 data-page 로 정해진다 (globals.css).
 */
export function printSkillSheet(element: HTMLElement | null, title: string, fit?: { width: number; height: number }) {
  if (!element) return
  const previousTitle = document.title
  document.title = title
  document.body.classList.add('skill-sheet-print')
  const reset = () => {
    document.body.classList.remove('skill-sheet-print')
    element.style.zoom = ''
    element.style.width = ''
    document.title = previousTitle
    window.removeEventListener('afterprint', reset)
  }
  window.addEventListener('afterprint', reset)
  if (fit) {
    let zoom = 1
    element.style.zoom = ''
    element.style.width = `${fit.width}px`
    for (let step = 0; step < 4; step += 1) {
      zoom = Math.min(1, fit.height / element.scrollHeight)
      element.style.width = `${fit.width / zoom}px`
    }
    zoom = Math.min(1, fit.height / element.scrollHeight)
    element.style.zoom = String(Math.floor(zoom * 1000) / 1000)
  }
  window.print()
}

/** 감독자: 조직도에 있는 사람 중에서 고른다. */
export function SupervisorSelect({ value, onChange, className }: { value: string; onChange: (value: string) => void; className?: string }) {
  const [names, setNames] = useState<string[]>([])
  useEffect(() => {
    let ignore = false
    fetch('/api/organization', { cache: 'no-store' })
      .then((response) => response.json())
      .then((body) => { if (!ignore) setNames(personNames(body?.data)) })
      .catch(() => undefined)
    return () => { ignore = true }
  }, [])
  // 예전에 적어 둔 이름이 조직도에 없어도 그대로 보인다.
  const options = value && !names.includes(value) ? [value, ...names] : names
  return (
    <FilterSelect
      compact
      search
      label="감독자"
      className={className ?? 'mt-1 h-9 w-full bg-background px-2.5 text-[14px]'}
      value={value}
      options={options}
      format={(name) => name || (options.length ? '감독자 선택' : '조직도에 사람이 없습니다')}
      onChange={onChange}
    />
  )
}

/** 계측기 이력관리(설비관리)에 등록된 도금두께측정기 (폐기한 것은 뺀다). 모델은 '형식 및 규격'의 마지막 칸. */
export type RegisteredGauge = { id: string; no: string; model: string; serial: string; calDate: string }
export function useThicknessGauges() {
  const [gauges, setGauges] = useState<RegisteredGauge[]>([])
  useEffect(() => {
    let ignore = false
    fetch('/api/gauges', { cache: 'no-store' })
      .then((response) => response.json())
      .then((body: { data?: Gauge[] }) => {
        if (ignore || !Array.isArray(body.data)) return
        setGauges(body.data
          .filter((row) => row.name.includes('도금두께') && row.status !== '폐기')
          .map((row) => ({
            id: row.id,
            no: row.no,
            model: (row.spec.split('\n')[0].split('/').pop() ?? '').trim() || row.spec.trim(),
            serial: row.serial,
            calDate: nextDueDate(row),
          })))
      })
      .catch(() => undefined)
    return () => { ignore = true }
  }, [])
  return gauges
}

/** 입력 진행률 막대 (서식 안: 결과가 아직 없을 때) */
export function ProgressGauge({ label, done, total, hint }: { label: string; done: number; total: number; hint?: string }) {
  const percent = total > 0 ? Math.round((done / total) * 100) : 0
  return (
    <div className="rounded-md border border-slate-300 px-3 py-2 dark:border-zinc-600">
      <div className="flex items-baseline justify-between text-xs">
        <span className="font-semibold">{label}</span>
        <span className="tabular-nums"><b className="text-sm text-sky-700">{done}</b> / {total} <span className="text-slate-500">({percent}%)</span></span>
      </div>
      <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-slate-200 dark:bg-white/10">
        <div className="h-full rounded-full bg-sky-600 transition-[width]" style={{ width: `${percent}%` }} />
      </div>
      {hint && <p className="mt-1 text-[11px] text-slate-500">{hint}</p>}
    </div>
  )
}
