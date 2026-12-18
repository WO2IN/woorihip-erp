'use client'

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Printer } from 'lucide-react'
import { toast } from 'sonner'
import { FilterSelect } from '@/components/shared/list-filters'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  MetaTable, SupervisorSelect, PaperHead, Pill, ProgressGauge, SectionBadge, StitleBar, cardClass, fmt, labelClass, num, paperClass, printSkillSheet, today,
  useApprovals, useExaminee, useSkillRecords, useThicknessGauges,
} from '@/components/quality/inspector-skill-parts'
import {
  APPRAISER_LETTERS, RR_CATALOG, RR_PLATING, RR_PRINCIPLES, RR_SUBSTRATES, analyzeRR, exampleRRData, gaugeNotices, rrKey, rrOpinion,
  type RRConfig, type RRData, type RRPrinciple,
} from '@/lib/inspector-rr'
import type { RRInput, SkillSetup } from '@/lib/inspector-skill'
import { cn } from '@/lib/utils'

/** 응시자 한 명이 직접 측정한다 (평가자 1명) */
const DEFAULT_CONFIG: RRConfig = { k: 1, r: 3, n: 10 }
const DEFAULT_SETUP: SkillSetup = {
  principle: 'XRF', maker: '0', model: '', makerCustom: '', modelCustom: '', gaugeId: '', gaugeNo: '', calDate: '',
  part: '', plating: RR_PLATING[0], substrate: RR_SUBSTRATES[0], lsl: '8', usl: '12', position: '', ap1: '', ap2: '', ap3: '', ap4: '',
}

const cell = 'border border-slate-300 px-1 py-0.5 text-center dark:border-zinc-600'
const head = `${cell} bg-slate-100 font-bold dark:bg-zinc-800`
const alertClass = { n: 'border-rose-200 bg-rose-50 text-rose-700', w: 'border-amber-200 bg-amber-50 text-amber-700', o: 'border-emerald-200 bg-emerald-50 text-emerald-700' } as const

