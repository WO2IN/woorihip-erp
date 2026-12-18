'use client'

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Printer } from 'lucide-react'
import { toast } from 'sonner'
import { CellSelect } from '@/components/shared/cell-select'
import { FilterSelect } from '@/components/shared/list-filters'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  MetaTable, SupervisorSelect, PaperHead, Pill, ProgressGauge, SectionBadge, StitleBar, cardClass, fmt, labelClass, paperClass, printSkillSheet, today,
  useApprovals, useExaminee, useSkillRecords,
} from '@/components/quality/inspector-skill-parts'
import {
  LEVEL_TEXT, VISUAL_CHECKS, VISUAL_DEFECTS, VISUAL_DEFECT_DESC, VISUAL_ORDER2, VISUAL_PASS_SCORE, VISUAL_QUESTIONS, analyzeVisual, emptyVisualRows,
  exampleVisualRows, shuffledOrder, visualOpinion, type Judge, type VisualQuestion, type VisualRow,
} from '@/lib/inspector-visual'
import type { SkillSetup, VisualInput } from '@/lib/inspector-skill'
import { cn } from '@/lib/utils'

const DEFAULT_SETUP: SkillSetup = { part: '', std: '', lux: '', dist: '' }
const cell = 'border border-slate-300 px-1 py-0.5 text-center dark:border-zinc-600'
const head = `${cell} bg-slate-100 font-bold dark:bg-zinc-800`
const JUDGES = ['', 'OK', 'NG']
const DEFECT_OPTIONS = ['', ...VISUAL_DEFECTS]
/** 정답 고르기: OK 또는 'NG · 결함 유형' */
const ANSWER_OPTIONS = ['', 'OK', ...VISUAL_DEFECTS.map((defect) => `NG · ${defect}`)]
const answerText = (q: VisualQuestion) => (q.a === 'NG' ? `NG · ${q.d}` : q.a)
const ok = <span className="font-extrabold text-emerald-700">○</span>
const bad = <span className="font-extrabold text-rose-700">✕</span>

