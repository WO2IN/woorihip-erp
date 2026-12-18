'use client'

import { useCallback, useEffect, useState } from 'react'
import { Plus } from 'lucide-react'
import { toast } from 'sonner'
import { confirmModal } from '@/components/shared/confirm-modal'
import { FilterSelect } from '@/components/shared/list-filters'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { SupervisorSelect, labelClass, useThicknessGauges } from '@/components/quality/inspector-skill-parts'
import { JSON_HEADERS } from '@/lib/auth-client'
import { seoulIsoDate } from '@/lib/date-nav'
import { ASSIGN_PAPERS, EXAM_STATUS_LABEL, assignPaper, examStatus, sameExaminee, type AssignPaperId, type ExamAssignment, type ExamStatus } from '@/lib/exam-assignment'
import { RR_PLATING, RR_SUBSTRATES } from '@/lib/inspector-rr'
import { qualificationExamKind, type QualificationLedgerRow } from '@/lib/qualification-ledger'
import { cn } from '@/lib/utils'

const API = '/api/quality/exam-assignments'
const STATUS_CLASS: Record<ExamStatus, string> = {
  waiting: 'bg-slate-100 text-slate-700 dark:bg-white/10 dark:text-slate-200',
  working: 'bg-amber-100 text-amber-800',
  expired: 'bg-rose-100 text-rose-700',
  submitted: 'bg-emerald-100 text-emerald-800',
}