/** selector: 시험 설정의 안 목록 (1안~4안). 3안 R&R 게이지를 골랐을 때 이 서식이 시험지가 된다. */
export function InspectorRRSheet({ selector, initialExamineeId }: { selector?: ReactNode; initialExamineeId?: string }) {
  const who = useExaminee(initialExamineeId)
  const records = useSkillRecords('rr')
  const saved = who.examineeId || who.examinee ? records.latestFor(who.examineeId, who.examinee) : null
  const approvals = useApprovals(saved)
  const paperRef = useRef<HTMLElement>(null)

  const [setup, setSetup] = useState<SkillSetup>(DEFAULT_SETUP)
  const [config, setConfig] = useState<RRConfig>(DEFAULT_CONFIG)
  const [data, setData] = useState<RRData>({})
  const [examDate, setExamDate] = useState(today)
  const [supervisor, setSupervisor] = useState('')
  const set = (key: string, value: string) => setSetup((prev) => ({ ...prev, [key]: value }))

  // 응시자를 바꾸거나 저장한 기록이 생기면 그 기록을 불러온다 (없으면 빈 서식).
  const applied = useRef('')
  useEffect(() => {
    if (!who.examineeId) return
    const token = `${who.examineeId}:${saved?.id ?? 'none'}`
    if (applied.current === token) return
    applied.current = token
    if (!saved) {
      setSetup(DEFAULT_SETUP)
      setConfig(DEFAULT_CONFIG)
      setData({})
      return
    }
    const input = saved.input as RRInput
    setSetup({ ...DEFAULT_SETUP, ...input.setup })
    setConfig(input.config)
    setData(input.data)
    setExamDate(saved.examDate)
    setSupervisor(saved.supervisor)
  }, [who.examineeId, saved])

  const principle = (RR_PRINCIPLES.includes(setup.principle as RRPrinciple) ? setup.principle : 'XRF') as RRPrinciple
  const catalog = RR_CATALOG[principle]
  const makerIsCustom = setup.maker === 'c'
  const maker = makerIsCustom ? null : catalog.makers[Number(setup.maker)] ?? catalog.makers[0] ?? null
  // 모델은 설비관리 > 계측기 이력관리에 등록된 도금두께측정기에서 고른다. 목록이 비어 있으면 제조사 목록의 모델을 쓴다.
  const registry = useThicknessGauges()
  const registered = registry.find((item) => item.id === setup.gaugeId) ?? null
  const useRegistry = registry.length > 0
  const hasModelList = !useRegistry && !!maker && maker.models.length > 0
  const model = registered ? registered.model : hasModelList ? (maker.models.includes(setup.model) ? setup.model : maker.models[0]) : setup.modelCustom
  const modelText = model || '모델 미입력'
  const gaugeName = makerIsCustom || !maker
    ? `${setup.makerCustom || '업체 미입력'} / ${modelText}`
    : maker.c ? `${maker.m} (제조사: ${maker.c}) / ${modelText}` : `${maker.m} / ${modelText}`
  const pickRegistered = (id: string) => {
    const found = registry.find((item) => item.id === id)
    if (!found) { setSetup((prev) => ({ ...prev, gaugeId: '' })); return }
    // 관리번호·교정 유효기한도 계측기 이력관리에서 같이 채운다
    setSetup((prev) => ({ ...prev, gaugeId: found.id, modelCustom: found.model, gaugeNo: found.no, calDate: found.calDate || prev.calDate }))
  }

  const spec = { lsl: num(setup.lsl), usl: num(setup.usl), resolution: 0.01 }
  const notices = gaugeNotices({ principle, plating: setup.plating, substrate: setup.substrate })
  const analysis = useMemo(() => analyzeRR(data, config, spec), [data, config, setup.lsl, setup.usl]) // eslint-disable-line react-hooks/exhaustive-deps
  const result = analysis.result

  const names = [who.examinee, setup.ap1, setup.ap2, setup.ap3, setup.ap4].slice(0, config.k).map((name) => name.split('·')[0].trim())
  const opinion = rrOpinion(analysis, names)
  const specText = Number.isNaN(spec.lsl) || Number.isNaN(spec.usl) ? (!Number.isNaN(spec.lsl) ? `${setup.lsl} μm 이상` : !Number.isNaN(spec.usl) ? `${setup.usl} μm 이하` : '—') : `${setup.lsl} ~ ${setup.usl} μm`
  const dash = (value: string) => value.trim() || '—'

  const setCell = (a: number, t: number, p: number, value: string) => setData((prev) => {
    const next = { ...prev }
    const key = rrKey(a, t, p)
    const parsed = parseFloat(value)
    if (value === '' || Number.isNaN(parsed)) delete next[key]
    else next[key] = parsed
    return next
  })

  const save = async () => {
    if (!who.examinee) return toast.error('응시자를 선택해 주세요.')
    if (!supervisor.trim()) return toast.error('감독자를 입력해 주세요.')
    if (!result) return toast.error('측정 데이터를 모두 입력한 뒤 저장해 주세요.')
    const input: RRInput = { config, data, setup: { ...setup, model } }
    const record = await records.save({ examinee: who.examinee, examineeId: who.examineeId, examDate, supervisor: supervisor.trim(), approvals: approvals.list, basedOnId: saved?.id ?? '', input })
    if (record) {
      applied.current = `${who.examineeId}:${record.id}`
      toast.success(`${who.examinee} · %GRR ${fmt(result.pGRR, 1)}% (${result.verdict.text}) 기록을 저장했습니다.`)
    }
  }
  const reset = () => { setData({}); toast.message('측정 데이터를 비웠습니다.') }
  const example = () => {
    setData(exampleRRData(config))
    setSetup((prev) => ({
      ...prev,
      part: prev.part || '예시 시료(주석도금)',
      position: prev.position || '시료 중앙부 마킹 지점',
      ap1: prev.ap1 || '평가자B', ap2: prev.ap2 || '평가자C', ap3: prev.ap3 || '평가자D', ap4: prev.ap4 || '평가자E',
    }))
  }

  const verdictTone = result?.verdict.tone ?? ''
  const pickOptions = (list: readonly string[]) => [...list]

  return (
    <div className="mt-4 grid items-start gap-3 xl:grid-cols-[17.5rem_minmax(0,1fr)_17.5rem]">
      {/* 01 계측기 선정 · 02 시험 조건 */}
      <aside className={cardClass}>
        <SectionBadge no="01">시험 설정</SectionBadge>
        {selector}
        <div className="mt-4 border-t pt-4"><SectionBadge no="02">계측기 선정</SectionBadge></div>
        {useRegistry ? (
          <label className={labelClass}>계측기 선택 <small className="font-normal text-slate-500">(계측기 이력관리)</small>
            <FilterSelect compact search label="계측기" className="mt-1 h-9 w-full bg-background px-2.5 text-[14px]" value={registered?.id ?? 'c'}
              options={[...registry.map((item) => item.id), 'c']}
              format={(id) => { const found = registry.find((item) => item.id === id); return found ? `${found.model} · ${found.no}` : '목록에 없음 · 직접 입력' }}
              onChange={(value) => pickRegistered(value === 'c' ? '' : value)} />
          </label>
        ) : null}
        {registered ? (
          <div className="mt-2 rounded-lg border bg-slate-50 px-2.5 py-2 text-xs dark:bg-white/5">
            <dl className="grid grid-cols-[3.5rem_minmax(0,1fr)] gap-x-2 gap-y-1">
              <dt className="text-slate-500">측정 원리</dt><dd className="truncate font-medium">{catalog.label}</dd>
              <dt className="text-slate-500">업체</dt><dd className="truncate font-medium">{maker ? maker.m : setup.makerCustom || '업체 미입력'}{maker?.c ? ` (${maker.c})` : ''}</dd>
              <dt className="text-slate-500">관리번호</dt><dd className="truncate font-medium">{setup.gaugeNo || '—'}</dd>
              <dt className="text-slate-500">교정기한</dt><dd className="truncate font-medium">{setup.calDate || '—'}</dd>
            </dl>
          </div>
        ) : (
          <>
        <label className={labelClass}>측정 원리
          <FilterSelect compact label="측정 원리" className="mt-1 h-9 w-full bg-background px-2.5 text-[14px]" value={principle} options={RR_PRINCIPLES} format={(key) => RR_CATALOG[key as RRPrinciple].label}
            onChange={(value) => setSetup((prev) => ({ ...prev, principle: value, maker: '0', model: '' }))} />
        </label>
        <label className={labelClass}>업체명
          <FilterSelect compact label="업체명" className="mt-1 h-9 w-full bg-background px-2.5 text-[14px]" value={makerIsCustom ? 'c' : String(catalog.makers.indexOf(maker as never) < 0 ? 0 : catalog.makers.indexOf(maker as never))}
            options={[...catalog.makers.map((_, index) => String(index)), 'c']} format={(key) => (key === 'c' ? '직접입력' : catalog.makers[Number(key)]?.m ?? '')}
            onChange={(value) => setSetup((prev) => ({ ...prev, maker: value, model: '' }))} />
        </label>
          </>
        )}
        {hasModelList ? (
          <label className={labelClass}>모델
            <FilterSelect compact label="모델" className="mt-1 h-9 w-full bg-background px-2.5 text-[14px]" value={model} options={pickOptions(maker.models)} onChange={(value) => set('model', value)} />
          </label>
        ) : null}
        {maker?.c && !registered && <p className="mt-1 text-xs text-slate-500">제조사(국가): <b>{maker.c}</b></p>}
        {makerIsCustom && !registered && (
          <label className={labelClass}>업체명 직접입력
            <Input className="mt-1 h-9 bg-background" placeholder="예: 업체명" value={setup.makerCustom} onChange={(event) => set('makerCustom', event.target.value)} />
          </label>
        )}
        {!hasModelList && !registered && (
          <label className={labelClass}>모델 직접입력
            <Input className="mt-1 h-9 bg-background" placeholder="예: 모델명 (명판 기준)" value={setup.modelCustom} onChange={(event) => set('modelCustom', event.target.value)} />
          </label>
        )}
        {registered ? (
          !setup.calDate && (
            <label className={labelClass}>교정 유효기한
              <Input className="mt-1 h-9 bg-background" type="date" value={setup.calDate} onChange={(event) => set('calDate', event.target.value)} />
            </label>
          )
        ) : (
          <>
            <label className={labelClass}>관리번호
              <Input className="mt-1 h-9 bg-background" placeholder="예: QM-T-01" value={setup.gaugeNo} onChange={(event) => set('gaugeNo', event.target.value)} />
            </label>
            <label className={labelClass}>교정 유효기한
              <Input className="mt-1 h-9 bg-background" type="date" value={setup.calDate} onChange={(event) => set('calDate', event.target.value)} />
            </label>
          </>
        )}
        {notices.map((item) => <div key={item.text} className={cn('mt-1.5 rounded-lg border px-2 py-1.5 text-xs leading-snug', alertClass[item.tone])}>{item.text}</div>)}

        <div className="mt-4 border-t pt-4"><SectionBadge no="03">시험 조건</SectionBadge></div>
        <label className={labelClass}>응시자
          <FilterSelect compact search label="응시자" className="mt-1 h-9 w-full bg-background px-2.5 text-[14px]" value={who.examineeId} options={who.choices.map((person) => person.id)} format={who.label} onChange={who.setExamineeId} />
        </label>
        <label className={labelClass}>품명 / 품번
          <Input className="mt-1 h-9 bg-background" placeholder="예: BUSBAR / 품번" value={setup.part} onChange={(event) => set('part', event.target.value)} />
        </label>
        <div className="grid grid-cols-2 gap-2">
          <label className={labelClass}>도금 종류
            <FilterSelect compact label="도금 종류" className="mt-1 h-9 w-full bg-background px-2.5 text-[14px]" value={setup.plating} options={RR_PLATING} onChange={(value) => set('plating', value)} />
          </label>
          <label className={labelClass}>소지 재질
            <FilterSelect compact label="소지 재질" className="mt-1 h-9 w-full bg-background px-2.5 text-[14px]" value={setup.substrate} options={RR_SUBSTRATES} onChange={(value) => set('substrate', value)} />
          </label>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <label className={labelClass}>규격 하한 <small className="font-normal text-slate-500">μm</small>
            <Input className="mt-1 h-9 bg-background" type="number" step="0.1" value={setup.lsl} onChange={(event) => set('lsl', event.target.value)} />
          </label>
          <label className={labelClass}>규격 상한 <small className="font-normal text-slate-500">μm</small>
            <Input className="mt-1 h-9 bg-background" type="number" step="0.1" value={setup.usl} onChange={(event) => set('usl', event.target.value)} />
          </label>
        </div>
        <label className={labelClass}>측정 위치
          <Input className="mt-1 h-9 bg-background" placeholder="예: 시료 중앙부 마킹 지점" value={setup.position} onChange={(event) => set('position', event.target.value)} />
        </label>
        {[1, 2, 3, 4].filter((a) => a < config.k).map((a) => (
          <label key={a} className={labelClass}>평가자 {APPRAISER_LETTERS[a]}
            <Input className="mt-1 h-9 bg-background" placeholder={`평가자 ${APPRAISER_LETTERS[a]} 이름`} value={setup[`ap${a}`] ?? ''} onChange={(event) => set(`ap${a}`, event.target.value)} />
          </label>
        ))}
        <div className="space-y-0">
          <label className={labelClass}>시험일
            <Input className="mt-1 h-9 bg-background" type="date" value={examDate} onChange={(event) => setExamDate(event.target.value)} />
          </label>
          <label className={labelClass}>감독자
            <SupervisorSelect value={supervisor} onChange={setSupervisor} />
          </label>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-2 border-t pt-3">
          <Button type="button" variant="ghost" className="h-8 text-[13px] text-slate-600" onClick={example}>예시 데이터 넣기</Button>
          <Button type="button" variant="ghost" className="h-8 text-[13px] text-slate-600" onClick={reset}>데이터 비우기</Button>
        </div>
      </aside>

      {/* 서식 */}
      <section className="min-w-0">
        <article ref={paperRef} data-page="rr" className={paperClass}>
          <PaperHead
            title="검사원 평가"
            subtitle="측정시스템 분석(Gage R&R) — 도금두께"
            note={<>평균-범위법 · 계량형 · WR-MP-1002 [부표4] <span className="text-rose-600">(서식번호 확인 필요)</span></>}
            approvals={approvals}
          />
          <MetaTable rows={[
            [{ label: '응시자', value: who.examinee ? [who.examinee, who.meta].filter(Boolean).join(' · ') : '—' }, { label: '시험일', value: dash(examDate) }, { label: '감독자', value: dash(supervisor) }, { label: '품명', value: dash(setup.part) }],
            [{ label: '계측기', value: `${gaugeName} (${catalog.label})`, span: 3 }, { label: '관리번호', value: dash(setup.gaugeNo) }, { label: '교정기한', value: dash(setup.calDate) }],
            [{ label: '도금/소지', value: `${setup.plating} / ${setup.substrate}` }, { label: '규격', value: specText }, { label: '측정위치', value: dash(setup.position) }, { label: '구성', value: config.k === 1 ? `${config.r}회 × ${config.n}개` : `${config.k}명 × ${config.r}회 × ${config.n}개` }],
          ]} />
          <p className="border-b border-dashed border-slate-400 px-5 py-2 text-[12px] leading-relaxed text-slate-600 dark:border-zinc-600 dark:text-zinc-400">
            ※ 평가자별로 동일 시료·동일 위치를 반복 측정하여 입력. 단위 μm. 빨간 칸은 범위 관리한계(UCL<sub>R</sub>) 초과 → 원인 확인 후 재측정.
          </p>
          <div className="px-3.5 pb-4 pt-1">
            <StitleBar>측정 데이터</StitleBar>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr>
                    <th className={cn(head, 'w-20')}>평가자</th>
                    <th className={cn(head, 'w-11')}>회차</th>
                    {Array.from({ length: config.n }, (_, p) => <th key={p} className={head}>시료 {p + 1}</th>)}
                    <th className={cn(head, 'w-24')}>평균 / R̄</th>
                  </tr>
                </thead>
                <tbody>
                  {Array.from({ length: config.k }, (_, a) => (
                    <RRAppraiserRows key={a} a={a} config={config} data={data} analysis={analysis} name={names[a] || APPRAISER_LETTERS[a]} onCell={setCell} />
                  ))}
                  <tr className="bg-sky-50 font-extrabold dark:bg-sky-500/10">
                    <td colSpan={2} className={cell}>시료 평균</td>
                    {analysis.pa.map((value, p) => <td key={p} className={cell}>{fmt(value, 3)}</td>)}
                    <td className={cell}>Rp {fmt(result?.Rp, 3)}</td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div>
              <div>
                <StitleBar>분석 결과</StitleBar>
                {result ? (
                  <table className="w-full border-collapse text-xs">
                    <thead><tr>{['EV', 'AV', 'GRR', 'PV', 'TV', '%GRR', '%공차', 'ndc', 'UCL_R 초과', '판정'].map((label) => <th key={label} className={head}>{label}</th>)}</tr></thead>
                    <tbody>
                      <tr>
                        <td className={cell}>{fmt(result.EV, 3)}</td><td className={cell}>{fmt(result.AV, 3)}</td><td className={cell}>{fmt(result.GRR, 3)}</td>
                        <td className={cell}>{fmt(result.PV, 3)}</td><td className={cell}>{fmt(result.TV, 3)}</td>
                        <td className={cell}><b>{fmt(result.pGRR, 1)}%</b></td>
                        <td className={cell}>{Number.isNaN(result.pTol) ? '—' : `${fmt(result.pTol, 1)}%`}</td>
                        <td className={cell}>{Number.isNaN(result.ndc) ? '—' : result.ndc}</td>
                        <td className={cell}>{result.overCount}건</td>
                        <td className={cn(cell, 'font-extrabold', result.verdict.tone === 'ok' && 'text-emerald-700', result.verdict.tone === 'ng' && 'text-rose-700')}>{result.verdict.text}</td>
                      </tr>
                    </tbody>
                  </table>
                ) : (
                  <ProgressGauge label="측정 데이터 입력 중" done={analysis.filled} total={analysis.total} hint="모두 입력하면 결과가 자동으로 계산됩니다." />
                )}
              </div>
              <div>
                <StitleBar>검사원 소견</StitleBar>
                <table className="w-full border-collapse text-xs"><tbody><tr><td className={cn(cell, 'h-[46px] px-2 text-left')}>{opinion}</td></tr></tbody></table>
              </div>
            </div>
          </div>
        </article>
      </section>

      {/* 03 분석 결과 */}
      <aside className={cn(cardClass, 'flex flex-col')}>
        <SectionBadge no="04">분석 결과</SectionBadge>
        <p className="mt-3 text-center">
          <span className="text-4xl font-black tabular-nums text-sky-700">{result ? fmt(result.pGRR, 1) : '—'}</span>
          <span className="text-base font-bold text-slate-600 dark:text-slate-300"> % GRR</span>
        </p>
        <p className="mt-1 text-center">
          <Pill tone={verdictTone}>{result ? result.verdict.text : analysis.filled ? `입력 중 ${analysis.filled}/${analysis.total}` : '입력 대기'}</Pill>
        </p>
        <div className="relative mt-8 h-2.5 w-full shrink-0 rounded-full bg-slate-200 dark:bg-white/10">
          <div className={cn('h-full rounded-full', verdictTone === 'ok' ? 'bg-emerald-600' : verdictTone === 'w' ? 'bg-amber-500' : verdictTone === 'ng' ? 'bg-rose-600' : 'bg-sky-600')} style={{ width: `${result ? Math.min(100, result.pGRR * 2) : 0}%` }} />
          {[['10%', 20, 'bg-emerald-600'], ['30%', 60, 'bg-rose-600']].map(([label, left, color]) => (
            <span key={label} className="absolute" style={{ left: `${left}%` }}>
              <span className={cn('absolute -top-1 h-4 w-0.5', color)} />
              <span className="absolute -top-6 -translate-x-1/2 text-[11px] text-slate-500">{label}</span>
            </span>
          ))}
          <span className="absolute -top-6 right-0 text-[11px] text-slate-500">50%+</span>
        </div>
        {result && (
          <>
            <div className="mt-4 space-y-1.5">
              {([
                ['% 공차(6σ)', Number.isNaN(result.pTol) ? '단측 규격 – 미산출' : `${fmt(result.pTol, 1)}%`, Number.isNaN(result.pTol) ? '' : result.pTol <= 10 ? 'ok' : result.pTol <= 30 ? 'w' : 'ng', Number.isNaN(result.pTol) ? '' : result.pTol <= 10 ? '적합' : result.pTol <= 30 ? '조건부' : '부적합'],
                ['구별범주수 ndc', Number.isNaN(result.ndc) ? '—' : String(result.ndc), Number.isNaN(result.ndc) ? '' : result.ndc >= 5 ? 'ok' : 'ng', Number.isNaN(result.ndc) ? '' : result.ndc >= 5 ? '충족' : '미달'],
                ['UCL_R 초과', `${result.overCount}건`, result.overCount === 0 ? 'ok' : 'w', result.overCount === 0 ? '정상' : '확인'],
              ] as [string, string, string, string][]).map(([label, value, tone, text]) => (
                <div key={label} className="flex items-center justify-between rounded-lg border px-2.5 py-1.5 text-[13px]">
                  <span className="font-semibold text-slate-600 dark:text-slate-300">{label}</span>
                  <span className="flex items-center gap-2">
                    <b className="tabular-nums">{value}</b>
                    {text && <span className={cn('w-12 rounded-full py-0.5 text-center text-[11px] font-bold', tone === 'ok' ? 'bg-emerald-100 text-emerald-800' : tone === 'w' ? 'bg-amber-100 text-amber-800' : 'bg-rose-100 text-rose-800')}>{text}</span>}
                  </span>
                </div>
              ))}
            </div>
            <div className="mt-2 grid grid-cols-2 gap-1.5">
              {[
                ['반복성 EV', fmt(result.EV, 3), `${fmt(result.pEV, 1)}%`],
                ['재현성 AV', fmt(result.AV, 3), `${fmt(result.pAV, 1)}%`],
                ['GRR', fmt(result.GRR, 3), `${fmt(result.pGRR, 1)}%`],
                ['부품변동 PV', fmt(result.PV, 3), `${fmt(result.pPV, 1)}%`],
              ].map(([label, value, rate]) => (
                <div key={label} className="rounded-lg bg-slate-50 px-2.5 py-1.5 dark:bg-white/5">
                  <p className="text-[11px] text-slate-500">{label}</p>
                  <p className="text-base font-extrabold tabular-nums">{value} <small className="text-[11px] font-semibold text-slate-500">{rate}</small></p>
                </div>
              ))}
            </div>
            <p className="mt-2 text-[11px] text-slate-500">총변동 TV {fmt(result.TV, 3)}
              {analysis.Xa.map((x, a) => ` · ${APPRAISER_LETTERS[a]} ${names[a] || ''} 편차 ${x - result.gm >= 0 ? '+' : ''}${fmt(x - result.gm, 3)} / R̄ ${fmt(analysis.Ra[a], 3)}`)}
            </p>
          </>
        )}
        <details className="mt-3 text-[11px] leading-relaxed text-slate-500">
          <summary className="cursor-pointer font-semibold text-slate-600 dark:text-slate-300">판정 기준 보기</summary>
          <p className="mt-1">%GRR ≤ 10% 적합 · 10~30% 조건부(용도·비용 검토 후 승인) · &gt; 30% 부적합</p>
          <p>구별범주수(ndc) ≥ 5 (AIAG MSA 4판)</p>
        </details>
        <p className="mt-2 text-xs text-slate-600 dark:text-slate-400">
          {saved ? `저장된 기록 ${saved.headline} · ${saved.verdict} · ${saved.examDate}` : '모두 입력한 뒤 저장하면 평가 기록으로 남습니다.'}
        </p>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <Button type="button" variant="outline" className="h-10" onClick={reset}>초기화</Button>
          <Button type="button" className="h-10 bg-sky-700 text-white hover:bg-sky-800" disabled={records.saving} onClick={() => void save()}>{records.saving ? '저장 중' : '저장'}</Button>
        </div>
        <Button type="button" variant="outline" className="mt-2 h-10 w-full gap-1.5" onClick={() => printSkillSheet(paperRef.current, `검사원평가_RR_${who.examinee}`, { width: 1050, height: 700 })}>
          <Printer className="size-4" />출력
        </Button>
      </aside>
    </div>
  )
}