/** selector: 시험 설정의 안 목록 (1안~4안). 4안 외관검사를 골랐을 때 이 서식이 시험지가 된다. */
export function InspectorVisualSheet({ selector, initialExamineeId }: { selector?: ReactNode; initialExamineeId?: string }) {
  const who = useExaminee(initialExamineeId)
  const records = useSkillRecords('visual')
  const saved = who.examineeId || who.examinee ? records.latestFor(who.examineeId, who.examinee) : null
  const approvals = useApprovals(saved)
  const paperRef = useRef<HTMLElement>(null)

  const [questions, setQuestions] = useState<VisualQuestion[]>(() => VISUAL_QUESTIONS.map((q) => ({ ...q })))
  const [order2, setOrder2] = useState<number[]>(VISUAL_ORDER2)
  const [rows, setRows] = useState<VisualRow[]>(() => emptyVisualRows())
  const [setup, setSetup] = useState<SkillSetup>(DEFAULT_SETUP)
  const [checks, setChecks] = useState<boolean[]>(() => VISUAL_CHECKS.map(() => false))
  const [examDate, setExamDate] = useState(today)
  const [supervisor, setSupervisor] = useState('')
  const [showAns, setShowAns] = useState(false)
  const set = (key: string, value: string) => setSetup((prev) => ({ ...prev, [key]: value }))
  // 정답은 관리자만 본다 (응시자가 정답지를 보지 않게)
  const reveal = who.isAdmin && showAns

  const blank = () => {
    setQuestions(VISUAL_QUESTIONS.map((q) => ({ ...q })))
    setOrder2(VISUAL_ORDER2)
    setRows(emptyVisualRows())
    setSetup(DEFAULT_SETUP)
    setChecks(VISUAL_CHECKS.map(() => false))
  }
  const applied = useRef('')
  useEffect(() => {
    if (!who.examineeId) return
    const token = `${who.examineeId}:${saved?.id ?? 'none'}`
    if (applied.current === token) return
    applied.current = token
    if (!saved) { blank(); return }
    const input = saved.input as VisualInput
    setQuestions(input.questions)
    setOrder2(input.order2)
    setRows(input.rows)
    setSetup({ ...DEFAULT_SETUP, ...input.setup })
    setChecks(VISUAL_CHECKS.map((_, index) => !!input.checks[index]))
    setExamDate(saved.examDate)
    setSupervisor(saved.supervisor)
  }, [who.examineeId, saved])

  const analysis = useMemo(() => analyzeVisual(questions, rows), [questions, rows])
  const result = analysis.result
  const n = questions.length
  const verdict = result ? (result.pass ? 'OK (합격)' : 'NG (재교육)') : ''
  const tone = result ? (result.pass ? 'ok' : 'ng') : ''
  const dash = (value: string) => value.trim() || '—'

  const setJudge = (i: number, field: 't1' | 't2', value: string) => setRows((prev) => prev.map((row, index) => {
    if (index !== i) return row
    const judge = value as Judge
    return field === 't1' ? { ...row, t1: judge, d1: judge === 'NG' ? row.d1 : '' } : { ...row, t2: judge, d2: judge === 'NG' ? row.d2 : '' }
  }))
  const setDefect = (i: number, field: 'd1' | 'd2', value: string) => setRows((prev) => prev.map((row, index) => (index === i ? { ...row, [field]: value } : row)))
  const setAnswer = (i: number, value: string) => setQuestions((prev) => prev.map((q, index) => {
    if (index !== i) return q
    if (!value) return { ...q, a: '', d: '' }
    if (value === 'OK') return { ...q, a: 'OK', d: '' }
    return { ...q, a: 'NG', d: value.replace('NG · ', '') }
  }))
  const setQuestionText = (i: number, value: string) => setQuestions((prev) => prev.map((q, index) => (index === i ? { ...q, q: value } : q)))

  const save = async () => {
    if (!who.examinee) return toast.error('응시자를 선택해 주세요.')
    if (!supervisor.trim()) return toast.error('감독자를 입력해 주세요.')
    if (!result) return toast.error('1차·2차 판정을 모두 입력한 뒤 저장해 주세요.')
    const input: VisualInput = { questions, order2, rows, setup, checks }
    const record = await records.save({ examinee: who.examinee, examineeId: who.examineeId, examDate, supervisor: supervisor.trim(), approvals: approvals.list, basedOnId: saved?.id ?? '', input })
    if (record) {
      applied.current = `${who.examineeId}:${record.id}`
      toast.success(`${who.examinee} · ${fmt(result.score, 1)}점 (${verdict}) 기록을 저장했습니다.`)
    }
  }
  const reset = () => { setRows(emptyVisualRows(n)); toast.message('답안을 비웠습니다.') }

  const sheet = (order: number[], t: 't1' | 't2', d: 'd1' | 'd2', editable: boolean) => (
    <table className="w-full table-fixed border-collapse text-xs">
      <colgroup>
        <col className="w-[42px]" /><col className="w-[48px]" /><col /><col className="w-[72px]" /><col className="w-[124px]" />
        {reveal && <col className="w-[150px]" />}
      </colgroup>
      <thead>
        <tr>
          <th className={head}>순번</th><th className={head}>원문항</th><th className={head}>문제 내용</th><th className={head}>판정</th><th className={head}>결함 유형</th>
          {reveal && <th className={head}>정답</th>}
        </tr>
      </thead>
      <tbody>
        {order.map((i, j) => (
          <tr key={i}>
            <td className={cell}><b>{j + 1}</b></td>
            <td className={cn(cell, 'text-slate-500')}>{i + 1}</td>
            <td className={cn(cell, 'text-left')}>
              {editable ? (
                <input value={questions[i].q} onChange={(event) => setQuestionText(i, event.target.value)} aria-label={`${i + 1}번 문제 내용`} className="w-full rounded bg-transparent px-1 py-1 focus:bg-white focus:outline focus:outline-2 focus:outline-sky-200 dark:focus:bg-zinc-800" />
              ) : <span className="px-1">{questions[i].q}</span>}
            </td>
            <td className={cell}><CellSelect aria-label={`${i + 1}번 판정`} value={rows[i][t]} options={JUDGES} onChange={(value) => setJudge(i, t, value)} /></td>
            <td className={cell}><CellSelect aria-label={`${i + 1}번 결함 유형`} value={rows[i][d]} options={DEFECT_OPTIONS} disabled={rows[i][t] !== 'NG'} onChange={(value) => setDefect(i, d, value)} /></td>
            {reveal && <td className={cell}><CellSelect aria-label={`${i + 1}번 정답`} value={answerText(questions[i])} options={ANSWER_OPTIONS} onChange={(value) => setAnswer(i, value)} /></td>}
          </tr>
        ))}
      </tbody>
    </table>
  )

  const half = Math.ceil(n / 2)
  const flag = (i: number, key: 'same' | 'both') => (analysis.items[i]?.done ? (analysis.items[i][key] ? ok : bad) : '—')
  const found = (t: Judge, d: string) => (t === 'NG' ? `NG·${d || '미선택'}` : t || '—')

  return (
    <div className="mt-4 grid items-start gap-3 xl:grid-cols-[17.5rem_minmax(0,1fr)_17.5rem]">
      {/* 01 평가 설정 */}
      <aside className={cardClass}>
        <SectionBadge no="01">시험 설정</SectionBadge>
        {selector}
        <div className="mt-4 border-t pt-4"><SectionBadge no="02">평가 설정</SectionBadge></div>
        <label className={labelClass}>응시자
          <FilterSelect compact search label="응시자" className="mt-1 h-9 w-full bg-background px-2.5 text-[14px]" value={who.examineeId} options={who.choices.map((person) => person.id)} format={who.label} onChange={who.setExamineeId} />
        </label>
        <div className="space-y-0">
          <label className={labelClass}>시험일
            <Input className="mt-1 h-9 bg-background" type="date" value={examDate} onChange={(event) => setExamDate(event.target.value)} />
          </label>
          <label className={labelClass}>감독자
            <SupervisorSelect value={supervisor} onChange={setSupervisor} />
          </label>
        </div>
        <label className={labelClass}>품명 / 품번
          <Input className="mt-1 h-9 bg-background" placeholder="예: 품명 / 품번" value={setup.part} onChange={(event) => set('part', event.target.value)} />
        </label>
        <label className={labelClass}>검사기준서 번호
          <Input className="mt-1 h-9 bg-background" placeholder="예: 외관검사기준서 번호" value={setup.std} onChange={(event) => set('std', event.target.value)} />
        </label>
        <div className="grid grid-cols-2 gap-2">
          <label className={labelClass}>조도 <small className="font-normal text-slate-500">lx</small>
            <Input className="mt-1 h-9 bg-background px-2" placeholder="사내기준" value={setup.lux} onChange={(event) => set('lux', event.target.value)} />
          </label>
          <label className={labelClass}>거리 <small className="font-normal text-slate-500">mm</small>
            <Input className="mt-1 h-9 bg-background px-2" placeholder="사내기준" value={setup.dist} onChange={(event) => set('dist', event.target.value)} />
          </label>
        </div>
        {who.isAdmin && (
          <div className="mt-2.5">
            <p className="text-[13px] font-semibold">모범답안 (정답 해설)</p>
            <div className="mt-1 grid grid-cols-2 rounded-lg bg-slate-100 p-0.5 dark:bg-white/10">
              {([[true, '정답 표시'], [false, '정답 숨김']] as const).map(([value, label]) => (
                <button key={label} type="button" aria-pressed={showAns === value} onClick={() => setShowAns(value)}
                  className={cn('h-8 rounded-md text-sm font-semibold', showAns === value ? (value ? 'bg-emerald-600 text-white shadow-sm' : 'bg-white text-slate-900 shadow-sm ring-1 ring-black/10 dark:bg-slate-900 dark:text-slate-100') : 'text-slate-600 dark:text-slate-400')}>
                  {label}
                </button>
              ))}
            </div>
          </div>
        )}
        <details className="mt-3 text-xs">
          <summary className="cursor-pointer text-[13px] font-semibold">결함 유형 보기 <small className="font-normal text-slate-500">(판정 선택 항목)</small></summary>
          <div className="mt-1.5 rounded-lg border bg-slate-50 p-2 leading-relaxed dark:bg-white/5">
            {VISUAL_DEFECTS.map((defect, index) => <p key={defect} className="grid grid-cols-[1.25rem_minmax(0,1fr)] break-keep"><span>{index + 1}.</span><span><b>{defect}</b> — {VISUAL_DEFECT_DESC[defect]}</span></p>)}
          </div>
        </details>
        <div className="mt-4 grid grid-cols-3 gap-1 border-t pt-3">
          <Button type="button" variant="ghost" className="h-8 px-1 text-[12.5px] text-slate-600" onClick={() => setOrder2(shuffledOrder(n))}>2차 섞기</Button>
          <Button type="button" variant="ghost" className="h-8 px-1 text-[12.5px] text-slate-600" onClick={() => { setRows(exampleVisualRows(questions)); set('part', setup.part || '예시 도금제품') }}>예시 답안</Button>
          <Button type="button" variant="ghost" className="h-8 px-1 text-[12.5px] text-slate-600" onClick={reset}>답안 비우기</Button>
        </div>
        <details className="mt-2 text-xs text-slate-500">
          <summary className="cursor-pointer text-[13px] font-semibold text-slate-600 dark:text-slate-300">진행 안내</summary>
        <ul className="mt-1.5 space-y-0.5 text-xs leading-relaxed text-slate-500">
          <li className="grid grid-cols-[0.75rem_minmax(0,1fr)] break-keep"><span>·</span><span>정답(판정·유형)은 품질팀장이 한도견본 기준으로 사전 확정</span></li>
          <li className="grid grid-cols-[0.75rem_minmax(0,1fr)] break-keep"><span>·</span><span>2차는 1차와 같은 {n}문항을 순서만 바꿔 다시 판정 → 판정 일관성(반복성) 확인</span></li>
          <li className="grid grid-cols-[0.75rem_minmax(0,1fr)] break-keep"><span>·</span><span>문항 내용은 1차 시트에서 수정(클릭 후 입력) → 2차 시트에 자동 반영</span></li>
          <li className="grid grid-cols-[0.75rem_minmax(0,1fr)] break-keep"><span>·</span><span>정답은 「정답 표시」 상태에서 1차·2차 어느 시트에서든 수정 가능</span></li>
          <li className="grid grid-cols-[0.75rem_minmax(0,1fr)] break-keep"><span>·</span><span>실물 시료로 평가할 때는 문항 내용 대신 시료 번호를 가려서 사용</span></li>
        </ul>
        </details>
      </aside>

      {/* 서식 */}
      <section className="min-w-0">
        <article ref={paperRef} data-page="visual" className={paperClass}>
          <PaperHead
            left={(
              <div className="w-[7.5rem] rounded-lg border-2 border-slate-800 px-1 py-1.5 text-center dark:border-zinc-600">
                <p className="text-[11px] font-bold text-slate-500">평가점수</p>
                <p className="text-2xl leading-tight font-black text-sky-700">{result ? fmt(result.score, 1) : '—'}<small className="text-xs font-bold text-slate-500"> /100</small></p>
                <p className={cn('text-xs font-extrabold', tone === 'ok' ? 'text-emerald-700' : tone === 'ng' ? 'text-rose-700' : 'text-slate-500')}>{result ? verdict : '미채점'}</p>
              </div>
            )}
            title="검사원 평가"
            subtitle="도금제품 외관검사 판정 평가"
            note={<>{n}문항 · 1차 / 2차(순서 섞음) 판정 · WR-MP-1002 [부표5] <span className="text-rose-600">(서식번호 확인 필요)</span></>}
            approvals={approvals}
          />
          <MetaTable rows={[
            [{ label: '응시자', value: who.examinee ? [who.examinee, who.meta].filter(Boolean).join(' · ') : '—' }, { label: '시험일', value: dash(examDate) }, { label: '감독자', value: dash(supervisor) }, { label: '구분', value: '도금제품' }],
            [{ label: '품명', value: dash(setup.part) }, { label: '기준서', value: dash(setup.std) }, { label: '검사조건', value: `조도 ${setup.lux.trim() || '—'} lx · 거리 ${setup.dist.trim() || '—'} mm` }, { label: '문항', value: `${n}문항 × 2회` }],
          ]} />
          <div className="border-b border-dashed border-slate-400 px-5 py-2 text-[12px] leading-relaxed text-slate-600 dark:border-zinc-600 dark:text-zinc-400">
            <p className="print:hidden">※ 각 문항의 상태를 보고 OK(양품) / NG(불량)를 판정하고, NG이면 결함 유형을 고르시오. 2차는 같은 문항을 순서만 바꾼 것이다.</p>
            <p>※ 환산점수 = 정답 판정 수 ÷ {2 * n} × 100 (1문항 1·2차 각 {(100 / (2 * n)).toFixed(1)}점, 판정과 결함 유형이 모두 맞아야 정답) → {VISUAL_PASS_SCORE}점 이상 OK(합격) / {VISUAL_PASS_SCORE}점 미만 NG(재교육)</p>
            <p className="print:hidden">&nbsp;&nbsp;&nbsp;예) {2 * n}개 판정 중 {Math.round(2 * n * 0.925)}개 정답 → {Math.round(2 * n * 0.925)} ÷ {2 * n} × 100 = {((Math.round(2 * n * 0.925) / (2 * n)) * 100).toFixed(1)}점 → OK</p>
          </div>
          <div className="px-3.5 pb-4 pt-1">
            <StitleBar>검사 조건 확인</StitleBar>
            <div className="grid gap-x-4 gap-y-1 text-xs sm:grid-cols-2 print:grid-cols-3">
              {VISUAL_CHECKS.map((label, index) => (
                <label key={label} className="flex items-center gap-1.5">
                  <input type="checkbox" checked={checks[index]} onChange={(event) => setChecks((prev) => prev.map((value, i) => (i === index ? event.target.checked : value)))} /> {label}
                </label>
              ))}
            </div>
            <StitleBar>1차 판정 (순서대로)</StitleBar>
            <div className="overflow-x-auto">{sheet(questions.map((_, i) => i), 't1', 'd1', true)}</div>

            <div className="skill-break">
              <div className="mb-1.5 hidden items-center justify-between border-b-2 border-slate-800 py-1.5 text-xs print:flex">
                <b className="text-sm">검사원 평가 — 도금제품 외관검사 (2/3)</b>
                <span>응시자 <b>{who.examinee || '—'}</b> · 시험일 {examDate} · 평가점수 <b>{result ? `${fmt(result.score, 1)}점` : '—'}</b> · 판정 <b>{result ? verdict : '—'}</b></span>
              </div>
              <StitleBar>2차 판정 (순서 섞음)</StitleBar>
              <div className="overflow-x-auto">{sheet(order2, 't2', 'd2', false)}</div>

            </div>

            <div className="skill-break">
              <div className="mb-1.5 hidden items-center justify-between border-b-2 border-slate-800 py-1.5 text-xs print:flex">
                <b className="text-sm">검사원 평가 — 도금제품 외관검사 (3/3)</b>
                <span>응시자 <b>{who.examinee || '—'}</b> · 시험일 {examDate} · 평가점수 <b>{result ? `${fmt(result.score, 1)}점` : '—'}</b> · 판정 <b>{result ? verdict : '—'}</b></span>
              </div>
              <StitleBar>1·2차 판정 대조</StitleBar>
              <div className="grid gap-2 md:grid-cols-2">
                {[[0, half], [half, n]].map(([from, to]) => (
                  <table key={from} className="w-full border-collapse text-xs">
                    <thead>
                      <tr><th className={cn(head, 'w-8')}>문항</th>{reveal && <th className={head}>정답</th>}<th className={head}>1차</th><th className={head}>2차</th><th className={cn(head, 'w-9')}>반복</th><th className={cn(head, 'w-9')}>정답</th></tr>
                    </thead>
                    <tbody>
                      {Array.from({ length: to - from }, (_, offset) => from + offset).map((i) => (
                        <tr key={i}>
                          <td className={cell}>{i + 1}</td>
                          {reveal && <td className={cell}>{answerText(questions[i]) || '—'}</td>}
                          <td className={cell}>{found(rows[i].t1, rows[i].d1)}</td>
                          <td className={cell}>{found(rows[i].t2, rows[i].d2)}</td>
                          <td className={cell}>{flag(i, 'same')}</td>
                          <td className={cell}>{flag(i, 'both')}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ))}
              </div>

              <StitleBar>평가 결과</StitleBar>
              {result ? (
                <table className="w-full border-collapse text-xs">
                  <thead><tr>{['환산점수', '정답 수', '유효성', '미검출률', '과검출률', '반복 일치율', '1·2차 모두 정답', 'Kappa', '결함유형 일치율', '판정'].map((label) => <th key={label} className={head}>{label}</th>)}</tr></thead>
                  <tbody>
                    <tr>
                      <td className={cell}><b className="text-[13px]">{fmt(result.score, 1)}점</b></td>
                      <td className={cell}>{result.full} / {result.total}</td>
                      <td className={cell}>{fmt(result.eff, 1)}%</td>
                      <td className={cell}>{Number.isNaN(result.missRate) ? '—' : `${fmt(result.missRate, 1)}%`}</td>
                      <td className={cell}>{Number.isNaN(result.falseRate) ? '—' : `${fmt(result.falseRate, 1)}%`}</td>
                      <td className={cell}>{fmt(result.repeatRate, 1)}%</td>
                      <td className={cell}>{fmt(result.bothRate, 1)}%</td>
                      <td className={cell}>{fmt(result.kappa, 2)}</td>
                      <td className={cell}>{Number.isNaN(result.typeRate) ? '—' : `${fmt(result.typeRate, 1)}%`}</td>
                      <td className={cn(cell, 'font-extrabold', tone === 'ok' && 'text-emerald-700', tone === 'ng' && 'text-rose-700')}>{verdict}</td>
                    </tr>
                  </tbody>
                </table>
              ) : (
                <ProgressGauge label="판정 입력 중" done={analysis.done} total={n} hint="1차·2차를 모두 입력하면 자동으로 산출됩니다." />
              )}
              <StitleBar>검사원 소견</StitleBar>
              <table className="w-full border-collapse text-xs"><tbody><tr><td className={cn(cell, 'h-[46px] px-2 text-left')}>{visualOpinion(analysis)}</td></tr></tbody></table>
            </div>
          </div>
        </article>
      </section>

      {/* 03 평가 결과 */}
      <aside className={cn(cardClass, 'flex flex-col')}>
        <SectionBadge no="03">평가 결과</SectionBadge>
        <p className="mt-3 text-center">
          <span className="text-4xl font-black tabular-nums text-sky-700">{result ? fmt(result.score, 1) : '—'}</span>
          <span className="text-base font-bold text-slate-600 dark:text-slate-300"> / 100점</span>
        </p>
        <p className="mt-1 text-center"><Pill tone={tone}>{result ? verdict : analysis.done ? `입력 중 ${analysis.done}/${n}` : '입력 대기'}</Pill></p>
        <div className="relative mt-8 h-2.5 w-full shrink-0 rounded-full bg-slate-200 dark:bg-white/10">
          <div className={cn('h-full rounded-full', tone === 'ok' ? 'bg-emerald-600' : tone === 'ng' ? 'bg-rose-600' : 'bg-sky-600')} style={{ width: `${result ? Math.min(100, result.score) : 0}%` }} />
          <span className="absolute -top-1 h-4 w-0.5 bg-emerald-600" style={{ left: `${VISUAL_PASS_SCORE}%` }} />
          <span className="absolute -top-6 -translate-x-1/2 whitespace-nowrap text-[11px] text-slate-500" style={{ left: `${VISUAL_PASS_SCORE}%` }}>{VISUAL_PASS_SCORE} (합격선)</span>
          <span className="absolute -top-6 left-0 text-[11px] text-slate-500">0</span>
          <span className="absolute -top-6 right-0 text-[11px] text-slate-500">100</span>
        </div>
        {result && (
          <>
            <div className="mt-4 space-y-1.5">
              {([
                ['유효성', `${fmt(result.eff, 1)}%`, result.levels[0]],
                ['미검출률', Number.isNaN(result.missRate) ? '—' : `${fmt(result.missRate, 1)}% (${result.miss}건)`, result.levels[1]],
                ['과검출률', Number.isNaN(result.falseRate) ? '—' : `${fmt(result.falseRate, 1)}% (${result.falseAlarm}건)`, result.levels[2]],
              ] as [string, string, number][]).map(([label, value, level]) => (
                <div key={label} className="flex items-center justify-between rounded-lg border px-2.5 py-1.5 text-[13px]">
                  <span className="font-semibold text-slate-600 dark:text-slate-300">{label}</span>
                  <span className="flex items-center gap-2">
                    <b className="tabular-nums">{value}</b>
                    <span className={cn('w-12 rounded-full py-0.5 text-center text-[11px] font-bold', level === 2 ? 'bg-emerald-100 text-emerald-800' : level === 1 ? 'bg-amber-100 text-amber-800' : 'bg-rose-100 text-rose-800')}>{LEVEL_TEXT[level]}</span>
                  </span>
                </div>
              ))}
            </div>
            <div className="mt-2 grid grid-cols-2 gap-1.5">
              {[
                ['정답 판정', `${result.full}/${result.total}`],
                ['반복 일치', `${fmt(result.repeatRate, 1)}%`],
                ['1·2차 모두 정답', `${fmt(result.bothRate, 1)}%`],
                ['Kappa', fmt(result.kappa, 2)],
              ].map(([label, value]) => (
                <div key={label} className="rounded-lg bg-slate-50 px-2.5 py-1.5 dark:bg-white/5">
                  <p className="text-[11px] text-slate-500">{label}</p>
                  <p className="text-base font-extrabold tabular-nums">{value}</p>
                </div>
              ))}
            </div>
          </>
        )}
        <details className="mt-3 text-[11px] leading-relaxed text-slate-500">
          <summary className="cursor-pointer font-semibold text-slate-600 dark:text-slate-300">판정 기준 보기</summary>
          <p className="mt-1">환산점수 = 정답 판정 수 ÷ {2 * n} × 100</p>
          <p>{VISUAL_PASS_SCORE}점 이상 <b className="text-emerald-700">OK(합격)</b> · 미만 <b className="text-rose-700">NG(재교육)</b></p>
          <p className="mt-1.5 font-semibold">참고 지표(AIAG MSA 4판)</p>
          <p>유효성 ≥ 90% 수용 · 80~90% 조건부 · &lt; 80% 불가</p>
          <p>미검출률 ≤ 2% 수용 · 2~5% 조건부 · &gt; 5% 불가</p>
          <p>과검출률 ≤ 5% 수용 · 5~10% 조건부 · &gt; 10% 불가</p>
          <p>Kappa ≥ 0.75 양호 · 결함유형 일치율은 참고(사내 기준 확인 필요)</p>
        </details>
        <p className="mt-2 text-xs text-slate-600 dark:text-slate-400">
          {saved ? `저장된 기록 ${saved.headline} · ${saved.verdict} · ${saved.examDate}` : '1·2차를 모두 판정한 뒤 저장하면 평가 기록으로 남습니다.'}
        </p>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <Button type="button" variant="outline" className="h-10" onClick={reset}>초기화</Button>
          <Button type="button" className="h-10 bg-sky-700 text-white hover:bg-sky-800" disabled={records.saving} onClick={() => void save()}>{records.saving ? '저장 중' : '저장'}</Button>
        </div>
        <Button type="button" variant="outline" className="mt-2 h-10 w-full gap-1.5" onClick={() => printSkillSheet(paperRef.current, `검사원평가_외관검사_${who.examinee}`)}>
          <Printer className="size-4" />출력
        </Button>
      </aside>
    </div>
  )
}