/** 관리자: 시험을 배정하고 누가 봤는지 확인한다. 제출한 시험은 onOpen 으로 시험지를 열어 결재·출력한다. */
export function InspectorAssignments({ onOpen }: { onOpen: (row: ExamAssignment) => void }) {
  const [rows, setRows] = useState<ExamAssignment[] | null>(null)
  const [accounts, setAccounts] = useState<string[]>([])
  const [adding, setAdding] = useState(false)
  const today = seoulIsoDate()

  const load = useCallback(() => {
    fetch(API, { cache: 'no-store' })
      .then((response) => response.json())
      .then((body: { data?: ExamAssignment[]; accounts?: string[] }) => { setRows(body.data ?? []); setAccounts(body.accounts ?? []) })
      .catch(() => { toast.error('배정 목록을 불러오지 못했습니다.'); setRows((prev) => prev ?? []) })
  }, [])
  useEffect(() => {
    load()
    window.addEventListener('focus', load)
    return () => window.removeEventListener('focus', load)
  }, [load])

  const cancel = async (row: ExamAssignment) => {
    const started = row.startedAt ? '\n이미 응시 중이라 지금까지 낸 답도 지워집니다.' : ''
    if (!(await confirmModal({ title: '배정을 취소할까요?', description: `${row.examinee} · ${assignPaper(row.paperId)?.title}${started}`, confirmLabel: '배정 취소', destructive: true }))) return
    const response = await fetch(`${API}?id=${encodeURIComponent(row.id)}`, { method: 'DELETE' }).catch(() => null)
    if (!response?.ok) toast.error((await response?.json().catch(() => null))?.error ?? '취소하지 못했습니다.')
    load()
  }

  return (
    <section className="rounded-2xl border bg-card shadow-sm">
      <div className="flex flex-wrap items-center gap-3 border-b px-4 py-3">
        <h2 className="text-base font-bold">시험 배정 현황</h2>
        <p className="text-sm text-muted-foreground">배정하면 응시자의 품질관리 &gt; 내 시험에 나타납니다.</p>
        <Button type="button" className="ml-auto h-9 gap-1 bg-sky-700 text-white hover:bg-sky-800" onClick={() => setAdding(true)}><Plus className="size-4" />시험 배정</Button>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[52rem] text-sm">
          <thead>
            <tr className="border-b text-left text-xs text-muted-foreground">
              {['응시자', '시험', '감독자', '배정일', '응시 기한', '상태', '결과', ''].map((label, index) => <th key={index} className="px-4 py-2 font-semibold">{label}</th>)}
            </tr>
          </thead>
          <tbody>
            {(rows ?? []).map((row) => {
              const paper = assignPaper(row.paperId)
              const status = examStatus(row, today)
              return (
                <tr key={row.id} className="border-b last:border-b-0">
                  <td className="px-4 py-2.5 font-bold">{row.examinee}{!accounts.some((name) => sameExaminee(name, row.examinee)) && <small className="ml-1.5 font-semibold text-rose-600">계정 없음</small>}</td>
                  <td className="px-4 py-2.5">{paper?.step} {paper?.title}</td>
                  <td className="px-4 py-2.5">{row.supervisor}</td>
                  <td className="px-4 py-2.5 tabular-nums">{seoulIsoDate(new Date(row.assignedAt))}</td>
                  <td className="px-4 py-2.5 tabular-nums">{row.dueDate || '—'}</td>
                  <td className="px-4 py-2.5"><span className={cn('rounded-full px-2.5 py-1 text-xs font-bold', STATUS_CLASS[status])}>{EXAM_STATUS_LABEL[status]}{status === 'working' && paper && paper.stages.length > 1 ? ` ${row.stages.length}/${paper.stages.length}` : ''}</span></td>
                  <td className="px-4 py-2.5">{row.result ? <><b className={row.result.passed ? 'text-emerald-700 dark:text-emerald-300' : 'text-rose-700 dark:text-rose-300'}>{row.result.verdict}</b> <span className="text-muted-foreground tabular-nums">{row.result.headline}</span></> : '—'}</td>
                  <td className="px-4 py-2.5 text-right">
                    {row.submittedAt
                      ? <Button type="button" variant="outline" className="h-8" onClick={() => onOpen(row)}>시험지 보기</Button>
                      : <Button type="button" variant="ghost" className="h-8 text-rose-600" onClick={() => void cancel(row)}>배정 취소</Button>}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
        {rows?.length === 0 && <p className="py-14 text-center text-sm text-muted-foreground">아직 배정한 시험이 없습니다. 오른쪽 위 시험 배정을 눌러 주세요.</p>}
        {!rows && <p className="py-14 text-center text-sm text-muted-foreground">불러오는 중</p>}
      </div>
      <Dialog open={adding} onOpenChange={setAdding}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
          <DialogTitle>시험 배정</DialogTitle>
          <DialogDescription>응시자와 시험을 고릅니다. 여러 명, 여러 시험을 한 번에 배정할 수 있습니다.</DialogDescription>
          <AssignForm accounts={accounts} onDone={() => { setAdding(false); load() }} />
        </DialogContent>
      </Dialog>
    </section>
  )
}

const inputClass = 'mt-1 h-9 bg-background'
const selectClass = 'mt-1 h-9 w-full bg-background px-2.5 text-[14px]'

function AssignForm({ accounts, onDone }: { accounts: string[]; onDone: () => void }) {
  const [people, setPeople] = useState<{ id: string; name: string; department: string }[]>([])
  const [examineeIds, setExamineeIds] = useState<string[]>([])
  const [paperIds, setPaperIds] = useState<string[]>([])
  const [supervisor, setSupervisor] = useState('')
  const [dueDate, setDueDate] = useState('')
  const [rr, setRR] = useState<Record<string, string>>({ principle: 'XRF', maker: '0', gaugeId: '', gaugeNo: '', modelCustom: '', calDate: '', part: '', plating: RR_PLATING[0], substrate: RR_SUBSTRATES[0], lsl: '8', usl: '12', position: '' })
  const [visual, setVisual] = useState<Record<string, string>>({ part: '', std: '', lux: '', dist: '' })
  const [saving, setSaving] = useState(false)
  const gauges = useThicknessGauges()

  useEffect(() => {
    fetch('/api/quality/qualifications', { cache: 'no-store' })
      .then((response) => response.json())
      .then((body: { data?: QualificationLedgerRow[] }) => setPeople((body.data ?? [])
        .filter((row) => row.status !== 'cancelled' && qualificationExamKind(row.qualification) === 'inspector' && row.name.trim())
        .map((row) => ({ id: row.id, name: row.name.trim(), department: row.department }))))
      .catch(() => toast.error('자격인증 대장을 불러오지 못했습니다.'))
  }, [])

  const toggle = (list: string[], id: string) => (list.includes(id) ? list.filter((item) => item !== id) : [...list, id])
  const missing = people.filter((person) => examineeIds.includes(person.id) && !accounts.some((name) => sameExaminee(name, person.name)))
  const pickGauge = (id: string) => {
    const gauge = gauges.find((item) => item.id === id)
    if (gauge) setRR((prev) => ({ ...prev, gaugeId: gauge.id, gaugeNo: gauge.no, modelCustom: gauge.model, calDate: gauge.calDate }))
  }
  const rrInput = (key: string, label: string, number = false) => (
    <label className={labelClass}>{label}<Input className={inputClass} type={number ? 'number' : 'text'} step="0.1" value={rr[key]} onChange={(event) => setRR((prev) => ({ ...prev, [key]: event.target.value }))} /></label>
  )
  const visualInput = (key: string, label: string) => (
    <label className={labelClass}>{label}<Input className={inputClass} value={visual[key]} onChange={(event) => setVisual((prev) => ({ ...prev, [key]: event.target.value }))} /></label>
  )

  const save = async () => {
    if (!examineeIds.length) return toast.error('응시자를 골라 주세요.')
    if (!paperIds.length) return toast.error('시험을 골라 주세요.')
    if (!supervisor) return toast.error('감독자를 골라 주세요.')
    if (paperIds.includes('rr') && !rr.gaugeNo) return toast.error('R&R 시험에 쓸 계측기를 골라 주세요.')
    setSaving(true)
    try {
      const response = await fetch(API, { method: 'POST', headers: JSON_HEADERS, body: JSON.stringify({ examineeIds, paperIds, supervisor, dueDate, setups: { rr, visual } }) })
      const body = await response.json().catch(() => ({}))
      if (!response.ok) return toast.error(body.error ?? '배정하지 못했습니다.')
      toast.success(`${body.data.length}건을 배정했습니다.${body.skipped ? ` 이미 배정된 ${body.skipped}건은 건너뛰었습니다.` : ''}`)
      onDone()
    } catch {
      toast.error('배정하지 못했습니다.')
    } finally {
      setSaving(false)
    }
  }

  const chip = (on: boolean) => cn('rounded-lg border px-3 py-2 text-left text-sm', on ? 'border-sky-500 bg-sky-50 font-bold text-sky-900 dark:bg-sky-500/15 dark:text-sky-100' : 'hover:bg-muted/50')
  return (
    <div>
      <p className={labelClass}>응시자</p>
      <div className="mt-1 flex flex-wrap gap-1.5">
        {people.map((person) => (
          <button key={person.id} type="button" aria-pressed={examineeIds.includes(person.id)} className={chip(examineeIds.includes(person.id))} onClick={() => setExamineeIds((prev) => toggle(prev, person.id))}>
            {person.name} <small className="font-normal text-muted-foreground">{person.department}</small>
          </button>
        ))}
      </div>
      {missing.length > 0 && <p className="mt-1.5 text-xs font-semibold text-rose-600">{missing.map((person) => person.name).join(', ')}: 로그인 계정이 없습니다. 같은 이름으로 계정을 만들어야 시험을 볼 수 있습니다.</p>}

      <p className={labelClass}>시험</p>
      <div className="mt-1 grid grid-cols-2 gap-1.5">
        {ASSIGN_PAPERS.map((paper) => (
          <button key={paper.id} type="button" aria-pressed={paperIds.includes(paper.id)} className={chip(paperIds.includes(paper.id))} onClick={() => setPaperIds((prev) => toggle(prev, paper.id))}>{paper.step} {paper.title}</button>
        ))}
      </div>

      <div className="grid gap-x-3 sm:grid-cols-2">
        <label className={labelClass}>감독자<SupervisorSelect value={supervisor} onChange={setSupervisor} /></label>
        <label className={labelClass}>응시 기한 <small className="font-normal text-muted-foreground">(비우면 기한 없음)</small><Input className={inputClass} type="date" min={seoulIsoDate()} value={dueDate} onChange={(event) => setDueDate(event.target.value)} /></label>
      </div>

      {paperIds.includes('rr' satisfies AssignPaperId) && (
        <div className="mt-4 rounded-xl border p-3 pt-2">
          <p className="text-sm font-bold">3안 R&amp;R 게이지 조건</p>
          {gauges.length ? (
            <label className={labelClass}>계측기
              <FilterSelect compact search label="계측기" className={selectClass} value={rr.gaugeId} options={gauges.map((item) => item.id)}
                format={(id) => { const found = gauges.find((item) => item.id === id); return found ? `${found.model} · ${found.no}` : '계측기 선택' }} onChange={pickGauge} />
            </label>
          ) : <div className="grid grid-cols-2 gap-x-3">{rrInput('modelCustom', '계측기 모델')}{rrInput('gaugeNo', '관리번호')}</div>}
          <div className="grid grid-cols-2 gap-x-3">
            <label className={labelClass}>도금 종류<FilterSelect compact label="도금 종류" className={selectClass} value={rr.plating} options={RR_PLATING} onChange={(plating) => setRR((prev) => ({ ...prev, plating }))} /></label>
            <label className={labelClass}>소지 재질<FilterSelect compact label="소지 재질" className={selectClass} value={rr.substrate} options={RR_SUBSTRATES} onChange={(substrate) => setRR((prev) => ({ ...prev, substrate }))} /></label>
            {rrInput('lsl', '규격 하한 (μm)', true)}{rrInput('usl', '규격 상한 (μm)', true)}
            {rrInput('part', '품명 / 품번')}{rrInput('position', '측정 위치')}
          </div>
        </div>
      )}
      {paperIds.includes('visual' satisfies AssignPaperId) && (
        <div className="mt-4 rounded-xl border p-3 pt-2">
          <p className="text-sm font-bold">4안 외관검사 조건</p>
          <div className="grid grid-cols-2 gap-x-3">{visualInput('part', '품명 / 품번')}{visualInput('std', '검사기준서 번호')}{visualInput('lux', '조도 (lx)')}{visualInput('dist', '검사거리 (mm)')}</div>
        </div>
      )}
      <Button type="button" className="mt-4 h-10 w-full bg-sky-700 text-white hover:bg-sky-800" disabled={saving} onClick={() => void save()}>{saving ? '배정 중' : '배정'}</Button>
    </div>
  )
}