function RRAppraiserRows({ a, config, data, analysis, name, onCell }: {
  a: number
  config: RRConfig
  data: RRData
  analysis: ReturnType<typeof analyzeRR>
  name: string
  onCell: (a: number, t: number, p: number, value: string) => void
}) {
  const { r, n } = config
  return (
    <>
      {Array.from({ length: r }, (_, t) => (
        <tr key={t}>
          {t === 0 && (
            <td rowSpan={r + 2} className={cn(cell, 'bg-slate-50 font-extrabold dark:bg-zinc-800/60')}>
              {APPRAISER_LETTERS[a]}<br /><small className="font-semibold">{name}</small>
            </td>
          )}
          <td className={cell}>{t + 1}회</td>
          {Array.from({ length: n }, (_, p) => {
            const value = data[rrKey(a, t, p)]
            return (
              <td key={p} className={cell}>
                <input
                  type="number"
                  step="0.01"
                  aria-label={`${APPRAISER_LETTERS[a]} ${t + 1}회 시료 ${p + 1}`}
                  value={value ?? ''}
                  onChange={(event) => onCell(a, t, p, event.target.value)}
                  className="w-full min-w-[3rem] rounded border border-transparent bg-slate-50 py-1 text-center focus:border-sky-400 focus:bg-white focus:outline-none dark:bg-zinc-800 print:border-0 print:bg-transparent print:p-0"
                />
              </td>
            )
          })}
          <td className={cell} />
        </tr>
      ))}
      <tr className="bg-slate-50 font-bold dark:bg-zinc-800/50">
        <td className={cell}>평균</td>
        {Array.from({ length: n }, (_, p) => <td key={p} className={cell}>{fmt(analysis.avg[a]?.[p], 3)}</td>)}
        <td className={cell}>X̄ {fmt(analysis.Xa[a], 3)}</td>
      </tr>
      <tr className="text-slate-600">
        <td className={cell}>범위</td>
        {Array.from({ length: n }, (_, p) => (
          <td key={p} className={cn(cell, analysis.over.has(`${a}-${p}`) && 'bg-rose-100 font-extrabold text-rose-700')}>{fmt(analysis.rng[a]?.[p], 3)}</td>
        ))}
        <td className={cell}>R̄ {fmt(analysis.Ra[a], 3)}</td>
      </tr>
    </>
  )
}
